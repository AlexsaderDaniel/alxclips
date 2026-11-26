import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cleanText, MAX_CHARS, VOICES, wavDurationMs } from "../lib/voice-options";
import { handleVoice, localPython, localSynth } from "../lib/voice";
import { sealSession, SESSION_COOKIE } from "../lib/session";

const SECRET = "s".repeat(40);

/** WAV mínimo (PCM 16 bits, mono) de `sec` segundos, só para testar a leitura do cabeçalho. */
function fakeWav(sec: number, rate = 24000): Buffer {
  const data = Buffer.alloc(Math.round(sec * rate) * 2);
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

describe("texto da voz", () => {
  it("cleanText tira espaços e caracteres de controle e recusa vazio ou longo demais", () => {
    expect(cleanText("  Fala, pessoal!\u0000 ")).toBe("Fala, pessoal!");
    expect(cleanText("linha 1\n\nlinha 2")).toBe("linha 1\n\nlinha 2");
    expect(cleanText("   ")).toBeNull();
    expect(cleanText(42)).toBeNull();
    expect(cleanText("a".repeat(MAX_CHARS))).toHaveLength(MAX_CHARS);
    expect(cleanText("a".repeat(MAX_CHARS + 1))).toBeNull();
  });

  it("wavDurationMs lê a duração pelo cabeçalho", () => {
    expect(wavDurationMs(fakeWav(1.5))).toBe(1500);
    expect(wavDurationMs(fakeWav(0.25, 22050))).toBe(250);
    expect(wavDurationMs(Buffer.from("isso não é um wav"))).toBe(0);
  });

  it("as vozes são do Piper (masculinas, pt_BR-nome-qualidade) ou do Kokoro (femininas, kokoro:nome) e têm nome para a tela", () => {
    for (const v of VOICES) {
      expect(v.id).toMatch(/^(pt_BR-[a-z]+-(low|medium)|kokoro:[a-z]+)$/);
      expect(v.label).not.toBe("");
    }
    expect(VOICES.filter((v) => v.hint === "feminina").length).toBeGreaterThanOrEqual(2);
    expect(VOICES.filter((v) => v.hint === "masculina").length).toBeGreaterThanOrEqual(3);
  });
});

describe("POST /api/voice", () => {
  const req = async (body: unknown, logged = true) => {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (logged) headers.cookie = `${SESSION_COOKIE}=${await sealSession({ userId: "11111111-1111-4111-8111-111111111111", role: "user" }, SECRET)}`;
    return new Request("http://x/api/voice", { method: "POST", headers, body: JSON.stringify(body) });
  };
  const ok = async (text: string, voice: string) => (calls.push([text, voice]), fakeWav(2));
  const calls: [string, string][] = [];

  it("devolve o áudio em WAV com a duração; usa a voz pedida (padrão: a primeira)", async () => {
    const res = await handleVoice(await req({ text: "  Olá, mundo!  ", voice: "pt_BR-faber-medium" }), { secret: SECRET, synth: ok });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("audio/wav");
    expect(res.headers.get("x-duration-ms")).toBe("2000");
    expect((await res.arrayBuffer()).byteLength).toBeGreaterThan(44);
    await handleVoice(await req({ text: "Sem voz" }), { secret: SECRET, synth: ok });
    expect(calls).toEqual([["Olá, mundo!", "pt_BR-faber-medium"], ["Sem voz", VOICES[0]!.id]]);
  });

  it("sem sessão => 401; texto vazio, longo ou voz desconhecida => 422 sem chamar a voz", async () => {
    const before = calls.length;
    expect((await handleVoice(await req({ text: "oi" }, false), { secret: SECRET, synth: ok })).status).toBe(401);
    expect((await handleVoice(await req({ text: "" }), { secret: SECRET, synth: ok })).status).toBe(422);
    expect((await handleVoice(await req({ text: "a".repeat(MAX_CHARS + 1) }), { secret: SECRET, synth: ok })).status).toBe(422);
    expect((await handleVoice(await req({ text: "oi", voice: "rm -rf" }), { secret: SECRET, synth: ok })).status).toBe(422);
    expect(calls).toHaveLength(before);
  });

  it("se a voz falha (programa ausente, erro), responde 503 com mensagem em português", async () => {
    const res = await handleVoice(await req({ text: "oi" }), { secret: SECRET, synth: async () => { throw new Error("python: not found"); } });
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/voz/i);
  });
});

describe("voz local de verdade (Piper e Kokoro), só se estiver instalada", () => {
  const models = path.join(path.dirname(localPython()), "..", "..", "models");
  it.skipIf(!existsSync(localPython()))("gera um WAV real com uma voz do Piper (masculina)", async () => {
    const wav = await localSynth()("Teste rápido da voz.", "pt_BR-faber-medium");
    expect(wav.subarray(0, 4).toString()).toBe("RIFF");
    expect(wavDurationMs(wav)).toBeGreaterThan(800);
  }, 60_000);

  it.skipIf(!existsSync(localPython()) || !existsSync(path.join(models, "kokoro-v1.0.int8.onnx")))("gera um WAV real com as duas vozes femininas do Kokoro", async () => {
    for (const id of ["kokoro:dora", "kokoro:bia"]) {
      const wav = await localSynth()("Teste rápido da voz.", id);
      expect(wav.subarray(0, 4).toString(), id).toBe("RIFF");
      expect(wavDurationMs(wav), id).toBeGreaterThan(800);
    }
  }, 90_000);
});
