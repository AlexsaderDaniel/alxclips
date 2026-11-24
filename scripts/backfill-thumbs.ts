// Gera a miniatura dos vídeos que ainda não têm (cortes feitos antes da miniatura existir).
// Uso: pnpm exec tsx --env-file=.env scripts/backfill-thumbs.ts   (precisa do Docker no ar e do ffmpeg)
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { createS3, s3ConfigFromEnv, thumbKey } from "../packages/storage/src/index";
import { extractThumb } from "../apps/worker/src/cutter/thumb";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? "postgres://postgres:dev@localhost:5433/alx" });
const s3 = createS3(s3ConfigFromEnv());
const dir = mkdtempSync(join(tmpdir(), "alx-thumbs-"));

const rows = (
  await pool.query(
    `SELECT a.id, a.storage_key, a.duration_ms, p.doc FROM assets a JOIN projects p ON p.id = a.project_id
     WHERE a.kind = 'video' AND a.deleted_at IS NULL AND p.deleted_at IS NULL`,
  )
).rows;
let made = 0;
let skipped = 0;
for (const r of rows) {
  try {
    await s3.get(thumbKey(r.id));
    skipped++;
    continue; // já tem
  } catch {
    /* não tem: gera */
  }
  try {
    const clip = r.doc?.tracks?.[0]?.clips?.find((c: { type: string }) => c.type === "media");
    const mid = clip ? (clip.inMs + clip.outMs) / 2000 : (r.duration_ms ?? 2000) / 2000;
    const mp4 = join(dir, "v.mp4");
    const jpg = join(dir, "t.jpg");
    writeFileSync(mp4, await s3.get(r.storage_key));
    await extractThumb(mp4, mid, jpg);
    await s3.put(thumbKey(r.id), readFileSync(jpg));
    made++;
  } catch (e) {
    console.warn(`sem miniatura para ${r.id}: ${(e as Error).message}`);
  }
}
rmSync(dir, { recursive: true, force: true });
console.log(JSON.stringify({ total: rows.length, geradas: made, jaTinham: skipped }));
await pool.end();
