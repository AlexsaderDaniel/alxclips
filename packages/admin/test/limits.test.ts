import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { checkMonitorStart } from "@alx/credits";
import { checkPaused, evaluateLimits, releasePause } from "../src/index";

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});
beforeEach(async () => {
  await pool.query("TRUNCATE pauses, cost_limits, cost_events, audit_log, users CASCADE");
});

const NOON = new Date("2026-11-23T12:00:00Z");
let k = 0;
async function cost(micro: number, o: { at?: Date; userId?: string; provider?: string } = {}) {
  await pool.query(
    `INSERT INTO cost_events (occurred_at, provider, service, unit, units, unit_cost_usd, total_cost_micro_usd, user_id, idempotency_key)
     VALUES ($1,$2,'s','u',1,1,$3,$4,$5)`,
    [(o.at ?? NOON).toISOString(), o.provider ?? "vps", micro, o.userId ?? null, `k${++k}`],
  );
}
const limit = (scope: string, period: string, micro: number, action: string, o: { userId?: string; provider?: string } = {}) =>
  pool.query("INSERT INTO cost_limits (scope, provider, user_id, period, limit_micro_usd, action) VALUES ($1,$2,$3,$4,$5,$6)", [scope, o.provider ?? null, o.userId ?? null, period, micro, action]);

describe("evaluateLimits e checkPaused", () => {
  it("limite por usuário estourado pausa só esse usuário: monitores e exportações", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    await limit("user", "day", 1_000_000, "pause", { userId: a });
    await cost(1_500_000, { userId: a });
    await cost(1_500_000, { userId: b });
    expect(await evaluateLimits(pool, NOON)).toEqual({ alerts: 0, pauses: 1 });
    expect(await checkPaused(pool, { userId: a }, NOON)).toMatchObject({ paused: true });
    expect((await checkPaused(pool, { userId: a }, NOON)).reason).toMatch(/limite/i);
    expect(await checkPaused(pool, { userId: b }, NOON)).toEqual({ paused: false });
    expect(await checkMonitorStart(pool, a, NOON)).toEqual({ ok: false, reason: "paused" });
    expect((await checkMonitorStart(pool, b, NOON)).ok).toBe(true);
  });

  it("não cria uma segunda pausa enquanto a primeira vale", async () => {
    const a = await seedUser(pool);
    await limit("user", "day", 1_000_000, "pause", { userId: a });
    await cost(2_000_000, { userId: a });
    await evaluateLimits(pool, NOON);
    expect(await evaluateLimits(pool, NOON)).toEqual({ alerts: 0, pauses: 0 });
    expect((await pool.query("SELECT count(*)::int n FROM pauses")).rows[0].n).toBe(1);
  });

  it("só alerta: grava um aviso por período, uma vez, e não bloqueia", async () => {
    const a = await seedUser(pool);
    await limit("user", "day", 1_000_000, "alert", { userId: a });
    await cost(1_000_000, { userId: a });
    expect(await evaluateLimits(pool, NOON)).toEqual({ alerts: 1, pauses: 0 });
    expect(await evaluateLimits(pool, NOON)).toEqual({ alerts: 0, pauses: 0 });
    expect((await pool.query("SELECT count(*)::int n FROM audit_log WHERE action = 'cost_alert'")).rows[0].n).toBe(1);
    expect(await checkPaused(pool, { userId: a }, NOON)).toEqual({ paused: false });
  });

  it("o aviso aparece na lista de alertas (30 dias), com quem, o limite e o gasto, mesmo depois de excluir o limite", async () => {
    const a = await seedUser(pool);
    await pool.query("UPDATE users SET display_name = 'Ana' WHERE id = $1", [a]);
    await limit("user", "day", 1_000_000, "alert", { userId: a });
    await cost(1_500_000, { userId: a });
    await evaluateLimits(pool, NOON);
    const alerts = async (now = new Date()) => (await limitsAndPauses(pool, now)).alerts;
    expect(await alerts()).toMatchObject([{ scope: "user", userLogin: "Ana", period: "day", limitMicroUsd: 1_000_000, spentMicroUsd: 1_500_000 }]);
    await pool.query("DELETE FROM cost_limits");
    expect(await alerts()).toHaveLength(1);
    expect(await alerts(new Date(Date.now() + 31 * 86_400_000))).toEqual([]);
  });

  it("abaixo do limite nada acontece", async () => {
    const a = await seedUser(pool);
    await limit("user", "day", 5_000_000, "pause", { userId: a });
    await cost(1_000_000, { userId: a });
    expect(await evaluateLimits(pool, NOON)).toEqual({ alerts: 0, pauses: 0 });
  });

  it("liberar a pausa volta a permitir, grava a auditoria e a avaliação seguinte não a recria", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const a = await seedUser(pool);
    await limit("user", "day", 1_000_000, "pause", { userId: a });
    await cost(2_000_000, { userId: a });
    await evaluateLimits(pool, NOON);
    const id = (await pool.query("SELECT id FROM pauses")).rows[0].id;
    await releasePause(pool, id, admin);
    expect(await checkPaused(pool, { userId: a }, NOON)).toEqual({ paused: false });
    expect(await evaluateLimits(pool, NOON)).toEqual({ alerts: 0, pauses: 0 });
    expect(await checkPaused(pool, { userId: a }, NOON)).toEqual({ paused: false });
    const log = (await pool.query("SELECT actor_user_id, action, target_id FROM audit_log WHERE action = 'pause_released'")).rows;
    expect(log).toEqual([{ actor_user_id: admin, action: "pause_released", target_id: id }]);
  });

  it("o dia seguinte não herda a pausa do limite diário", async () => {
    const a = await seedUser(pool);
    await limit("user", "day", 1_000_000, "pause", { userId: a });
    await cost(2_000_000, { userId: a });
    await evaluateLimits(pool, NOON);
    const tomorrow = new Date("2026-11-24T08:00:00Z");
    expect(await checkPaused(pool, { userId: a }, tomorrow)).toEqual({ paused: false });
    expect(await evaluateLimits(pool, tomorrow)).toEqual({ alerts: 0, pauses: 0 });
  });

  it("limite do mês vale até o fim do mês", async () => {
    const a = await seedUser(pool);
    await limit("user", "month", 1_000_000, "pause", { userId: a });
    await cost(2_000_000, { userId: a, at: new Date("2026-11-02T00:00:00Z") });
    await evaluateLimits(pool, NOON);
    expect((await checkPaused(pool, { userId: a }, new Date("2026-11-30T23:00:00Z"))).paused).toBe(true);
    expect((await checkPaused(pool, { userId: a }, new Date("2026-12-01T01:00:00Z"))).paused).toBe(false);
  });

  it("limite global pausa todos; limite de provedor pausa só quem usa aquele provedor", async () => {
    const a = await seedUser(pool);
    await limit("global", "day", 1_000_000, "pause");
    await limit("provider", "day", 500_000, "pause", { provider: "elevenlabs" });
    await cost(2_000_000, { userId: a });
    await cost(600_000, { provider: "elevenlabs" });
    expect(await evaluateLimits(pool, NOON)).toEqual({ alerts: 0, pauses: 2 });
    expect((await checkPaused(pool, { userId: a }, NOON)).paused).toBe(true);
    expect((await checkPaused(pool, { provider: "elevenlabs" }, NOON)).paused).toBe(true);
    expect(await pool.query("SELECT 1 FROM pauses WHERE scope = 'provider'")).toMatchObject({ rowCount: 1 });
  });

  it("só o custo do período entra na conta (custo de ontem não conta no limite do dia)", async () => {
    const a = await seedUser(pool);
    await limit("user", "day", 1_000_000, "pause", { userId: a });
    await cost(5_000_000, { userId: a, at: new Date("2026-11-22T12:00:00Z") });
    expect(await evaluateLimits(pool, NOON)).toEqual({ alerts: 0, pauses: 0 });
  });
});

import { limitsAndPauses, usersWithBalance } from "../src/index";
import { grant } from "@alx/credits";

describe("usersWithBalance e limitsAndPauses", () => {
  it("lista usuários com saldo e monitores ativos", async () => {
    const a = await seedUser(pool, { login: "alice" });
    await grant(pool, a, 30, "admin_grant", `g:${a}`);
    const r = await usersWithBalance(pool);
    expect(r.find((x) => x.userId === a)).toMatchObject({ login: "alice", balance: 30, activeMonitors: 0, status: "active", plan: "beta" });
  });

  it("lista limites e só as pausas ainda em vigor", async () => {
    const a = await seedUser(pool, { login: "bob" });
    await limit("user", "day", 1_000_000, "pause", { userId: a });
    await cost(2_000_000, { userId: a });
    await evaluateLimits(pool, NOON);
    const r = await limitsAndPauses(pool, NOON);
    expect(r.limits).toMatchObject([{ scope: "user", userLogin: "bob", period: "day", limitMicroUsd: 1_000_000, action: "pause" }]);
    expect(r.pauses).toHaveLength(1);
    expect((await limitsAndPauses(pool, new Date("2026-11-24T08:00:00Z"))).pauses).toHaveLength(0);
  });
});
