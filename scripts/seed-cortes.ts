// Cria cortes de exemplo (pendentes, aprovado, descartado, expirado) para o usuário de dev, com chat e vídeo de teste.
// Uso: pnpm exec tsx --env-file=.env scripts/seed-cortes.ts   (rode antes pnpm seed:dev; precisa do Docker e do ffmpeg)
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { createS3, s3ConfigFromEnv } from "../packages/storage/src/index";
import example from "../packages/project/test/fixtures/exemplo-corte.v1.json" with { type: "json" };

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? "postgres://postgres:dev@localhost:5433/alx" });
const s3 = createS3(s3ConfigFromEnv());
await s3.ensureBucket();
const user = (await pool.query("SELECT id FROM users WHERE twitch_user_id = 'dev-user'")).rows[0]?.id as string | undefined;
if (!user) throw new Error("Rode pnpm seed:dev antes.");

const file = join(mkdtempSync(join(tmpdir(), "alx-seed-")), "clip.mp4");
// 30 s verticalizável (16:9), com tom que muda a cada 5 s para dar para ouvir se o ajuste mexeu na janela
execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=30", "-f", "lavfi", "-i", "sine=frequency=440", "-t", "30", "-c:v", "libx264", "-preset", "ultrafast", "-g", "30", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", file]);
const bytes = readFileSync(file);

const prof = (await pool.query("SELECT id FROM cut_profiles WHERE user_id = $1 LIMIT 1", [user])).rows[0]?.id
  ?? (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'padrão') RETURNING id", [user])).rows[0].id;
const mon = (
  await pool.query(
    `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status)
     VALUES ($1,$2,'gragolandia1','buffer',$3,'stopped') RETURNING id`,
    [user, `seed${randomUUID().slice(0, 6)}`, prof],
  )
).rows[0].id as string;

const rows: { reason: string; score: number; state: string; ageMin: number; hasFile: boolean }[] = [
  { reason: "chat_spike", score: 0.94, state: "pending", ageMin: 2, hasFile: true },
  { reason: "laughter", score: 0.88, state: "pending", ageMin: 6, hasFile: true },
  { reason: "hype", score: 0.71, state: "pending", ageMin: 11, hasFile: true },
  { reason: "manual", score: 0.5, state: "pending", ageMin: 19, hasFile: true },
  { reason: "chat_spike", score: 0.64, state: "expired", ageMin: 190, hasFile: false },
  { reason: "chat_spike", score: 0.82, state: "approved", ageMin: 40, hasFile: true },
  { reason: "scream", score: 0.58, state: "discarded", ageMin: 50, hasFile: false },
];

for (const r of rows) {
  const start = Date.now() - r.ageMin * 60_000;
  const end = start + 20_000;
  const m = (
    await pool.query(
      `INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, source, state, created_at)
       VALUES ($1, to_timestamp($2/1000.0), to_timestamp($3/1000.0), to_timestamp($4/1000.0), $5, $6, 'buffer', $7, to_timestamp($3/1000.0)) RETURNING id`,
      [mon, start, end, start + 10_000, r.score, r.reason, r.state],
    )
  ).rows[0].id as string;
  for (let t = start - 15_000; t < end + 10_000; t += 5000) {
    const mid = Math.abs(t + 2500 - (start + 10_000)) / 10_000; // 0 no pico
    const msgs = Math.round(8 + Math.max(0, 1 - mid) * 112 * r.score);
    await pool.query(
      `INSERT INTO chat_windows (monitor_id, window_start, window_ms, msgs, unique_chatters) VALUES ($1, to_timestamp($2/1000.0), 5000, $3, 6) ON CONFLICT DO NOTHING`,
      [mon, t, msgs],
    );
  }
  if (!r.hasFile) continue;
  const assetId = randomUUID();
  const projectId = randomUUID();
  const key = `cuts/${user}/${assetId}.mp4`;
  await s3.put(key, bytes);
  const doc: any = structuredClone(example);
  doc.id = projectId;
  doc.assets[0] = { ...doc.assets[0], id: assetId, storageKey: key, durationMs: 30000, width: 1280, height: 720 };
  doc.tracks[0].clips[0].assetId = assetId;
  doc.tracks[0].clips[0].inMs = 5000;
  doc.tracks[0].clips[0].outMs = 25000;
  await pool.query("INSERT INTO projects (id, user_id, moment_id, title, schema_version, revision, doc) VALUES ($1,$2,$3,'Corte de exemplo','1.0.0',1,$4)", [projectId, user, m, JSON.stringify(doc)]);
  await pool.query("INSERT INTO assets (id, project_id, user_id, kind, origin, storage_key, size_bytes, duration_ms, expires_at) VALUES ($1,$2,$3,'video','live_buffer',$4,$5,30000, now() + interval '48 hours')", [assetId, projectId, user, key, bytes.length]);
}
console.log(JSON.stringify({ monitorId: mon, moments: rows.length }));
await pool.end();
