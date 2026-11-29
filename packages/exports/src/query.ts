import type { Pool } from "pg";
import type { S3Like } from "@alx/storage";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Estado do export só para o dono; `null` se não existe ou é de outro usuário. */
export async function exportStatus(pool: Pool, userId: string, exportId: string): Promise<{ state: string; progress?: number } | null> {
  if (!UUID.test(exportId)) return null;
  const r = (
    await pool.query(
      `SELECT e.state, (j.result->>'progress')::int AS progress FROM exports e LEFT JOIN jobs j ON j.id = e.job_id
       WHERE e.id = $1 AND e.user_id = $2`,
      [exportId, userId],
    )
  ).rows[0];
  if (!r) return null;
  return { state: r.state, ...(r.progress !== null ? { progress: r.progress } : {}) };
}

/** Link assinado de 10 min para baixar o MP4 pronto; só para o dono. */
export async function exportDownload(
  pool: Pool,
  s3: S3Like,
  userId: string,
  exportId: string,
): Promise<{ url: string } | { error: "not_found" | "not_ready" | "expired" }> {
  if (!UUID.test(exportId)) return { error: "not_found" };
  const r = (await pool.query("SELECT state, storage_key, (deleted_at IS NOT NULL OR expires_at <= now()) AS expired FROM exports WHERE id = $1 AND user_id = $2", [exportId, userId])).rows[0];
  if (!r) return { error: "not_found" };
  if (r.expired) return { error: "expired" };
  if (r.state !== "done" || !r.storage_key) return { error: "not_ready" };
  return { url: await s3.signedGetUrl(r.storage_key, 600) };
}
