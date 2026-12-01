import type { Pool } from "pg";
import type { Queryable } from "@alx/db";
import type { MpClient } from "./mp";

export const GRACE_DAYS = 3;
export const REFUND_DAYS = 7;
export const PROMO_SLOTS = 5;
export const PROMO_CHARGES = 3;

export type BillingDeps = { pool: Pool; mp: MpClient; now: () => Date; backUrl: string; promoFrom?: string; promoUntil?: string; log?: (line: string) => void };
export type Offer = { planId: string; priceMinor: number; promoPriceMinor: number | null };

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A promoção vale do começo do dia inicial (sem ele, já vale) até o fim do último dia, no horário de Brasília. */
export function promoOpen({ promoFrom: from, promoUntil: until }: Pick<BillingDeps, "promoFrom" | "promoUntil">, now: Date): boolean {
  if (!until || !DAY.test(until) || now.getTime() > Date.parse(`${until}T23:59:59.999-03:00`)) return false;
  return !from || (DAY.test(from) && now.getTime() >= Date.parse(`${from}T00:00:00-03:00`)); // início mal escrito não abre antes da hora
}

/** Há vaga e a conta nunca pagou? Vaga ocupada = promoção em andamento ou que já cobrou. */
export async function promoAvailable(db: Queryable, userId: string): Promise<boolean> {
  const r = await db.query(
    `SELECT (SELECT count(*) FROM subscriptions WHERE promo AND (status <> 'cancelled' OR started_at IS NOT NULL)) < $2 AS slot,
            NOT EXISTS (SELECT 1 FROM subscriptions WHERE user_id = $1 AND started_at IS NOT NULL) AS first`,
    [userId, PROMO_SLOTS],
  );
  return r.rows[0].slot && r.rows[0].first;
}

/** Os planos à venda, com o preço promocional quando esta conta ainda pode ter. */
export async function offers(d: Pick<BillingDeps, "pool" | "now" | "promoFrom" | "promoUntil">, userId: string): Promise<Offer[]> {
  const promo = promoOpen(d, d.now()) && (await promoAvailable(d.pool, userId));
  const r = await d.pool.query("SELECT id, price_minor, promo_price_minor FROM plans WHERE kind = 'paid' AND active ORDER BY price_minor");
  return r.rows.map((p) => ({ planId: p.id, priceMinor: p.price_minor, promoPriceMinor: promo ? p.promo_price_minor : null }));
}
