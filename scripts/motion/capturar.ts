/**
 * Fotografa as telas reais do app, passo a passo, para os motions de Monitores e Cortes.
 * Usa um banco (alx_motion) e um bucket (alx-motion) descartáveis: não toca nos dados locais.
 * Grava telas/<passo>.jpg (1440×900, escala 2) e telas/pontos.js (caixas dos botões em px da tela, para o cursor).
 * As telas do vídeo de lançamento (monitores, cortes, editor, voz, projetos) ficaram fixas no git.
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
    twitchUserId: "motion-demo", login: "seucanal", encKey: need("TOKEN_ENC_KEY"),
    tokens: { accessToken: "t", refreshToken: "r", expiresAt: Date.now() + 4 * 3600_000, scopes: ["user:read:chat"] },
  });
  await pool.query("UPDATE users SET plan_id = 'pro', plan_started_at = now(), plan_ends_at = NULL, display_name = 'Criador' WHERE id = $1", [userId]);
  await syncPlanCredits(pool, userId);

  // vídeos de demonstração: a cena de exemplo do projeto andando devagar, com a "câmera" do streamer (o Alxinho)
  // no canto onde a caixa de câmera do Enquadrar começa (2% / 4%, 25% × 25%)
  const work = mkdtempSync(join(tmpdir(), "alx-telas-"));
  const scene = join(root, "assets", "effect-preview-sample.jpg");
  const cam = join(root, "apps", "web", "public", "mascote", "joinha.webp");
  const clips = [[0, 0], [-35, 2], [25, 4]].map(([hue, phase], i) => {
    const mp4 = join(work, `v${i}.mp4`), jpg = join(work, `t${i}.jpg`);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-loop", "1", "-i", scene, "-loop", "1", "-i", cam, "-f", "lavfi", "-i", "anoisesrc=color=pink:amplitude=0.2", "-t", "30", "-r", "30",
      "-filter_complex",
      `[0]crop=960:540:'240+200*sin(t/4+${phase})':0,scale=1280:720,hue=h=${hue}[bg];` +
      `color=c=0x141a3a:s=320x180:r=30[box];[1]scale=-1:168[m];[box][m]overlay=(W-w)/2:H-h:shortest=1,drawbox=c=0x8fa8ff@0.7:t=3[cam];` +
      `[bg][cam]overlay=26:29,format=yuv420p[v]`,
      "-map", "[v]", "-map", "2:a", "-c:v", "libx264", "-preset", "veryfast", "-g", "30", "-c:a", "aac", "-shortest", mp4]);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", "10", "-i", mp4, "-frames:v", "1", jpg]);
    return { video: readFileSync(mp4), thumb: readFileSync(jpg) };
  });

  const profile = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'padrão') RETURNING id", [userId])).rows[0].id;
  const monitor = (await pool.query(
    `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status, started_at, session_started_at, minutes_monitored, last_heartbeat_at, detection_mode)
     VALUES ($1,'900001','seucanal','buffer',$2,'running', now() - interval '47 min', now() - interval '47 min', 47, now(), 'chat') RETURNING id`,
    [userId, profile],
  )).rows[0].id;
  await pool.query(
    `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status, started_at, session_started_at, last_heartbeat_at, detection_mode)
     VALUES ($1,'900002','outrocanal','buffer',$2,'waiting_live', now() - interval '5 min', now() - interval '5 min', now(), 'chat')`,
    [userId, profile],
  );
  // pulso do chat nos últimos 5 minutos, com uma subida no fim (o cartão ao vivo mostra os últimos 40 pontos)
  for (let k = 0; k < 40; k++) {
    const t = Date.now() - (40 - k) * 7000;
    const msgs = Math.round(14 + 8 * Math.abs(Math.sin(k * 0.7)) + (k > 30 ? (k - 30) ** 2 * 3 : 0));
    await pool.query(`INSERT INTO chat_windows (monitor_id, window_start, window_ms, msgs, unique_chatters) VALUES ($1, to_timestamp($2/1000.0), 7000, $3, 9) ON CONFLICT DO NOTHING`, [monitor, t, msgs]);
  }

  const rows = [
    { reason: "chat_spike", score: 0.94, state: "pending", age: 2, title: "Virada na final" },
    { reason: "laughter", score: 0.88, state: "pending", age: 7, title: "Risada no chat" },
    { reason: "scream", score: 0.81, state: "pending", age: 13, title: "Grito da vitória" },
    { reason: "hype", score: 0.73, state: "pending", age: 21, title: "Jogada em equipe" },
    { reason: "chat_spike", score: 0.91, state: "approved", age: 28, title: "Melhor lance da live" },
    { reason: "laughter", score: 0.84, state: "approved", age: 34, title: "Reação do chat" },
  ];
  const moments: string[] = [];
  for (const [i, r] of rows.entries()) {
    const end = Date.now() - r.age * 60_000, start = end - 40_000, peak = start + 22_000;
    const momentId = (await pool.query(
      `INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, source, state, created_at)
       VALUES ($1, to_timestamp($2/1000.0), to_timestamp($3/1000.0), to_timestamp($4/1000.0), $5, $6, 'buffer', $7, to_timestamp($3/1000.0)) RETURNING id`,
      [monitor, start, end, peak, r.score, r.reason, r.state],
    )).rows[0].id;
    moments.push(momentId);
    for (let t = start - 40_000; t < end + 10_000; t += 2000) {
      const near = Math.max(0, 1 - Math.abs(t - peak) / 12000);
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
    Object.assign(doc.tracks[0].clips[0], { assetId, inMs: 3000, outMs: 27000 });
    await pool.query("INSERT INTO projects (id, user_id, moment_id, title, schema_version, revision, doc, edited_at) VALUES ($1,$2,$3,$4,'1.0.0',1,$5,$6)",
      [projectId, userId, momentId, r.title, JSON.stringify(doc), r.state === "approved" ? new Date() : null]);
    await pool.query("INSERT INTO assets (id, project_id, user_id, kind, origin, storage_key, size_bytes, duration_ms, expires_at) VALUES ($1,$2,$3,'video','live_buffer',$4,$5,30000, now() + interval '48 hours')",
      [assetId, projectId, userId, key, clip.video.length]);
    await pool.query("INSERT INTO project_versions (project_id, revision, schema_version, doc, created_by_kind) VALUES ($1,1,'1.0.0',$2,'ai')", [projectId, JSON.stringify(doc)]);
  }
  const editorProject = (await pool.query("SELECT id FROM projects WHERE moment_id = $1", [moments[4]])).rows[0].id;

  web = spawn("npx", ["--no-install", "next", "dev", "-p", "3010"], { cwd: join(root, "apps", "web"), env, shell: true, stdio: "ignore" });
  for (let i = 0; i < 90 && !(await fetch(WEB).catch(() => null))?.ok; i++) await sleep(2000);

  const cookie = await sealData({ userId, role: "user", v: 0 }, { password: need("SESSION_SECRET"), ttl: 3600 });
  const api = (path: string, body: unknown) => fetch(WEB + path, { method: "POST", headers: { cookie: `alx_session=${cookie}`, "content-type": "application/json" }, body: JSON.stringify(body) });
  chrome = await openChrome({ width: 1440, height: 900, scale: 2, port: 9334 });
  await chrome.cdp("Network.enable");
  await chrome.cdp("Network.setCookie", { name: "alx_session", value: cookie, url: WEB });
  await chrome.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "try { localStorage.setItem('alx-editor-tour-v1','1') } catch {}" });

  const c = chrome;
  // acha um botão/link pelo texto (ou um seletor), devolve a caixa em px da tela
  const FIND = `(q) => q.startsWith('css:') ? document.querySelector(q.slice(4)) : [...document.querySelectorAll('button, a, [role=radio], [role=tab], input, textarea, summary')].filter((e) => e.offsetParent).find((e) => (e.textContent || e.placeholder || '').trim().startsWith(q))`;
  const click = async (q: string) => { const ok = await c.js(`(() => { const e = (${FIND})(${JSON.stringify(q)}); e?.click(); return !!e; })()`); if (!ok) throw new Error(`não achei "${q}"`); await sleep(900); };
  const typeInto = (q: string, text: string) => c.js(`(() => { const el = (${FIND})(${JSON.stringify(q)}); if (!el) return false;
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, ${JSON.stringify(text)}); el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  const key = async (k: string) => { for (const type of ["keyDown", "keyUp"]) await c.cdp("Input.dispatchKeyEvent", { type, key: k, text: k, code: `Key${k.toUpperCase()}` }); await sleep(1200); };
  const pontos: Record<string, Record<string, number[] | null>> = {};
  const shot = async (name: string, marks: string[] = []) => {
    await sleep(700);
    writeFileSync(join(outDir, `${name}.jpg`), await c.shot("jpeg", 94));
    pontos[name] = {};
    for (const q of marks) pontos[name][q] = await c.js(`(() => { const e = (${FIND})(${JSON.stringify(q)}); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); })()`);
    console.log("tela:", name, JSON.stringify(pontos[name]));
  };

  // Monitores
  await c.open(`${WEB}/app`);
  await sleep(8000);
  await shot("m-vazio", ["css:input[type=text], input:not([type])", "Monitorar", "Cortar agora", "css:[aria-label='Últimos cortes']", "css:svg[role=img]"]);
  await typeInto("css:input[type=text], input:not([type])", "twitch.tv/seucanal");
  await shot("m-link", ["Monitorar"]);

  // Cortes: lista, ajuste, enquadrar com câmera, horizontal, aprovar
  await c.open(`${WEB}/app/cortes`);
  await sleep(9000);
  await shot("c-lista", ["Enquadrar", "Vertical", "Horizontal", "Editar", "Baixar", "css:[aria-label='Lista de cortes']", "css:video", "Pendentes"]);
  await api(`/api/moments/${moments[0]}/adjust`, { startAdjustMs: 2500, endAdjustMs: -3500 });
  await c.open(`${WEB}/app/cortes`);
  await sleep(6000);
  await shot("c-ajuste", ["css:video", "Restaurar"]);
  await click("Enquadrar");
  await sleep(1500);
  await shot("c-enquadrar", ["Sim", "Não", "Salvar", "css:[role=dialog]"]);
  await click("Sim");
  await sleep(1500);
  await shot("c-camera", ["Salvar", "css:[role=dialog]", "css:canvas"]);
  await click("Salvar");
  await sleep(3000);
  await shot("c-vertical", ["css:video", "Horizontal", "Editar"]);
  await click("Horizontal");
  await sleep(3000);
  await shot("c-horizontal", ["css:video", "Vertical"]);
  await click("Vertical");
  await sleep(2500);
  await key("a");
  await shot("c-aprovado", ["Aprovados", "Pendentes"]);
  await click("Aprovados");
  await sleep(2500);
  await shot("c-aprovados", ["Editar", "Baixar"]);

  // Editor e exportação
  await c.open(`${WEB}/app/editor/${editorProject}`);
  await sleep(40000);
  await shot("e-editor", ["css:#alx-export-btn"]);
  await click("css:#alx-export-btn");
  await sleep(2500);
  await shot("e-exportar", ["css:[role=dialog]", "Exportar corte"]);

  writeFileSync(join(outDir, "pontos.js"), `globalThis.PONTOS = ${JSON.stringify(pontos, null, 1)};
`);
  if (c.errors.length) console.warn("erros na página:", c.errors.slice(0, 3));
} finally {
  await chrome?.close();
  if (web?.pid) { try { execFileSync("taskkill", ["/pid", String(web.pid), "/T", "/F"], { stdio: "ignore" }); } catch {} }
  await pool.end();
  for (const k of keys) await s3.remove(k).catch(() => {});
  await sql(ADMIN_URL, "DROP DATABASE IF EXISTS alx_motion WITH (FORCE)");
}
