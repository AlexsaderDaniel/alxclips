import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Pool } from "pg";
import { creditsFor, debit, InsufficientCreditsError, planState, refund, TRIAL_NOT_STARTED } from "@alx/credits";
import { guard, json, readJson } from "./http";
import { requireUser } from "./session";
import { cleanText, MAX_CHARS, VOICES, wavDurationMs } from "./voice-options";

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

/** Voz local de rascunho (Piper, sem API): chama tools/tts/sintetizar.py. Um pedido por vez (usa o processador). */
export function localSynth(timeoutMs = 300_000): Synth {
  // o teto cobre o texto máximo na voz mais lenta (Kokoro: 4000 letras levaram 97 s na VPS parada)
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

/** Texto em voz: devolve o áudio WAV (cabeçalho `x-duration-ms` com a duração). Nos planos novos cobra créditos. */
export function handleVoice(req: Request, d: { secret?: string; pool: Pool; synth: Synth }): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    const b = await readJson(req);
    const text = cleanText(b?.text);
    if (!text) return json(422, { error: `Escreva o texto da narração (até ${MAX_CHARS} letras).` });
    const voice = b?.voice === undefined ? VOICES[0]!.id : b.voice;
    if (!VOICES.some((v) => v.id === voice)) return json(422, { error: "Escolha uma das vozes da lista." });
    const plan = await planState(d.pool, s.userId);
    if (!plan) return json(401, { error: "Entre na sua conta para continuar." });
    let charge: string | null = null; // contas antigas não pagam pela voz
    if (plan.kind !== "legacy") {
      if (plan.ended) return json(403, { error: plan.notStarted ? TRIAL_NOT_STARTED : "Seu teste ou assinatura terminou, então não dá para gerar voz. Veja a tela Planos." });
      const id = randomUUID();
      charge = `tts:${id}`;
      try {
        await debit(d.pool, s.userId, creditsFor("tts", { chars: text.length }), "tts", { type: "voice", id }, charge);
      } catch (err) {
        if (err instanceof InsufficientCreditsError) return json(402, { error: "Créditos insuficientes para gerar essa voz." });
        throw err;
      }
    }
    let wav: Buffer;
    try {
      wav = await d.synth(text, voice as string);
    } catch (err) {
      console.error("voz:", (err as Error).message);
      if (charge) await refund(d.pool, charge);
      return json(503, { error: "A voz não está disponível agora. Tente de novo em instantes." });
    }
    return new Response(new Uint8Array(wav), { status: 200, headers: { "content-type": "audio/wav", "x-duration-ms": String(wavDurationMs(wav)), "cache-control": "no-store" } });
  });
}
