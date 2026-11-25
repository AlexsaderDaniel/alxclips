import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { guard, json, readJson } from "./http";
import { requireUser } from "./session";
import { cleanText, VOICES, wavDurationMs } from "./voice-options";

/** Gera o áudio (WAV) de um texto com uma voz. Hoje há só o provedor local; a ElevenLabs entra aqui como outro `Synth` no lançamento. */
export type Synth = (text: string, voice: string) => Promise<Buffer>;

/** Pasta do projeto (a que tem tools/tts): o `next dev` roda em apps/web, então sobe até achar. */
function repoRoot(): string {
  let dir = process.cwd();
  for (let i = 0; i < 6; i++) {
    if (existsSync(path.join(dir, "tools", "tts", "sintetizar.py"))) return dir;
    dir = path.dirname(dir);
  }
  return process.cwd();
}

/** Python do ambiente de voz (tools/tts/venv); TTS_PYTHON troca. */
export const localPython = (): string =>
  process.env.TTS_PYTHON ?? path.join(repoRoot(), "tools", "tts", "venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");

let line: Promise<unknown> = Promise.resolve();

/** Voz local de rascunho (Kokoro/Piper, sem API): chama tools/tts/sintetizar.py. Um pedido por vez (usa o processador). */
export function localSynth(timeoutMs = 60_000): Synth {
  return (text, voice) => {
    const job = line.then(async () => {
      const dir = await mkdtemp(path.join(tmpdir(), "alx-voz-"));
      const out = path.join(dir, "voz.wav");
      try {
        await new Promise<void>((resolve, reject) => {
          execFile(localPython(), [path.join(repoRoot(), "tools", "tts", "sintetizar.py"), text, out, voice], { timeout: timeoutMs, windowsHide: true }, (err, _o, stderr) =>
            err ? reject(new Error(`${err.message}\n${stderr ?? ""}`.trim())) : resolve(),
          );
        });
        return await readFile(out);
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    });
    line = job.catch(() => undefined);
    return job;
  };
}

/** Texto em voz: devolve o áudio WAV (cabeçalho `x-duration-ms` com a duração). Só para quem está logado. */
export function handleVoice(req: Request, d: { secret?: string; synth: Synth }): Promise<Response> {
  return guard(async () => {
    await requireUser(req, d.secret);
    const b = await readJson(req);
    const text = cleanText(b?.text);
    if (!text) return json(422, { error: "Escreva o texto da narração (até 1000 letras)." });
    const voice = b?.voice === undefined ? VOICES[0]!.id : b.voice;
    if (!VOICES.some((v) => v.id === voice)) return json(422, { error: "Escolha uma das vozes da lista." });
    let wav: Buffer;
    try {
      wav = await d.synth(text, voice as string);
    } catch (err) {
      console.error("voz:", (err as Error).message);
      return json(503, { error: "A voz não está disponível agora. Tente de novo em instantes." });
    }
    return new Response(new Uint8Array(wav), { status: 200, headers: { "content-type": "audio/wav", "x-duration-ms": String(wavDurationMs(wav)), "cache-control": "no-store" } });
  });
}
