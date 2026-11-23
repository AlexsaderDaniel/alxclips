import { pathToFileURL } from "node:url";
import pg from "pg";
import { loadConnection } from "@alx/db";
import { connectChat, createHelix, makeUserTokenProvider } from "@alx/twitch";
import { runWatch } from "../phase0/watch";

export type RunnerHooks = {
  /** T9/T11: cortar o vídeo e avisar a web quando um momento nasce. */
  onMoment?: (pool: pg.Pool, monitor: { id: string; userId: string; channelId: string; channelLogin: string }, momentId: string) => Promise<void>;
};

function need(env: NodeJS.ProcessEnv, name: string): string {
  const v = env[name];
  if (!v) throw new Error(`Variável de ambiente ${name} não definida`);
  return v;
}

/** Corpo do processo filho: conecta a Fase 0 ao banco para UM monitor. Devolve o status final. */
export async function runMonitor(
  monitorId: string,
  env: NodeJS.ProcessEnv = process.env,
  hooks: RunnerHooks = {},
  signal?: AbortSignal,
): Promise<"stopped" | "error"> {
  const pool = new pg.Pool({ connectionString: env.DATABASE_URL ?? "postgres://postgres:dev@localhost:5433/alx", max: 3 });
  try {
    const m = (
      await pool.query(
        "SELECT id, user_id, channel_id, channel_login, capture_mode FROM monitors WHERE id = $1",
        [monitorId],
      )
    ).rows[0];
    if (!m) throw new Error(`Monitor ${monitorId} não existe`);

    const encKey = need(env, "TOKEN_ENC_KEY");
    const clientId = need(env, "TWITCH_CLIENT_ID");
    const clientSecret = need(env, "TWITCH_CLIENT_SECRET");
    const conn = await loadConnection(pool, m.user_id, encKey);
    if (!conn) throw new Error("O usuário não conectou a conta da Twitch");

    const getToken = makeUserTokenProvider({
      pool, userId: m.user_id, encKey, clientId, clientSecret, oauthBase: env.TWITCH_OAUTH_BASE || undefined,
    });
    const helix = createHelix({ clientId, getToken, baseUrl: env.TWITCH_API_BASE || undefined });

    const beat = setInterval(() => {
      pool.query("UPDATE monitors SET last_heartbeat_at = now() WHERE id = $1", [monitorId]).catch(() => undefined);
    }, 10_000);
    beat.unref();

    try {
      const summary = await runWatch({
        pool,
        userId: m.user_id,
        twitchUserId: conn.twitchUserId,
        clientId,
        getToken,
        channelLogin: m.channel_login,
        monitorId,
        source: m.capture_mode,
        signal,
        log: (l) => console.log(`[monitor ${monitorId.slice(0, 8)}] ${l}`),
        onMoment: hooks.onMoment
          ? (momentId) => hooks.onMoment!(pool, { id: m.id, userId: m.user_id, channelId: m.channel_id, channelLogin: m.channel_login }, momentId)
          : undefined,
        deps: {
          helix,
          connectChat: (o) =>
            connectChat({
              ...o,
              wsUrl: env.TWITCH_WS_URL || undefined,
              helixBase: env.TWITCH_API_BASE || undefined,
            }),
          now: Date.now,
          sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
        },
      });
      return summary.status === "error" ? "error" : "stopped";
    } finally {
      clearInterval(beat);
    }
  } finally {
    await pool.end();
  }
}

// Ponto de entrada quando o supervisor faz fork deste arquivo.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const monitorId = process.argv[2];
  if (!monitorId) {
    console.error("uso: runner.ts <monitorId>");
    process.exit(2);
  }
  const ac = new AbortController();
  process.on("SIGTERM", () => ac.abort());
  runMonitor(monitorId, process.env, {}, ac.signal).then(
    (s) => process.exit(s === "stopped" ? 0 : 1),
    (err) => {
      console.error(`[monitor ${monitorId}]`, err instanceof Error ? err.message : err);
      process.exit(1);
    },
  );
}