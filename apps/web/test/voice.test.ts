import { existsSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { getBalance, grant, setPlan } from "@alx/credits";
import { cleanText, MAX_CHARS, VOICES, wavDurationMs, audioSeconds, clock, waitSeconds } from "../lib/voice-options";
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

let pool: Pool;
let account: string; // conta antiga (beta) com créditos
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
  account = await seedUser(pool);
  await grant(pool, account, 1000, "admin_grant", `g:${account}`);
});
afterAll(async () => {
  await pool.end();
});

describe("texto da voz", () => {
  it("cleanText tira espaços e caracteres de controle e recusa vazio ou longo demais", () => {
    expect(cleanText("  Fala, pessoal!\u0000 ")).toBe("Fala, pessoal!");
    expect(cleanText("linha 1\n\nlinha 2")).toBe("linha 1\n\nlinha 2");
    expect(cleanText("   ")).toBeNull();
    expect(cleanText(42)).toBeNull();
    expect(MAX_CHARS).toBe(4000);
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

describe("tempo previsto da voz (medido na VPS em 30/11/2026)", () => {
  it("a duração do áudio é de cerca de 18 letras por segundo", () => {
    expect([audioSeconds(0), audioSeconds(5), audioSeconds(875), audioSeconds(4000)]).toEqual([0, 1, 49, 222]);
  });

  it("a espera depende da voz: a feminina demora bem mais", () => {
    expect([waitSeconds(875, "kokoro:dora"), waitSeconds(4000, "kokoro:bia")]).toEqual([26, 110]);
    expect([waitSeconds(875, "pt_BR-faber-medium"), waitSeconds(4000, "pt_BR-jeff-medium")]).toEqual([4, 14]);
  });

  it("escreve o tempo como a pessoa lê", () => {
    expect([clock(0), clock(9), clock(60), clock(222)]).toEqual(["0 s", "9 s", "1 min", "3 min 42 s"]);
  });
});

describe("POST /api/voice", () => {
  const req = async (body: unknown, logged = true, userId = account) => {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (logged) headers.cookie = `${SESSION_COOKIE}=${await sealSession({ userId, role: "user" }, SECRET)}`;
    return new Request("http://x/api/voice", { method: "POST", headers, body: JSON.stringify(body) });
  };
  const ok = async (text: string, voice: string) => (calls.push([text, voice]), fakeWav(2));
  const calls: [string, string][] = [];

  it("devolve o áudio em WAV com a duração; usa a voz pedida (padrão: a primeira)", async () => {
    const res = await handleVoice(await req({ text: "  Olá, mundo!  ", voice: "pt_BR-faber-medium" }), { secret: SECRET, pool, synth: ok });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("audio/wav");
    expect(res.headers.get("x-duration-ms")).toBe("2000");
    expect((await res.arrayBuffer()).byteLength).toBeGreaterThan(44);
    await handleVoice(await req({ text: "Sem voz" }), { secret: SECRET, pool, synth: ok });
    expect(calls).toEqual([["Olá, mundo!", "pt_BR-faber-medium"], ["Sem voz", VOICES[0]!.id]]);
  });

  it("sem sessão => 401; texto vazio, longo ou voz desconhecida => 422 sem chamar a voz", async () => {
    const before = calls.length;
    expect((await handleVoice(await req({ text: "oi" }, false), { secret: SECRET, pool, synth: ok })).status).toBe(401);
    expect((await handleVoice(await req({ text: "" }), { secret: SECRET, pool, synth: ok })).status).toBe(422);
    expect((await handleVoice(await req({ text: "a".repeat(MAX_CHARS + 1) }), { secret: SECRET, pool, synth: ok })).status).toBe(422);
    expect((await handleVoice(await req({ text: "oi", voice: "rm -rf" }), { secret: SECRET, pool, synth: ok })).status).toBe(422);
    expect(calls).toHaveLength(before);
  });

  it("se a voz falha (programa ausente, erro), responde 503 com mensagem em português", async () => {
    const res = await handleVoice(await req({ text: "oi" }), { secret: SECRET, pool, synth: async () => { throw new Error("python: not found"); } });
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

  it.skipIf(!existsSync(localPython()))("o Jeff sai com o acabamento (pico em -1 dB); as outras vozes do Piper, como vêm", async () => {
    const peak = async (id: string) => {
      const wav = await localSynth()("Teste rápido da voz.", id);
      let max = 0;
      for (let i = wav.indexOf("data") + 8; i + 1 < wav.length; i += 2) max = Math.max(max, Math.abs(wav.readInt16LE(i)));
      return max;
    };
    const jeff = await peak("pt_BR-jeff-medium");
    expect(jeff).toBeGreaterThan(28_500);
    expect(jeff).toBeLessThan(29_300);
    expect(await peak("pt_BR-faber-medium")).toBeGreaterThan(32_000);
  }, 90_000);

  it.skipIf(!existsSync(localPython()) || !existsSync(path.join(models, "kokoro-v1.0.int8.onnx")))("gera um WAV real com as duas vozes femininas do Kokoro", async () => {
    for (const id of ["kokoro:dora", "kokoro:bia"]) {
      const wav = await localSynth()("Teste rápido da voz.", id);
      expect(wav.subarray(0, 4).toString(), id).toBe("RIFF");
      expect(wavDurationMs(wav), id).toBeGreaterThan(800);
    }
  }, 90_000);
});

describe("Voz IA nos planos", () => {
  const ask = async (userId: string, letters: number, synth = async () => fakeWav(1)) => {
    const headers = { "content-type": "application/json", cookie: `${SESSION_COOKIE}=${await sealSession({ userId, role: "user" }, SECRET)}` };
    const res = await handleVoice(new Request("http://x/api/voice", { method: "POST", headers, body: JSON.stringify({ text: "a".repeat(letters) }) }), { secret: SECRET, pool, synth });
    return res.status;
  };

  it("cobra 1 crédito a cada 100 letras e devolve se a voz falhar", async () => {
    const u = await seedUser(pool);
    await setPlan(pool, u, "starter");
    expect(await ask(u, 250)).toBe(200);
    expect(await getBalance(pool, u)).toBe(207);
    expect(await ask(u, 250, async () => { throw new Error("caiu"); })).toBe(503);
    expect(await getBalance(pool, u)).toBe(207);
  });

  it("conta antiga, inclusive a Equipe, também paga: sem crédito não gera", async () => {
    const u = await seedUser(pool);
    await pool.query("UPDATE users SET plan_id = 'equipe' WHERE id = $1", [u]);
    let calls = 0;
    const synth = async () => (calls++, fakeWav(1));
    expect([await ask(u, 250, synth), calls]).toEqual([402, 0]);
    await grant(pool, u, 10, "admin_grant", `g:${u}`);
    expect([await ask(u, 250, synth), await getBalance(pool, u)]).toEqual([200, 7]);
  });

  it("sem créditos ou com o plano encerrado, não gera", async () => {
    let calls = 0;
    const synth = async () => (calls++, fakeWav(1));
    const broke = await seedUser(pool);
    await pool.query("UPDATE users SET plan_id = 'starter', plan_started_at = now() WHERE id = $1", [broke]);
    expect(await ask(broke, 50, synth)).toBe(402);
    await pool.query("UPDATE users SET plan_ends_at = now() - interval '1 second' WHERE id = $1", [broke]);
    expect(await ask(broke, 50, synth)).toBe(403);
    expect(calls).toBe(0);
  });

  it("conta sem Twitch: pede para conectar, em vez de dizer que o teste terminou", async () => {
    const u = await seedUser(pool);
    await pool.query("UPDATE users SET plan_id = 'teste', plan_ends_at = now() - interval '1 second' WHERE id = $1", [u]); // o relógio do banco do Docker pode ir milissegundos à frente
    const headers = { "content-type": "application/json", cookie: `${SESSION_COOKIE}=${await sealSession({ userId: u, role: "user" }, SECRET)}` };
    const res = await handleVoice(new Request("http://x/api/voice", { method: "POST", headers, body: JSON.stringify({ text: "oi" }) }), { secret: SECRET, pool, synth: async () => fakeWav(1) });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Conecte sua conta da Twitch para começar o teste grátis." });
  });
});
