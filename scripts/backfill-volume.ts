// Mede o volume de cada segundo dos cortes que ainda não têm (cortes feitos antes do gráfico de volume existir).
// Uso: pnpm exec tsx --env-file=.env scripts/backfill-volume.ts   (precisa do Docker no ar e do ffmpeg)
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { createS3, s3ConfigFromEnv } from "../packages/storage/src/index";
import { loudnessPerSecond } from "../apps/worker/src/cutter/loudness";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? "postgres://postgres:dev@localhost:5433/alx" });
const s3 = createS3(s3ConfigFromEnv());
const dir = mkdtempSync(join(tmpdir(), "alx-vol-"));

const rows = (
  await pool.query(
    `SELECT m.id, a.storage_key
     FROM moments m JOIN projects p ON p.moment_id = m.id AND p.deleted_at IS NULL
     JOIN assets a ON a.project_id = p.id AND a.kind = 'video' AND a.deleted_at IS NULL
     WHERE m.deleted_at IS NULL AND NOT (m.signals ? 'volumeDb')`,
  )
).rows;
let feitos = 0;
let semAudio = 0;
for (const r of rows) {
  try {
    const f = join(dir, "v.mp4");
    writeFileSync(f, await s3.get(r.storage_key));
    const db = await loudnessPerSecond(f);
    if (!db.length) {
      semAudio++;
      continue;
    }
    await pool.query("UPDATE moments SET signals = signals || jsonb_build_object('volumeDb', $2::jsonb) WHERE id = $1", [r.id, JSON.stringify(db)]);
    feitos++;
  } catch (e) {
    console.warn(`pulei ${r.id}: ${(e as Error).message}`);
  }
}
rmSync(dir, { recursive: true, force: true });
console.log(JSON.stringify({ total: rows.length, medidos: feitos, semAudio }));
await pool.end();
