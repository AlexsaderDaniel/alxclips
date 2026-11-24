import { describe, expect, it } from "vitest";
import { AudioPeakDetector, type AudioSegment } from "../src/audio";
import type { DetectorProfile } from "../src/detector";

const profile = (over: Partial<DetectorProfile> = {}): DetectorProfile => ({
  sensitivity: 0.5, minDurationMs: 15_000, maxDurationMs: 60_000, padBeforeMs: 12_000, padAfterMs: 8_000, minGapMs: 60_000, ...over,
});
const T0 = 1_700_000_000_000;
/** Segmento de 4 s. Sem maxDb informado, a trava de "som seco" não atua. */
const seg = (i: number, meanDb: number, maxDb?: number): AudioSegment => ({ startTs: T0 + i * 4000, endTs: T0 + (i + 1) * 4000, meanDb, ...(maxDb === undefined ? {} : { maxDb }) });

type Level = number | [mean: number, max: number];
function run(levels: Level[], p = profile()) {
  const d = new AudioPeakDetector(p);
  const out = levels.flatMap((l, i) => (Array.isArray(l) ? d.push(seg(i, l[0], l[1])) : d.push(seg(i, l))));
  return [...out, ...d.flush()];
}
const flat = (n: number, db: Level = -30) => Array.from({ length: n }, () => db);

describe("AudioPeakDetector: o que conta como pico", () => {
  it("volume que sobe e se mantém por 2 segmentos gera um momento 'hype' começando no primeiro", () => {
    const m = run([...flat(30), -18, -18, -18, ...flat(10)]);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ reason: "hype", peakTs: T0 + 30 * 4000 });
    expect(m[0]!.score).toBeGreaterThan(0.5);
    expect(m[0]!.startTs).toBeLessThanOrEqual(T0 + 30 * 4000);
    expect(m[0]!.endTs).toBeGreaterThanOrEqual(T0 + 32 * 4000);
  });

  it("um estalo de um único segmento (tosse, batida no microfone) não gera momento", () => {
    expect(run([...flat(30), -12, ...flat(10)])).toEqual([]);
    expect(run([...flat(30), -12, ...flat(3), -12, ...flat(10)])).toEqual([]);
  });

  it("som seco (pico muito acima da média do trecho) é descartado mesmo durando 2 segmentos", () => {
    const seco: Level = [-18, 6]; // média -18 dB, pico +6 dB: 24 dB de diferença (a voz real fica perto de 16 dB)
    expect(run([...flat(30), seco, seco, ...flat(10)])).toEqual([]);
    const sustentado: Level = [-18, -6]; // 12 dB de diferença: voz, risada, grito
    expect(run([...flat(30), sustentado, sustentado, ...flat(10)])).toHaveLength(1);
  });

  it("de silêncio para voz normal não é pico: precisa passar de um volume mínimo absoluto", () => {
    expect(run([...flat(30, -55), -46, -46, -46, ...flat(10, -55)])).toEqual([]);
    expect(run([...flat(30, -55), -22, -22, -22, ...flat(10, -55)])).toHaveLength(1);
  });

  describe("streamer quieto que só fala (falso positivo relatado)", () => {
    // 4 min de live: ruído de fundo (-45 dB) com blocos de fala normal (-30 dB) em 30% do tempo
    const quieto = Array.from({ length: 60 }, (_, i) => (i % 10 < 7 ? -45 : -30));

    it("fala normal depois de um silêncio NÃO é pico: o normal dele é falar, não o silêncio", () => {
      expect(run([...quieto, -30, -30, -30, ...flat(10, -45)])).toEqual([]);
      expect(run([...quieto, -28, -28, -28, ...flat(10, -45)])).toEqual([]);
    });

    it("mas um grito de verdade, bem acima da fala normal dele, ainda vira corte", () => {
      expect(run([...quieto, -17, -17, -17, ...flat(10, -45)])).toHaveLength(1);
    });

    it("quem nunca fala alto: ruído de fundo constante e uma fala comum não passam do piso de fala", () => {
      expect(run([...flat(40, -50), -30, -30, -30, ...flat(10, -50)])).toEqual([]);
      expect(run([...flat(40, -50), -20, -20, -20, ...flat(10, -50)])).toHaveLength(1);
    });

    it("streamer falante: o pico é medido contra o volume em que ele costuma falar", () => {
      const falante = Array.from({ length: 60 }, (_, i) => (i % 4 === 0 ? -35 : -22));
      expect(run([...falante, -20, -20, -20, ...flat(10, -22)])).toEqual([]);
      expect(run([...falante, -8, -8, -8, ...flat(10, -22)])).toHaveLength(1);
    });
  });

  it("não dispara durante o aquecimento", () => {
    expect(run([...flat(5), -10, -10, -10])).toEqual([]);
  });

  it("volume estável ou com deriva lenta não dispara", () => {
    expect(run(flat(60))).toEqual([]);
    expect(run(Array.from({ length: 80 }, (_, i) => -40 + i * 0.1))).toEqual([]);
  });

  it("segmentos em silêncio não estragam a linha de base", () => {
    expect(run([...flat(20), -91, -91, -91, ...flat(10), -18, -18, ...flat(8)])).toHaveLength(1);
  });

  it("sensibilidade: +6 dB sustentado dispara no máximo e não dispara no mínimo", () => {
    const levels = [...flat(30), -24, -24, ...flat(10)];
    expect(run(levels, profile({ sensitivity: 1 }))).toHaveLength(1);
    expect(run(levels, profile({ sensitivity: 0 }))).toHaveLength(0);
  });

  it("dois picos a menos do intervalo mínimo viram um só; a mais, dois", () => {
    const close = [...flat(30), -18, -18, ...flat(4), -18, -18, ...flat(10)];
    expect(run(close)).toHaveLength(1);
    const far = [...flat(30), -18, -18, ...flat(25), -18, -18, ...flat(10)];
    expect(run(far)).toHaveLength(2);
  });

  it("respeita a duração mínima e máxima do perfil", () => {
    const [m] = run([...flat(30), -18, -18, ...flat(10)], profile({ minDurationMs: 20_000 }));
    expect(m!.endTs - m!.startTs).toBeGreaterThanOrEqual(20_000);
    const [long] = run([...flat(30), ...flat(12, -18), ...flat(5)], profile({ maxDurationMs: 30_000 }));
    expect(long!.endTs - long!.startTs).toBeLessThanOrEqual(30_000);
  });

  it("guarda os valores usados na decisão (para calibrar depois)", () => {
    const [m] = run([...flat(30), [-18, -8], [-18, -8], ...flat(10)]);
    expect(m!.signals).toMatchObject({ source: "audio", meanDb: -18, baselineDb: -30, crestDb: 10 });
  });
});
