// Grava um vídeo de motion: abre a página no Chrome sem janela, chama seek(t) quadro a quadro,
// junta os quadros com o ffmpeg e põe a música por cima.
// Uso: node scripts/motion/render.mjs [pagina.html] [segundos] [saida.mp4] [musica]
// Sem [musica], gera a trilha de music.mjs. A música pode ser um áudio ou um vídeo (usa a trilha de áudio dele).
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const page = resolve(process.argv[2] ?? join(here, "teste-30s.html"));
const SECS = Number(process.argv[3] ?? 30), FPS = 30, W = 1080, H = 1920;
const out = resolve(process.argv[4] ?? join(here, "out", "alxclips-teste-30s.mp4"));
const music = process.argv[5] ? resolve(process.argv[5]) : join(here, "out", "musica.wav");
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/usr/bin/google-chrome"].find(existsSync);
if (!CHROME) throw new Error("Chrome não encontrado");

if (!process.argv[5]) execFileSync("node", [join(here, "music.mjs"), music], { stdio: "inherit" });

const port = 9333, profile = mkdtempSync(join(tmpdir(), "alx-motion-"));
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--allow-file-access-from-files", "--hide-scrollbars", `--window-size=${W},${H}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let target;
for (let i = 0; i < 50 && !target; i++) {
  await sleep(200);
  try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === "page"); } catch {}
}
if (!target) throw new Error("Chrome não respondeu");

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0;
const waiting = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } };
const cdp = (method, params = {}) => new Promise((res, rej) => { const n = ++id; waiting.set(n, (m) => (m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result))); ws.send(JSON.stringify({ id: n, method, params })); });
const js = async (expression) => { const r = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "erro na página"); return r.result.value; };

await cdp("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await cdp("Page.enable");
await cdp("Page.navigate", { url: pathToFileURL(page).href + "?gravar" });
for (let i = 0; i < 100 && (await js("document.readyState").catch(() => "")) !== "complete"; i++) await sleep(100);
// fontes e imagens prontas antes do primeiro quadro
await js("document.fonts.ready.then(() => Promise.all([...document.images].map((i) => i.decode()))).then(() => document.fonts.check('800 40px \"Bricolage Grotesque\"'))")
  .then((ok) => { if (!ok) console.warn("aviso: fonte Bricolage não carregou (sem internet?)"); });

const ff = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-i", "-", "-i", music, "-map", "0:v", "-map", "1:a:0",
  "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out], { stdio: ["pipe", "inherit", "inherit"] });

const total = Math.round(SECS * FPS);
for (let f = 0; f < total; f++) {
  await js(`seek(${f / FPS})`);
  const { data } = await cdp("Page.captureScreenshot", { format: "jpeg", quality: 95 });
  if (!ff.stdin.write(Buffer.from(data, "base64"))) await new Promise((r) => ff.stdin.once("drain", r));
  if (f % 90 === 0) process.stdout.write(`quadro ${f}/${total}\n`);
}
ff.stdin.end();
const code = await new Promise((r) => ff.on("close", r));
ws.close(); chrome.kill();
await sleep(300);
try { rmSync(profile, { recursive: true, force: true }); } catch {}
if (code !== 0) throw new Error(`ffmpeg saiu com código ${code}`);
console.log("vídeo:", out);
