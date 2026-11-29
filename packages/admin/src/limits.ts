import type { Queryable } from "@alx/db";
import { formatUsd } from "./format";

export { checkPaused } from "@alx/credits";

function period(kind: "day" | "month", now: Date): { start: Date; end: Date; key: string; label: string } {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  if (kind === "day") {
    const start = new Date(Date.UTC(y, m, now.getUTCDate()));
    return { start, end: new Date(start.getTime() + 86_400_000), key: `day:${start.toISOString().slice(0, 10)}`, label: "do dia" };
  }
  const start = new Date(Date.UTC(y, m, 1));
  return { start, end: new Date(Date.UTC(y, m + 1, 1)), key: `month:${start.toISOString().slice(0, 7)}`, label: "do mês" };
}

/**
 * Compara o gasto de cada período com os limites. `alert` grava um aviso (uma vez por período);
 * `pause` cria uma pausa que vale até o fim do período. Rodada pelo worker a cada minuto.
 */
export async function evaluateLimits(db: Queryable, now: Date): Promise<{ alerts: number; pauses: number }> {
  const limits = (await db.query("SELECT id, scope, provider, user_id, period, limit_micro_usd::bigint AS lim, action FROM cost_limits")).rows;
  let alerts = 0;
  let pauses = 0;
  for (const l of limits) {
    const p = period(l.period, now);
    const spent = Number(
      (
        await db.query(
          `SELECT COALESCE(SUM(total_cost_micro_usd),0)::bigint AS v FROM cost_events
           WHERE occurred_at >= $1 AND occurred_at < $2
             AND ($3 <> 'user' OR user_id = $4) AND ($3 <> 'provider' OR provider = $5)`,
          [p.start.toISOString(), p.end.toISOString(), l.scope, l.user_id, l.provider],
        )
      ).rows[0].v,
    );
    const limit = Number(l.lim);
    if (spent < limit) continue;
    if (l.action === "alert") {
      const target = `${l.id}:${p.key}`;
      const ins = await db.query(
        `INSERT INTO audit_log (action, target_type, target_id, data)
         SELECT 'cost_alert', 'cost_limit', $1::text, $2::jsonb
         WHERE NOT EXISTS (SELECT 1 FROM audit_log WHERE action = 'cost_alert' AND target_id = $1::text)`,
        [target, JSON.stringify({ scope: l.scope, period: l.period, limitMicroUsd: limit, spentMicroUsd: spent, userId: l.user_id, provider: l.provider })],
      );
      alerts += ins.rowCount ?? 0;
    } else {
      const ins = await db.query(
        `INSERT INTO pauses (scope, provider, user_id, reason, limit_id, period_key, period_end)
         VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (limit_id, period_key) WHERE limit_id IS NOT NULL DO NOTHING`,
        [l.scope, l.provider, l.user_id, `Limite de custo ${p.label} (${formatUsd(limit)}) atingido.`, l.id, p.key, p.end.toISOString()],
      );
      pauses += ins.rowCount ?? 0;
    }
  }
  return { alerts, pauses };
}

/** Libera uma pausa à mão (vale para o resto do período) e registra quem liberou. */
export async function releasePause(db: Queryable, pauseId: string, actorUserId: string): Promise<void> {
  const r = await db.query("UPDATE pauses SET released_at = now() WHERE id = $1 AND released_at IS NULL RETURNING id", [pauseId]);
  if (!r.rowCount) return;
  await db.query("INSERT INTO audit_log (actor_user_id, action, target_type, target_id) VALUES ($1,'pause_released','pause',$2)", [actorUserId, pauseId]);
}
