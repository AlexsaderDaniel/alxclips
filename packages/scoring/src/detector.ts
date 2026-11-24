import { thresholdFor, type ScoredWindow } from "./score";
import type { ChatWindow } from "./types";

export type DetectorProfile = {
  sensitivity: number;
  minDurationMs: number;
  maxDurationMs: number;
  padBeforeMs: number;
  padAfterMs: number;
  minGapMs: number;
  /** Motivo fixo dos momentos (usado pelo detector de volume); sem isso, vale chat ou risada. */
  reason?: DetectedMoment["reason"];
};

export type DetectedMoment = {
  startTs: number;
  endTs: number;
  peakTs: number;
  score: number;
  reason: "chat_spike" | "laughter" | "hype";
  signals: ScoredWindow["signals"] & Record<string, unknown>;
};

type Entry = { w: ChatWindow; s: ScoredWindow };

/**
 * Janelas consecutivas acima do limite formam uma "corrida"; ao terminar, ela vira um momento.
 * Momentos cujos picos ficam a menos de minGapMs são fundidos (vale o pico de maior pontuação), e um momento
 * só é emitido quando já não pode mais ser fundido com o próximo.
 */
export class MomentDetector {
  private open: Entry[] | null = null;
  private held: DetectedMoment | null = null;

  constructor(private p: DetectorProfile) {}

  /** Troca a sensibilidade com o monitor rodando (vale a partir da próxima janela). */
  setSensitivity(sensitivity: number): void {
    this.p = { ...this.p, sensitivity: Math.min(1, Math.max(0, sensitivity)) };
  }

  push(w: ChatWindow, s: ScoredWindow): DetectedMoment[] {
    const out: DetectedMoment[] = [];
    if (s.score >= thresholdFor(this.p.sensitivity)) {
      (this.open ??= []).push({ w, s });
    } else if (this.open) {
      this.absorb(this.toMoment(this.open), out);
      this.open = null;
    }
    if (!this.open && this.held && w.windowStart >= this.held.peakTs + this.p.minGapMs) {
      out.push(this.held);
      this.held = null;
    }
    return out;
  }

  flush(): DetectedMoment[] {
    const out: DetectedMoment[] = [];
    if (this.open) {
      this.absorb(this.toMoment(this.open), out);
      this.open = null;
    }
    if (this.held) {
      out.push(this.held);
      this.held = null;
    }
    return out;
  }

  private absorb(m: DetectedMoment, out: DetectedMoment[]): void {
    const held = this.held;
    if (!held) {
      this.held = m;
      return;
    }
    if (Math.abs(m.peakTs - held.peakTs) >= this.p.minGapMs) {
      out.push(held);
      this.held = m;
      return;
    }
    const best = m.score > held.score ? m : held;
    const [startTs, endTs] = this.fit(Math.min(held.startTs, m.startTs), Math.max(held.endTs, m.endTs), best.peakTs);
    this.held = { ...best, startTs, endTs };
  }

  private toMoment(run: Entry[]): DetectedMoment {
    const peak = run.reduce((best, e) => (e.s.score > best.s.score ? e : best));
    const last = run[run.length - 1] as Entry;
    const [startTs, endTs] = this.fit(
      (run[0] as Entry).w.windowStart - this.p.padBeforeMs,
      last.w.windowStart + last.w.windowMs + this.p.padAfterMs,
      peak.w.windowStart,
    );
    return {
      startTs,
      endTs,
      peakTs: peak.w.windowStart,
      score: peak.s.score,
      reason: this.p.reason ?? (peak.s.signals.laughRatio >= 0.4 ? "laughter" : "chat_spike"),
      signals: peak.s.signals,
    };
  }

  /** Ajusta a duração: estende o fim se curta; se longa, recorta mantendo o pico (2/3 antes, 1/3 depois). */
  private fit(start: number, end: number, peak: number): [number, number] {
    const { minDurationMs: min, maxDurationMs: max } = this.p;
    const dur = end - start;
    if (dur > max) {
      const s = Math.max(start, peak - Math.round((max * 2) / 3));
      return [s, s + max];
    }
    if (dur < min) return [start, start + min];
    return [start, end];
  }
}
