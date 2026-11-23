import pg from "pg";
import { appAccessToken, getLiveUserIds } from "@alx/twitch";
import { spawnChild } from "./monitor/child";
import { Supervisor } from "./monitor/supervisor";

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Variável de ambiente ${name} não definida (veja .env.example)`);
  return v;
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? "postgres://postgres:dev@localhost:5433/alx", max: 5 });
const clientId = need("TWITCH_CLIENT_ID");
const clientSecret = need("TWITCH_CLIENT_SECRET");

let appToken: { accessToken: string; expiresAt: number } | null = null;
async function getAppToken(): Promise<string> {
  if (!appToken || appToken.expiresAt - Date.now() < 60_000) {
    appToken = await appAccessToken({ clientId, clientSecret, oauthBase: process.env.TWITCH_OAUTH_BASE || undefined });
  }
  return appToken.accessToken;
}

const supervisor = new Supervisor({
  pool,
  now: Date.now,
  maxConcurrent: Number(process.env.MAX_CONCURRENT_MONITORS ?? 4),
  spawn: (id) => spawnChild(id),
  liveChannels: (ids) =>
    getLiveUserIds({ clientId, getToken: getAppToken, baseUrl: process.env.TWITCH_API_BASE || undefined }, ids),
  log: (l) => console.log(`[supervisor] ${l}`),
});

console.log("[worker] supervisor iniciado");
const timer = setInterval(() => {
  supervisor.tick().catch((err) => console.error("[supervisor] erro no tick:", err));
}, 5000);

function stop() {
  clearInterval(timer);
  supervisor.shutdown();
  pool.end().finally(() => process.exit(0));
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);