/**
 * Fotografa as telas reais do app para o vídeo de lançamento, com dados de demonstração.
 * Usa um banco (alx_motion) e um bucket (alx-motion) descartáveis: não toca nos dados locais.
 * Uso: pnpm exec tsx --env-file=.env scripts/motion/capturar.ts   (feche o `next dev` antes; precisa de Docker e ffmpeg)
 */
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sealData } from "iron-session";
import pg from "pg";
import { syncPlanCredits } from "../../packages/credits/src/index";
import { migrate, saveConnection } from "../../packages/db/src/index";
import { createS3, s3ConfigFromEnv, thumbKey } from "../../packages/storage/src/index";
import example from "../../packages/project/test/fixtures/exemplo-corte.v1.json" with { type: "json" };
import { openChrome, sleep } from "./chrome.mjs";

const root = join(import.meta.dirname, "..", "..");
const outDir = join(import.meta.dirname, "telas");
mkdirSync(outDir, { recursive: true });
const WEB = "http://localhost:3010";
const ADMIN_URL = "postgres://postgres:dev@localhost:5433/postgres";
const DB_URL = "postgres://postgres:dev@localhost:5433/alx_motion";
const env = { ...process.env, DATABASE_URL: DB_URL, S3_BUCKET: "alx-motion", WEB_REDIRECT_URI: `${WEB}/api/auth/callback` };
const need = (n: string) => { const v = process.env[n]; if (!v) throw new Error(`falta ${n} no .env`); return v; };

const sql = async (url: string, q: string) => { const c = new pg.Client({ connectionString: url }); await c.connect(); await c.query(q); await c.end(); };
await sql(ADMIN_URL, "DROP DATABASE IF EXISTS alx_motion WITH (FORCE)");
await sql(ADMIN_URL, "CREATE DATABASE alx_motion");
const pool = new pg.Pool({ connectionString: DB_URL });
const s3 = createS3(s3ConfigFromEnv(env));
const keys: string[] = [];
const put = async (key: string, body: Buffer) => { await s3.put(key, body); keys.push(key); };
let web: ReturnType<typeof spawn> | undefined;
let chrome: Awaited<ReturnType<typeof openChrome>> | undefined;

try {
  await migrate(pool);
  await s3.ensureBucket();
  const { userId } = await saveConnection(pool, {
    twitchUserId: "motion-demo", login: "criador", encKey: need("TOKEN_ENC_KEY"),
    tokens: { accessToken: "t", refreshToken: "r", expiresAt: Date.now() + 4 * 3600_000, scopes: ["user:read:chat"] },
  });
  await pool.query("UPDATE users SET plan_id = 'pro', plan_started_at = now(), plan_ends_at = NULL WHERE id = $1", [userId]);
  await syncPlanCredits(pool, userId);

  // vídeos de demonstração: três enquadramentos da cena de exemplo do projeto
  const work = mkdtempSync(join(tmpdir(), "alx-telas-"));
  const scene = join(root, "assets", "effect-preview-sample.jpg");
  const clips = [[240, 0], [0, -35], [480, 25]].map(([x, hue], i) => {
    const mp4 = join(work, `v${i}.mp4`), jpg = join(work, `t${i}.jpg`);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-loop", "1", "-i", scene, "-f", "lavfi", "-i", "anoisesrc=color=pink:amplitude=0.2", "-t", "30", "-r", "30",
      "-vf", `crop=960:540:${x}:0,scale=1280:720,hue=h=${hue},format=yuv420p`, "-c:v", "libx264", "-preset", "veryfast", "-g", "30", "-c:a", "aac", "-shortest", mp4]);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", "10", "-i", mp4, "-frames:v", "1", jpg]);
    return { video: readFileSync(mp4), thumb: readFileSync(jpg) };
  });

  const profile = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'padrão') RETURNING id", [userId])).rows[0].id;
  const monitor = (await pool.query(
    `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status, started_at, session_started_at, minutes_monitored, last_heartbeat_at, detection_mode)
     VALUES ($1,'900001','seucanal','buffer',$2,'running', now() - interval '47 min', now() - interval '47 min', 47, now(), 'both') RETURNING id`,
    [userId, profile],
  )).rows[0].id;

  const rows = [
    { reason: "chat_spike", score: 0.94, state: "pending", age: 2, title: "Virada na final" },
    { reason: "laughter", score: 0.88, state: "pending", age: 7, title: "Risada no chat" },
    { reason: "scream", score: 0.81, state: "pending", age: 13, title: "Grito da vitória" },
    { reason: "hype", score: 0.73, state: "pending", age: 21, title: "Jogada em equipe" },
    { reason: "chat_spike", score: 0.91, state: "approved", age: 28, title: "Melhor lance da live" },
    { reason: "laughter", score: 0.84, state: "approved", age: 34, title: "Reação do chat" },
    { reason: "manual", score: 0.7, state: "approved", age: 41, title: "Momento do dia" },
  ];
  let editorProject = "";
  for (const [i, r] of rows.entries()) {
    const end = Date.now() - r.age * 60_000, start = end - 20_000, peak = start + 10_000;
    const momentId = (await pool.query(
      `INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, source, state, created_at)
       VALUES ($1, to_timestamp($2/1000.0), to_timestamp($3/1000.0), to_timestamp($4/1000.0), $5, $6, 'buffer', $7, to_timestamp($3/1000.0)) RETURNING id`,
      [monitor, start, end, peak, r.score, r.reason, r.state],
    )).rows[0].id;
    for (let t = start - 40_000; t < end + 10_000; t += 2000) {
      const near = Math.max(0, 1 - Math.abs(t - peak) / 9000);
      const msgs = Math.round(5 + 3 * Math.abs(Math.sin(t / 3100)) + 70 * near * near * r.score);
      await pool.query(`INSERT INTO chat_windows (monitor_id, window_start, window_ms, msgs, unique_chatters) VALUES ($1, to_timestamp($2/1000.0), 2000, $3, 6) ON CONFLICT DO NOTHING`, [monitor, t, msgs]);
    }
    const assetId = randomUUID(), projectId = randomUUID(), key = `cuts/${userId}/${assetId}.mp4`;
    const clip = clips[i % 3];
    await put(key, clip.video);
    await put(thumbKey(assetId), clip.thumb);
    const doc: any = structuredClone(example);
    doc.id = projectId;
    doc.assets[0] = { ...doc.assets[0], id: assetId, storageKey: key, durationMs: 30000, width: 1280, height: 720 };
    Object.assign(doc.tracks[0].clips[0], { assetId, inMs: 5000, outMs: 25000 });
    await pool.query("INSERT INTO projects (id, user_id, moment_id, title, schema_version, revision, doc, edited_at) VALUES ($1,$2,$3,$4,'1.0.0',1,$5,$6)",
      [projectId, userId, momentId, r.title, JSON.stringify(doc), r.state === "approved" ? new Date() : null]);
    await pool.query("INSERT INTO assets (id, project_id, user_id, kind, origin, storage_key, size_bytes, duration_ms, expires_at) VALUES ($1,$2,$3,'video','live_buffer',$4,$5,30000, now() + interval '48 hours')",
      [assetId, projectId, userId, key, clip.video.length]);
    await pool.query("INSERT INTO project_versions (project_id, revision, schema_version, doc, created_by_kind) VALUES ($1,1,'1.0.0',$2,'ai')", [projectId, JSON.stringify(doc)]);
    if (r.state === "approved" && !editorProject) editorProject = projectId;
  }

  web = spawn("npx", ["--no-install", "next", "dev", "-p", "3010"], { cwd: join(root, "apps", "web"), env, shell: true, stdio: "ignore" });
  for (let i = 0; i < 90 && !(await fetch(WEB).catch(() => null))?.ok; i++) await sleep(2000);

  const cookie = await sealData({ userId, role: "user" }, { password: need("SESSION_SECRET"), ttl: 3600 });
  chrome = await openChrome({ width: 1440, height: 900, scale: 2, port: 9334 });
  await chrome.cdp("Network.enable");
  await chrome.cdp("Network.setCookie", { name: "alx_session", value: cookie, url: WEB });
  await chrome.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "try { localStorage.setItem('alx-editor-tour-v1','1') } catch {}" });

  const typeInto = (selector: string, text: string) => chrome!.js(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false;
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, ${JSON.stringify(text)}); el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  const screens: [string, string, number, (() => Promise<unknown>)?][] = [
    ["monitores", "/app", 6, () => typeInto("input[type=text], input:not([type])", "twitch.tv/seucanal")],
    ["cortes", "/app/cortes", 8],
    ["projetos", "/app/projetos", 6],
    ["voz", "/app/voz", 6, () => typeInto("textarea", "Fala, galera! Esse foi o melhor momento da live de hoje. Assiste até o final e me conta o que achou.")],
    ["editor", `/app/editor/${editorProject}`, 40],
  ];
  for (const [name, path, wait, act] of screens) {
    await chrome.open(WEB + path); // a primeira visita compila a rota
    await sleep(wait * 1000);
    if (act) { console.log(name, "preencheu:", await act()); await sleep(800); }
    writeFileSync(join(outDir, `${name}.jpg`), await chrome.shot("jpeg", 94));
    console.log("tela:", name);
  }
} finally {
  await chrome?.close();
  if (web?.pid) { try { execFileSync("taskkill", ["/pid", String(web.pid), "/T", "/F"], { stdio: "ignore" }); } catch {} }
  await pool.end();
  for (const k of keys) await s3.remove(k).catch(() => {});
  await sql(ADMIN_URL, "DROP DATABASE IF EXISTS alx_motion WITH (FORCE)");
}
