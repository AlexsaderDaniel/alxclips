import type { Queryable } from "@alx/db";
import { microUsdToBrlMinor, monthRange } from "./format";

async function totals(db: Queryable, from: Date, to: Date): Promise<{ revenueMinor: number; costMicroUsd: number }> {
  const range = [from.toISOString(), to.toISOString()];
  const rev = await db.query(
    `SELECT COALESCE(SUM(amount_minor),0)::bigint AS v FROM payments
     WHERE status = 'paid' AND currency = 'BRL' AND created_at >= $1 AND created_at < $2`,
    range,
  );
  const variable = await db.query("SELECT COALESCE(SUM(total_cost_micro_usd),0)::bigint AS v FROM cost_events WHERE occurred_at >= $1 AND occurred_at < $2", range);
  const fixed = await db.query("SELECT COALESCE(SUM(amount_micro_usd),0)::bigint AS v FROM fixed_costs WHERE month >= $1::date AND month < $2::date", range);
  return { revenueMinor: Number(rev.rows[0].v), costMicroUsd: Number(variable.rows[0].v) + Number(fixed.rows[0].v) };
}

/** Receita (R$), custo (US$), margem (R$, câmbio estimado) do mês e os números do mês anterior. */
export async function monthOverview(db: Queryable, month: string) {
  const { start, end, prevStart } = monthRange(month);
  const cur = await totals(db, start, end);
  const previous = await totals(db, prevStart, start);
  return { ...cur, marginMinor: cur.revenueMinor - microUsdToBrlMinor(cur.costMicroUsd), previous };
}
