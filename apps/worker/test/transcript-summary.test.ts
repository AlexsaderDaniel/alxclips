import { describe, expect, it } from "vitest";
import { summarize } from "../src/transcribe/summary";

const seg = (start: number, end: number, text: string, no_speech = 0.05) => ({ start, end, text, no_speech, logprob: -0.3 });

describe("summarize (resumo da transcrição de um corte)", () => {
  it("conta palavras e segundos de fala e ignora trechos que o Whisper acha que não são fala", () => {
    const r = summarize([seg(0, 4, "não acredito nisso"), seg(4, 10, "legendas pela comunidade", 0.9), seg(10, 12, "vamos lá")]);
    expect(r.words).toBe(5);
    expect(r.speechSec).toBe(6);
    expect(r.text).toBe("não acredito nisso vamos lá");
    expect(r.repeated).toBe(false);
  });

  it("sem fala: tudo zero e texto vazio", () => {
    expect(summarize([])).toMatchObject({ words: 0, speechSec: 0, text: "", repeated: false });
  });

  it("uma palavra repetida dezenas de vezes (alucinação) vale poucas palavras e marca repeated", () => {
    const r = summarize([seg(0, 30, Array(40).fill("ó,").join(" "))]);
    expect(r.words).toBeLessThanOrEqual(3);
    expect(r.repeated).toBe(true);
  });

  it("uma frase em laço ('tiramos a cara e o agro também' várias vezes) conta uma vez só", () => {
    const frase = "tiramos a cara e o agro também";
    const r = summarize([seg(0, 20, `${frase} ${frase} ${frase} ${frase}`), seg(20, 24, "é o seguinte")]);
    expect(r.words).toBe(7 + 3); // a frase tem 7 palavras
    expect(r.repeated).toBe(true);
  });

  it("gritaria curta e legítima (3 repetições) não é tratada como alucinação", () => {
    const r = summarize([seg(0, 6, "vai vai vai caramba")]);
    expect(r.words).toBe(4);
    expect(r.repeated).toBe(false);
  });

  it("o texto guardado é cortado em 300 caracteres", () => {
    const r = summarize([seg(0, 60, Array.from({ length: 200 }, (_, i) => `palavra${i}`).join(" "))]);
    expect(r.text.length).toBeLessThanOrEqual(300);
  });
});
