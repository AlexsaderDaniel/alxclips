import type { Queryable } from "@alx/db";
import { syncPlanCredits } from "@alx/credits";
import { MpError } from "./mp";
import { REFUND_DAYS, type BillingDeps } from "./rules";
import { markCancelled, withUserLock } from "./sync";

/** Para de cobrar; o plano vale até o fim do período pago. Se o Mercado Pago não confirmar, lança e nada muda. */
export async function cancelSubscription(d: BillingDeps, id: string, why: "user" | "admin"): Promise<void> {
  const sub = (await d.pool.query("SELECT user_id, mp_id, status, payer_email FROM subscriptions WHERE id = $1", [id])).rows[0];
  if (!sub || sub.status === "cancelled") return;
  const mpId: string | undefined = sub.mp_id ?? (await d.mp.find(id, sub.payer_email))?.id;
  // sem achar não dá para garantir que não vai cobrar: a consulta resolve em alguns minutos
  if (!mpId) throw new MpError(0, "assinatura ainda não confirmada no Mercado Pago");
  try {
    await d.mp.cancel(mpId);
  } catch (err) {
    if ((await d.mp.get(mpId).catch(() => null))?.status !== "cancelled") throw err;
  }
  await withUserLock(d.pool, sub.user_id, async (db) => {
    await db.query("UPDATE subscriptions SET mp_id = $2 WHERE id = $1", [id, mpId]);
    await markCancelled(db, id, why, d.now());
  });
  await syncPlanCredits(d.pool, sub.user_id, d.now());
}

/** Reembolso pelo site: só a primeira assinatura paga da conta, até 7 dias da primeira cobrança. */
export async function refundEligible(db: Queryable, id: string, now: Date): Promise<boolean> {
  const r = await db.query(
    `SELECT 1 FROM subscriptions s
     WHERE s.id = $1 AND s.started_at >= $2::timestamptz - make_interval(days => $3) AND s.end_reason IS DISTINCT FROM 'refund'
       AND NOT EXISTS (SELECT 1 FROM subscriptions o WHERE o.user_id = s.user_id AND o.started_at < s.started_at)
       AND EXISTS (SELECT 1 FROM payments p WHERE p.user_id = s.user_id AND p.provider = 'mercadopago' AND p.status = 'paid')`,
    [id, now, REFUND_DAYS],
  );
  return r.rowCount === 1;
}

export async function refundSubscription(d: BillingDeps, id: string): Promise<"ok" | "not_eligible" | "refund_failed"> {
  if (!(await refundEligible(d.pool, id, d.now()))) return "not_eligible";
  await cancelSubscription(d, id, "user"); // primeiro para de cobrar
  const sub = (await d.pool.query("SELECT user_id, mp_id FROM subscriptions WHERE id = $1", [id])).rows[0];
  const refunded: string[] = [];
  try {
    const approved = (await d.mp.charges(sub.mp_id)).filter((c) => c.status === "approved");
    if (!approved.length) return "refund_failed"; // não tira o plano sem devolver o dinheiro
    for (const c of approved) {
      await d.mp.refund(c.paymentId);
      refunded.push(c.paymentId);
    }
  } catch (err) {
    d.log?.(`assinatura ${id}: reembolso falhou (${(err as Error).message})`);
    return "refund_failed";
  }
  await withUserLock(d.pool, sub.user_id, async (db) => {
    await db.query("UPDATE payments SET status = 'refunded' WHERE provider = 'mercadopago' AND external_ref = ANY($1::text[])", [refunded]);
    await db.query("UPDATE subscriptions SET end_reason = 'refund', paid_until = $2 WHERE id = $1", [id, d.now()]);
    await db.query("UPDATE users SET plan_ends_at = $2, plan_paid_until = $2 WHERE subscription_id = $1", [id, d.now()]);
  });
  await syncPlanCredits(d.pool, sub.user_id, d.now());
  return "ok";
}
