import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { creditsFor, debit, getBalance, grant, InsufficientCreditsError, refund } from "../src/index";

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});

const ref = () => ({ type: "export", id: randomUUID() });

describe("créditos", () => {
  it("grant 100 e debit 30 deixam 70", async () => {
    const u = await seedUser(pool);
    await grant(pool, u, 100, "admin_grant", `g:${u}`);
    await debit(pool, u, 30, "render", ref(), `d:${u}`);
    expect(await getBalance(pool, u)).toBe(70);
  });

  it("mesma idemKey no debit é duplicate e não cobra de novo", async () => {
    const u = await seedUser(pool);
    await grant(pool, u, 100, "admin_grant", `g:${u}`);
    const r = ref();
    expect((await debit(pool, u, 30, "render", r, `d:${u}`)).duplicate).toBe(false);
    expect((await debit(pool, u, 30, "render", r, `d:${u}`)).duplicate).toBe(true);
    expect(await getBalance(pool, u)).toBe(70);
  });

  it("debit com um cliente em mãos cobra nele, sem devolvê-lo ao pool, e ele segue usável depois de uma falha", async () => {
    const u = await seedUser(pool);
    await grant(pool, u, 10, "admin_grant", `g:${u}`);
    const c = await pool.connect();
    try {
      await debit(c, u, 4, "render", ref(), `d:${u}`);
      await expect(debit(c, u, 7, "render", ref(), `e:${u}`)).rejects.toThrow(InsufficientCreditsError);
      expect((await c.query("SELECT 1 AS x")).rows[0].x).toBe(1);
    } finally {
      c.release(); // lança se o debit já o tivesse devolvido
    }
    expect(await getBalance(pool, u)).toBe(6);
  });

  it("grant repetido com a mesma chave não soma duas vezes", async () => {
    const u = await seedUser(pool);
    await grant(pool, u, 50, "plan_grant", `g:${u}`);
    await grant(pool, u, 50, "plan_grant", `g:${u}`);
    expect(await getBalance(pool, u)).toBe(50);
  });

  it("saldo insuficiente lança e não grava", async () => {
    const u = await seedUser(pool);
    await grant(pool, u, 10, "admin_grant", `g:${u}`);
    await expect(debit(pool, u, 11, "render", ref(), `d:${u}`)).rejects.toThrow(InsufficientCreditsError);
    expect(await getBalance(pool, u)).toBe(10);
  });

  it("dois debits de 100 em paralelo com saldo 150: um passa, outro lança (20 rodadas)", async () => {
    for (let i = 0; i < 20; i++) {
      const u = await seedUser(pool);
      await grant(pool, u, 150, "admin_grant", `g:${u}`);
      const results = await Promise.allSettled([
        debit(pool, u, 100, "render", ref(), `a:${u}`),
        debit(pool, u, 100, "render", ref(), `b:${u}`),
      ]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      const failed = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
      expect(failed.reason).toBeInstanceOf(InsufficientCreditsError);
      expect(await getBalance(pool, u)).toBe(50);
    }
  });

  it("refund devolve uma vez só, mesmo chamado duas", async () => {
    const u = await seedUser(pool);
    await grant(pool, u, 100, "admin_grant", `g:${u}`);
    await debit(pool, u, 40, "render", ref(), `d:${u}`);
    await refund(pool, `d:${u}`);
    await refund(pool, `d:${u}`);
    expect(await getBalance(pool, u)).toBe(100);
  });

  it("refund de débito inexistente não faz nada", async () => {
    await expect(refund(pool, "nao-existe")).resolves.toBeUndefined();
  });
});

describe("creditsFor", () => {
  it("1 crédito por 10 s, mínimo 1", () => {
    expect(creditsFor("render", { seconds: 0 })).toBe(1);
    expect(creditsFor("render", { seconds: 10 })).toBe(1);
    expect(creditsFor("render", { seconds: 11 })).toBe(2);
    expect(creditsFor("render", { seconds: 61 })).toBe(7);
  });
});
