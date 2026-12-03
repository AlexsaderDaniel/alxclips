import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Pool, PoolClient } from "pg";
import { priceOf, recordCost } from "@alx/costs";
import { refund } from "@alx/credits";
import type { ExportQuality, Project } from "@alx/project";
import { renderProject } from "@alx/render";
import type { S3Like } from "@alx/storage";

export type WorkerDeps = {
  pool: Pool;
  s3: S3Like;
  now: () => number;
  /** Troca em testes; o padrão é o render real com ffmpeg. */
  render?: (
    doc: Project,
    resolve: (assetId: string) => string,
    outPath: string,
    o?: { signal?: AbortSignal; onProgress?: (pct: number) => void; quality?: ExportQuality },
  ) => Promise<{ durationMs: number }>;
};

/** Marca o export como falho, encerra o job e devolve os créditos (uma vez só). */
export async function finalizeExportFailure(pool: Pool | PoolClient, exportId: string, message: string): Promise<void> {
  await pool.query("UPDATE exports SET state = 'failed' WHERE id = $1 AND state <> 'done'", [exportId]);
  await pool.query(
    `UPDATE jobs SET state = 'failed', error = $2, finished_at = COALESCE(finished_at, now())
     WHERE id = (SELECT job_id FROM exports WHERE id = $1) AND state <> 'succeeded'`,
    [exportId, message.slice(0, 500)],
  );
  await refund(pool, `export:${exportId}`);
}

/** Roda uma tentativa do export. Lança em caso de falha (a fila repete); na última tentativa devolve os créditos. */
export async function runExportJob(d: WorkerDeps, exportId: string, o: { signal?: AbortSignal } = {}): Promise<void> {
  const { pool } = d;
  const row = (
    await pool.query(
      `SELECT e.state, e.user_id, e.job_id, j.payload, j.attempts, j.max_attempts
       FROM exports e JOIN jobs j ON j.id = e.job_id WHERE e.id = $1`,
      [exportId],
    )
  ).rows[0];
  if (!row) throw new Error(`Export ${exportId} não existe`);
  if (row.state === "done" || row.state === "failed") return; // reentrega da fila

  const attempt: number = row.attempts + 1;
  await pool.query("UPDATE jobs SET attempts = $2, state = 'running', started_at = COALESCE(started_at, now()), error = NULL WHERE id = $1", [row.job_id, attempt]);
  await pool.query("UPDATE exports SET state = 'rendering' WHERE id = $1", [exportId]);

  const doc = row.payload.doc as Project; // a revisão exata pedida, não o estado atual do projeto
  const work = await mkdtemp(join(tmpdir(), "alx-export-"));
  const t0 = d.now();
  try {
    const files = new Map<string, string>();
    for (const a of doc.assets) {
      const file = join(work, `${a.id}.mp4`);
      await writeFile(file, await d.s3.get(a.storageKey));
      files.set(a.id, file);
    }
    const out = join(work, "saida.mp4");
    let lastProgress = 0;
    const render = d.render ?? renderProject;
    await render(doc, (id) => files.get(id) as string, out, {
      signal: o.signal,
      quality: row.payload.quality as ExportQuality | undefined,
      onProgress: (pct) => {
        const t = d.now();
        if (t - lastProgress < 2000 && pct < 100) return;
        lastProgress = t;
        void pool.query("UPDATE jobs SET result = jsonb_build_object('progress', $2::int) WHERE id = $1", [row.job_id, pct]).catch(() => undefined);
      },
    });
    const key = `exports/${exportId}.mp4`;
    const body = await readFile(out);
    await d.s3.put(key, body);
    await pool.query("UPDATE exports SET state = 'done', storage_key = $2, size_bytes = $3, expires_at = now() + interval '7 days' WHERE id = $1", [exportId, key, (await stat(out)).size]);
    await pool.query("UPDATE jobs SET state = 'succeeded', finished_at = now(), result = jsonb_build_object('progress', 100) WHERE id = $1", [row.job_id]);
    await cost(d, row, attempt, t0);
  } catch (err) {
    await cost(d, row, attempt, t0).catch(() => undefined);
    const message = (err as Error).message;
    if (attempt >= row.max_attempts) await finalizeExportFailure(pool, exportId, message);
    else await pool.query("UPDATE jobs SET state = 'queued', error = $2 WHERE id = $1", [row.job_id, message.slice(0, 500)]);
    throw err;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

/** Um custo por tentativa (a CPU gasta conta mesmo quando o render falha). */
async function cost(d: WorkerDeps, row: { user_id: string; job_id: string }, attempt: number, t0: number): Promise<void> {
  const price = priceOf("vps", "render_second");
  await recordCost(d.pool, {
    provider: "vps", service: "render_second", unit: price.unit, units: Math.max(0, (d.now() - t0) / 1000), unitCostUsd: price.unitCostUsd,
    userId: row.user_id, jobId: row.job_id, idempotencyKey: `job:${row.job_id}:attempt:${attempt}`,
  });
}
