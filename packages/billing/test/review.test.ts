/** Casos achados na revisão final: assinatura órfã, troca desistida, corrida com o reembolso, preço mudado. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb } from "@alx/db/testing";
import { planState, setPlan } from "@alx/credits";
import { cancelSubscription, paidThrough, refundSubscription, subscribe, syncDue, syncSubscription, type BillingDeps } from "../src/index";
import { input, row, setup, T, trialUser } from "./helpers";

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});
beforeEach(async () => {
  await pool.query("TRUNCATE users CASCADE");
});

type World = ReturnType<typeof setup>;
const minutes = (n: number) => new Date(T.getTime() + n * 60_000);
async function start(w: World, u: string, planId: string) {
  const r = await subscribe(w.d, input(u, planId));
  if (!r.ok) throw new Error(r.reason);
  return { id: r.id, mpId: (await row(pool, r.id)).mp_id as string };
}
async function approve(w: World, s: { id: string; mpId: string }) {
  const payment = w.mp.charge(s.mpId, "approved", w.clock.now);
  await syncSubscription(w.d, s.id);
  return payment;
}
const payments = async (u: string) => (await pool.query("SELECT amount_minor, status FROM payments WHERE user_id = $1 ORDER BY amount_minor", [u])).rows;

/** Pedido que o Mercado Pago atendeu, mas cuja resposta se perdeu e que a busca ainda não mostra. */
async function lostCreate(w: World, u: string) {
  w.mp.unlisted = true;
  w.mp.fail("create", 500, { afterEffect: true });
  const r = (await subscribe(w.d, input(u, "pro"))) as { id: string };
  const mpId = [...w.mp.subs.values()].at(-1)!.id;
  w.clock.now = minutes(11);
  await syncSubscription(w.d, r.id);
  expect(await row(pool, r.id)).toMatchObject({ status: "cancelled", end_reason: "gateway", mp_id: null });
  return { id: r.id, mpId };
}

describe("criação com a resposta perdida", () => {
  it("achada depois de desistir: é cancelada no Mercado Pago", async () => {
    const w = setup(pool);
    const lost = await lostCreate(w, await trialUser(pool));
    w.mp.unlisted = false;
    w.clock.now = minutes(24 * 60);
    expect(await syncDue(w.d)).toBe(1);
    expect(w.mp.subs.get(lost.mpId)!.status).toBe("cancelled");
    expect((await row(pool, lost.id)).mp_id).toBe(lost.mpId);
  });

  it("depois de 3 dias para de procurar", async () => {
    const w = setup(pool);
    await lostCreate(w, await trialUser(pool));
    w.clock.now = minutes(4 * 24 * 60);
    expect(await syncDue(w.d)).toBe(0);
  });

  it("se a órfã cobrou quando já há outra mandando no plano, o dinheiro volta", async () => {
    const w = setup(pool);
    const u = await trialUser(pool);
    const lost = await lostCreate(w, u);
    w.mp.unlisted = false;
    const second = await start(w, u, "editor");
    await approve(w, second);
    const orphan = w.mp.charge(lost.mpId, "approved", w.clock.now);
    await syncSubscription(w.d, lost.id);
    await syncSubscription(w.d, lost.id);
    expect(w.mp.calls.filter((c) => c === `refund ${orphan}`)).toHaveLength(1);
    expect(w.mp.subs.get(lost.mpId)!.status).toBe("cancelled");
    expect(await planState(pool, u, w.clock.now)).toMatchObject({ planId: "editor", ended: false });
    expect(await payments(u)).toEqual([{ amount_minor: 6990, status: "refunded" }, { amount_minor: 11990, status: "paid" }]);
    expect((await row(pool, lost.id)).started_at).toBeNull();
  });

  it("o e-mail vai em minúsculas, para a busca achar", async () => {
    const w = setup(pool);
    await subscribe(w.d, { ...input(await trialUser(pool), "pro"), payerEmail: " Fulano@Exemplo.COM " });
    expect([...w.mp.subs.values()][0]!.payerEmail).toBe("fulano@exemplo.com");
  });
});

describe("troca desistida que cobra mesmo assim", () => {
  it("o plano que a pessoa manteve continua, e a cobrança é devolvida", async () => {
    const w = setup(pool);
    const u = await trialUser(pool);
    const kept = await start(w, u, "starter");
    await approve(w, kept);
    w.clock.now = minutes(60);
    const dropped = await start(w, u, "pro");
    await cancelSubscription(w.d, dropped.id, "user");
    const charge = w.mp.charge(dropped.mpId, "approved", w.clock.now);
    w.mp.fail("refund", 500);
    await syncSubscription(w.d, dropped.id); // o reembolso falha
    w.clock.now = minutes(180);
    await syncDue(w.d); // e é tentado de novo
    expect(w.mp.calls.filter((c) => c === `refund ${charge}`)).toHaveLength(2);
    expect(w.mp.subs.get(kept.mpId)!.status).toBe("authorized");
    expect(await row(pool, kept.id)).toMatchObject({ status: "active" });
    expect(await planState(pool, u, w.clock.now)).toMatchObject({ planId: "starter", ended: false });
    expect(await payments(u)).toEqual([{ amount_minor: 2990, status: "paid" }, { amount_minor: 6990, status: "refunded" }]);
  });

  it("plano sem fim dado pelo admin também não é trocado", async () => {
    const w = setup(pool);
    const u = await trialUser(pool);
    await setPlan(pool, u, "studio", T);
    const dropped = await start(w, u, "pro");
    await cancelSubscription(w.d, dropped.id, "user");
    await approve(w, dropped);
    expect(await planState(pool, u, T)).toMatchObject({ planId: "studio", ended: false, endsAt: null });
    expect(await payments(u)).toEqual([{ amount_minor: 6990, status: "refunded" }]);
  });
});

describe("corrida entre o reembolso no site e a consulta", () => {
  it("quem foi reembolsado não volta a ter o plano", async () => {
    const w = setup(pool);
    const u = await trialUser(pool);
    const s = await start(w, u, "pro");
    await approve(w, s);
    let refund: Promise<unknown> | null = null;
    // dispara o reembolso logo depois de a consulta ler a assinatura, antes de ela gravar
    const racing = {
      query: pool.query.bind(pool),
      connect: async () => {
        const client = await pool.connect();
        return {
          release: () => client.release(),
          query: async (sql: string, values?: unknown[]) => {
            const result = await client.query(sql, values);
            if (!refund && sql.startsWith("SELECT * FROM subscriptions")) {
              refund = refundSubscription(w.d, s.id);
              await Promise.race([refund, new Promise((r) => setTimeout(r, 400))]);
            }
            return result;
          },
        };
      },
    } as unknown as Pool;
    await syncSubscription({ ...w.d, pool: racing } satisfies BillingDeps, s.id);
    expect(await refund).toBe("ok");
    expect((await planState(pool, u, T))!.ended).toBe(true);
  });
});

describe("primeira aprovação atrasada", () => {
  it("cada cobrança aprovada paga pelo menos mais um ciclo", () => {
    // a 1ª só foi aprovada 7 dias depois do dia em que o Mercado Pago passa a cobrar
    const second = new Date("2026-12-25T12:00:00Z");
    expect(paidThrough([T, second])!.paidUntil).toEqual(new Date("2027-02-01T12:00:00Z"));
    expect(paidThrough([T, second, new Date("2027-01-25T12:00:00Z")])!.paidUntil).toEqual(new Date("2027-03-01T12:00:00Z"));
  });
});

describe("preço mostrado", () => {
  it("se o preço mudou desde que a pessoa viu, nada é cobrado", async () => {
    const w = setup(pool, { promoUntil: "2026-12-10" });
    const u = await trialUser(pool);
    w.clock.now = new Date("2026-12-12T00:00:00Z"); // a promoção acabou com o formulário aberto
    expect(await subscribe(w.d, { ...input(u, "pro"), expectedAmountMinor: 5590 })).toEqual({ ok: false, reason: "price_changed" });
    expect(w.mp.subs.size).toBe(0);
    expect((await pool.query("SELECT count(*)::int AS n FROM subscriptions")).rows[0].n).toBe(0);
    expect(await subscribe(w.d, { ...input(u, "pro"), expectedAmountMinor: 6990 })).toMatchObject({ ok: true });
  });
});
