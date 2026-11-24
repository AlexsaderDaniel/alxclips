// Cria dados de desenvolvimento no banco local: um usuário, um vídeo no S3 e um projeto editável.
// Uso: pnpm seed:dev   (precisa do .env, do Docker no ar e do ffmpeg)
// Imprime o id do projeto e o valor do cookie de sessão para usar no navegador (DevTools > Application > Cookies).
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { sealData } from "iron-session";
import { createS3, s3ConfigFromEnv } from "../packages/storage/src/index";
import example from "../packages/project/test/fixtures/exemplo-corte.v1.json" with { type: "json" };

const secret = process.env.SESSION_SECRET;
if (!secret) throw new Error("SESSION_SECRET não definida (veja .env.example)");
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? "postgres://postgres:dev@localhost:5433/alx" });
const s3 = createS3(s3ConfigFromEnv());
await s3.ensureBucket();

const user = (
  await pool.query(
    `INSERT INTO users (twitch_user_id, twitch_login, plan_id, role) VALUES ('dev-user', 'dev_user', 'beta', 'admin')
     ON CONFLICT (twitch_user_id) DO UPDATE SET twitch_login = EXCLUDED.twitch_login RETURNING id`,
  )
).rows[0].id as string;

const dir = mkdtempSync(join(tmpdir(), "alx-seed-"));
const file = join(dir, "clip.mp4");
execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=1920x1080:rate=30", "-f", "lavfi", "-i", "sine=frequency=440", "-t", "44", "-c:v", "libx264", "-preset", "ultrafast", "-g", "30", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", file]);

const assetId = randomUUID();
const projectId = randomUUID();
const key = `cuts/${user}/${assetId}.mp4`;
await s3.put(key, readFileSync(file));
const doc: any = structuredClone(example);
doc.id = projectId;
doc.assets[0] = { ...doc.assets[0], id: assetId, storageKey: key, durationMs: 44000, width: 1920, height: 1080 };
doc.tracks[0].clips[0].assetId = assetId;
await pool.query("INSERT INTO projects (id, user_id, title, schema_version, revision, doc) VALUES ($1,$2,'Corte de exemplo','1.0.0',1,$3)", [projectId, user, JSON.stringify(doc)]);
await pool.query("INSERT INTO assets (id, project_id, user_id, kind, origin, storage_key, size_bytes, duration_ms) VALUES ($1,$2,$3,'video','live_buffer',$4,$5,44000)", [assetId, projectId, user, key, readFileSync(file).length]);
await pool.query("INSERT INTO project_versions (project_id, revision, schema_version, doc, created_by_kind) VALUES ($1,1,'1.0.0',$2,'ai')", [projectId, JSON.stringify(doc)]);

const cookie = await sealData({ userId: user, role: "admin" }, { password: secret, ttl: 14 * 24 * 3600 });
console.log(JSON.stringify({ userId: user, projectId, assetId, cookieName: "alx_session", cookie }));
await pool.end();
