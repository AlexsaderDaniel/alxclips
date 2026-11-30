import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb } from "@alx/db/testing";
import { debit, getBalance, planState } from "@alx/credits";
import { cancelSubscription, paidThrough, subscribe, syncDue, syncSubscription, type BillingDeps } from "../src/index";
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

const at = (iso: string) => new Date(iso);
const NEXT = at("2027-01-01T12:00:00Z"); // fim do primeiro ciclo

/** Conta que assinou e espera a primeira cobrança. */
async function subscribed(planId: string, o: { promoUntil?: string; user?: string; world?: ReturnType<typeof setup> } = {}) {
  const world = o.world ?? setup(pool, o);
  const u = o.user ?? (await trialUser(pool));
  const r = await subscribe(world.d, input(u, planId));
  if (!r.ok) throw new Error(r.reason);
  const mpId = (await row(pool, r.id)).mp_id as string;
  return { ...world, world, u, id: r.id, mpId };
}
/** Assinatura com a primeira cobrança aprovada em T. */
async function active(planId: string, o: Parameters<typeof subscribed>[1] = {}) {
  const s = await subscribed(planId, o);
  const first = s.mp.charge(s.mpId, "approved", T);
  await syncSubscription(s.d, s.id);
  return { ...s, first };
}
const sync = (d: BillingDeps, id: string) => syncSubscription(d, id);
const payments = async (u: string) => (await pool.query("SELECT amount_minor, status, provider FROM payments WHERE user_id = $1 ORDER BY created_at", [u])).rows;

describe("paidThrough", () => {
  it("adiantada ou na 8ª tentativa paga o ciclo certo, em qualquer ordem", () => {
    expect(paidThrough([])).toBeNull();
    expect(paidThrough([T])).toEqual({ startedAt: T, paidUntil: NEXT });
    for (const second of ["2027-01-01T08:00:00Z", "2027-01-09T12:00:00Z"]) {
      expect(paidThrough([at(second), T])).toEqual({ startedAt: T, paidUntil: at("2027-02-01T12:00:00Z") });
    }
  });
});

describe("primeira cobrança", () => {
  it("aprovada libera o plano; consultar de novo e em paralelo não repete nada", async () => {
    const { d, mp, u, id, mpId } = await subscribed("pro");
    await sync(d, id);
    expect((await planState(pool, u, T))!.planId).toBe("teste");
    mp.charge(mpId, "approved", T);
    await Promise.all([sync(d, id), sync(d, id)]);
    await sync(d, id);
    expect(await planState(pool, u, T)).toMatchObject({ planId: "pro", ended: false, paidUntil: NEXT, endsAt: at("2027-01-04T12:00:00Z") });
    expect(await getBalance(pool, u)).toBe(550);
    expect(await payments(u)).toEqual([{ amount_minor: 6990, status: "paid", provider: "mercadopago" }]);
    expect(await row(pool, id)).toMatchObject({ status: "active", started_at: T, paid_until: NEXT });
  });

  it("recusada cancela a assinatura e nada é liberado", async () => {
    const { d, mp, u, id, mpId } = await subscribed("pro");
    mp.charge(mpId, "rejected", T);
    await sync(d, id);
    expect(mp.subs.get(mpId)!.status).toBe("cancelled");
    expect(await row(pool, id)).toMatchObject({ status: "cancelled", end_reason: "rejected" });
    expect((await planState(pool, u, T))!.planId).toBe("teste");
    expect(await payments(u)).toEqual([]);
  });

  it("cancelada na espera mas cobrada mesmo assim: vale o período pago, sem tolerância", async () => {
    const { d, mp, u, id, mpId } = await subscribed("pro");
    await mp.cancel(mpId);
    await pool.query("UPDATE subscriptions SET status = 'cancelled', end_reason = 'user', cancelled_at = $2 WHERE id = $1", [id, T]);
    mp.charge(mpId, "approved", T);
    await sync(d, id);
    expect(await planState(pool, u, T)).toMatchObject({ planId: "pro", endsAt: NEXT });
  });

  it("a cobrança atrasada de uma assinatura velha não passa por cima da nova", async () => {
    const old = await subscribed("starter");
    await old.mp.cancel(old.mpId);
    await pool.query("UPDATE subscriptions SET status = 'cancelled', cancelled_at = $2 WHERE id = $1", [old.id, T]);
    old.clock.now = at("2026-12-01T13:00:00Z");
    const next = await active("editor", { user: old.u, world: old.world });
    old.mp.charge(old.mpId, "approved", T);
    await sync(old.d, old.id);
    expect((await payments(old.u)).map((p) => p.status).sort()).toEqual(["paid", "refunded"]);
    expect((await planState(pool, old.u, T))!.planId).toBe("editor");
    expect((await pool.query("SELECT subscription_id FROM users WHERE id = $1", [old.u])).rows[0].subscription_id).toBe(next.id);
  });

  it("resposta perdida na criação: acha depois; se nunca existiu, libera nova tentativa em 10 min", async () => {
    const { d, mp, clock } = setup(pool);
    const u = await trialUser(pool);
    mp.fail("create", 500);
    const r = (await subscribe(d, input(u, "pro"))) as { id: string };
    await sync(d, r.id);
    expect((await row(pool, r.id)).status).toBe("creating");
    clock.now = new Date(T.getTime() + 11 * 60_000);
    await sync(d, r.id);
    expect(await row(pool, r.id)).toMatchObject({ status: "cancelled", end_reason: "gateway" });

    clock.now = T;
    mp.fail("create", 500, { afterEffect: true });
    mp.fail("find", 0);
    const s = (await subscribe(d, input(u, "pro"))) as { id: string };
    await sync(d, s.id);
    expect((await row(pool, s.id)).status).toBe("pending");
  });
});

describe("renovação", () => {
  it("recusada: 3 dias de tolerância sem créditos novos, depois para; aprovada depois, volta", async () => {
    const { d, mp, clock, u, id, mpId } = await active("pro");
    await debit(pool, u, 50, "render", { type: "export", id }, `t:${id}`);
    const retry = mp.charge(mpId, "rejected", NEXT);
    clock.now = at("2027-01-03T12:00:00Z");
    await sync(d, id);
    expect((await planState(pool, u, clock.now))!.ended).toBe(false);
    expect(await getBalance(pool, u)).toBe(0);
    expect(mp.subs.get(mpId)!.status).toBe("authorized");
    clock.now = at("2027-01-05T12:00:00Z");
    expect((await planState(pool, u, clock.now))!.ended).toBe(true);
    mp.mark(retry, "approved");
    await sync(d, id);
    expect(await planState(pool, u, clock.now)).toMatchObject({ ended: false, paidUntil: at("2027-02-01T12:00:00Z") });
    expect(await getBalance(pool, u)).toBe(550);
    expect(await payments(u)).toHaveLength(2);
  });

  it("cancelada dentro do Mercado Pago: vale até o fim do período pago", async () => {
    const { d, mp, u, id, mpId } = await active("pro");
    await mp.cancel(mpId);
    await sync(d, id);
    expect(await row(pool, id)).toMatchObject({ status: "cancelled", end_reason: "gateway" });
    expect(await planState(pool, u, T)).toMatchObject({ ended: false, endsAt: NEXT });
  });

  it("reembolso encerra na hora, tira os créditos e não volta nas próximas consultas", async () => {
    const { d, mp, clock, u, id, mpId, first } = await active("pro");
    mp.charge(mpId, "approved", NEXT);
    clock.now = NEXT;
    await sync(d, id);
    clock.now = at("2027-01-02T12:00:00Z");
    mp.mark(first, "charged_back");
    await sync(d, id);
    await sync(d, id);
    expect((await planState(pool, u, clock.now))!.ended).toBe(true);
    expect(await getBalance(pool, u)).toBe(0);
    expect(mp.subs.get(mpId)!.status).toBe("cancelled");
    expect(await row(pool, id)).toMatchObject({ status: "cancelled", end_reason: "refund" });
    expect((await payments(u)).map((p) => p.status)).toEqual(["refunded", "paid"]);
  });
});

describe("troca de plano", () => {
  it("a nova aprovada cancela a antiga; a antiga depois disso não mexe no plano novo", async () => {
    const old = await active("starter");
    old.clock.now = at("2026-12-02T12:00:00Z");
    const next = await subscribed("editor", { user: old.u, world: old.world });
    old.mp.charge(next.mpId, "approved", old.clock.now);
    await sync(next.d, next.id);
    expect(old.mp.subs.get(old.mpId)!.status).toBe("cancelled");
    expect(await row(pool, old.id)).toMatchObject({ status: "cancelled", end_reason: "replaced" });
    expect(await planState(pool, old.u, old.clock.now)).toMatchObject({ planId: "editor", ended: false });
    expect(await getBalance(pool, old.u)).toBe(880);
    old.mp.mark(old.first, "refunded");
    await sync(old.d, old.id);
    expect(await planState(pool, old.u, old.clock.now)).toMatchObject({ planId: "editor", ended: false });
  });

  it("se o Mercado Pago não cancelar a antiga, tenta na próxima consulta", async () => {
    const old = await active("starter");
    old.clock.now = at("2026-12-02T12:00:00Z");
    const next = await subscribed("editor", { user: old.u, world: old.world });
    old.mp.charge(next.mpId, "approved", old.clock.now);
    old.mp.fail("cancel", 0);
    await sync(next.d, next.id);
    expect((await row(pool, old.id)).status).toBe("active");
    await sync(old.d, old.id);
    expect(old.mp.subs.get(old.mpId)!.status).toBe("cancelled");
    expect((await planState(pool, old.u, old.clock.now))!.planId).toBe("editor");
  });

  it("cartão recusado na troca: o plano antigo fica como estava", async () => {
    const old = await active("starter");
    const next = await subscribed("editor", { user: old.u, world: old.world });
    old.mp.charge(next.mpId, "rejected", T);
    await sync(next.d, next.id);
    expect(await planState(pool, old.u, T)).toMatchObject({ planId: "starter", ended: false });
    expect((await row(pool, old.id)).status).toBe("active");
  });
});

describe("outras regras", () => {
  it("conta suspensa tem a assinatura cancelada, mesmo que a primeira tentativa falhe", async () => {
    const { d, mp, u, id, mpId } = await active("pro");
    await pool.query("UPDATE users SET status = 'suspended' WHERE id = $1", [u]);
    mp.fail("cancel", 500);
    await sync(d, id);
    expect((await row(pool, id)).status).toBe("active");
    await sync(d, id);
    expect(mp.subs.get(mpId)!.status).toBe("cancelled");
    expect(await row(pool, id)).toMatchObject({ status: "cancelled", end_reason: "admin" });
  });

  it("na terceira cobrança da promoção o valor sobe para o cheio", async () => {
    const { d, mp, clock, id, mpId } = await active("pro", { promoUntil: "2026-12-10" });
    expect(mp.subs.get(mpId)!.amountMinor).toBe(5590);
    for (const when of ["2027-01-01T12:00:00Z", "2027-02-01T12:00:00Z"]) {
      expect(mp.subs.get(mpId)!.amountMinor).toBe(5590);
      clock.now = at(when);
      mp.charge(mpId, "approved", clock.now);
      await sync(d, id);
    }
    expect(mp.subs.get(mpId)!.amountMinor).toBe(6990);
    expect((await row(pool, id)).amount_minor).toBe(6990);
  });

  it("syncDue respeita os intervalos e o erro de uma não para as outras", async () => {
    const waiting = await subscribed("pro");
    const paying = await subscribed("pro", { world: waiting.world });
    waiting.mp.charge(paying.mpId, "approved", T);
    await sync(paying.d, paying.id);
    await pool.query("UPDATE subscriptions SET checked_at = $1", [T]);
    const { d, mp, clock } = waiting;
    clock.now = new Date(T.getTime() + 30_000);
    expect(await syncDue(d)).toBe(0);
    clock.now = new Date(T.getTime() + 60_000);
    expect(await syncDue(d)).toBe(1); // só a que espera
    clock.now = new Date(T.getTime() + 3_700_000);
    mp.fail("get", 500);
    expect(await syncDue(d)).toBe(2);
    expect(await syncDue(d)).toBe(0);
  });

  it("cancelada há mais de 2 dias sem nunca ter pago sai das consultas", async () => {
    const { d, mp, clock, id, mpId } = await subscribed("pro");
    mp.charge(mpId, "rejected", T);
    await sync(d, id);
    clock.now = new Date(T.getTime() + 86_400_000);
    expect(await syncDue(d)).toBe(1);
    clock.now = new Date(T.getTime() + 3 * 86_400_000);
    expect(await syncDue(d)).toBe(0);
  });
});

describe("consulta depois do fim do período (para a limpeza dos arquivos)", () => {
  const DAY = 86_400_000;

  it("marca synced_at só quando o Mercado Pago responde", async () => {
    const { d, mp, clock, id } = await active("pro");
    expect((await row(pool, id)).synced_at).toEqual(T);
    clock.now = new Date(T.getTime() + DAY);
    mp.fail("get", 500);
    await expect(sync(d, id)).rejects.toThrow();
    expect((await row(pool, id)).synced_at).toEqual(T);
  });

  it("cancelada continua sendo consultada até uma resposta 3 dias depois do fim, e depois para", async () => {
    const { d, mp, clock, id } = await active("pro");
    await cancelSubscription(d, id, "user");
    clock.now = new Date(NEXT.getTime() + DAY);
    expect(await syncDue(d)).toBe(1);
    clock.now = new Date(NEXT.getTime() + 3 * DAY + 3_600_000);
    mp.fail("get", 500);
    expect(await syncDue(d)).toBe(1); // sem resposta: tenta de novo
    clock.now = new Date(clock.now.getTime() + 3_600_000);
    expect(await syncDue(d)).toBe(1);
    clock.now = new Date(clock.now.getTime() + 3_600_000);
    expect(await syncDue(d)).toBe(0);
  });

  it("renovação cobrada pouco antes do cancelamento é percebida e devolve o período pago", async () => {
    const { d, mp, clock, id, mpId, u } = await active("pro");
    mp.charge(mpId, "approved", NEXT);
    clock.now = new Date(NEXT.getTime() + 600_000);
    await cancelSubscription(d, id, "user"); // ninguém consultou a cobrança ainda
    expect((await planState(pool, u, clock.now))!.ended).toBe(true);
    clock.now = new Date(NEXT.getTime() + 3_600_000);
    expect(await syncDue(d)).toBe(1);
    expect((await planState(pool, u, clock.now))!.ended).toBe(false);
  });
});
