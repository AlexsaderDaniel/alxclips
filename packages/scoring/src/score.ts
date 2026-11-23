import type { ChatWindow } from "./types";

export type ScoringConfig = { baselineWindows: number; minMsgs: number; warmupWindows: number };
export const DEFAULT_SCORING: ScoringConfig = { baselineWindows: 60, minMsgs: 8, warmupWindows: 12 };

export type ScoredWindow = {
  score: number;
  signals: { spikeRatio: number; laughRatio: number; emoteRatio: number; baseline: number };
};

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? (s[mid] as number) : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
}

/**
 * Pontuação inicial (a calibrar com dados reais): pico de mensagens contra a mediana do próprio canal
 * (peso 0,6), proporção de risada (0,25) e de emotes (0,15).
 */
export function scoreWindow(
  history: ChatWindow[],
  current: ChatWindow,
  cfg: ScoringConfig = DEFAULT_SCORING,
): ScoredWindow {
  const baseline = Math.max(median(history.slice(-cfg.baselineWindows).map((w) => w.msgs)), 1);
  const spikeRatio = current.msgs / baseline;
  const laughRatio = current.msgs > 0 ? current.laughMsgs / current.msgs : 0;
  const emoteRatio = current.msgs > 0 ? current.emoteMsgs / current.msgs : 0;
  const signals = { spikeRatio, laughRatio, emoteRatio, baseline };
  if (history.length < cfg.warmupWindows || current.msgs < cfg.minMsgs) return { score: 0, signals };
  const spikeNorm = clamp((spikeRatio - 1) / 3, 0, 1);
  const score = 0.6 * spikeNorm + 0.25 * Math.min(laughRatio / 0.5, 1) + 0.15 * Math.min(emoteRatio / 0.5, 1);
  return { score: clamp(score, 0, 1), signals };
}

/** Maior sensibilidade, menor limite: 0 → 0,85; 0,5 → 0,625; 1 → 0,40. */
export function thresholdFor(sensitivity: number): number {
  return 0.85 - 0.45 * clamp(sensitivity, 0, 1);
}
