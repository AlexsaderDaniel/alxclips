import type { Pool } from "pg";
import type { MomentView } from "@alx/db";

export type CutOutcome = { assetId: string; projectId: string } | { expired: true } | { error: string };

export type MomentHookDeps = {
  pool: Pool;
  mode: "buffer" | "official_clip" | "chat_only";
  adjustMarginMs: number;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  publish: (userId: string, view: MomentView) => Promise<void>;
  cut: (momentId: string) => Promise<CutOutcome>;
  log?: (line: string) => void;
  /** Folga depois da margem para o último segmento chegar ao S3. */
  slackMs?: number;
};

export async function loadMomentView(pool: Pool, momentId: string): Promise<MomentView> {
  const r = (
    await pool.query(
      `SELECT m.id, m.monitor_id, m.score::float AS score, m.reason, m.state,
              floor(extract(epoch FROM m.start_ts) * 1000)::bigint AS s, floor(extract(epoch FROM m.end_ts) * 1000)::bigint AS e,
              mo.channel_login,
              (SELECT a.id FROM projects p JOIN assets a ON a.project_id = p.id WHERE p.moment_id = m.id LIMIT 1) AS asset_id
       FROM moments m JOIN monitors mo ON mo.id = m.monitor_id WHERE m.id = $1`,
      [momentId],
    )
  ).rows[0];
  if (!r) throw new Error(`Momento ${momentId} não existe`);
  return {
    id: r.id, monitorId: r.monitor_id, score: r.score, reason: r.reason, state: r.state,
    startTs: Number(r.s), endTs: Number(r.e), channelLogin: r.channel_login, ...(r.asset_id ? { assetId: r.asset_id } : {}),
  };
}

/**
 * Gancho de `runWatch`: avisa o usuário na hora e corta o vídeo em segundo plano
 * (o laço do chat não espera o corte).
 */
export function makeMomentHook(d: MomentHookDeps) {
  const log = d.log ?? (() => undefined);
  const pending = new Set<Promise<void>>();

  async function cutInBackground(userId: string, momentId: string, endTs: number): Promise<void> {
    try {
      if (d.mode === "buffer") {
        const wait = endTs + d.adjustMarginMs + (d.slackMs ?? 10_000) - d.now();
        if (wait > 0) await d.sleep(wait);
      }
      const out = await d.cut(momentId);
      if ("error" in out) {
        log(`momento ${momentId}: corte não feito (${out.error})`);
        return;
      }
      const fresh = await loadMomentView(d.pool, momentId);
      await d.publish(userId, "expired" in out ? { ...fresh, state: "expired" } : { ...fresh, assetId: out.assetId });
    } catch (err) {
      log(`momento ${momentId}: falha no corte: ${(err as Error).message}`);
    }
  }

  return {
    async onMoment(_pool: Pool, monitor: { id: string; userId: string; channelId: string; channelLogin: string }, momentId: string): Promise<void> {
      const view = await loadMomentView(d.pool, momentId);
      await d.publish(monitor.userId, view);
      if (d.mode === "chat_only") return;
      const task = cutInBackground(monitor.userId, momentId, view.endTs).finally(() => pending.delete(task));
      pending.add(task);
    },
    /** Espera os cortes em andamento (encerramento limpo e testes). */
    async drain(): Promise<void> {
      await Promise.all([...pending]);
    },
  };
}