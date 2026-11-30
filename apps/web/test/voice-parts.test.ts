import { describe, expect, it } from "vitest";
import { requestScript } from "../lib/voice-client";
import { joinWavs, MAX_CHARS, MAX_SCRIPT_CHARS, scriptCredits, splitScript, voiceCost, wavDurationMs } from "../lib/voice-options";

/** WAV mono 16 bits a 8000 Hz com as amostras dadas. */
function wav(samples: number[], rate = 8000): Uint8Array {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + samples.length * 2, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => b.writeInt16LE(s, 44 + i * 2));
  return new Uint8Array(b);
}

describe("roteiro longo (até 10.000 letras) em partes", () => {
  const sentence = "Essa frase tem exatamente o tamanho que o teste precisa, sem tirar nem pôr. ";
  const long = sentence.repeat(140).slice(0, MAX_SCRIPT_CHARS).trim();

  it("o limite da página é 10.000 e cada pedido continua com no máximo 4.000", () => {
    expect([MAX_SCRIPT_CHARS, MAX_CHARS]).toEqual([10000, 4000]);
  });

  it("corta no fim das frases, sem perder nem repetir texto", () => {
    const parts = splitScript(long);
    expect(parts.length).toBe(3);
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(MAX_CHARS);
    for (const p of parts.slice(0, -1)) expect(p.endsWith(".")).toBe(true);
    expect(parts.join(" ")).toBe(long);
    expect(splitScript("  Oi.  ")).toEqual(["Oi."]);
    expect(splitScript("   ")).toEqual([]);
  });

  it("sem ponto corta no espaço; sem espaço, no limite", () => {
    expect(splitScript("aaaa bbbb cccc", 9)).toEqual(["aaaa bbbb", "cccc"]);
    expect(splitScript("x".repeat(25), 10)).toEqual(["x".repeat(10), "x".repeat(10), "x".repeat(5)]);
  });

  it("o custo é a soma das partes", () => {
    expect(scriptCredits("a".repeat(150))).toBe(2);
    expect(scriptCredits(long)).toBe(splitScript(long).reduce((n, p) => n + Math.ceil(p.length / 100), 0));
  });

  it("diz antes quanto custa, com quanto a pessoa fica e quanto falta", () => {
    expect(voiceCost("", 118)).toEqual({ cost: 0, after: 118, missing: 0 });
    expect(voiceCost("  " + "a".repeat(250) + "  ", 118)).toEqual({ cost: 3, after: 115, missing: 0 });
    expect(voiceCost("a".repeat(900), 5)).toEqual({ cost: 9, after: 0, missing: 4 });
  });

  it("junta os áudios num WAV só, na ordem", () => {
    const joined = joinWavs([wav(Array(8000).fill(1)), wav(Array(4000).fill(2))]);
    expect(wavDurationMs(joined)).toBe(1500);
    const b = Buffer.from(joined);
    expect([b.length, b.readInt16LE(44), b.readInt16LE(b.length - 2), b.readUInt32LE(4)]).toEqual([44 + 24000, 1, 2, 36 + 24000]);
    expect(() => joinWavs([wav([1]), wav([1], 16000)])).toThrow();
  });

  const server = (fail?: number) => {
    const asked: string[] = [];
    const fetchFn = (async (_u: string, init: RequestInit) => {
      asked.push((JSON.parse(init.body as string) as { text: string }).text);
      if (asked.length === fail) return new Response(JSON.stringify({ error: "Créditos insuficientes para gerar essa voz." }), { status: 402 });
      return new Response(wav(Array(8000).fill(asked.length)) as BodyInit, { headers: { "x-duration-ms": "1000" } });
    }) as unknown as typeof fetch;
    return { asked, fetchFn };
  };

  it("pede uma parte de cada vez, avisa o andamento e entrega um áudio só", async () => {
    const s = server();
    const seen: string[] = [];
    const r = await requestScript(long, "kokoro:dora", (n, total) => seen.push(`${n}/${total}`), s.fetchFn);
    expect(s.asked).toEqual(splitScript(long));
    expect(seen).toEqual(["1/3", "2/3", "3/3"]);
    expect([r.durationMs, wavDurationMs(new Uint8Array(await r.blob.arrayBuffer())), r.stopped]).toEqual([3000, 3000, null]);
  });

  it("se uma parte falha no meio, entrega o que já saiu (e já foi cobrado), com o motivo", async () => {
    const r = await requestScript(long, "kokoro:dora", () => undefined, server(3).fetchFn);
    expect(r.durationMs).toBe(2000);
    expect(r.stopped).toBe("Parou na parte 3 de 3: Créditos insuficientes para gerar essa voz. O áudio vai até ali.");
  });

  it("se a primeira parte falha, é um erro comum", async () => {
    await expect(requestScript(long, "kokoro:dora", () => undefined, server(1).fetchFn)).rejects.toThrow("Créditos insuficientes");
  });
});
