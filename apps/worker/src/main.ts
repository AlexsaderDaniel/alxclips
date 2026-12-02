import { join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { startRenderWorker } from "@alx/exports";
import { transcribePending } from "./transcribe/sweep";
import { whisperCli } from "./transcribe/whisper";
import { startLimitsJob } from "./limits/job";
import { billingFromEnv } from "@alx/billing";
import { startBillingJob } from "./billing/job";
import { createS3, s3ConfigFromEnv } from "@alx/storage";
import { appAccessToken, getLiveUserIds, getUserProfiles } from "@alx/twitch";
import { fillAvatars } from "./monitor/avatars";
import { cutMoment } from "./cutter/cut";
import { retryLostCuts } from "./cutter/retry";
import { purgeEndedPlans } from "./sweeper/ended-plans";
import { purgeDiscarded, purgeExpiredCuts, sweepExpired } from "./sweeper/sweep";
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
    .then((r) => (r.segments || r.assets || r.exports) && console.log(`[sweeper] apagados: ${r.segments} segmentos, ${r.assets} arquivos, ${r.exports} exportados`))
    .catch((err) => console.error("[sweeper] erro:", err));
  // cortes pendentes (48 h) e aprovados (7 dias) vencidos saem da lista
  purgeExpiredCuts(pool, Date.now())
    .then((n) => n && console.log(`[sweeper] cortes vencidos excluídos: ${n}`))
    .catch((err) => console.error("[sweeper] erro ao excluir vencidos:", err));
  // plano pago terminado há 3 dias: os arquivos da conta são apagados
  purgeEndedPlans(pool, Date.now())
    .then((n) => n && console.log(`[sweeper] contas com plano terminado limpas: ${n}`))
    .catch((err) => console.error("[sweeper] erro ao limpar planos terminados:", err));
  // cortes descartados somem sozinhos depois de DISCARDED_TTL_H horas (padrão 1; 0 desliga)
  purgeDiscarded(pool, Date.now(), Number(process.env.DISCARDED_TTL_H ?? 1))
    .then((n) => n && console.log(`[sweeper] cortes descartados excluídos: ${n}`))
    .catch((err) => console.error("[sweeper] erro ao excluir descartados:", err));
}, 60_000);

// corte que ficou sem vídeo (monitor reiniciado, worker publicado no meio) é refeito enquanto o buffer ainda guarda o trecho
let retrying = false;
const retryTimer = setInterval(() => {
  if (retrying) return;
  retrying = true;
  const cutDeps = { pool, s3, now: Date.now, adjustMarginMs: Number(process.env.ADJUST_MARGIN_MS ?? 5000), pendingTtlH: Number(process.env.CUT_PENDING_TTL_H ?? 48) };
  retryLostCuts(pool, (id) => cutMoment(cutDeps, id), Date.now(), (l) => console.log(`[cortes] ${l}`))
    .catch((err) => console.error("[cortes] erro:", err))
    .finally(() => (retrying = false));
}, 60_000);

// foto de perfil dos canais monitorados: busca as que faltam ao iniciar e a cada 10 min (um único pedido por rodada)
const fetchAvatars = () =>
  fillAvatars(pool, (ids) => getUserProfiles({ clientId, getToken: getAppToken, baseUrl: process.env.TWITCH_API_BASE || undefined }, ids), (l) => console.log(`[avatares] ${l}`))
    .then((n) => n && console.log(`[avatares] fotos de perfil preenchidas: ${n}`))
    .catch((err) => console.error("[avatares] erro:", err));
void fetchAvatars();
const avatarTimer = setInterval(() => void fetchAvatars(), 10 * 60_000);

// Experimento Whisper (WHISPER_ENABLED=true): transcreve os cortes prontos, um lote por vez, só como sinal para a detecção.
// Para desfazer o experimento: desligue a variável e apague tools/whisper, src/transcribe e scripts/whisper-export.ts.
let whisperTimer: ReturnType<typeof setInterval> | undefined;
if (process.env.WHISPER_ENABLED === "true") {
  const dir = fileURLToPath(new URL("../../../tools/whisper/", import.meta.url));
  const model = process.env.WHISPER_MODEL ?? "small";
  const transcribe = whisperCli({
    python: process.env.WHISPER_PYTHON ?? join(dir, "venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python"),
    script: join(dir, "transcribe.py"),
    model,
    device: process.env.WHISPER_DEVICE ?? "cpu",
  });
  let busy = false;
  const rodada = () => {
    if (busy) return; // um lote por vez: nunca dois Whisper juntos
    busy = true;
    transcribePending({ pool, s3, transcribe, model, now: Date.now, limit: Number(process.env.WHISPER_BATCH ?? 3), log: (l) => console.log(`[whisper] ${l}`) })
      .then((n) => n && console.log(`[whisper] cortes transcritos: ${n}`))
      .catch((err) => console.error("[whisper] erro:", err))
      .finally(() => (busy = false));
  };
  whisperTimer = setInterval(rodada, 30_000);
  console.log(`[whisper] ligado (modelo ${model}, ${process.env.WHISPER_DEVICE ?? "cpu"})`);
}

const renderWorker = startRenderWorker({ pool, s3, now: Date.now }, process.env.REDIS_URL ?? "redis://localhost:6380", { log: (l) => console.log(`[render] ${l}`) });

const stopLimits = startLimitsJob(pool, (l) => console.log(`[limites] ${l}`));

const billing = billingFromEnv(pool, process.env, (l) => console.log(`[assinaturas] ${l}`));
if (!billing) console.log("[assinaturas] pagamento desligado (sem as chaves do Mercado Pago)");
const stopBilling = startBillingJob(billing);

console.log("[worker] supervisor, fila de render e limites de custo iniciados");
const timer = setInterval(() => {
  supervisor.tick().catch((err) => console.error("[supervisor] erro no tick:", err));
}, 5000);

function stop() {
  clearInterval(timer);
  clearInterval(sweeper);
  clearInterval(retryTimer);
  clearInterval(avatarTimer);
  if (whisperTimer) clearInterval(whisperTimer);
  stopLimits();
  stopBilling();
  void renderWorker.close();
  supervisor.shutdown();
  // a trava de "um worker só" segura uma conexão: sem soltar, pool.end() esperaria para sempre
  releaseSingleton!()
    .catch(() => undefined)
    .then(() => pool.end())
    .finally(() => process.exit(0));
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);