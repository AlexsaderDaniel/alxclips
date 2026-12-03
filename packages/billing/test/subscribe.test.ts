import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { planState } from "@alx/credits";
import { offers, subscribe } from "../src/index";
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

/** Põe uma assinatura mandando no plano da conta. */
async function governing(u: string, planId: string, status: "active" | "cancelled", paidUntil: string) {
  const id = (
    await pool.query(
      // created_at fixo: com o now() do banco, a antiga passava a ser a "última" quando o relógio real passava do T dos testes
      `INSERT INTO subscriptions (user_id, plan_id, mp_id, payer_email, status, amount_minor, full_amount_minor, started_at, paid_until, created_at)
       VALUES ($1,$2,gen_random_uuid()::text,'a@b.com',$3,100,100,'2026-11-01',$4,'2026-11-01') RETURNING id`,
      [u, planId, status, paidUntil],
    )
  ).rows[0].id;
  await pool.query("UPDATE users SET plan_id = $2, plan_started_at = '2026-11-01', subscription_id = $3, plan_paid_until = $4, plan_ends_at = $4 WHERE id = $1", [u, planId, id, paidUntil]);
}

describe("assinar", () => {
  it("cria a assinatura com o preço do banco e não libera nada ainda", async () => {
    const { d, mp } = setup(pool);
    const u = await trialUser(pool);
    const r = await subscribe(d, input(u, "pro"));
    expect(r).toMatchObject({ ok: true, state: "pending" });
    const sub = [...mp.subs.values()][0]!;
    expect(sub).toMatchObject({ amountMinor: 6990, reason: "ALXclips Pro", payerEmail: "pagador@exemplo.com" });
    expect(await row(pool, (r as { id: string }).id)).toMatchObject({ status: "pending", mp_id: sub.id, amount_minor: 6990, full_amount_minor: 6990, promo: false });
    expect((await planState(pool, u, T))!.planId).toBe("teste");
  });

  it("dois cliques ao mesmo tempo: uma assinatura só", async () => {
    const { d, mp } = setup(pool);
    const u = await trialUser(pool);
    const [a, b] = await Promise.all([subscribe(d, input(u, "pro")), subscribe(d, input(u, "pro"))]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
    expect(mp.subs.size).toBe(1);
  });

  it("resposta perdida: acha a assinatura criada em vez de criar outra", async () => {
    const { d, mp } = setup(pool);
    const u = await trialUser(pool);
    mp.fail("create", 0, { afterEffect: true });
    expect(await subscribe(d, input(u, "pro"))).toMatchObject({ ok: true, state: "pending" });
    expect(mp.subs.size).toBe(1);
  });

  it("sem resposta e sem saber se criou: fica conferindo e não deixa tentar de novo", async () => {
    const { d, mp } = setup(pool);
    const u = await trialUser(pool);
    mp.fail("create", 500);
    const r = await subscribe(d, input(u, "pro"));
    expect(r).toMatchObject({ ok: true, state: "checking" });
    expect((await row(pool, (r as { id: string }).id)).status).toBe("creating");
    expect(await subscribe(d, input(u, "starter"))).toEqual({ ok: false, reason: "processing" });
  });

  it("cartão recusado: nada fica pendurado e dá para tentar outro", async () => {
    const { d, mp } = setup(pool);
    const u = await trialUser(pool);
    mp.fail("create", 400);
    expect(await subscribe(d, input(u, "pro"))).toEqual({ ok: false, reason: "card_refused" });
    expect((await pool.query("SELECT status, end_reason FROM subscriptions")).rows).toEqual([{ status: "cancelled", end_reason: "rejected" }]);
    expect(await subscribe(d, input(u, "pro"))).toMatchObject({ ok: true });
  });

  it("chave errada ou limite do Mercado Pago não é culpa do cartão", async () => {
    for (const status of [401, 403, 429]) {
      const { d, mp } = setup(pool);
      const u = await trialUser(pool);
      mp.fail("create", status);
      expect(await subscribe(d, input(u, "pro"))).toEqual({ ok: false, reason: "unavailable" });
      expect((await pool.query("SELECT count(*)::int AS n FROM subscriptions WHERE user_id = $1 AND status <> 'cancelled'", [u])).rows[0].n).toBe(0);
    }
  });

  it("o Business está à venda pelo preço cheio, sem promoção de lançamento", async () => {
    const { d } = setup(pool);
    const u = await trialUser(pool);
    expect(await subscribe({ ...d, promoUntil: "2099-12-31" }, input(u, "business"))).toMatchObject({ ok: true });
    expect((await pool.query("SELECT plan_id, amount_minor, promo FROM subscriptions WHERE user_id = $1", [u])).rows).toEqual([{ plan_id: "business", amount_minor: 84990, promo: false }]);
  });

  it("conta antiga ou suspensa não assina; plano que não se vende não vale", async () => {
    const { d, mp } = setup(pool);
    expect(await subscribe(d, input(await seedUser(pool), "pro"))).toEqual({ ok: false, reason: "not_allowed" });
    const suspended = await trialUser(pool);
    await pool.query("UPDATE users SET status = 'suspended' WHERE id = $1", [suspended]);
    expect(await subscribe(d, input(suspended, "pro"))).toEqual({ ok: false, reason: "not_allowed" });
    const u = await trialUser(pool);
    for (const plan of ["teste", "beta", "nada"]) expect(await subscribe(d, input(u, plan))).toEqual({ ok: false, reason: "unavailable_plan" });
    expect(mp.subs.size).toBe(0);
  });

  it("o mesmo plano que ainda vale não se assina de novo; outro, sim", async () => {
    const { d } = setup(pool);
    for (const [status, paidUntil] of [["active", "2027-01-01"], ["active", "2026-11-30"], ["cancelled", "2027-01-01"]] as const) {
      const u = await trialUser(pool);
      await governing(u, "pro", status, paidUntil);
      expect(await subscribe(d, input(u, "pro"))).toEqual({ ok: false, reason: "same_plan" });
      expect(await subscribe(d, input(u, "editor"))).toMatchObject({ ok: true });
    }
    const u = await trialUser(pool);
    await governing(u, "pro", "cancelled", "2026-11-30");
    expect(await subscribe(d, input(u, "pro"))).toMatchObject({ ok: true });
  });
});

describe("promoção de lançamento", () => {
  const amountOf = async (u: string) => (await pool.query("SELECT amount_minor, full_amount_minor, promo FROM subscriptions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1", [u])).rows[0];

  it("8 vagas dentro do prazo; recusa devolve a vaga", async () => {
    const { d, mp } = setup(pool, { promoUntil: "2026-12-10" });
    const refused = await trialUser(pool);
    mp.fail("create", 400);
    await subscribe(d, input(refused, "pro"));
    const users = [];
    for (let i = 0; i < 9; i++) {
      users.push(await trialUser(pool));
      await subscribe(d, input(users[i]!, "pro"));
    }
    for (const u of users.slice(0, 8)) expect(await amountOf(u)).toEqual({ amount_minor: 5590, full_amount_minor: 6990, promo: true });
    expect(await amountOf(users[8]!)).toEqual({ amount_minor: 6990, full_amount_minor: 6990, promo: false });
    expect([...mp.subs.values()].filter((s) => s.amountMinor === 5590)).toHaveLength(8);
  });

  it("vale até o fim do dia no horário de Brasília e só na primeira assinatura", async () => {
    const { d, clock } = setup(pool, { promoUntil: "2026-12-10" });
    const u = await trialUser(pool);
    expect((await offers(d, u)).map((o) => [o.planId, o.priceMinor, o.promoPriceMinor])).toEqual([
      ["starter", 2990, 2390], ["pro", 6990, 5590], ["editor", 11990, 9590], ["studio", 19990, 15990], ["business", 84990, null],
    ]);
    clock.now = new Date("2026-12-11T02:59:00Z");
    expect((await offers(d, u))[0]!.promoPriceMinor).toBe(2390);
    clock.now = new Date("2026-12-11T03:00:00Z");
    expect((await offers(d, u))[0]!.promoPriceMinor).toBeNull();

    clock.now = T;
    const old = await trialUser(pool);
    await governing(old, "starter", "cancelled", "2026-11-30");
    expect((await offers(d, old))[0]!.promoPriceMinor).toBeNull();
    await subscribe(d, input(old, "pro"));
    expect(await amountOf(old)).toMatchObject({ amount_minor: 6990, promo: false });
  });

  it("com data de início, só vale do começo desse dia até o fim do último, no horário de Brasília", async () => {
    const { d, clock } = setup(pool, { promoFrom: "2026-12-07", promoUntil: "2026-12-14" });
    const u = await trialUser(pool);
    const at = async (iso: string) => {
      clock.now = new Date(iso);
      return (await offers(d, u))[0]!.promoPriceMinor;
    };
    expect([await at("2026-12-07T02:59:59Z"), await at("2026-12-07T03:00:00Z"), await at("2026-12-15T02:59:59Z"), await at("2026-12-15T03:00:00Z")])
      .toEqual([null, 2390, 2390, null]);
    clock.now = T; // antes do início, quem assina paga o preço cheio e não gasta vaga
    await subscribe(d, input(u, "pro"));
    expect((await pool.query("SELECT amount_minor, promo FROM subscriptions WHERE user_id = $1", [u])).rows).toEqual([{ amount_minor: 6990, promo: false }]);
    // data de início escrita errado desliga a promoção, em vez de abrir antes da hora
    expect((await offers({ ...d, promoFrom: "07/12/2026", now: () => new Date("2026-12-08T12:00:00Z") }, await trialUser(pool)))[0]!.promoPriceMinor).toBeNull();
  });

  it("início e fim com hora (horário de Brasília): vale do minuto inicial até o minuto final", async () => {
    const { d, clock } = setup(pool, { promoFrom: "2026-12-03T14:00", promoUntil: "2026-12-18T14:00" });
    const u = await trialUser(pool);
    const at = async (iso: string) => {
      clock.now = new Date(iso);
      return (await offers(d, u))[0]!.promoPriceMinor;
    };
    expect([
      await at("2026-12-03T16:59:59Z"), await at("2026-12-03T17:00:00Z"), // 13:59:59 e 14:00:00 em Brasília
      await at("2026-12-18T17:00:00Z"), await at("2026-12-18T17:00:01Z"),
    ]).toEqual([null, 2390, 2390, null]);
    // hora escrita errado não abre a promoção antes da hora
    expect((await offers({ ...d, promoFrom: "2026-12-03T25:00", now: () => new Date("2026-12-10T12:00:00Z") }, u))[0]!.promoPriceMinor).toBeNull();
  });

  it("sem a data no .env não há promoção", async () => {
    const { d } = setup(pool);
    expect((await offers(d, await trialUser(pool))).every((o) => o.promoPriceMinor === null)).toBe(true);
  });
});
