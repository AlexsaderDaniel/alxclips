import type { Queryable } from "@alx/db";
import { monthRange } from "./format";

export type RecurringCost = { id: string; name: string; amountMinor: number; dueDay: number | null; estimated: boolean };

/** Despesas fixas (em centavos de real) que valem no mês: começaram nele ou antes e não terminaram. Por dia de pagamento. */
export async function recurringCostsOfMonth(db: Queryable, month: string): Promise<RecurringCost[]> {
  const first = monthRange(month).start.toISOString().slice(0, 10);
  const r = await db.query(
    `SELECT id, name, amount_minor::bigint AS v, due_day, estimated FROM recurring_costs
     WHERE from_month <= $1::date AND (until_month IS NULL OR until_month >= $1::date)
     ORDER BY due_day NULLS LAST, name`,
    [first],
  );
  return r.rows.map((x) => ({ id: x.id as string, name: x.name as string, amountMinor: Number(x.v), dueDay: (x.due_day as number | null) ?? null, estimated: x.estimated as boolean }));
}
