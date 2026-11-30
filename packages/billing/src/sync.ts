/**
 * Põe o banco em dia com o Mercado Pago. Tudo é recalculado das cobranças (nada é somado), então consultar de novo
 * não muda nada. Uma assinatura só vira `cancelled` aqui depois que o Mercado Pago confirmou que parou de cobrar.
 */
import type { Pool, PoolClient } from "pg";
import type { Queryable } from "@alx/db";
import { cycleOf, syncPlanCredits } from "@alx/credits";
import type { MpCharge, MpSubscription } from "./mp";
import { GRACE_DAYS, PROMO_CHARGES, type BillingDeps } from "./rules";

export type EndReason = "rejected" | "user" | "refund" | "gateway" | "replaced" | "admin";
type Cancellation = { id: string; mpId: string; reason: EndReason };

const DAY = 86_400_000;
/** Quanto uma cobrança pode vir antes da virada do ciclo e ainda pagar o ciclo seguinte. */
const EARLY_DAYS = 5;
/** Sem notícia do pedido de criação depois disso, ele não valeu. */
const CREATING_TIMEOUT_MS = 10 * 60_000;

/** Início e fim do período pago pelas cobranças aprovadas (null sem nenhuma). */
export function paidThrough(approved: Date[]): { startedAt: Date; paidUntil: Date } | null {
  const [startedAt, ...later] = [...approved].sort((a, b) => a.getTime() - b.getTime());
  if (!startedAt) return null;
  const ends = [startedAt, ...later.map((d) => new Date(d.getTime() + EARLY_DAYS * DAY))].map((d) => cycleOf(startedAt, d).end.getTime());
  return { startedAt, paidUntil: new Date(Math.max(...ends)) };
}

/** A assinatura parou de cobrar: o plano que ela manda vale só até o fim do período pago. */
export async function markCancelled(db: Queryable, id: string, reason: EndReason, now: Date): Promise<void> {
  await db.query(
    "UPDATE subscriptions SET status = 'cancelled', end_reason = COALESCE(end_reason, $2), cancelled_at = $3 WHERE id = $1 AND status <> 'cancelled'",
    [id, reason, now],
  );
  await db.query(
    "UPDATE users u SET plan_ends_at = s.paid_until FROM subscriptions s WHERE s.id = $1 AND u.subscription_id = s.id AND s.paid_until IS NOT NULL",
    [id],
  );
}

export async function inTransaction<T>(pool: Pool, fn: (db: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

/** Grava os pagamentos (um por id do Mercado Pago). Devolve true se apareceu um reembolso ou contestação novo. */
async function recordCharges(db: Queryable, userId: string, charges: MpCharge[]): Promise<boolean> {
  let refunded = false;
  for (const c of charges) {
    const back = c.status === "refunded" || c.status === "charged_back";
    if ((c.status !== "approved" && !back) || c.amountMinor <= 0) continue;
    const r = await db.query(
      `INSERT INTO payments (user_id, amount_minor, currency, provider, status, external_ref, created_at)
       VALUES ($1,$2,'BRL','mercadopago',$3,$4,$5)
       ON CONFLICT (provider, external_ref) WHERE external_ref IS NOT NULL
       ${back ? "DO UPDATE SET status = 'refunded' WHERE payments.status <> 'refunded'" : "DO NOTHING"}`,
      [userId, c.amountMinor, back ? "refunded" : "paid", c.paymentId, c.at],
    );
    if (back && r.rowCount) refunded = true;
  }
  return refunded;
}

/** Aplica no banco o que o Mercado Pago contou e devolve o que ainda precisa ser pedido a ele. */
function apply(d: BillingDeps, id: string, userId: string, remote: MpSubscription, charges: MpCharge[]) {
  return inTransaction(d.pool, async (db) => {
    // site e worker podem consultar juntos
    await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`sub:${userId}`]);
    const row = (await db.query("SELECT * FROM subscriptions WHERE id = $1", [id])).rows[0];
    const user = (await db.query("SELECT status, subscription_id FROM users WHERE id = $1 FOR UPDATE", [userId])).rows[0];
    const now = d.now();
    const governsNow = user.subscription_id === id;
    const cancellations: Cancellation[] = [];
    let raisePriceTo: number | null = null;
    let end: EndReason | null = null;

    const newRefund = await recordCharges(db, userId, charges);
    const approved = charges.filter((c) => c.status === "approved").map((c) => c.at);

    if (newRefund) {
      end = "refund";
      await db.query("UPDATE subscriptions SET end_reason = 'refund', paid_until = $2 WHERE id = $1", [id, now]);
      if (governsNow) await db.query("UPDATE users SET plan_ends_at = $2, plan_paid_until = $2 WHERE id = $1", [userId, now]);
    } else if (row.end_reason === "refund") {
      end = "refund"; // reembolsada nunca volta a valer
    } else if (!approved.length) {
      if (!row.started_at && charges.some((c) => c.status === "rejected")) end = "rejected";
    } else {
      const paid = paidThrough(approved)!;
      const startedAt: Date = row.started_at ?? paid.startedAt;
      const paidUntil: Date = row.paid_until > paid.paidUntil ? row.paid_until : paid.paidUntil;
      const status = row.status === "pending" ? "active" : row.status;
      await db.query("UPDATE subscriptions SET status = $2, started_at = $3, paid_until = $4 WHERE id = $1", [id, status, startedAt, paidUntil]);
      // assume o plano quem paga pela primeira vez, a não ser que uma assinatura mais nova já mande
      const newer =
        !governsNow && (await db.query("SELECT 1 FROM subscriptions WHERE id = $1 AND created_at > $2", [user.subscription_id, row.created_at])).rowCount;
      const governs = governsNow || (!row.started_at && !newer);
      if (governs) {
        const endsAt = new Date(paidUntil.getTime() + (status === "active" ? GRACE_DAYS * DAY : 0));
        await db.query(
          "UPDATE users SET plan_id = $2, plan_started_at = $3, plan_paid_until = $4, plan_ends_at = $5, subscription_id = $6 WHERE id = $1",
          [userId, row.plan_id, startedAt, paidUntil, endsAt, id],
        );
        if (!governsNow && user.subscription_id) {
          const old = (await db.query("SELECT mp_id FROM subscriptions WHERE id = $1 AND status <> 'cancelled'", [user.subscription_id])).rows[0];
          if (old?.mp_id) cancellations.push({ id: user.subscription_id, mpId: old.mp_id, reason: "replaced" });
        }
      } else if (status === "active") {
        end = "replaced";
      }
      if (row.promo && status === "active" && !end && approved.length >= PROMO_CHARGES && row.amount_minor < row.full_amount_minor) {
        raisePriceTo = row.full_amount_minor;
      }
    }

    if (!end && user.status === "suspended" && row.status !== "cancelled") end = "admin";
    if (row.status === "cancelled" && remote.status !== "cancelled") end ??= row.end_reason ?? "gateway";
    if (remote.status === "cancelled") await markCancelled(db, id, end ?? "gateway", now);
    else if (end) cancellations.push({ id, mpId: remote.id, reason: end });

    return { cancellations, raisePriceTo };
  });
}

export async function syncSubscription(d: BillingDeps, id: string): Promise<void> {
  const sub = (await d.pool.query("SELECT user_id, mp_id, status, payer_email, created_at FROM subscriptions WHERE id = $1", [id])).rows[0];
  if (!sub) return;
  let mpId = sub.mp_id as string | null;
  if (!mpId) {
    if (sub.status !== "creating") return;
    const found = await d.mp.find(id, sub.payer_email);
    if (!found) {
      if (d.now().getTime() - sub.created_at.getTime() > CREATING_TIMEOUT_MS) await markCancelled(d.pool, id, "gateway", d.now());
      return;
    }
    await d.pool.query("UPDATE subscriptions SET status = 'pending', mp_id = $2 WHERE id = $1 AND status = 'creating'", [id, found.id]);
    mpId = found.id;
  }
  const remote = await d.mp.get(mpId);
  const charges = await d.mp.charges(mpId);
  const { cancellations, raisePriceTo } = await apply(d, id, sub.user_id, remote, charges);
  for (const c of cancellations) {
    try {
      await d.mp.cancel(c.mpId);
      await markCancelled(d.pool, c.id, c.reason, d.now());
    } catch (err) {
      d.log?.(`assinatura ${c.id}: ainda não cancelou no Mercado Pago, tento de novo (${(err as Error).message})`);
    }
  }
  await syncPlanCredits(d.pool, sub.user_id, d.now()); // fora da transação: usa outra trava
  if (raisePriceTo) {
    await d.mp.setAmount(mpId, raisePriceTo);
    await d.pool.query("UPDATE subscriptions SET amount_minor = $2 WHERE id = $1", [id, raisePriceTo]);
  }
}

/** Consulta o que está na hora: quem espera pagamento a cada minuto, as demais a cada hora. */
export async function syncDue(d: BillingDeps): Promise<number> {
  const due = await d.pool.query(
    `SELECT id FROM subscriptions WHERE
       (status IN ('creating','pending') AND (checked_at IS NULL OR checked_at <= $1::timestamptz - interval '55 seconds'))
       OR ((checked_at IS NULL OR checked_at <= $1::timestamptz - interval '1 hour') AND
           (status = 'active'
            OR (status = 'cancelled' AND mp_id IS NOT NULL
                AND (paid_until > $1 OR (paid_until IS NULL AND cancelled_at > $1::timestamptz - interval '2 days')))))
     ORDER BY checked_at NULLS FIRST`,
    [d.now()],
  );
  for (const { id } of due.rows) {
    try {
      await syncSubscription(d, id);
    } catch (err) {
      d.log?.(`assinatura ${id}: erro ao consultar (${(err as Error).message})`);
    }
    await d.pool.query("UPDATE subscriptions SET checked_at = $2 WHERE id = $1", [id, d.now()]);
  }
  return due.rows.length;
}
