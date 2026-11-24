import { checkPaused } from "@alx/credits";
import { createRenderQueue } from "@alx/exports";
import { createS3, s3ConfigFromEnv, type S3Like } from "@alx/storage";
import { createHelix, makeUserTokenProvider } from "@alx/twitch";
import { startMonitor } from "@alx/worker/monitor/start";
import { configFromEnv } from "./config";
import { getPool } from "./db";

/** Liga startMonitor ao banco e à Twitch usando o token do próprio usuário. */
export function startForUser() {
  const cfg = configFromEnv();
  const pool = getPool();
  return (userId: string, link: string, opts?: { detection?: "chat" | "audio" | "both"; mode?: "buffer" | "official_clip"; sensitivity?: number | null }) => {
    const getToken = makeUserTokenProvider({
      pool, userId, encKey: cfg.encKey, clientId: cfg.clientId, clientSecret: cfg.clientSecret, oauthBase: cfg.oauthBase,
    });
    const helix = createHelix({ clientId: cfg.clientId, getToken, baseUrl: cfg.apiBase });
    return startMonitor({ pool, helix, captureModeBEnabled: process.env.CAPTURE_MODE_B_ENABLED === "true" }, userId, link, opts);
  };
}
const g = globalThis as unknown as { __alxS3?: S3Like };
export function getS3(): S3Like {
  g.__alxS3 ??= createS3(s3ConfigFromEnv());
  return g.__alxS3;
}

export function momentDeps() {
  const keep = Number(process.env.DISCARDED_TTL_DAYS ?? 7);
  return {
    pool: getPool(), s3: getS3(), adjustMarginMs: Number(process.env.ADJUST_MARGIN_MS ?? 5000),
    discardKeepDays: keep > 0 ? keep : 7, // 0 desliga a exclusão automática, mas o vídeo não pode ser apagado na hora
    pendingTtlH: Number(process.env.CUT_PENDING_TTL_H ?? 48),
  };
}
const gq = globalThis as unknown as { __alxQueue?: ReturnType<typeof createRenderQueue> };
export function exportDeps() {
  gq.__alxQueue ??= createRenderQueue(process.env.REDIS_URL ?? "redis://localhost:6380");
  return { pool: getPool(), s3: getS3(), enqueue: gq.__alxQueue.enqueue, checkPaused: (o: { userId: string }) => checkPaused(getPool(), o) };
}
