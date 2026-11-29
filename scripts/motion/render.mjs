// Grava um vídeo de motion: abre a página no Chrome sem janela, chama seek(t) quadro a quadro,
// junta os quadros com o ffmpeg e põe a música por cima.
// Uso: node scripts/motion/render.mjs [pagina.html] [segundos] [saida.mp4] [musica]
// Sem [musica], gera a trilha de music.mjs. A música pode ser um áudio ou um vídeo (usa a trilha de áudio dele).
// A página diz a taxa em window.FPS (padrão 30) e, se precisar, espera algo em window.ready.
// Variáveis: QUADROS=1,4.5,9 grava só esses instantes como imagens (para conferir); PARTES=4 navegadores em paralelo.
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { openChrome } from "./chrome.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const page = resolve(process.argv[2] ?? join(here, "teste-30s.html"));
const SECS = Number(process.argv[3] ?? 30), W = 1080, H = 1920;
const out = resolve(process.argv[4] ?? join(here, "out", "alxclips-teste-30s.mp4"));
const music = process.argv[5] ? resolve(process.argv[5]) : join(here, "out", "musica.wav");
const stills = process.env.QUADROS?.split(",").map(Number);
const PARTS = stills ? 1 : Number(process.env.PARTES ?? 4);

mkdirSync(dirname(out), { recursive: true });
if (!process.argv[5] && !stills) execFileSync("node", [join(here, "music.mjs"), music], { stdio: "inherit" });

const frames = stills ? join(dirname(out), "quadros") : mkdtempSync(join(tmpdir(), "alx-quadros-"));
mkdirSync(frames, { recursive: true });

let fps = 30;
async function worker(n) {
  const chrome = await openChrome({ width: W, height: H, port: 9333 + n });
  try {
    await chrome.open(pathToFileURL(page).href + "?gravar");
    // fontes e imagens prontas antes do primeiro quadro
    await chrome.js("(window.ready ?? document.fonts.ready.then(() => Promise.all([...document.images].map((i) => i.decode())))).then(() => true)");
    fps = await chrome.js("window.FPS ?? 30");
    const total = Math.round(SECS * fps);
    const list = stills ? stills.map((t) => [`t${t.toFixed(2).padStart(5, "0")}`, t]) : Array.from({ length: total }, (_, f) => f).filter((f) => f % PARTS === n).map((f) => [`f${String(f).padStart(5, "0")}`, f / fps]);
    for (const [i, [name, t]] of list.entries()) {
      await chrome.js(`seek(${t})`);
      writeFileSync(join(frames, `${name}.jpg`), await chrome.shot("jpeg", 98));
      if (n === 0 && i % 90 === 0) console.log(`quadro ${i * PARTS}/${stills ? list.length : total}`);
    }
    if (chrome.errors.length) throw new Error(`erro na página: ${chrome.errors[0]}`);
  } finally {
    await chrome.close();
  }
}
await Promise.all(Array.from({ length: PARTS }, (_, n) => worker(n)));
if (stills) { console.log("quadros em", frames); process.exit(0); }

// os JPEG do Chrome usam a faixa e a matriz do JPEG; o vídeo sai em BT.709, para o azul da marca não mudar
const ff = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-framerate", String(fps), "-i", join(frames, "f%05d.jpg"), "-i", music, "-map", "0:v", "-map", "1:a:0",
  "-vf", "scale=in_range=full:out_range=limited:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
  "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-t", String(SECS), "-movflags", "+faststart", out], { stdio: "inherit" });
const code = await new Promise((r) => ff.on("close", r));
rmSync(frames, { recursive: true, force: true });
if (code !== 0) throw new Error(`ffmpeg saiu com código ${code}`);
console.log("vídeo:", out);
