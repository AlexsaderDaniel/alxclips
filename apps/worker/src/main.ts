import pg from "pg";
import { startRenderWorker } from "@alx/exports";
import { startLimitsJob } from "./limits/job";
import { createS3, s3ConfigFromEnv } from "@alx/storage";
import { appAccessToken, getLiveUserIds, getUserProfiles } from "@alx/twitch";
import { fillAvatars } from "./monitor/avatars";
import { purgeDiscarded, sweepExpired } from "./sweeper/sweep";
import { spawnChild } from "./monitor/child";
import { Supervisor } from "./monitor/supervisor";
import { acquireSingleton } from "./singleton";

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Variável de ambiente ${name} não definida (veja .env.example)`);
  return v;
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? "postgres://postgres:dev@localhost:5433/alx", max: 5 });
// só um worker por vez: dois disputando os mesmos monitores derrubam os filhos (erro 3221225794 no Windows)
const releaseSingleton = await acquireSingleton(pool, "worker");
if (!releaseSingleton) {
  console.error("[worker] Já existe outro worker rodando. Feche o antigo antes de iniciar um novo (no Windows: Get-CimInstance Win32_Process | where CommandLine -match 'src/main.ts').");
  process.exit(1);
}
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
  maxConcurrent: Number(process.env.MAX_CONCURRENT_MONITORS ?? 5),
  bucketMs: process.env.MONITOR_BUCKET_MS ? Number(process.env.MONITOR_BUCKET_MS) : undefined,
  spawn: (id) => spawnChild(id),
  liveChannels: (ids) =>
    getLiveUserIds({ clientId, getToken: getAppToken, baseUrl: process.env.TWITCH_API_BASE || undefined }, ids),
  log: (l) => console.log(`[supervisor] ${l}`),
});

const s3 = createS3(s3ConfigFromEnv());
await s3.ensureBucket();
const sweeper = setInterval(() => {
  sweepExpired(pool, s3, Date.now(), (l) => console.log(`[sweeper] ${l}`))
    .then((r) => (r.segments || r.assets) && console.log(`[sweeper] apagados: ${r.segments} segmentos, ${r.assets} arquivos`))
    .catch((err) => console.error("[sweeper] erro:", err));
  // cortes descartados somem sozinhos depois de DISCARDED_TTL_DAYS dias (padrão 7; 0 desliga)
  purgeDiscarded(pool, Date.now(), Number(process.env.DISCARDED_TTL_DAYS ?? 7))
    .then((n) => n && console.log(`[sweeper] cortes descartados excluídos: ${n}`))
    .catch((err) => console.error("[sweeper] erro ao excluir descartados:", err));
}, 60_000);

// foto de perfil dos canais monitorados: busca as que faltam ao iniciar e a cada 10 min (um único pedido por rodada)
const fetchAvatars = () =>
  fillAvatars(pool, (ids) => getUserProfiles({ clientId, getToken: getAppToken, baseUrl: process.env.TWITCH_API_BASE || undefined }, ids), (l) => console.log(`[avatares] ${l}`))
    .then((n) => n && console.log(`[avatares] fotos de perfil preenchidas: ${n}`))
    .catch((err) => console.error("[avatares] erro:", err));
void fetchAvatars();
const avatarTimer = setInterval(() => void fetchAvatars(), 10 * 60_000);

const renderWorker = startRenderWorker({ pool, s3, now: Date.now }, process.env.REDIS_URL ?? "redis://localhost:6380", { log: (l) => console.log(`[render] ${l}`) });

const stopLimits = startLimitsJob(pool, (l) => console.log(`[limites] ${l}`));

console.log("[worker] supervisor, fila de render e limites de custo iniciados");
const timer = setInterval(() => {
  supervisor.tick().catch((err) => console.error("[supervisor] erro no tick:", err));
}, 5000);

function stop() {
  clearInterval(timer);
  clearInterval(sweeper);
  clearInterval(avatarTimer);
  stopLimits();
  void renderWorker.close();
  supervisor.shutdown();
  pool.end().finally(() => process.exit(0));
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);