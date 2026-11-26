// Gera a amostra (MP3 curto) de cada voz de apps/web/lib/voice-options.ts em apps/web/public/voice-samples.
// A página Voz IA toca essas amostras de graça, para a pessoa escolher a voz sem gastar créditos. Rode de novo ao acrescentar uma voz ou mudar a frase.
// Precisa de tools/tts/venv (Piper) com as vozes em tools/tts/models, e do ffmpeg.
// Uso: pnpm exec tsx scripts/make-voice-samples.ts
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { SAMPLE_TEXT, sampleUrl, VOICES } from "../apps/web/lib/voice-options";

const root = path.resolve(import.meta.dirname, "..");
const python = path.join(root, "tools", "tts", "venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
const out = path.join(root, "apps", "web", "public", "voice-samples");
mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(path.join(tmpdir(), "alx-amostra-"));
for (const v of VOICES) {
  const wav = path.join(tmp, `${v.id.replace(":", "-")}.wav`);
  const mp3 = path.join(out, path.basename(sampleUrl(v.id)));
  execFileSync(python, [path.join(root, "tools", "tts", "sintetizar.py"), SAMPLE_TEXT, wav, v.id], { stdio: "pipe" });
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", wav, "-codec:a", "libmp3lame", "-q:a", "4", mp3], { stdio: "pipe" });
  console.log(`${v.id}: ${Math.round(statSync(mp3).size / 1024)} KB`);
}
rmSync(tmp, { recursive: true, force: true });
