import type { Pool } from "pg";
import { AudioPeakDetector, type DetectedMoment, type DetectorProfile } from "@alx/scoring";

export type MomentNotifier = (momentId: string) => Promise<void>;

/**
 * Detector por volume ligado à gravação: recebe o volume de cada segmento gravado, grava os picos como
 * momentos e avisa quem corta e publica. Um erro num momento não interrompe os segmentos seguintes.
 */
export function makeAudioPipeline(o: {
  pool: Pool;
  monitorId: string;
  source: "buffer" | "official_clip" | "chat_only";
  profile: DetectorProfile;
  onMoment: MomentNotifier;
  /** Antes de criar cada momento: false = limite de cortes por hora do plano atingido. */
  allow?: () => Promise<boolean>;
  /** false = detecção por volume desligada: o detector continua recebendo os segmentos (linha de base aquecida), mas nada é gravado. */
  enabled?: () => boolean;
  log?: (line: string) => void;
}) {
  const detector = new AudioPeakDetector(o.profile);
  let chain: Promise<void> = Promise.resolve();

  const save = async (m: DetectedMoment) => {
    if (o.allow && !(await o.allow())) {
      o.log?.("momento por volume descartado: limite de cortes por hora do plano");
      return;
    }
    const r = await o.pool.query(
      `INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, signals, source)
       VALUES ($1, to_timestamp($2::double precision / 1000), to_timestamp($3::double precision / 1000),
               to_timestamp($4::double precision / 1000), $5, $6, $7, $8) RETURNING id`,
      [o.monitorId, m.startTs, m.endTs, m.peakTs, m.score, m.reason, JSON.stringify(m.signals), o.source],
    );
    o.log?.(`momento por volume: pontuação ${m.score.toFixed(2)} (+${Number(m.signals.deltaDb ?? 0).toFixed(1)} dB)`);
    await o.onMoment(r.rows[0].id as string);
  };
  const enqueue = (moments: DetectedMoment[]) => {
    for (const m of moments) {
      if (o.enabled && !o.enabled()) continue;
      chain = chain.then(() => save(m)).catch((err) => o.log?.(`volume: ${(err as Error).message}`));
    }
  };

  return {
    /** Troca a sensibilidade com o monitor rodando. */
    setSensitivity(sensitivity: number): void {
      detector.setSensitivity(sensitivity);
    },
    onSegment(seg: { startTs: number; endTs: number; meanDb: number | null; maxDb?: number | null }): void {
      if (seg.meanDb === null) return;
      enqueue(detector.push({ startTs: seg.startTs, endTs: seg.endTs, meanDb: seg.meanDb, ...(seg.maxDb == null ? {} : { maxDb: seg.maxDb }) }));
    },
    async flush(): Promise<void> {
      enqueue(detector.flush());
      await chain;
    },
  };
}

const MANUAL_MAX_AGE = "30 minutes";

/**
 * Pega os cortes manuais ("Cortar agora") que o site gravou para este monitor e ainda não foram cortados.
 * Cada um é entregue uma vez; se a entrega falha, tenta de novo na rodada seguinte.
 */
export function makeManualClipPoller(o: { pool: Pool; monitorId: string; onMoment: MomentNotifier; log?: (line: string) => void }) {
  const done = new Set<string>();
  return async function poll(): Promise<void> {
    const rows = (
      await o.pool.query(
        `SELECT m.id FROM moments m
         WHERE m.monitor_id = $1 AND m.reason = 'manual' AND m.state = 'pending' AND m.created_at > now() - $2::interval
           AND NOT EXISTS (SELECT 1 FROM projects p WHERE p.moment_id = m.id)
         ORDER BY m.created_at`,
        [o.monitorId, MANUAL_MAX_AGE],
      )
    ).rows as { id: string }[];
    for (const { id } of rows) {
      if (done.has(id)) continue;
      try {
        await o.onMoment(id);
        done.add(id);
      } catch (err) {
        o.log?.(`corte manual ${id}: ${(err as Error).message}`);
      }
    }
  };
}
