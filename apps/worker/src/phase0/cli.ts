import { exec } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { Pool } from "pg";
import { createPool } from "@alx/db";
import { buildAuthUrl, connectChat, createHelix, exchangeCode, refreshToken } from "@alx/twitch";
import { loadConnection, saveConnection, updateTokens } from "./connection";
import { parseCallback } from "./login";
import { buildReport } from "./report";
import { approvalRate, importVerdicts } from "./verdicts";
import { runWatch } from "./watch";

const USO = `ALXclips — Fase 0 (detecção por chat)

  pnpm phase0 login                    conecta sua conta da Twitch (escopo user:read:chat)
  pnpm phase0 watch <canal>            observa o chat de uma live ao vivo (Ctrl+C encerra)
  pnpm phase0 monitors                 lista as observações feitas
  pnpm phase0 report <monitorId>       gera o CSV de revisão com links do VOD
  pnpm phase0 verdicts <arquivo.csv>   importa os vereditos (s/n) preenchidos
  pnpm phase0 stats <monitorId...>     calcula a taxa de aprovação
`;

const need = (key: string): string => {
  const v = process.env[key];
  if (!v) throw new Error(`Variável ${key} não definida (copie .env.example para .env e preencha)`);
  return v;
};

async function operatorUserId(pool: Pool): Promise<string> {
  const r = await pool.query("SELECT user_id FROM twitch_connections ORDER BY updated_at DESC LIMIT 1");
  if (!r.rows[0]) throw new Error("Nenhuma conta conectada. Rode primeiro: pnpm phase0 login");
  return r.rows[0].user_id as string;
}

/** Devolve o token de acesso, renovando-o quando faltam menos de 5 minutos para expirar. */
function tokenGetter(pool: Pool, userId: string): () => Promise<string> {
  const key = need("TOKEN_ENC_KEY");
  return async () => {
    const conn = await loadConnection(pool, userId, key);
    if (!conn) throw new Error("Conexão com a Twitch não encontrada. Rode: pnpm phase0 login");
    if (conn.tokens.expiresAt - Date.now() > 5 * 60_000) return conn.tokens.accessToken;
    const fresh = await refreshToken({
      clientId: need("TWITCH_CLIENT_ID"),
      clientSecret: need("TWITCH_CLIENT_SECRET"),
      refreshToken: conn.tokens.refreshToken,
    });
    await updateTokens(pool, userId, fresh, key);
    return fresh.accessToken;
  };
}

async function login(pool: Pool): Promise<void> {
  const redirectUri = process.env.TWITCH_REDIRECT_URI ?? "http://localhost:3939/callback";
  const { port, pathname } = new URL(redirectUri);
  const state = randomBytes(16).toString("hex");
  const url = buildAuthUrl({ clientId: need("TWITCH_CLIENT_ID"), redirectUri, scopes: ["user:read:chat"], state, forceVerify: true });

  const code = await new Promise<string>((resolve, reject) => {
    const server = createServer((req, res) => {
      if (!req.url?.startsWith(pathname)) {
        res.writeHead(404).end();
        return;
      }
      const r = parseCallback(req.url, state);
      res.writeHead("code" in r ? 200 : 400, { "Content-Type": "text/html; charset=utf-8" });
      res.end("code" in r ? "<h1>Pronto!</h1><p>Pode fechar esta aba e voltar ao terminal.</p>" : `<h1>Não deu certo</h1><p>${r.error}</p>`);
      server.close();
      if ("code" in r) resolve(r.code);
      else reject(new Error(r.error));
    });
    server.listen(Number(port || 80), () => {
      console.log(`Abra este endereço para autorizar:\n\n${url}\n`);
      if (process.platform === "win32") exec(`start "" "${url}"`);
    });
    setTimeout(() => reject(new Error("Tempo esgotado esperando a autorização (5 min)")), 5 * 60_000).unref();
  });

  const tokens = await exchangeCode({
    clientId: need("TWITCH_CLIENT_ID"),
    clientSecret: need("TWITCH_CLIENT_SECRET"),
    redirectUri,
    code,
  });
  const self = await createHelix({ clientId: need("TWITCH_CLIENT_ID"), getToken: async () => tokens.accessToken }).getSelf();
  await saveConnection(pool, { twitchUserId: self.id, login: self.login, tokens, encKey: need("TOKEN_ENC_KEY") });
  console.log(`Conectado como ${self.login}. Escopos: ${tokens.scopes.join(", ")}`);
}

async function watch(pool: Pool, channel: string | undefined): Promise<void> {
  if (!channel) throw new Error("Informe o canal: pnpm phase0 watch <canal>");
  const userId = await operatorUserId(pool);
  const getToken = tokenGetter(pool, userId);
  const clientId = need("TWITCH_CLIENT_ID");
  const conn = await loadConnection(pool, userId, need("TOKEN_ENC_KEY"));
  const ctl = new AbortController();
  process.on("SIGINT", () => {
    console.log("\nEncerrando e gravando o que foi observado...");
    ctl.abort();
  });
  const r = await runWatch({
    pool,
    userId,
    twitchUserId: (conn as NonNullable<typeof conn>).twitchUserId,
    clientId,
    getToken,
    channelLogin: channel.replace(/^@/, "").toLowerCase(),
    deps: {
      helix: createHelix({ clientId, getToken }),
      connectChat: (o) => connectChat({ ...o, onStatus: (s, info) => { console.log(`chat: ${s}${info ? ` (${info})` : ""}`); o.onStatus(s, info); } }),
      now: Date.now,
      sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    },
    log: (line) => console.log(line),
    signal: ctl.signal,
  });
  if (r.status === "offline") {
    console.log(`O canal ${channel} não está ao vivo agora.`);
    process.exitCode = 2;
    return;
  }
  console.log(`Monitor ${r.monitorId}: ${r.windows} janelas, ${r.moments} momentos (${r.status}${r.status === "error" ? `: ${r.error}` : ""}).`);
  if (r.status === "error") process.exitCode = 1;
}

async function monitors(pool: Pool): Promise<void> {
  const { rows } = await pool.query(
    `SELECT m.id, m.channel_login, m.status, m.started_at,
            (SELECT count(*) FROM moments x WHERE x.monitor_id = m.id)::int AS moments,
            (SELECT count(*) FROM moments x WHERE x.monitor_id = m.id AND x.state <> 'pending')::int AS decided
     FROM monitors m ORDER BY m.started_at DESC LIMIT 20`,
  );
  if (!rows.length) console.log("Nenhuma observação ainda.");
  for (const r of rows) console.log(`${r.id}  ${r.channel_login}  ${r.status}  ${new Date(r.started_at).toLocaleString("pt-BR")}  momentos: ${r.moments} (decididos: ${r.decided})`);
}

async function report(pool: Pool, monitorId: string | undefined): Promise<void> {
  if (!monitorId) throw new Error("Informe o monitor: pnpm phase0 report <monitorId>");
  const userId = await operatorUserId(pool);
  const getToken = tokenGetter(pool, userId);
  const { csvPath, rows } = await buildReport(pool, createHelix({ clientId: need("TWITCH_CLIENT_ID"), getToken }), monitorId);
  console.log(`${rows.length} momentos em ${csvPath}`);
  const semVod = rows.filter((r) => r.note).length;
  if (semVod) console.log(`Atenção: ${semVod} sem link de VOD (VOD desativado ou ainda não disponível).`);
  console.log("Abra o CSV, assista pelo link e preencha a coluna 'veredito' com s (aprovo) ou n (descarto).");
}

async function verdicts(pool: Pool, file: string | undefined): Promise<void> {
  if (!file) throw new Error("Informe o arquivo: pnpm phase0 verdicts <arquivo.csv>");
  const { imported } = await importVerdicts(pool, await operatorUserId(pool), file);
  console.log(`${imported} vereditos importados.`);
}

async function stats(pool: Pool, ids: string[]): Promise<void> {
  if (!ids.length) throw new Error("Informe ao menos um monitor: pnpm phase0 stats <monitorId...>");
  const { approved, discarded, rate } = await approvalRate(pool, ids);
  const decided = approved + discarded;
  console.log(`Aprovados: ${approved}  Descartados: ${discarded}  Decididos: ${decided}`);
  console.log(rate === null ? "Taxa de aprovação: sem decisões ainda" : `Taxa de aprovação: ${(rate * 100).toFixed(1)}%`);
  if (rate !== null) {
    if (decided < 20) console.log("Poucos momentos decididos (mínimo 20 para a decisão da Fase 0).");
    else console.log(rate >= 0.5 ? "Meta da Fase 0 atingida (>= 50%)." : "Abaixo de 50%: ajuste a pontuação e observe de novo.");
  }
}

const [cmd, ...args] = process.argv.slice(2);
if (!cmd || cmd === "--help" || cmd === "-h") {
  console.log(USO);
} else {
  const pool = createPool();
  try {
    if (cmd === "login") await login(pool);
    else if (cmd === "watch") await watch(pool, args[0]);
    else if (cmd === "monitors") await monitors(pool);
    else if (cmd === "report") await report(pool, args[0]);
    else if (cmd === "verdicts") await verdicts(pool, args[0]);
    else if (cmd === "stats") await stats(pool, args);
    else {
      console.log(`Comando desconhecido: ${cmd}\n\n${USO}`);
      process.exitCode = 1;
    }
  } catch (err) {
    console.error(`Erro: ${(err as Error).message}`);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
