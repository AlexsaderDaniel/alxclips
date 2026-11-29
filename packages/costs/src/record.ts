import type { Queryable } from "@alx/db";

export type CostEventInput = {
  provider: string;
  service: string;
  unit: string;
  units: number;
  unitCostUsd: number;
  userId?: string;
  monitorId?: string;
  jobId?: string;
  idempotencyKey: string;
  priceSource?: "list_price" | "invoice";
  metadata?: Record<string, unknown>;
  /** Quando o uso aconteceu (padrão: agora). Decide em qual ciclo do plano as horas contam. */
  occurredAt?: Date;
};

/** Grava um custo no livro. Repetir a mesma idempotencyKey não duplica. */
export async function recordCost(db: Queryable, e: CostEventInput): Promise<{ id: number; duplicate: boolean }> {
  if (!(e.units >= 0)) throw new Error("units deve ser >= 0");
  if (!(e.unitCostUsd >= 0)) throw new Error("unitCostUsd deve ser >= 0");
  const total = Math.round(e.units * e.unitCostUsd * 1e6);
  const ins = await db.query(
    `INSERT INTO cost_events (provider, service, unit, units, unit_cost_usd, total_cost_micro_usd, price_source,
                              user_id, monitor_id, job_id, idempotency_key, metadata, occurred_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,COALESCE($13::timestamptz, now()))
     ON CONFLICT (idempotency_key) DO NOTHING RETURNING id`,
    [
      e.provider, e.service, e.unit, e.units, e.unitCostUsd, total, e.priceSource ?? "list_price",
      e.userId ?? null, e.monitorId ?? null, e.jobId ?? null, e.idempotencyKey, JSON.stringify(e.metadata ?? {}), e.occurredAt ?? null,
    ],
  );
  if (ins.rows[0]) return { id: Number(ins.rows[0].id), duplicate: false };
  const existing = await db.query("SELECT id FROM cost_events WHERE idempotency_key = $1", [e.idempotencyKey]);
  return { id: Number(existing.rows[0].id), duplicate: true };
}
