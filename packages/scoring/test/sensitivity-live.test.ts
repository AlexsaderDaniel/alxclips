import { describe, expect, it } from "vitest";
import { AudioPeakDetector } from "../src/audio";
import { MomentDetector, type DetectorProfile } from "../src/detector";

const profile = (sensitivity: number): DetectorProfile => ({
  sensitivity, minDurationMs: 5_000, maxDurationMs: 60_000, padBeforeMs: 0, padAfterMs: 0, minGapMs: 1_000,
});

describe("trocar a sensibilidade com o monitor rodando", () => {
  it("MomentDetector: a mesma pontuação (0,6) não vira corte com sensibilidade 0 e vira depois de subir para 1", () => {
    const win = (i: number) => ({ windowStart: 1_000_000 + i * 5000, windowMs: 5000, msgs: 20, uniqueChatters: 5, emoteMsgs: 0, laughMsgs: 0 });
    const scored = { score: 0.6, signals: { spikeRatio: 3, laughRatio: 0, emoteRatio: 0, baseline: 5 } };
    const d = new MomentDetector(profile(0));
    expect([...d.push(win(0), scored), ...d.push(win(1), { ...scored, score: 0 }), ...d.flush()]).toEqual([]);
    d.setSensitivity(1);
    const out = [...d.push(win(2), scored), ...d.push(win(3), { ...scored, score: 0 }), ...d.flush()];
    expect(out).toHaveLength(1);
  });

  it("AudioPeakDetector: +6 dB sustentado só dispara depois de subir a sensibilidade", () => {
    const T0 = 1_700_000_000_000;
    const seg = (i: number, meanDb: number) => ({ startTs: T0 + i * 4000, endTs: T0 + (i + 1) * 4000, meanDb });
    const d = new AudioPeakDetector({ ...profile(0), minDurationMs: 15_000, padBeforeMs: 12_000, padAfterMs: 8_000, minGapMs: 60_000 });
    const out = [];
    for (let i = 0; i < 30; i++) out.push(...d.push(seg(i, -30)));
    out.push(...d.push(seg(30, -24)), ...d.push(seg(31, -24)));
    for (let i = 32; i < 40; i++) out.push(...d.push(seg(i, -30)));
    expect([...out, ...d.flush()]).toEqual([]);
    d.setSensitivity(1);
    out.length = 0;
    out.push(...d.push(seg(40, -24)), ...d.push(seg(41, -24)));
    for (let i = 42; i < 50; i++) out.push(...d.push(seg(i, -30)));
    expect([...out, ...d.flush()]).toHaveLength(1);
  });

  it("valores fora de 0 a 1 são limitados", () => {
    const d = new MomentDetector(profile(0.5));
    expect(() => d.setSensitivity(7)).not.toThrow();
    expect(() => d.setSensitivity(-3)).not.toThrow();
  });
});
