import { describe, expect, it } from "vitest";
import { MomentDetector, type DetectedMoment, type DetectorProfile } from "../src/detector";
import type { ScoredWindow } from "../src/score";
import type { ChatWindow } from "../src/types";

const PROFILE: DetectorProfile = {
  sensitivity: 0.5, // limite 0,625
  minDurationMs: 15_000,
  maxDurationMs: 60_000,
  padBeforeMs: 12_000,
  padAfterMs: 8_000,
  minGapMs: 60_000,
};

const win = (i: number): ChatWindow => ({ windowStart: i * 5000, windowMs: 5000, msgs: 10, uniqueChatters: 5, emoteMsgs: 0, laughMsgs: 0 });
const scored = (score: number, laughRatio = 0): ScoredWindow => ({
  score,
  signals: { spikeRatio: 5, laughRatio, emoteRatio: 0, baseline: 2 },
});

/** Alimenta janelas 0..n-1 com as pontuações dadas (padrão 0) e devolve [emitidos no push, emitidos no flush]. */
function run(
  n: number,
  scores: Record<number, number | [number, number]>,
  profile: Partial<DetectorProfile> = {},
): { pushed: DetectedMoment[]; flushed: DetectedMoment[] } {
  const d = new MomentDetector({ ...PROFILE, ...profile });
  const pushed: DetectedMoment[] = [];
  for (let i = 0; i < n; i++) {
    const v = scores[i] ?? 0;
    const [s, laugh] = Array.isArray(v) ? v : [v, 0];
    pushed.push(...d.push(win(i), scored(s, laugh)));
  }
  return { pushed, flushed: d.flush() };
}
const all = (r: { pushed: DetectedMoment[]; flushed: DetectedMoment[] }) => [...r.pushed, ...r.flushed];

describe("MomentDetector", () => {
  it("três janelas seguidas acima do limite formam um único momento", () => {
    const [m, ...rest] = all(run(30, { 10: 0.7, 11: 0.9, 12: 0.8 }));
    expect(rest).toEqual([]);
    expect(m).toMatchObject({ startTs: 10 * 5000 - 12_000, endTs: 12 * 5000 + 5000 + 8000, peakTs: 11 * 5000, score: 0.9 });
  });

  it("guarda sinais e pontuação da janela de pico", () => {
    const [m] = all(run(30, { 10: 0.7, 11: [0.9, 0.2], 12: 0.8 }));
    expect(m?.signals).toEqual({ spikeRatio: 5, laughRatio: 0.2, emoteRatio: 0, baseline: 2 });
  });

  it("estende o fim quando o momento ficaria menor que a duração mínima", () => {
    const [m] = all(run(30, { 10: 0.8 }, { padBeforeMs: 2000, padAfterMs: 2000 }));
    expect(m?.startTs).toBe(50_000 - 2000);
    expect((m?.endTs ?? 0) - (m?.startTs ?? 0)).toBe(15_000);
  });

  it("recorta o que passa da duração máxima mantendo o pico (2/3 antes, 1/3 depois)", () => {
    const scores: Record<number, number> = {};
    for (let i = 10; i < 30; i++) scores[i] = 0.7 + i * 0.001; // 20 janelas, pico na última
    const [m, ...rest] = all(run(40, scores));
    expect(rest).toEqual([]);
    expect((m?.endTs ?? 0) - (m?.startTs ?? 0)).toBe(60_000);
    expect(m?.peakTs).toBe(29 * 5000);
    expect((m?.peakTs ?? 0) - (m?.startTs ?? 0)).toBe(40_000);
  });

  it("funde picos a menos de minGapMs e fica com o de maior pontuação", () => {
    const [m, ...rest] = all(run(40, { 10: 0.7, 16: 0.95 })); // picos em 50 s e 80 s
    expect(rest).toEqual([]);
    expect(m).toMatchObject({ peakTs: 16 * 5000, score: 0.95, startTs: 10 * 5000 - 12_000, endTs: 16 * 5000 + 5000 + 8000 });
  });

  it("emite dois momentos quando os picos distam pelo menos minGapMs", () => {
    const ms = all(run(60, { 10: 0.8, 22: 0.8 })); // 50 s e 110 s: 60 s de distância
    expect(ms.map((m) => m.peakTs)).toEqual([50_000, 110_000]);
  });

  it("só emite pelo push depois que o intervalo mínimo passou", () => {
    // pico em 50 s: só pode ser emitido quando uma janela começa em >= 110 s (índice 22)
    expect(run(22, { 10: 0.8 }).pushed).toEqual([]);
    expect(run(23, { 10: 0.8 }).pushed).toHaveLength(1);
  });

  it("flush devolve o momento ainda em espera ou aberto", () => {
    expect(run(11, { 10: 0.8 }).flushed).toHaveLength(1);
  });

  it("chat alto e sustentado (raid) não vira dezenas de momentos", () => {
    const scores: Record<number, number> = {};
    for (let i = 0; i < 40; i++) scores[i] = i % 4 === 3 ? 0 : 0.7 + (i % 7) * 0.01; // 200 s: 3 altas e 1 baixa
    const ms = all(run(40, scores));
    expect(ms.length).toBeGreaterThanOrEqual(1);
    expect(ms.length).toBeLessThanOrEqual(4);
    for (let i = 1; i < ms.length; i++) expect((ms[i]?.peakTs ?? 0) - (ms[i - 1]?.peakTs ?? 0)).toBeGreaterThanOrEqual(60_000);
    for (const m of ms) expect(m.endTs - m.startTs).toBeLessThanOrEqual(60_000);
  });

  it("nada acima do limite não gera momento; o limite exato conta", () => {
    expect(all(run(30, { 10: 0.6249 }))).toEqual([]);
    expect(all(run(30, { 10: 0.625 }))).toHaveLength(1);
  });

  it("motivo 'laughter' quando a risada passa de 40% no pico, senão 'chat_spike'", () => {
    expect(all(run(30, { 10: [0.8, 0.5] }))[0]?.reason).toBe("laughter");
    expect(all(run(30, { 10: [0.8, 0.1] }))[0]?.reason).toBe("chat_spike");
  });
});
