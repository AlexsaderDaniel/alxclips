import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb } from "@alx/db/testing";
import { priceOf, recordCost } from "../src/index";

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});

const base = { provider: "vps", service: "monitor_hour", unit: "hour", units: 10, unitCostUsd: 0.0001 };

describe("recordCost", () => {
  it("grava o total em micro-USD (10 x 0,0001 = 1000)", async () => {
    const r = await recordCost(pool, { ...base, idempotencyKey: "k1" });
    expect(r.duplicate).toBe(false);
    const row = (await pool.query("SELECT total_cost_micro_usd FROM cost_events WHERE id = $1", [r.id])).rows[0];
    expect(String(row.total_cost_micro_usd)).toBe("1000");
  });

  it("mesma chave duas vezes devolve duplicate e deixa uma linha", async () => {
    const a = await recordCost(pool, { ...base, idempotencyKey: "k2" });
    const b = await recordCost(pool, { ...base, idempotencyKey: "k2" });
    expect(a.duplicate).toBe(false);
    expect(b).toEqual({ id: a.id, duplicate: true });
    expect((await pool.query("SELECT 1 FROM cost_events WHERE idempotency_key = 'k2'")).rowCount).toBe(1);
  });

  it("recusa unidades negativas", async () => {
    await expect(recordCost(pool, { ...base, units: -1, idempotencyKey: "k3" })).rejects.toThrow();
  });

  it("o livro não se edita (trigger)", async () => {
    const r = await recordCost(pool, { ...base, idempotencyKey: "k4" });
    await expect(pool.query("UPDATE cost_events SET units = 1 WHERE id = $1", [r.id])).rejects.toThrow(/append-only/);
  });
});

describe("priceOf", () => {
  it("sem preço no .env o custo é zero (não há VPS contratada: nada de valor inventado), mas a unidade continua sendo medida", () => {
    for (const k of ["MONITOR_HOUR_COST_USD", "RENDER_SECOND_COST_USD", "CUT_SECOND_COST_USD"]) delete process.env[k];
    expect(priceOf("vps", "monitor_hour")).toEqual({ unit: "hour", unitCostUsd: 0 });
    expect(priceOf("vps", "render_second")).toEqual({ unit: "second", unitCostUsd: 0 });
    expect(priceOf("vps", "cut_second")).toEqual({ unit: "second", unitCostUsd: 0 });
  });

  it("respeita MONITOR_HOUR_COST_USD e CUT_SECOND_COST_USD quando definidos (com a VPS real)", () => {
    process.env.MONITOR_HOUR_COST_USD = "0.05";
    expect(priceOf("vps", "monitor_hour").unitCostUsd).toBe(0.05);
    delete process.env.MONITOR_HOUR_COST_USD;
    process.env.CUT_SECOND_COST_USD = "0.001";
    expect(priceOf("vps", "cut_second").unitCostUsd).toBe(0.001);
    delete process.env.CUT_SECOND_COST_USD;
  });

  it("respeita RENDER_SECOND_COST_USD", () => {
    process.env.RENDER_SECOND_COST_USD = "0.002";
    expect(priceOf("vps", "render_second")).toEqual({ unit: "second", unitCostUsd: 0.002 });
    delete process.env.RENDER_SECOND_COST_USD;
  });

  it("serviço desconhecido lança", () => {
    expect(() => priceOf("x", "y")).toThrow();
  });
});
