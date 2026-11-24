import type { Queryable } from "@alx/db";
import { microUsdToBrlMinor, monthRange } from "./format";

/** Custo, receita e margem por cliente no mês; quem dá prejuízo vem primeiro. */
export async function usageByUser(db: Queryable, month: string) {
  const { start, end } = monthRange(month);
  const rows = (
    await db.query(
      `SELECT u.user_id,
              COALESCE((SELECT SUM(total_cost_micro_usd) FROM cost_events c WHERE c.user_id = u.user_id AND c.occurred_at >= $1 AND c.occurred_at < $2),0)::bigint AS cost,
              COALESCE((SELECT SUM(amount_minor) FROM payments p WHERE p.user_id = u.user_id AND p.status = 'paid' AND p.currency = 'BRL' AND p.created_at >= $1 AND p.created_at < $2),0)::bigint AS revenue
       FROM (SELECT user_id FROM cost_events WHERE user_id IS NOT NULL AND occurred_at >= $1 AND occurred_at < $2
             UNION SELECT user_id FROM payments WHERE created_at >= $1 AND created_at < $2) u`,
      [start.toISOString(), end.toISOString()],
    )
  ).rows;
  return rows
    .map((r) => {
      const costMicroUsd = Number(r.cost);
      const revenueMinor = Number(r.revenue);
      const marginMinor = revenueMinor - microUsdToBrlMinor(costMicroUsd);
      return { userId: r.user_id as string, costMicroUsd, revenueMinor, marginMinor, negative: marginMinor < 0 };
    })
    .sort((a, b) => a.marginMinor - b.marginMinor);
}
