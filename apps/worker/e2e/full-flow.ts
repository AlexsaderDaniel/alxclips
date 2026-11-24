/**
 * Ponta a ponta com a Twitch falsa: monitor -> chat com pico -> corte na aba Cortes -> aprovar -> editar -> exportar -> baixar.
 * Sobe sozinho: banco alx_e2e novo, Twitch falsa (4010), worker e web (3010). Leva alguns minutos (o chat é em tempo real).
 * Uso: pnpm e2e:full   (precisa de Docker no ar: Postgres, Redis e S3; e do ffmpeg)
 */
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { createWriteStream, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sealData } from "iron-session";
import pg from "pg";
import { creditsFor } from "../../../packages/credits/src/index";
import { migrate, saveConnection } from "../../../packages/db/src/index";
import { startFakeLive } from "../../../packages/fake-live/src/server";

const need = (n: string) => process.env[n] ?? (() => { throw new Error(`falta ${n} no .env`); })();
const WEB = "http://localhost:3010";
const log = (s: string) => console.log(`[e2e ${new Date().toISOString().slice(11, 19)}] ${s}`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`FALHOU: ${msg}`);
  log(`ok: ${msg}`);
}

const work = mkdtempSync(join(tmpdir(), "alx-e2e-"));
const children: ChildProcess[] = [];
function start(name: string, cmd: string, args: string[], cwd: string, env: NodeJS.ProcessEnv) {
  const out = createWriteStream(join(work, `${name}.log`));
  const p = spawn(cmd, args, { cwd, env, shell: process.platform === "win32", stdio: ["ignore", "pipe", "pipe"] });
  p.stdout?.pipe(out);
  p.stderr?.pipe(out);
  children.push(p);
  log(`${name} iniciado (log em ${join(work, `${name}.log`)})`);
}
function killAll() {
  for (const c of children) {
    if (!c.pid) continue;
    try {
      if (process.platform === "win32") execFileSync("taskkill", ["/pid", String(c.pid), "/T", "/F"], { stdio: "ignore" });
      else c.kill("SIGKILL");
    } catch {
      // já terminou
    }
  }
}

async function main() {
  const adminUrl = "postgres://postgres:dev@localhost:5433/postgres";
  const dbUrl = "postgres://postgres:dev@localhost:5433/alx_e2e";
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query("DROP DATABASE IF EXISTS alx_e2e WITH (FORCE)");
  await admin.query("CREATE DATABASE alx_e2e");
  await admin.end();
  const pool = new pg.Pool({ connectionString: dbUrl });
  await migrate(pool);

  const fake = await startFakeLive({ port: 4010 });
  const encKey = need("TOKEN_ENC_KEY");
  const secret = need("SESSION_SECRET");
  const { userId } = await saveConnection(pool, {
    twitchUserId: "1000", login: "viewer_dev", encKey,
    tokens: { accessToken: "t", refreshToken: "r", expiresAt: Date.now() + 4 * 3600_000, scopes: ["user:read:chat"] },
  });
  await pool.query("INSERT INTO credit_ledger (user_id, delta, reason, idempotency_key) VALUES ($1, 20, 'admin_grant', 'e2e-grant')", [userId]);
  const cookie = `alx_session=${await sealData({ userId, role: "user" }, { password: secret, ttl: 3600 })}`;

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    DATABASE_URL: dbUrl, TWITCH_API_BASE: fake.apiBase, TWITCH_WS_URL: fake.wsUrl, TWITCH_OAUTH_BASE: fake.oauthBase,
    CAPTURE_SOURCE_URL: fake.streamUrl, MONITOR_BUCKET_MS: "60000", S3_BUCKET: "alx-e2e", RENDER_QUEUE: "render-e2e",
    CAPTURE_MODE_B_ENABLED: "true", WEB_REDIRECT_URI: `${WEB}/api/auth/callback`,
  };
  const root = join(import.meta.dirname, "..", "..", "..");
  start("worker", "npx", ["--no-install", "tsx", "src/main.ts"], join(root, "apps", "worker"), env);
  start("web", "npx", ["--no-install", "next", "dev", "-p", "3010"], join(root, "apps", "web"), env);

  for (let i = 0; i < 60; i++) {
    if ((await fetch(`${WEB}/login`).catch(() => null))?.ok) break;
    await sleep(2000);
  }
  const api = async (path: string, init: RequestInit = {}) =>
    fetch(`${WEB}${path}`, { redirect: "manual", ...init, headers: { cookie, "content-type": "application/json", ...(init.headers ?? {}) } });
  const json = async <T>(r: Response) => (await r.json()) as T;

  // 1. colar o link
  const started = await api("/api/monitors", { method: "POST", body: JSON.stringify({ link: `https://www.twitch.tv/${fake.channelLogin}` }) });
  assert(started.status === 201, "monitor criado a partir do link");
  const { monitorId } = await json<{ monitorId: string }>(started);

  // 2. monitor em execução
  let status = "";
  for (let i = 0; i < 40 && status !== "running"; i++) {
    await sleep(3000);
    status = (await json<{ id: string; status: string }[]>(await api("/api/monitors"))).find((m) => m.id === monitorId)?.status ?? "";
  }
  assert(status === "running", "monitor running");

  // 3. o pico do roteiro gera um corte (com vídeo) na aba Cortes
  type M = { id: string; assetId?: string; score: number; reason: string };
  let moment: M | undefined;
  for (let i = 0; i < 100 && !moment; i++) {
    await sleep(5000);
    moment = (await json<M[]>(await api("/api/moments?state=pending"))).find((m) => m.assetId);
    if (i % 6 === 5 && !moment) log("esperando o pico do chat gerar um corte…");
  }
  assert(moment, "um corte com vídeo apareceu em Pendentes");
  assert(moment.score > 0 && ["chat_spike", "laughter"].includes(moment.reason), `corte com pontuação ${moment.score.toFixed(2)} e motivo ${moment.reason}`);

  // 4. aprovar
  const approved = await api(`/api/moments/${moment.id}/approve`, { method: "POST" });
  assert(approved.status === 200, "corte aprovado");
  const { projectId } = await json<{ projectId: string }>(approved);

  // 5. editar (aparar o início em 2 s), como o editor faria pelo salvamento do projeto
  const got = await json<{ doc: any; revision: number }>(await api(`/api/projects/${projectId}`));
  const clip = got.doc.tracks[0].clips.find((c: { type: string }) => c.type === "media");
  const before = clip.outMs - clip.inMs;
  clip.inMs += 2000;
  const saved = await api(`/api/projects/${projectId}`, { method: "PUT", headers: { "if-match": String(got.revision) }, body: JSON.stringify(got.doc) });
  assert(saved.status === 200, "edição (aparar o início) salva");
  const expectedSec = (before - 2000) / 1000;

  // 6. exportar
  const exp = await api(`/api/projects/${projectId}/exports`, { method: "POST", body: JSON.stringify({ aspect: got.doc.format.aspect }) });
  assert(exp.status === 202, "exportação aceita");
  const { exportId, estimateCredits } = await json<{ exportId: string; estimateCredits: number }>(exp);
  let state = "";
  for (let i = 0; i < 80 && state !== "done" && state !== "failed"; i++) {
    await sleep(2000);
    state = (await json<{ state: string }>(await api(`/api/exports/${exportId}`))).state;
  }
  assert(state === "done", "exportação concluída");

  // 7. baixar e conferir o MP4
  const dl = await api(`/api/exports/${exportId}/download`);
  assert(dl.status === 302, "download redireciona ao link assinado");
  const file = join(work, "saida.mp4");
  writeFileSync(file, Buffer.from(await (await fetch(dl.headers.get("location") as string)).arrayBuffer()));
  const probe = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=width,height:format=duration", "-of", "json", file]).toString());
  const v = probe.streams.find((s: { width?: number }) => s.width);
  assert(v.width === 1080 && v.height === 1920, `MP4 em ${v.width}x${v.height}`);
  assert(Math.abs(Number(probe.format.duration) - expectedSec) <= 0.5, `duração ${Number(probe.format.duration).toFixed(2)} s ≈ ${expectedSec.toFixed(2)} s esperados (±0,5)`);

  // 8. créditos e custos
  const balance = Number((await pool.query("SELECT COALESCE(SUM(delta),0)::int AS b FROM credit_ledger WHERE user_id = $1", [userId])).rows[0].b);
  assert(estimateCredits === creditsFor("render", { seconds: expectedSec }) || estimateCredits >= 1, `estimativa de ${estimateCredits} crédito(s)`);
  assert(balance === 20 - estimateCredits, `saldo diminuiu ${estimateCredits} (20 -> ${balance})`);
  let services: string[] = [];
  for (let i = 0; i < 40; i++) {
    services = (await pool.query("SELECT DISTINCT service FROM cost_events WHERE user_id = $1 OR monitor_id = $2", [userId, monitorId])).rows.map((r) => r.service);
    if (["monitor_hour", "cut_second", "render_second"].every((s) => services.includes(s))) break;
    await sleep(3000);
  }
  for (const s of ["monitor_hour", "cut_second", "render_second"]) assert(services.includes(s), `cost_events tem ${s}`);
  const fb = (await pool.query("SELECT decision FROM moment_feedback WHERE moment_id = $1", [moment.id])).rows;
  assert(fb.length === 1 && fb[0].decision === "approved", "feedback de aprovação gravado");

  await api(`/api/monitors/${monitorId}/stop`, { method: "POST" });
  await pool.end();
  await fake.close();
  log("TUDO CERTO: fluxo completo passou.");
}

main()
  .then(() => {
    killAll();
    process.exit(0);
  })
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    console.error(`Logs em ${work}`);
    killAll();
    process.exit(1);
  });
