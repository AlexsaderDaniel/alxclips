import { createServer } from "node:http";
import { Redis } from "ioredis";
import { unsealData } from "iron-session";
import type { Pool } from "pg";
import { WebSocket, WebSocketServer } from "ws";
import type { MomentView } from "@alx/db";

const SESSION_COOKIE = "alx_session"; // mesmo nome de apps/web/lib/session.ts (o teste confere os dois lados)
const SESSION_TTL_SEC = 14 * 24 * 3600;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RECHECK_MS = 5_000; // de quanto em quanto tempo as conexões abertas são conferidas de novo no banco

/** `v` e `exp` (vencimento do cookie, em ms) ficam na conexão: servem para derrubá-la depois do aperto de mão. */
type Conn = WebSocket & { seen?: Set<string>; v: number; exp: number };

export type RealtimeOptions = { pool: Pool; redisUrl: string; sessionSecret: string; port?: number; host?: string; recheckMs?: number };

/** Mesma regra do site (liveSession): a conta precisa estar ativa e sem troca de senha depois do cookie. */
async function userFromCookie(header: string | undefined, secret: string, pool: Pool): Promise<{ userId: string; v: number; exp: number } | null> {
  if (!header) return null;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === SESSION_COOKIE) {
      try {
        const raw = part.slice(i + 1).trim();
        const s = await unsealData<{ userId?: string; v?: number }>(raw, { password: secret, ttl: SESSION_TTL_SEC });
        if (typeof s.userId !== "string" || !UUID.test(s.userId)) return null;
        const v = s.v ?? 0;
        const r = await pool.query("SELECT 1 FROM users WHERE id = $1 AND status = 'active' AND session_version = $2", [s.userId, v]);
        // o vencimento do cookie é o 6º campo do selo (Fe26.2*id*sal*iv*dados*vencimento*...), já conferido pelo unseal
        return r.rowCount ? { userId: s.userId, v, exp: Number(raw.split("*")[5]) || Date.now() + SESSION_TTL_SEC * 1000 } : null;
      } catch {
        return null;
      }
    }
  }
  return null;
}

async function pendingSince(pool: Pool, userId: string, sinceId: string): Promise<MomentView[]> {
  if (!UUID.test(sinceId)) return [];
  const rows = (
    await pool.query(
      `SELECT m.id, m.monitor_id, m.score::float AS score, m.reason, m.state,
              floor(extract(epoch FROM m.start_ts) * 1000)::bigint AS s, floor(extract(epoch FROM m.end_ts) * 1000)::bigint AS e,
              mo.channel_login,
              (SELECT a.id FROM projects p JOIN assets a ON a.project_id = p.id WHERE p.moment_id = m.id LIMIT 1) AS asset_id
       FROM moments m JOIN monitors mo ON mo.id = m.monitor_id
       WHERE mo.user_id = $1 AND m.state = 'pending' AND m.deleted_at IS NULL
         AND m.created_at > (SELECT m2.created_at FROM moments m2 JOIN monitors mo2 ON mo2.id = m2.monitor_id WHERE m2.id = $2 AND mo2.user_id = $1)
       ORDER BY m.created_at, m.id`,
      [userId, sinceId],
    )
  ).rows;
  return rows.map((r) => ({
    id: r.id, monitorId: r.monitor_id, score: r.score, reason: r.reason, state: r.state,
    startTs: Number(r.s), endTs: Number(r.e), channelLogin: r.channel_login, ...(r.asset_id ? { assetId: r.asset_id } : {}),
  }));
}

/** Em produção só o próprio servidor alcança a porta (o Caddy repassa o /ws); fora dela, todas as interfaces. */
export const listenHost = (env: Record<string, string | undefined>): string | undefined =>
  env.REALTIME_HOST || (env.NODE_ENV === "production" ? "127.0.0.1" : undefined);

/** Servidor WebSocket: cada usuário só recebe os eventos do próprio canal Redis `moments:<userId>`. */
export async function startRealtime(o: RealtimeOptions): Promise<{ port: number; address: string; close(): Promise<void> }> {
  const clients = new Map<string, Set<WebSocket>>();
  const sub = new Redis(o.redisUrl);
  await sub.psubscribe("moments:*");
  sub.on("pmessage", (_pattern: string, channel: string, message: string) => {
    const userId = channel.slice("moments:".length);
    const set = clients.get(userId);
    if (!set) return;
    let moment: MomentView;
    try {
      moment = JSON.parse(message) as MomentView;
    } catch {
      return;
    }
    for (const ws of set) {
      const seen = (ws as Conn).seen;
      const key = `${moment.id}:${moment.state}`;
      if (seen?.has(key)) continue; // já veio na reposição ao reconectar
      ws.send(JSON.stringify({ type: "moment", moment }));
    }
  });

  // Conexão aberta não vale para sempre: de tempos em tempos uma só consulta (para todos, fora do caminho da entrega dos eventos)
  // derruba quem teve a conta suspensa ou a senha trocada. Se o banco falhar, tenta de novo no próximo ciclo.
  let sweeping = false;
  const sweep = setInterval(() => {
    if (sweeping) return;
    const conns = [...clients].flatMap(([id, set]) => [...set].map((ws) => ({ id, ws: ws as Conn }))); // só quem já estava aqui antes da consulta
    if (!conns.length) return;
    sweeping = true;
    o.pool
      .query("SELECT id, session_version FROM users WHERE id = ANY($1::uuid[]) AND status = 'active'", [[...new Set(conns.map((c) => c.id))]])
      .then((r) => {
        const live = new Map(r.rows.map((u): [string, number] => [u.id, u.session_version]));
        for (const c of conns) if (live.get(c.id) !== c.ws.v) c.ws.close(4401, "sessão encerrada");
      })
      .catch(() => undefined)
      .finally(() => (sweeping = false));
  }, o.recheckMs ?? RECHECK_MS);

  const http = createServer((_req, res) => {
    res.writeHead(404).end();
  });
  const wss = new WebSocketServer({ noServer: true });
  http.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname !== "/ws") {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      void (async () => {
        const auth = await userFromCookie(req.headers.cookie, o.sessionSecret, o.pool);
        if (!auth) {
          ws.close(4401, "não autorizado");
          return;
        }
        if (ws.readyState !== ws.OPEN) return; // o cliente saiu durante a conferência: nada a registrar
        const { userId } = auth;
        Object.assign(ws, { v: auth.v, exp: auth.exp });
        const set = clients.get(userId) ?? new Set();
        set.add(ws);
        clients.set(userId, set);
        // a conexão não passa do vencimento do cookie (limite do setTimeout: ~24,8 dias; se passar, o cliente só reconecta)
        const expiry = setTimeout(() => ws.close(4401, "sessão vencida"), Math.min(auth.exp - Date.now(), 2 ** 31 - 1));
        ws.on("close", () => {
          clearTimeout(expiry);
          set.delete(ws);
          if (!set.size) clients.delete(userId);
        });
        ws.on("error", () => undefined);
        const since = url.searchParams.get("since");
        if (since) {
          const seen = new Set<string>();
          (ws as Conn).seen = seen;
          for (const m of await pendingSince(o.pool, userId, since)) {
            seen.add(`${m.id}:${m.state}`);
            if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: "moment", moment: m }));
          }
        }
      })();
    });
  });

  await new Promise<void>((res) => http.listen({ port: o.port ?? 0, host: o.host }, res));
  const { port, address } = http.address() as { port: number; address: string };
  return {
    port,
    address,
    async close() {
      clearInterval(sweep);
      for (const set of clients.values()) for (const ws of set) ws.terminate();
      wss.close();
      await new Promise<void>((res) => http.close(() => res()));
      sub.disconnect();
    },
  };
}