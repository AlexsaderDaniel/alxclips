import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SAMPLE_TEXT, sampleUrl, VOICES } from "../lib/voice-options";

describe("amostras de voz (a pessoa ouve antes de gastar créditos)", () => {
  it("sampleUrl aponta para o arquivo público da voz", () => {
    expect(sampleUrl("pt_BR-cadu-medium")).toBe("/voice-samples/pt_BR-cadu-medium.mp3");
    expect(sampleUrl("kokoro:dora")).toBe("/voice-samples/kokoro-dora.mp3"); // sem os dois pontos no nome do arquivo (Windows)
  });

  it("o texto da amostra é curto", () => {
    expect(SAMPLE_TEXT.length).toBeGreaterThan(20);
    expect(SAMPLE_TEXT.length).toBeLessThan(120);
  });

  it("a frase deixa ouvir o sotaque: tem sons em que o Brasil e Portugal falam diferente", () => {
    expect(SAMPLE_TEXT).toMatch(/de noite/);
    expect(SAMPLE_TEXT).toMatch(/gente/);
  });

  it("toda voz da lista tem a amostra gerada em public/voice-samples (rode scripts/make-voice-samples.ts ao acrescentar uma voz)", () => {
    for (const v of VOICES) {
      const file = path.join(__dirname, "..", "public", sampleUrl(v.id));
      expect(existsSync(file), `falta a amostra de ${v.id}`).toBe(true);
      expect(statSync(file).size, `amostra de ${v.id} pequena demais`).toBeGreaterThan(5_000);
    }
  });
});
