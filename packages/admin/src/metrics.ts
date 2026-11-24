import type { Queryable } from "@alx/db";
import { microUsdToBrlMinor } from "./format";

const nearestRank = (sorted: number[], p: number): number => sorted[Math.min(sorted.length, Math.max(1, Math.ceil(p * sorted.length))) - 1] as number;

/** As cinco métricas do PRD para o critério de passagem do beta (null quando não há dados). */
export async function phase1Metrics(db: Queryable, range: { from: Date; to: Date }) {
  if (!(range.from < range.to)) throw new Error("O início do período deve ser anterior ao fim.");
  const r = [range.from.toISOString(), range.to.toISOString()];

  // tempo até o primeiro corte, por monitor iniciado no período
  const first = (
    await db.query(
      `SELECT extract(epoch FROM (MIN(x.created_at) - m.started_at))::float AS sec
       FROM monitors m JOIN moments x ON x.monitor_id = m.id
       WHERE m.started_at >= $1 AND m.started_at < $2 GROUP BY m.id, m.started_at`,
      r,
    )
  ).rows.map((x) => Number(x.sec)).sort((a, b) => a - b);

  // aprovação: decididos no período
  const dec = (
    await db.query(
      `SELECT count(*) FILTER (WHERE state = 'approved')::int AS ok, count(*) FILTER (WHERE state IN ('approved','discarded'))::int AS decided
       FROM moments WHERE decided_at >= $1 AND decided_at < $2`,
      r,
    )
  ).rows[0];

  // exportação: dos aprovados no período, quantos têm um export pronto
  const exp = (
    await db.query(
      `SELECT count(*)::int AS approved,
              count(*) FILTER (WHERE EXISTS (SELECT 1 FROM projects p JOIN exports e ON e.project_id = p.id WHERE p.moment_id = m.id AND e.state = 'done'))::int AS exported
       FROM moments m WHERE m.state = 'approved' AND m.decided_at >= $1 AND m.decided_at < $2`,
      r,
    )
  ).rows[0];

  // custo por hora monitorada
  const c = (
    await db.query(
      `SELECT COALESCE(SUM(total_cost_micro_usd) FILTER (WHERE service IN ('monitor_hour','cut_second','render_second')),0)::bigint AS cost,
              COALESCE(SUM(units) FILTER (WHERE service = 'monitor_hour'),0)::float AS hours,
              COALESCE(SUM(total_cost_micro_usd),0)::bigint AS total
       FROM cost_events WHERE occurred_at >= $1 AND occurred_at < $2`,
      r,
    )
  ).rows[0];
  const rev = Number(
    (await db.query("SELECT COALESCE(SUM(amount_minor),0)::bigint AS v FROM payments WHERE status = 'paid' AND currency = 'BRL' AND created_at >= $1 AND created_at < $2", r)).rows[0].v,
  );
  const total = Number(c.total);

  return {
    timeToFirstCutSec: first.length ? { p50: nearestRank(first, 0.5), p90: nearestRank(first, 0.9) } : null,
    approvalRate: dec.decided > 0 ? dec.ok / dec.decided : null,
    exportRate: exp.approved > 0 ? exp.exported / exp.approved : null,
    costPerMonitoredHourMicroUsd: c.hours > 0 ? Math.round(Number(c.cost) / c.hours) : null,
    grossMarginMinor: rev === 0 && total === 0 ? null : rev - microUsdToBrlMinor(total),
  };
}
