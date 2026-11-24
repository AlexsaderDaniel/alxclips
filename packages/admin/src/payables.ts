import type { Queryable } from "@alx/db";
import { monthRange } from "./format";

/**
 * Quanto se deve a cada provedor no mês. Mês corrente: previsão = gasto variável ÷ dias decorridos × dias do mês + custo fixo.
 * Mês já fechado: a previsão é o que foi gasto mais o custo fixo.
 */
export async function payablesByProvider(
  db: Queryable,
  month: string,
  now: Date,
): Promise<{ provider: string; spentMicroUsd: number; forecastMicroUsd: number }[]> {
  const { start, end, days } = monthRange(month);
  const range = [start.toISOString(), end.toISOString()];
  const spent = await db.query("SELECT provider, SUM(total_cost_micro_usd)::bigint AS v FROM cost_events WHERE occurred_at >= $1 AND occurred_at < $2 GROUP BY provider", range);
  const fixed = await db.query("SELECT provider, SUM(amount_micro_usd)::bigint AS v FROM fixed_costs WHERE month >= $1::date AND month < $2::date GROUP BY provider", range);
  const inProgress = now >= start && now < end;
  const elapsed = inProgress ? Math.max(1, now.getUTCDate()) : days;
  const providers = new Set<string>([...spent.rows.map((r) => r.provider as string), ...fixed.rows.map((r) => r.provider as string)]);
  return [...providers]
    .sort()
    .map((provider) => {
      const s = Number(spent.rows.find((r) => r.provider === provider)?.v ?? 0);
      const f = Number(fixed.rows.find((r) => r.provider === provider)?.v ?? 0);
      return { provider, spentMicroUsd: s, forecastMicroUsd: Math.round(inProgress ? (s / elapsed) * days : s) + f };
    });
}
