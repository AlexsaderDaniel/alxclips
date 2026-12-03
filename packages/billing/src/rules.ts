import type { Pool } from "pg";
import type { Queryable } from "@alx/db";
import type { MpClient } from "./mp";

export const GRACE_DAYS = 3;
export const REFUND_DAYS = 7;
export const PROMO_SLOTS = 8;
export const PROMO_CHARGES = 3;

export type BillingDeps = { pool: Pool; mp: MpClient; now: () => Date; backUrl: string; promoFrom?: string; promoUntil?: string; log?: (line: string) => void };
export type Offer = { planId: string; priceMinor: number; promoPriceMinor: number | null };

const MOMENT = /^\d{4}-\d{2}-\d{2}(T([01]\d|2[0-3]):[0-5]\d)?$/;

/** "AAAA-MM-DD" (o início vale desde 00:00 e o fim até 23:59:59) ou "AAAA-MM-DDTHH:MM", sempre no horário de Brasília; escrito errado dá null. */
function instant(v: string, endOfDay: boolean): number | null {
  if (!MOMENT.test(v)) return null;
  const t = Date.parse(v.includes("T") ? `${v}:00.000-03:00` : `${v}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}-03:00`);
  return Number.isNaN(t) ? null : t;
}

/** A promoção vale do início (sem ele, já vale) até o fim, no horário de Brasília. Data ou hora mal escrita não abre a promoção. */
export function promoOpen({ promoFrom: from, promoUntil: until }: Pick<BillingDeps, "promoFrom" | "promoUntil">, now: Date): boolean {
  const end = until ? instant(until, true) : null;
  if (end === null || now.getTime() > end) return false;
  if (!from) return true;
  const start = instant(from, false);
  return start !== null && now.getTime() >= start;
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
