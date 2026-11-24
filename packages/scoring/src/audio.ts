import { MomentDetector, type DetectedMoment, type DetectorProfile } from "./detector";

/** Volume médio (dB) de um segmento de vídeo gravado. */
export type AudioSegment = {
  startTs: number;
  endTs: number;
  meanDb: number;
  /** Pico (dB) do segmento. Com ele dá para descartar som seco (tosse, batida); sem ele a trava não atua. */
  maxDb?: number;
};

export type AudioConfig = {
  baselineSegments: number;
  warmupSegments: number;
  silenceDb: number;
  /** Volume médio mínimo (dB) para contar como pico: de silêncio para voz normal não é reação. */
  minLevelDb: number;
  /** Diferença máxima pico menos média (dB): acima disso o som é seco (tosse, batida), não voz sustentada. */
  maxCrestDb: number;
  /** Segmentos seguidos acima do limite para valer (2 segmentos = 8 s; tosse e estalo duram menos). */
  minRunSegments: number;
  /** Fração do histórico usada como "volume em que ele costuma falar" (0,9 = os 10% mais altos). A mediana pegava o silêncio de fundo. */
  baselinePercentile: number;
  /** Volume (dB) abaixo do qual a linha de base nunca desce: fala normal de streamer quieto não é pico em relação ao silêncio. */
  speechFloorDb: number;
};
/** Valores iniciais: a calibrar com lives reais. */
export const DEFAULT_AUDIO: AudioConfig = { baselineSegments: 60, warmupSegments: 15, silenceDb: -60, minLevelDb: -40, maxCrestDb: 22, minRunSegments: 2, baselinePercentile: 0.9, speechFloorDb: -34 };

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function percentile(xs: number[], q: number): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(clamp(q, 0, 1) * (s.length - 1) + 0.5))] as number;
}

/** Salto de volume (dB) que conta como pico: 12 dB na menor sensibilidade, 4 dB na maior. A calibrar com lives reais. */
export const thresholdDbFor = (sensitivity: number): number => 12 - 8 * clamp(sensitivity, 0, 1);

// pontuação 0,5 = exatamente no limite; o detector interno usa o limite correspondente
const INTERNAL_SENSITIVITY = 0.78; // limite do detector (score.ts: 0,85 - 0,45 * 0,78 ≈ 0,499)

/**
 * Detecta picos de volume (grito, risada, reação forte) sem depender do chat: compara o volume de cada segmento
 * com o volume em que o streamer costuma falar (percentil alto dos anteriores, com um piso). Funciona para canais pequenos. A fusão de picos próximos e os limites de duração
 * são os mesmos do detector por chat.
 */
export class AudioPeakDetector {
  private history: number[] = [];
  private inRun = false;
  private pending: { w: Parameters<MomentDetector["push"]>[0]; s: Parameters<MomentDetector["push"]>[1] } | null = null;
  private readonly inner: MomentDetector;

  constructor(
    private p: DetectorProfile,
    private readonly cfg: AudioConfig = DEFAULT_AUDIO,
  ) {
    this.inner = new MomentDetector({ ...p, sensitivity: INTERNAL_SENSITIVITY, reason: "hype" });
  }

  /** Troca a sensibilidade com o monitor rodando (o limite em dB muda a partir do próximo segmento). */
  setSensitivity(sensitivity: number): void {
    this.p = { ...this.p, sensitivity: clamp(sensitivity, 0, 1) };
  }

  push(seg: AudioSegment): DetectedMoment[] {
    const silent = seg.meanDb <= this.cfg.silenceDb;
    // "normal" = o volume em que ele costuma falar (percentil alto), nunca abaixo do piso de fala: assim, quem fica calado
    // e depois fala algo comum não gera corte; só o que passa bem da fala habitual dele conta como pico
    const baselineDb = this.history.length
      ? Math.max(percentile(this.history.slice(-this.cfg.baselineSegments), this.cfg.baselinePercentile), this.cfg.speechFloorDb)
      : seg.meanDb;
    const delta = seg.meanDb - baselineDb;
    const thr = thresholdDbFor(this.p.sensitivity);
    const warm = this.history.length >= this.cfg.warmupSegments;
    const crestDb = seg.maxDb === undefined ? undefined : seg.maxDb - seg.meanDb;
    const loudEnough = seg.meanDb >= this.cfg.minLevelDb;
    const sustainedSound = crestDb === undefined || crestDb <= this.cfg.maxCrestDb;
    const score = silent || !warm || !loudEnough || !sustainedSound ? 0 : clamp((0.5 * delta) / thr, 0, 1);
    if (!silent) this.history.push(seg.meanDb);
    if (this.history.length > this.cfg.baselineSegments * 2) this.history.splice(0, this.history.length - this.cfg.baselineSegments);

    const w = { windowStart: seg.startTs, windowMs: seg.endTs - seg.startTs, msgs: 0, uniqueChatters: 0, emoteMsgs: 0, laughMsgs: 0 };
    const s = {
      score,
      signals: { spikeRatio: delta, laughRatio: 0, emoteRatio: 0, baseline: baselineDb, source: "audio", meanDb: seg.meanDb, baselineDb, deltaDb: delta, ...(crestDb === undefined ? {} : { crestDb }) } as DetectedMoment["signals"],
    };
    // um segmento alto sozinho fica em espera: só vale se o seguinte também for alto (som sustentado)
    const loud = score >= 0.5;
    if (!loud) {
      this.pending = null;
      this.inRun = false;
      return this.inner.push(w, s);
    }
    if (this.inRun || this.cfg.minRunSegments <= 1) return this.inner.push(w, s);
    if (!this.pending) {
      this.pending = { w, s };
      return [];
    }
    const out = [...this.inner.push(this.pending.w, this.pending.s), ...this.inner.push(w, s)];
    this.pending = null;
    this.inRun = true;
    return out;
  }

  flush(): DetectedMoment[] {
    this.pending = null; // um estalo isolado no fim não vira momento
    this.inRun = false;
    return this.inner.flush();
  }
}
