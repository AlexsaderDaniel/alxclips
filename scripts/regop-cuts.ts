// Refaz o vídeo dos cortes antigos com um quadro-chave por segundo (os novos já saem assim). Sem isso a prévia do editor trava ao pular e arrastar.
// Mantém o áudio, a duração e o nome do arquivo. Pula quem já está bom.
// Uso: pnpm exec tsx --env-file=.env scripts/regop-cuts.ts   (precisa do Docker no ar e do ffmpeg)
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { createS3, s3ConfigFromEnv } from "../packages/storage/src/index";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? "postgres://postgres:dev@localhost:5433/alx" });
const s3 = createS3(s3ConfigFromEnv());
const dir = mkdtempSync(join(tmpdir(), "alx-gop-"));
const src = join(dir, "in.mp4");
const out = join(dir, "out.mp4");

const maxKeyGap = (file: string): number => {
  const t = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-skip_frame", "nokey", "-show_entries", "frame=pts_time", "-of", "csv=p=0", file])
    .toString().trim().split(/\r?\n/).map(Number);
  return t.length < 2 ? Infinity : Math.max(...t.slice(1).map((k, i) => k - t[i]!));
};

const rows = (
  await pool.query(
    "SELECT id, storage_key FROM assets WHERE kind = 'video' AND origin = 'live_buffer' AND deleted_at IS NULL ORDER BY created_at DESC",
  )
).rows;
let refeitos = 0;
let jaBons = 0;
for (const r of rows) {
  try {
    writeFileSync(src, await s3.get(r.storage_key));
    if (maxKeyGap(src) <= 1.5) {
      jaBons++;
      continue;
    }
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", src, "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-force_key_frames", "expr:gte(t,n_forced*1)", "-c:a", "copy", "-movflags", "+faststart", out]);
    await s3.put(r.storage_key, readFileSync(out));
    await pool.query("UPDATE assets SET size_bytes = $2 WHERE id = $1", [r.id, statSync(out).size]);
    refeitos++;
  } catch (e) {
    console.warn(`pulei ${r.id}: ${(e as Error).message.split("\n")[0]}`);
  }
}
rmSync(dir, { recursive: true, force: true });
console.log(JSON.stringify({ total: rows.length, refeitos, jaBons }));
await pool.end();
