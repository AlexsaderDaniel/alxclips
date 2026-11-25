// Experimento Whisper: baixa os cortes já feitos (com o que o clipador decidiu) para tools/whisper/samples.
// Uso: pnpm exec tsx --env-file=.env scripts/whisper-export.ts [login_do_usuario]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
import { createS3, s3ConfigFromEnv } from "../packages/storage/src/index";

const login = process.argv[2] ?? "muniel09";
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? "postgres://postgres:dev@localhost:5433/alx" });
const s3 = createS3(s3ConfigFromEnv());
const dir = join("tools", "whisper", "samples");
mkdirSync(dir, { recursive: true });

const rows = (
  await pool.query(
    `SELECT m.id, mo.channel_login AS channel, m.state, m.reason, m.score::float AS score, m.signals, a.storage_key
     FROM moments m JOIN monitors mo ON mo.id = m.monitor_id JOIN users u ON u.id = mo.user_id
     JOIN projects p ON p.moment_id = m.id JOIN assets a ON a.project_id = p.id AND a.kind = 'video' AND a.deleted_at IS NULL
     WHERE u.twitch_login = $1 ORDER BY m.created_at DESC`,
    [login],
  )
).rows;

const manifest: unknown[] = [];
for (const r of rows) {
  const file = join(dir, `${r.id}.mp4`);
  try {
    writeFileSync(file, await s3.get(r.storage_key));
    manifest.push({ id: r.id, file, channel: r.channel, state: r.state, reason: r.reason, score: r.score, signals: r.signals });
  } catch (e) {
    console.warn(`pulei ${r.id}: ${(e as Error).message}`);
  }
}
writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest, null, 1));
console.log(JSON.stringify({ baixados: manifest.length, de: rows.length }));
await pool.end();
