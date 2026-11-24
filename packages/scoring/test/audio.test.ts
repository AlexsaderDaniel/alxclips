import { describe, expect, it } from "vitest";
import { AudioPeakDetector, type AudioSegment } from "../src/audio";
import type { DetectorProfile } from "../src/detector";

const profile = (over: Partial<DetectorProfile> = {}): DetectorProfile => ({
  sensitivity: 0.5, minDurationMs: 15_000, maxDurationMs: 60_000, padBeforeMs: 12_000, padAfterMs: 8_000, minGapMs: 60_000, ...over,
});
const T0 = 1_700_000_000_000;
const seg = (i: number, meanDb: number): AudioSegment => ({ startTs: T0 + i * 4000, endTs: T0 + (i + 1) * 4000, meanDb });

/** Alimenta o detector com uma série de volumes (dB) e junta tudo o que ele emitir. */
function run(levels: number[], p = profile()) {
  const d = new AudioPeakDetector(p);
  const out = levels.flatMap((db, i) => d.push(seg(i, db)));
  return [...out, ...d.flush()];
}
const flat = (n: number, db = -30) => Array.from({ length: n }, () => db);

describe("AudioPeakDetector", () => {
  it("volume que sobe de repente acima do normal gera um momento 'hype' com o pico no começo da subida", () => {
    const m = run([...flat(30), -18, -18, -18, ...flat(10)]);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ reason: "hype", peakTs: T0 + 30 * 4000 });
    expect(m[0]!.score).toBeGreaterThan(0.5);
    expect(m[0]!.startTs).toBeLessThanOrEqual(T0 + 30 * 4000);
    expect(m[0]!.endTs).toBeGreaterThanOrEqual(T0 + 33 * 4000);
  });

  it("não dispara durante o aquecimento (poucos segmentos de histórico)", () => {
    expect(run([...flat(5), -10, -10])).toEqual([]);
  });

  it("volume estável ou com deriva lenta não dispara", () => {
    expect(run(flat(60))).toEqual([]);
    expect(run(Array.from({ length: 80 }, (_, i) => -40 + i * 0.1))).toEqual([]);
  });

  it("segmentos em silêncio não estragam a linha de base", () => {
    const m = run([...flat(20), -91, -91, -91, ...flat(10), -18, -18, ...flat(8)]);
    expect(m).toHaveLength(1);
  });

  it("sensibilidade: +6 dB dispara no máximo e não dispara no mínimo", () => {
    const levels = [...flat(30), -24, -24, ...flat(10)];
    expect(run(levels, profile({ sensitivity: 1 }))).toHaveLength(1);
    expect(run(levels, profile({ sensitivity: 0 }))).toHaveLength(0);
  });

  it("dois picos a menos do intervalo mínimo viram um só; a mais, dois", () => {
    const close = [...flat(30), -18, ...flat(4), -18, ...flat(10)];
    expect(run(close)).toHaveLength(1);
    const far = [...flat(30), -18, ...flat(25), -18, ...flat(10)];
    expect(run(far)).toHaveLength(2);
  });

  it("respeita a duração mínima e máxima do perfil", () => {
    const [m] = run([...flat(30), -18, ...flat(10)], profile({ minDurationMs: 20_000 }));
    expect(m!.endTs - m!.startTs).toBeGreaterThanOrEqual(20_000);
    const [long] = run([...flat(30), ...flat(12, -18), ...flat(5)], profile({ maxDurationMs: 30_000 }));
    expect(long!.endTs - long!.startTs).toBeLessThanOrEqual(30_000);
  });

  it("guarda os valores usados na decisão (para calibrar depois)", () => {
    const [m] = run([...flat(30), -18, -18, ...flat(10)]);
    expect(m!.signals).toMatchObject({ source: "audio", meanDb: -18, baselineDb: -30 });
  });
});
