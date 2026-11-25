import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { getBalance, grant } from "@alx/credits";
import { handleCreateLimit, handleCredits, handleDeleteFixedCost, handleFixedCost, handlePayment, handleReleasePause, handleSuspend, handleUpdateFixedCost } from "../lib/admin";
import { sealSession, SESSION_COOKIE } from "../lib/session";

const SECRET = "s".repeat(40);
let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});
beforeEach(async () => {
  await pool.query("TRUNCATE users, fixed_costs, audit_log, pauses, cost_limits CASCADE");
});

const d = () => ({ pool, secret: SECRET });
async function as(userId: string, role: "user" | "admin", body: unknown) {
  const c = await sealSession({ userId, role }, SECRET);
  return new Request("http://x/", { method: "POST", body: JSON.stringify(body), headers: { cookie: `${SESSION_COOKIE}=${c}`, "content-type": "application/json" } });
}
const handlers = [
  ["credits", (r: Request) => handleCredits(r, d()), { userId: randomUUID(), amount: 5, note: "x" }],
  ["suspend", (r: Request) => handleSuspend(r, d()), { userId: randomUUID(), suspended: true }],
  ["payments", (r: Request) => handlePayment(r, d()), { userId: randomUUID(), amountMinor: 100, currency: "BRL" }],
  ["fixed-costs", (r: Request) => handleFixedCost(r, d()), { provider: "vps", item: "m", month: "2026-11", amountMicroUsd: 1 }],
  ["limits", (r: Request) => handleCreateLimit(r, d()), { scope: "global", period: "day", limitMicroUsd: 1, action: "alert" }],
  ["release", (r: Request) => handleReleasePause(r, randomUUID(), d()), {}],
] as const;

describe("acesso", () => {
  it.each(handlers)("%s: usuário comum => 403, sem sessão => 401", async (_n, run, body) => {
    const u = await seedUser(pool);
    expect((await run(await as(u, "user", body))).status).toBe(403);
    expect((await run(new Request("http://x/", { method: "POST", body: JSON.stringify(body) }))).status).toBe(401);
  });
});

describe("créditos", () => {
  it("ajustar +50 muda o saldo e grava a auditoria com o admin como ator", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const u = await seedUser(pool);
    const res = await handleCredits(await as(admin, "admin", { userId: u, amount: 50, note: "bônus do beta" }), d());
    expect(res.status).toBe(200);
    expect(await getBalance(pool, u)).toBe(50);
    const log = (await pool.query("SELECT actor_user_id, action, target_id, data FROM audit_log")).rows;
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ actor_user_id: admin, action: "credits_adjust", target_id: u });
    expect(log[0].data).toMatchObject({ amount: 50, note: "bônus do beta" });
  });

  it("ajuste negativo desconta; maior que o saldo => 422 e nada muda", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const u = await seedUser(pool);
    await grant(pool, u, 10, "admin_grant", `g:${u}`);
    expect((await handleCredits(await as(admin, "admin", { userId: u, amount: -4, note: "estorno" }), d())).status).toBe(200);
    expect(await getBalance(pool, u)).toBe(6);
    expect((await handleCredits(await as(admin, "admin", { userId: u, amount: -99, note: "x" }), d())).status).toBe(422);
    expect(await getBalance(pool, u)).toBe(6);
  });

  it("valor inválido, usuário inexistente ou sem nota => 422/404", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const u = await seedUser(pool);
    for (const amount of [0, 1.5, "a", 100_001]) expect((await handleCredits(await as(admin, "admin", { userId: u, amount, note: "x" }), d())).status).toBe(422);
    expect((await handleCredits(await as(admin, "admin", { userId: u, amount: 5, note: "" }), d())).status).toBe(422);
    expect((await handleCredits(await as(admin, "admin", { userId: randomUUID(), amount: 5, note: "x" }), d())).status).toBe(404);
  });
});

describe("suspender", () => {
  it("marca suspended, para os monitores ativos e audita; reativar volta a active", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const u = await seedUser(pool);
    const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [u])).rows[0].id;
    const m = (await pool.query("INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status) VALUES ($1,'1','c','buffer',$2,'running') RETURNING id", [u, prof])).rows[0].id;
    expect((await handleSuspend(await as(admin, "admin", { userId: u, suspended: true }), d())).status).toBe(200);
    expect((await pool.query("SELECT status FROM users WHERE id = $1", [u])).rows[0].status).toBe("suspended");
    expect((await pool.query("SELECT status FROM monitors WHERE id = $1", [m])).rows[0].status).toBe("stopped");
    expect((await pool.query("SELECT action FROM audit_log")).rows.map((r) => r.action)).toEqual(["user_suspend"]);
    await handleSuspend(await as(admin, "admin", { userId: u, suspended: false }), d());
    expect((await pool.query("SELECT status FROM users WHERE id = $1", [u])).rows[0].status).toBe("active");
  });

  it("o admin não pode suspender a si mesmo", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    expect((await handleSuspend(await as(admin, "admin", { userId: admin, suspended: true }), d())).status).toBe(422);
  });
});

describe("pagamentos e custos fixos", () => {
  it("registra pagamento manual como pago e audita", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const u = await seedUser(pool);
    expect((await handlePayment(await as(admin, "admin", { userId: u, amountMinor: 4990, currency: "BRL" }), d())).status).toBe(201);
    expect((await pool.query("SELECT amount_minor, currency, status, provider FROM payments")).rows).toEqual([{ amount_minor: 4990, currency: "BRL", status: "paid", provider: "manual" }]);
    expect((await handlePayment(await as(admin, "admin", { userId: u, amountMinor: -5, currency: "BRL" }), d())).status).toBe(422);
    expect((await handlePayment(await as(admin, "admin", { userId: u, amountMinor: 5, currency: "reais" }), d())).status).toBe(422);
  });

  it("custo fixo repetido para (provedor, item, mês) é recusado (409); mês inválido => 422", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const body = { provider: "vps", item: "mensalidade", month: "2026-11", amountMicroUsd: 12_000_000 };
    expect((await handleFixedCost(await as(admin, "admin", body), d())).status).toBe(201);
    expect((await handleFixedCost(await as(admin, "admin", body), d())).status).toBe(409);
    expect((await handleFixedCost(await as(admin, "admin", { ...body, month: "11/2026" }), d())).status).toBe(422);
    expect((await pool.query("SELECT month::text m FROM fixed_costs")).rows).toEqual([{ m: "2026-11-01" }]);
  });
});

describe("custos fixos editáveis (painel Financeiro)", () => {
  const send = async (userId: string, role: "user" | "admin", method: string, body?: unknown) => {
    const c = await sealSession({ userId, role }, SECRET);
    return new Request("http://x/", { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { cookie: `${SESSION_COOKIE}=${c}`, "content-type": "application/json" } });
  };
  const add = async (admin: string, body: object) => (await (await handleFixedCost(await send(admin, "admin", "POST", body), d())).json()) as { id: string };

  it("aceita o valor em dólares e o provedor é opcional (vira outros)", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const r = await handleFixedCost(await send(admin, "admin", "POST", { item: "Domínio", month: "2026-11", amountUsd: 12.5 }), d());
    expect(r.status).toBe(201);
    expect((await pool.query("SELECT provider, item, amount_micro_usd::int AS v FROM fixed_costs")).rows).toEqual([{ provider: "outros", item: "Domínio", v: 12_500_000 }]);
    expect((await handleFixedCost(await send(admin, "admin", "POST", { item: "x", month: "2026-11", amountUsd: -1 }), d())).status).toBe(422);
    expect((await handleFixedCost(await send(admin, "admin", "POST", { item: "x", month: "2026-11" }), d())).status).toBe(422);
  });

  it("editar muda o nome e/ou o valor, audita; repetido => 409; inexistente => 404; valor ou nome inválido => 422", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const a = await add(admin, { item: "VPS", month: "2026-11", amountUsd: 10 });
    const b = await add(admin, { item: "Domínio", month: "2026-11", amountUsd: 2 });
    const patch = async (id: string, body: object) => handleUpdateFixedCost(await send(admin, "admin", "PATCH", body), id, d());
    expect((await patch(a.id, { item: "Servidor", amountUsd: 25 })).status).toBe(200);
    expect((await pool.query("SELECT item, amount_micro_usd::int AS v FROM fixed_costs WHERE id = $1", [a.id])).rows[0]).toEqual({ item: "Servidor", v: 25_000_000 });
    expect((await patch(a.id, { amountUsd: 30 })).status).toBe(200); // só o valor
    expect((await pool.query("SELECT item, amount_micro_usd::int AS v FROM fixed_costs WHERE id = $1", [a.id])).rows[0]).toEqual({ item: "Servidor", v: 30_000_000 });
    expect((await patch(b.id, { item: "Servidor" })).status).toBe(409);
    expect((await patch(randomUUID(), { amountUsd: 1 })).status).toBe(404);
    expect((await patch(a.id, {})).status).toBe(422);
    expect((await patch(a.id, { amountUsd: -5 })).status).toBe(422);
    expect((await patch(a.id, { item: "  " })).status).toBe(422);
    expect((await pool.query("SELECT action FROM audit_log WHERE action = 'fixed_cost_edit'")).rowCount).toBe(2);
  });

  it("excluir tira o custo; repetir => 404; só admin (403) e logado (401)", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const u = await seedUser(pool);
    const a = await add(admin, { item: "VPS", month: "2026-11", amountUsd: 10 });
    expect((await handleDeleteFixedCost(await send(u, "user", "DELETE"), a.id, d())).status).toBe(403);
    expect((await handleDeleteFixedCost(new Request("http://x/", { method: "DELETE" }), a.id, d())).status).toBe(401);
    expect((await handleUpdateFixedCost(await send(u, "user", "PATCH", { amountUsd: 1 }), a.id, d())).status).toBe(403);
    expect((await handleDeleteFixedCost(await send(admin, "admin", "DELETE"), a.id, d())).status).toBe(200);
    expect((await pool.query("SELECT 1 FROM fixed_costs")).rowCount).toBe(0);
    expect((await handleDeleteFixedCost(await send(admin, "admin", "DELETE"), a.id, d())).status).toBe(404);
    expect((await pool.query("SELECT action FROM audit_log WHERE action = 'fixed_cost_delete'")).rowCount).toBe(1);
  });
});

describe("limites e pausas", () => {
  it("cria limite e libera pausa pela rota", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const u = await seedUser(pool);
    expect((await handleCreateLimit(await as(admin, "admin", { scope: "user", userId: u, period: "day", limitMicroUsd: 2_000_000, action: "pause" }), d())).status).toBe(201);
    expect((await handleCreateLimit(await as(admin, "admin", { scope: "global", period: "week", limitMicroUsd: 1, action: "pause" }), d())).status).toBe(422);
    expect((await handleCreateLimit(await as(admin, "admin", { scope: "provider", period: "day", limitMicroUsd: 1, action: "pause" }), d())).status).toBe(422);
    const pause = (await pool.query("INSERT INTO pauses (scope, user_id, reason) VALUES ('user',$1,'t') RETURNING id", [u])).rows[0].id;
    expect((await handleReleasePause(await as(admin, "admin", {}), pause, d())).status).toBe(200);
    expect((await pool.query("SELECT released_at IS NOT NULL AS r FROM pauses WHERE id = $1", [pause])).rows[0].r).toBe(true);
    expect((await handleReleasePause(await as(admin, "admin", {}), "nao-uuid", d())).status).toBe(404);
  });
});
