import type { Pool } from "pg";
import { seedUser } from "@alx/db/testing";
import type { BillingDeps } from "../src/index";
import { fakeMp } from "./fake-mp";

export const T = new Date("2026-12-01T12:00:00Z");

/** Dependências com um Mercado Pago de mentira e um relógio que o teste adianta. */
export function setup(pool: Pool, o: { promoFrom?: string; promoUntil?: string } = {}) {
  const mp = fakeMp();
  const clock = { now: T };
  const d: BillingDeps = { pool, mp, now: () => clock.now, backUrl: "https://x/app/planos", promoFrom: o.promoFrom, promoUntil: o.promoUntil };
  return { d, mp, clock };
}

/** Conta nova no teste grátis (a que o site cria). */
export async function trialUser(pool: Pool): Promise<string> {
  const u = await seedUser(pool);
  await pool.query("UPDATE users SET plan_id = 'teste', plan_started_at = $2, plan_ends_at = $2::timestamptz + interval '7 days' WHERE id = $1", [u, T]);
  return u;
}

export const input = (userId: string, planId: string) => ({ userId, planId, cardToken: "tok-cartao", payerEmail: "pagador@exemplo.com" });

export const row = async (pool: Pool, id: string) => (await pool.query("SELECT * FROM subscriptions WHERE id = $1", [id])).rows[0];
