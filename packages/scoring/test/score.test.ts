import { describe, expect, it } from "vitest";
import { scoreWindow, thresholdFor } from "../src/score";
import type { ChatWindow } from "../src/types";

const win = (msgs: number, laugh = 0, emote = 0, i = 0): ChatWindow => ({
  windowStart: i * 5000,
  windowMs: 5000,
  msgs,
  uniqueChatters: Math.min(msgs, 5),
  emoteMsgs: emote,
  laughMsgs: laugh,
});
const flat = (n: number, msgs: number): ChatWindow[] => Array.from({ length: n }, (_, i) => win(msgs, 0, 0, i));

describe("scoreWindow", () => {
  it("chat plano não pontua", () => {
    expect(scoreWindow(flat(12, 2), win(2)).score).toBe(0);
  });

  it("não pontua durante o aquecimento (menos de 12 janelas de histórico)", () => {
    expect(scoreWindow(flat(11, 2), win(14, 7, 7)).score).toBe(0);
  });

  it("pico forte com risada e emotes chega perto de 1", () => {
    const r = scoreWindow(flat(12, 2), win(14, 7, 7));
    expect(r.score).toBeGreaterThanOrEqual(0.95);
    expect(r.signals).toMatchObject({ baseline: 2, spikeRatio: 7, laughRatio: 0.5, emoteRatio: 0.5 });
  });

  it("o mesmo pico sem risada nem emote fica perto de 0,6", () => {
    const { score } = scoreWindow(flat(12, 2), win(14));
    expect(score).toBeGreaterThanOrEqual(0.55);
    expect(score).toBeLessThanOrEqual(0.65);
  });

  it("abaixo de 8 mensagens a pontuação é 0, mas os sinais continuam calculados", () => {
    const r = scoreWindow(flat(12, 1), win(7));
    expect(r.score).toBe(0);
    expect(r.signals.spikeRatio).toBe(7);
  });

  it("canal silencioso: a linha de base nunca é menor que 1 (sem divisão por zero)", () => {
    const r = scoreWindow(flat(12, 0), win(10));
    expect(r.signals.baseline).toBe(1);
    expect(Number.isFinite(r.score)).toBe(true);
    expect(r.score).toBeGreaterThan(0);
  });

  it("usa só as últimas 60 janelas de histórico", () => {
    const history = [...flat(40, 100), ...flat(60, 2)];
    expect(scoreWindow(history, win(14)).signals.baseline).toBe(2);
  });

  it("usa a mediana, não a média (um pico antigo não distorce a base)", () => {
    const history = [...flat(11, 2), win(200)];
    expect(scoreWindow(history, win(14)).signals.baseline).toBe(2);
  });

  it("não altera o histórico recebido", () => {
    const history = [win(5), win(1), win(9), ...flat(10, 3)];
    const copy = history.map((w) => ({ ...w }));
    scoreWindow(history, win(14));
    expect(history).toEqual(copy);
  });

  it("aceita configuração própria", () => {
    const r = scoreWindow(flat(3, 2), win(14), { baselineWindows: 60, minMsgs: 8, warmupWindows: 3 });
    expect(r.score).toBeGreaterThan(0);
  });
});

describe("thresholdFor", () => {
  it("sensibilidade maior baixa o limite", () => {
    expect(thresholdFor(0.5)).toBeCloseTo(0.625, 10);
    expect(thresholdFor(1)).toBeCloseTo(0.4, 10);
    expect(thresholdFor(0)).toBeCloseTo(0.85, 10);
  });

  it("limita a sensibilidade ao intervalo 0..1", () => {
    expect(thresholdFor(1.5)).toBeCloseTo(0.4, 10);
    expect(thresholdFor(-1)).toBeCloseTo(0.85, 10);
  });
});
