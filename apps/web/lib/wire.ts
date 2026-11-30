import { checkPaused } from "@alx/credits";
import { createRenderQueue } from "@alx/exports";
import { createS3, s3ConfigFromEnv, type S3Like } from "@alx/storage";
import { appAccessToken, createHelix, getLiveUserIds, makeUserTokenProvider } from "@alx/twitch";
import { startMonitor } from "@alx/worker/monitor/start";
import { configFromEnv } from "./config";
import { getPool } from "./db";
import { cachedLive, type LiveStatus } from "./live-status";

/** Liga startMonitor ao banco e à Twitch usando o token do próprio usuário. */
export function startForUser() {
  const cfg = configFromEnv();
  const pool = getPool();
  return (userId: string, link: string, opts?: Parameters<typeof startMonitor>[3]) => {
    const getToken = makeUserTokenProvider({
      pool, userId, encKey: cfg.encKey, clientId: cfg.clientId, clientSecret: cfg.clientSecret, oauthBase: cfg.oauthBase,
    });
    const helix = createHelix({ clientId: cfg.clientId, getToken, baseUrl: cfg.apiBase });
    return startMonitor({ pool, helix, captureModeBEnabled: process.env.CAPTURE_MODE_B_ENABLED === "true" }, userId, link, opts);
  };
}
const gl = globalThis as unknown as { __alxLive?: LiveStatus };
/** Online/offline dos canais, com o token do próprio app (não depende da Twitch da pessoa). */
export function liveStatus(): LiveStatus {
  let token: { accessToken: string; expiresAt: number } | null = null;
  const fetchFn: typeof fetch = (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(3000) }); // a lista não espera a Twitch
  gl.__alxLive ??= cachedLive(async (ids) => {
    const { clientId, clientSecret, oauthBase, apiBase } = configFromEnv();
    if (!token || token.expiresAt - Date.now() < 60_000) token = await appAccessToken({ clientId, clientSecret, oauthBase }, fetchFn);
    const { accessToken } = token;
    return getLiveUserIds({ clientId, getToken: async () => accessToken, baseUrl: apiBase, fetchFn }, ids);
  });
  return gl.__alxLive;
}

const g = globalThis as unknown as { __alxS3?: S3Like };
export function getS3(): S3Like {
  g.__alxS3 ??= createS3(s3ConfigFromEnv());
  return g.__alxS3;
}

export function momentDeps() {
  const keep = Number(process.env.DISCARDED_TTL_H ?? 1);
  return {
    pool: getPool(), s3: getS3(), adjustMarginMs: Number(process.env.ADJUST_MARGIN_MS ?? 5000),
    discardKeepH: keep > 0 ? keep : 1, // 0 desliga a exclusão automática, mas o vídeo não pode ser apagado na hora
    pendingTtlH: Number(process.env.CUT_PENDING_TTL_H ?? 48),
  };
}
const gq = globalThis as unknown as { __alxQueue?: ReturnType<typeof createRenderQueue> };
export function exportDeps() {
  gq.__alxQueue ??= createRenderQueue(process.env.REDIS_URL ?? "redis://localhost:6380");
  return { pool: getPool(), s3: getS3(), enqueue: gq.__alxQueue.enqueue, checkPaused: (o: { userId: string }) => checkPaused(getPool(), o) };
}
