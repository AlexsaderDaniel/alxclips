import type { Queryable } from "@alx/db";
import { monthRange } from "./format";

/** Custos fixos registrados no mês (os que a pessoa digita: mensalidades etc.), com id para editar e excluir. */
export async function fixedCostsOfMonth(db: Queryable, month: string): Promise<{ id: string; provider: string; item: string; amountMicroUsd: number }[]> {
  const { start, end } = monthRange(month);
  const r = await db.query(
    "SELECT id, provider, item, amount_micro_usd::bigint AS v FROM fixed_costs WHERE month >= $1::date AND month < $2::date ORDER BY provider, item",
    [start.toISOString(), end.toISOString()],
  );
  return r.rows.map((x) => ({ id: x.id as string, provider: x.provider as string, item: x.item as string, amountMicroUsd: Number(x.v) }));
}
