import { MpError } from "./mp";
import { promoAvailable, promoOpen, type BillingDeps } from "./rules";

/** `expectedAmountMinor`: o preço que a pessoa viu; se o de agora for outro, nada é cobrado. */
export type SubscribeInput = { userId: string; planId: string; cardToken: string; payerEmail: string; expectedAmountMinor?: number };
type Refusal = "unavailable_plan" | "not_allowed" | "processing" | "same_plan" | "price_changed" | "card_refused" | "unavailable";
export type SubscribeResult = { ok: true; id: string; state: "pending" | "checking" } | { ok: false; reason: Refusal };

/** Resposta do Mercado Pago que não é culpa do cartão: chave errada, sem permissão ou pedidos demais. */
const OUR_FAULT = new Set([401, 403, 429]);

/** Confere as regras e grava a linha `creating` antes de falar com o Mercado Pago. */
async function reserveRow(d: BillingDeps, i: SubscribeInput): Promise<{ id: string; planName: string; amountMinor: number } | Refusal> {
  const client = await d.pool.connect();
  try {
    await client.query("BEGIN");
    // uma reserva por vez: nem dois cliques criam duas, nem a promoção passa das vagas
    await client.query("SELECT pg_advisory_xact_lock(hashtext('promo'))");
    const decide = async () => {
      const user = (
        await client.query("SELECT u.status, u.subscription_id, p.kind FROM users u JOIN plans p ON p.id = u.plan_id WHERE u.id = $1", [i.userId])
      ).rows[0];
      if (!user || user.status !== "active" || user.kind === "legacy") return "not_allowed" as const;
      const plan = (await client.query("SELECT name, price_minor, promo_price_minor FROM plans WHERE id = $1 AND kind = 'paid' AND active", [i.planId])).rows[0];
      if (!plan) return "unavailable_plan" as const;
      const open = await client.query("SELECT 1 FROM subscriptions WHERE user_id = $1 AND status IN ('creating','pending')", [i.userId]);
      if (open.rowCount) return "processing" as const;
      const current = (await client.query("SELECT plan_id, status, paid_until FROM subscriptions WHERE id = $1", [user.subscription_id])).rows[0];
      if (current?.plan_id === i.planId && (current.status === "active" || current.paid_until > d.now())) return "same_plan" as const;
      const promo = plan.promo_price_minor !== null && promoOpen(d.promoUntil, d.now()) && (await promoAvailable(client, i.userId));
      const amountMinor: number = promo ? plan.promo_price_minor : plan.price_minor;
      if (i.expectedAmountMinor !== undefined && i.expectedAmountMinor !== amountMinor) return "price_changed" as const;
      const r = await client.query(
        `INSERT INTO subscriptions (user_id, plan_id, payer_email, amount_minor, full_amount_minor, promo, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [i.userId, i.planId, i.payerEmail, amountMinor, plan.price_minor, promo, d.now()],
      );
      return { id: r.rows[0].id as string, planName: plan.name as string, amountMinor };
    };
    const result = await decide();
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export async function subscribe(d: BillingDeps, input: SubscribeInput): Promise<SubscribeResult> {
  // em minúsculas dos dois lados, para a busca de uma criação perdida achar
  const i = { ...input, payerEmail: input.payerEmail.trim().toLowerCase() };
  const row = await reserveRow(d, i);
  if (typeof row === "string") return { ok: false, reason: row };
  const { id } = row;
  const pending = async (mpId: string): Promise<SubscribeResult> => {
    await d.pool.query("UPDATE subscriptions SET status = 'pending', mp_id = $2 WHERE id = $1 AND status = 'creating'", [id, mpId]);
    return { ok: true, id, state: "pending" };
  };
  try {
    const created = await d.mp.create({
      reference: id, reason: `ALXclips ${row.planName}`, payerEmail: i.payerEmail,
      cardToken: i.cardToken, amountMinor: row.amountMinor, backUrl: d.backUrl,
    });
    return await pending(created.id);
  } catch (err) {
    if (!(err instanceof MpError)) throw err; // a linha fica `creating` e a consulta resolve
    d.log?.(`assinatura ${id}: ${err.message}`);
    // 4xx é um "não" claro (menos 408, que é demora): nada foi criado
    if (err.status >= 400 && err.status < 500 && err.status !== 408) {
      const ours = OUR_FAULT.has(err.status);
      await d.pool.query("UPDATE subscriptions SET status = 'cancelled', end_reason = $2, cancelled_at = $3 WHERE id = $1", [id, ours ? "gateway" : "rejected", d.now()]);
      return { ok: false, reason: ours ? "unavailable" : "card_refused" };
    }
    // não dá para saber se criou: procura antes de deixar tentar de novo
    const found = await d.mp.find(id, i.payerEmail).catch(() => null);
    return found ? pending(found.id) : { ok: true, id, state: "checking" };
  }
}
