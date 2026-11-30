import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb } from "@alx/db/testing";
import { getBalance, planState } from "@alx/credits";
import { cancelSubscription, refundEligible, refundSubscription, subscribe, syncSubscription } from "../src/index";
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

const NEXT = new Date("2027-01-01T12:00:00Z");
const day = (n: number) => new Date(T.getTime() + n * 86_400_000);

async function active(planId = "pro", world = setup(pool), user?: string) {
  const u = user ?? (await trialUser(pool));
  const r = (await subscribe(world.d, input(u, planId))) as { id: string };
  const mpId = (await row(pool, r.id)).mp_id as string;
  world.mp.charge(mpId, "approved", world.clock.now);
  await syncSubscription(world.d, r.id);
  return { ...world, world, u, id: r.id, mpId };
}
const paymentStatus = async (u: string) => (await pool.query("SELECT status FROM payments WHERE user_id = $1 ORDER BY created_at", [u])).rows.map((p) => p.status);

describe("cancelar", () => {
  it("para de cobrar e vale até o fim do período pago", async () => {
    const { d, mp, u, id, mpId } = await active();
    await cancelSubscription(d, id, "user");
    await cancelSubscription(d, id, "user");
    expect(mp.subs.get(mpId)!.status).toBe("cancelled");
    expect(mp.calls.filter((c) => c.startsWith("cancel"))).toHaveLength(1);
    expect(await planState(pool, u, T)).toMatchObject({ ended: false, endsAt: NEXT });
    expect(await row(pool, id)).toMatchObject({ status: "cancelled", end_reason: "user" });
  });

  it("Mercado Pago fora do ar: dá erro e nada muda", async () => {
    const { d, mp, u, id } = await active();
    mp.fail("cancel", 0);
    await expect(cancelSubscription(d, id, "user")).rejects.toMatchObject({ status: 0 });
    expect((await row(pool, id)).status).toBe("active");
    expect((await planState(pool, u, T))!.endsAt).toEqual(new Date("2027-01-04T12:00:00Z"));
  });

  it("pedido que o Mercado Pago recusa porque já estava cancelada vale como cancelado", async () => {
    const { d, mp, id, mpId } = await active();
    await mp.cancel(mpId);
    mp.fail("cancel", 400);
    await cancelSubscription(d, id, "user");
    expect((await row(pool, id)).status).toBe("cancelled");
  });

  it("enquanto processa: nada é liberado", async () => {
    const { d, mp } = setup(pool);
    const u = await trialUser(pool);
    const r = (await subscribe(d, input(u, "pro"))) as { id: string };
    await cancelSubscription(d, r.id, "user");
    expect([...mp.subs.values()][0]!.status).toBe("cancelled");
    expect((await planState(pool, u, T))!.planId).toBe("teste");
  });

  it("ainda sem saber se foi criada: procura e cancela; sem achar, não finge", async () => {
    const { d, mp } = setup(pool);
    const u = await trialUser(pool);
    mp.fail("create", 500, { afterEffect: true });
    mp.fail("find", 0);
    const r = (await subscribe(d, input(u, "pro"))) as { id: string };
    await cancelSubscription(d, r.id, "user");
    expect([...mp.subs.values()][0]!.status).toBe("cancelled");

    mp.fail("create", 500);
    const s = (await subscribe(d, input(u, "pro"))) as { id: string };
    await expect(cancelSubscription(d, s.id, "user")).rejects.toMatchObject({ status: 0 });
    expect((await row(pool, s.id)).status).toBe("creating");
  });
});

describe("reembolso", () => {
  it("até o 7º dia da primeira assinatura: devolve tudo e encerra na hora", async () => {
    const { d, mp, clock, u, id, mpId } = await active();
    clock.now = day(7);
    expect(await refundEligible(pool, id, clock.now)).toBe(true);
    expect(await refundSubscription(d, id)).toBe("ok");
    expect(mp.subs.get(mpId)!.status).toBe("cancelled");
    expect((await planState(pool, u, clock.now))!.ended).toBe(true);
    expect(await getBalance(pool, u)).toBe(0);
    expect(await paymentStatus(u)).toEqual(["refunded"]);
    expect(await refundSubscription(d, id)).toBe("not_eligible");
    await syncSubscription(d, id);
    expect((await planState(pool, u, clock.now))!.ended).toBe(true);
  });

  it("vale também depois de já ter cancelado", async () => {
    const { d, u, id } = await active();
    await cancelSubscription(d, id, "user");
    expect(await refundSubscription(d, id)).toBe("ok");
    expect((await planState(pool, u, T))!.ended).toBe(true);
  });

  it("passou dos 7 dias, não vale pelo site", async () => {
    const { d, mp, clock, id } = await active();
    clock.now = new Date(day(7).getTime() + 60_000);
    expect(await refundSubscription(d, id)).toBe("not_eligible");
    expect(mp.calls.filter((c) => c.startsWith("refund"))).toEqual([]);
  });

  it("só na primeira assinatura da conta", async () => {
    const first = await active("starter");
    first.clock.now = day(1);
    const second = await active("pro", first.world, first.u);
    expect(await refundSubscription(second.d, second.id)).toBe("not_eligible");
  });

  it("reembolso recusado: a cobrança fica cancelada e o pagamento continua como pago", async () => {
    const { d, mp, u, id } = await active();
    mp.fail("refund", 500);
    expect(await refundSubscription(d, id)).toBe("refund_failed");
    expect((await row(pool, id)).status).toBe("cancelled");
    expect(await paymentStatus(u)).toEqual(["paid"]);
    expect((await planState(pool, u, T))!.endsAt).toEqual(NEXT);
  });
});
