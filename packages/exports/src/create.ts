import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { creditsFor, debit, InsufficientCreditsError, planState, storageLeft } from "@alx/credits";
import { validateProject, type Aspect, type ExportQuality } from "@alx/project";
import { projectDurationMs } from "@alx/render";
import type { S3Like } from "@alx/storage";
import { finalizeExportFailure } from "./run";

export type ExportDeps = {
  pool: Pool;
  s3: S3Like;
  /** Põe o export na fila de render (BullMQ no servidor, função falsa nos testes). */
  enqueue: (exportId: string) => Promise<void>;
  /** Limites de custo (Tarefa 20). Sem ela, nada é pausado. */
  checkPaused?: (o: { userId: string }) => Promise<{ paused: boolean; reason?: string }>;
  maxAttempts?: number;
};

export type CreateExportResult =
  | { ok: true; exportId: string; estimateCredits: number; state: string; duplicate: boolean }
  | {
      ok: false;
      error: "not_found" | "invalid" | "aspect_mismatch" | "empty" | "insufficient_credits" | "suspended" | "paused" | "queue_unavailable" | "plan_ended" | "trial_not_started" | "plan_format" | "storage_full";
      detail?: string;
    };

/**
 * Cria o pedido de exportação: confere o projeto, cobra os créditos (uma vez só) e enfileira o render.
 * Pedidos repetidos da mesma revisão e formato devolvem o mesmo export, sem nova cobrança.
 */
export async function createExport(d: ExportDeps, userId: string, projectId: string, aspect: Aspect, quality: ExportQuality = "equilibrada"): Promise<CreateExportResult> {
  const lock = await d.pool.connect();
  try {
    // serializa pedidos do mesmo projeto e formato: o segundo clique espera o primeiro terminar
    await lock.query("SELECT pg_advisory_lock(hashtext($1))", [`export:${projectId}:${aspect}`]);
    try {
      return await create(d, userId, projectId, aspect, quality);
    } finally {
      await lock.query("SELECT pg_advisory_unlock(hashtext($1))", [`export:${projectId}:${aspect}`]);
    }
  } finally {
    lock.release();
  }
}

async function create(d: ExportDeps, userId: string, projectId: string, aspect: Aspect, quality: ExportQuality): Promise<CreateExportResult> {
  const { pool } = d;
  const row = (
    await pool.query(
      `SELECT p.doc, p.revision, u.status FROM projects p JOIN users u ON u.id = p.user_id
       WHERE p.id = $1 AND p.user_id = $2 AND p.deleted_at IS NULL`,
      [projectId, userId],
    )
  ).rows[0];
  if (!row) return { ok: false, error: "not_found" };
  if (row.status === "suspended") return { ok: false, error: "suspended" };
  const paused = await d.checkPaused?.({ userId });
  if (paused?.paused) return { ok: false, error: "paused", detail: paused.reason };

  const v = validateProject(row.doc);
  if (!v.ok) return { ok: false, error: "invalid", detail: v.errors[0]?.message };
  const doc = v.project;
  if (doc.format.aspect !== aspect) return { ok: false, error: "aspect_mismatch", detail: doc.format.aspect };

  // todo arquivo do projeto precisa ser do próprio usuário (o documento é editável pelo navegador)
  const keys = [...new Set(doc.assets.map((a) => a.storageKey))];
  const owned = (await pool.query("SELECT count(DISTINCT storage_key)::int n FROM assets WHERE user_id = $1 AND deleted_at IS NULL AND storage_key = ANY($2::text[])", [userId, keys])).rows[0].n;
  if (owned !== keys.length) return { ok: false, error: "invalid", detail: "arquivo que não pertence ao projeto" };

  const durationMs = projectDurationMs(doc);
  if (durationMs <= 0) return { ok: false, error: "empty" };
  const plan = (await planState(pool, userId))!;
  const legacy = plan.kind === "legacy";
  const estimateCredits = creditsFor("render", { seconds: durationMs / 1000, fps: legacy ? undefined : doc.format.fps });

  const existing = (
    await pool.query(
      `SELECT e.id, e.state FROM exports e JOIN jobs j ON j.id = e.job_id
       WHERE e.project_id = $1 AND e.project_revision = $2 AND e.aspect = $3 AND COALESCE(j.payload->>'quality', 'equilibrada') = $4 AND e.state IN ('queued','rendering','done') AND e.deleted_at IS NULL AND (e.expires_at IS NULL OR e.expires_at > now())
       ORDER BY e.created_at DESC LIMIT 1`,
      [projectId, row.revision, aspect, quality],
    )
  ).rows[0];
  if (existing) return { ok: true, exportId: existing.id, estimateCredits, state: existing.state, duplicate: true };

  if (!legacy) {
    if (plan.ended) return { ok: false, error: plan.notStarted ? "trial_not_started" : "plan_ended" };
    const shortSide = Math.min(doc.format.width, doc.format.height);
    if (shortSide > 1080 || (plan.maxFps !== null && doc.format.fps > plan.maxFps)) return { ok: false, error: "plan_format" };
    if (storageLeft(plan) <= 0) return { ok: false, error: "storage_full" };
  }

  const exportId = randomUUID();
  const jobId = randomUUID();
  const snapshot = { exportId, quality, doc: { ...doc, revision: row.revision } };
  await pool.query(
    `INSERT INTO jobs (id, user_id, type, idempotency_key, payload, max_attempts) VALUES ($1,$2,'render',$3,$4,$5)`,
    [jobId, userId, `export:${exportId}`, JSON.stringify(snapshot), d.maxAttempts ?? 3],
  );
  await pool.query(
    `INSERT INTO exports (id, project_id, project_revision, user_id, aspect, job_id) VALUES ($1,$2,$3,$4,$5,$6)`,
    [exportId, projectId, row.revision, userId, aspect, jobId],
  );
  try {
    await debit(pool, userId, estimateCredits, "render", { type: "export", id: exportId }, `export:${exportId}`);
  } catch (err) {
    await pool.query("DELETE FROM exports WHERE id = $1", [exportId]);
    await pool.query("DELETE FROM jobs WHERE id = $1", [jobId]);
    if (err instanceof InsufficientCreditsError) return { ok: false, error: "insufficient_credits", detail: String(err.balance) };
    throw err;
  }
  try {
    await d.enqueue(exportId);
  } catch (err) {
    await finalizeExportFailure(pool, exportId, `fila indisponível: ${(err as Error).message}`);
    return { ok: false, error: "queue_unavailable" };
  }
  return { ok: true, exportId, estimateCredits, state: "queued", duplicate: false };
}
