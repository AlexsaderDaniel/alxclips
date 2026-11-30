import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { getBalance, grant, planState } from "@alx/credits";
import { subscribe, syncSubscription } from "@alx/billing";
import { usersWithBalance } from "@alx/admin";
import { input, row, setup, T, trialUser } from "../../../packages/billing/test/helpers";
import { handleCreateLimit, handleCreateRecurringCost, handleCredits, handleDeleteLimit, handleDeleteRecurringCost, handleUpdateRecurringCost,handlePayment, handlePlan, handleReleasePause, handleSuspend } from "../lib/admin";
import { handleLedger } from "../lib/account";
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
  await pool.query("TRUNCATE users, fixed_costs, recurring_costs, audit_log, pauses, cost_limits CASCADE");
});

const d = () => ({ pool, secret: SECRET });
async function as(userId: string, role: "user" | "admin", body: unknown) {
  const c = await sealSession({ userId, role }, SECRET);
  return new Request("http://x/", { method: "POST", body: JSON.stringify(body), headers: { cookie: `${SESSION_COOKIE}=${c}`, "content-type": "application/json" } });
}
const handlers = [
  ["credits", (r: Request) => handleCredits(r, d()), { userId: randomUUID(), amount: 5, note: "x" }],
  ["suspend", (r: Request) => handleSuspend(r, d()), { userId: randomUUID(), suspended: true }],
  ["plan", (r: Request) => handlePlan(r, d()), { userId: randomUUID(), planId: "pro" }],
  ["payments", (r: Request) => handlePayment(r, d()), { userId: randomUUID(), amountMinor: 100, currency: "BRL" }],
  ["delete-limit", (r: Request) => handleDeleteLimit(r, randomUUID(), d()), {}],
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

describe("planos", () => {
  it("o admin dá e cancela o plano, com auditoria", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const u = await seedUser(pool);
    expect((await handlePlan(await as(admin, "admin", { userId: u, planId: "starter" }), d())).status).toBe(200);
    expect(await getBalance(pool, u)).toBe(210);
    expect((await handlePlan(await as(admin, "admin", { userId: u, planId: "cancelar" }), d())).status).toBe(200);
    const r = (await pool.query("SELECT plan_id, plan_ends_at FROM users WHERE id = $1", [u])).rows[0];
    expect(r.plan_id).toBe("starter");
    expect(r.plan_ends_at).not.toBeNull();
    expect((await pool.query("SELECT count(*)::int n FROM audit_log WHERE actor_user_id = $1 AND action = 'user_plan'", [admin])).rows[0].n).toBe(2);
  });

  it("recusa plano indisponível e cancelamento de quem não assina", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const u = await seedUser(pool);
    for (const planId of ["business", "teste", "nada", "cancelar", 5]) {
      expect((await handlePlan(await as(admin, "admin", { userId: u, planId }), d())).status).toBe(422);
    }
  });
});

describe("retirar o plano na hora", () => {
  const remove = async (admin: string, userId: string, extra: object = {}) => handlePlan(await as(admin, "admin", { userId, planId: "retirar" }), { ...d(), ...extra });

  it("plano pago acaba na hora, zera os créditos do plano e fica registrado; na própria conta não", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const u = await seedUser(pool);
    await handlePlan(await as(admin, "admin", { userId: u, planId: "starter" }), d());
    expect((await remove(admin, u)).status).toBe(200);
    expect((await planState(pool, u))!).toMatchObject({ planId: "starter", ended: true, notStarted: false });
    expect(await getBalance(pool, u)).toBe(0);
    expect((await pool.query("SELECT count(*)::int n FROM audit_log WHERE action = 'user_plan' AND data->>'planId' = 'retirar'")).rows[0].n).toBe(1);
    expect((await remove(admin, admin)).status).toBe(422);
    expect((await planState(pool, admin))!.ended).toBe(false);
  });

  it("conta antiga vira teste encerrado, e teste sem começar não começa mais ao conectar a Twitch", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const old = await seedUser(pool);
    const fresh = await seedUser(pool);
    await pool.query("UPDATE users SET plan_id = 'teste', plan_started_at = NULL, plan_ends_at = now() WHERE id = $1", [fresh]);
    for (const u of [old, fresh]) {
      expect((await remove(admin, u)).status).toBe(200);
      expect((await planState(pool, u))!).toMatchObject({ planId: "teste", kind: "trial", ended: true, notStarted: false });
    }
  });

  it("com assinatura: cancela no Mercado Pago antes, e a consulta depois não devolve o plano", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const w = setup(pool);
    const u = await trialUser(pool);
    const r = await subscribe(w.d, input(u, "pro"));
    if (!r.ok) throw new Error(r.reason);
    const mpId = (await row(pool, r.id)).mp_id as string;
    w.mp.charge(mpId, "approved", T);
    await syncSubscription(w.d, r.id);
    expect((await remove(admin, u)).status).toBe(502); // sem as chaves do Mercado Pago nada muda
    expect((await planState(pool, u, T))!.ended).toBe(false);
    expect((await remove(admin, u, { billing: w.d })).status).toBe(200);
    expect((await row(pool, r.id)).status).toBe("cancelled");
    await syncSubscription(w.d, r.id);
    expect((await planState(pool, u, new Date()))!).toMatchObject({ planId: "pro", ended: true, paidUntil: null });
    expect((await pool.query("SELECT subscription_id FROM users WHERE id = $1", [u])).rows[0].subscription_id).toBeNull();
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

  it("o motivo aparece no extrato de quem foi ajustado e na lista do admin, só para essa pessoa", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const [u, other] = [await seedUser(pool), await seedUser(pool)];
    for (const [userId, amount, note] of [[u, 50, "bônus de boas-vindas"], [u, 50, "segundo bônus igual"], [u, -4, "correção"], [other, 7, "de outra pessoa"]] as const) {
      expect((await handleCredits(await as(admin, "admin", { userId, amount, note }), d())).status).toBe(200);
    }
    const ledger = async (id: string) => ((await (await handleLedger(await as(id, "user", {}), d())).json()) as { entries: { delta: number; note: string | null }[] }).entries.map((e) => [e.delta, e.note]);
    expect(await ledger(u)).toEqual([[-4, "correção"], [50, "segundo bônus igual"], [50, "bônus de boas-vindas"]]);
    const row = (await usersWithBalance(pool)).find((x) => x.userId === u)!;
    expect(row.adjustments.map((a) => [a.amount, a.note])).toEqual([[-4, "correção"], [50, "segundo bônus igual"], [50, "bônus de boas-vindas"]]);
  });

  it("ajuste feito antes de o extrato ligar o motivo ainda o mostra; outros lançamentos não ganham motivo", async () => {
    const u = await seedUser(pool);
    await grant(pool, u, 10, "admin_grant", `velho:${u}`);
    await pool.query("INSERT INTO audit_log (action, target_type, target_id, data) VALUES ('credits_adjust','user',$1,$2)", [u, JSON.stringify({ amount: 10, note: "ajuste antigo" })]);
    await grant(pool, u, 3, "plan_grant", `plano:${u}`);
    const body = (await (await handleLedger(await as(u, "user", {}), d())).json()) as { entries: { delta: number; note: string | null }[] };
    expect(body.entries.map((e) => [e.delta, e.note])).toEqual([[3, null], [10, "ajuste antigo"]]);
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

describe("pagamentos", () => {
  it("registra pagamento manual como pago e audita", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const u = await seedUser(pool);
    expect((await handlePayment(await as(admin, "admin", { userId: u, amountMinor: 4990, currency: "BRL" }), d())).status).toBe(201);
    expect((await pool.query("SELECT amount_minor, currency, status, provider FROM payments")).rows).toEqual([{ amount_minor: 4990, currency: "BRL", status: "paid", provider: "manual" }]);
    expect((await handlePayment(await as(admin, "admin", { userId: u, amountMinor: -5, currency: "BRL" }), d())).status).toBe(422);
    expect((await handlePayment(await as(admin, "admin", { userId: u, amountMinor: 5, currency: "reais" }), d())).status).toBe(422);
  });
});

describe("despesas fixas que se repetem todo mês (painel Financeiro)", () => {
  const send = async (userId: string, role: "user" | "admin", method: string, body?: unknown, url = "http://x/") => {
    const c = await sealSession({ userId, role }, SECRET);
    return new Request(url, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { cookie: `${SESSION_COOKIE}=${c}`, "content-type": "application/json" } });
  };
  const create = async (admin: string, body: object) => (await handleCreateRecurringCost(await send(admin, "admin", "POST", body), d())).json() as Promise<{ id: string }>;
  const rows = async () => (await pool.query("SELECT name, amount_minor::int AS v, due_day, estimated, from_month::text AS de, until_month::text AS ate FROM recurring_costs ORDER BY from_month, name")).rows;

  it("cria com valor em reais, dia de pagamento e 'estimado'; começa no mês informado", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const r = await handleCreateRecurringCost(await send(admin, "admin", "POST", { name: "Claude Code", amountBrl: 110, dueDay: 23, month: "2026-11" }), d());
    expect(r.status).toBe(201);
    await create(admin, { name: "VPS", amountBrl: 80.5, estimated: true, month: "2026-11" });
    expect(await rows()).toEqual([
      { name: "Claude Code", v: 11000, due_day: 23, estimated: false, de: "2026-11-01", ate: null },
      { name: "VPS", v: 8050, due_day: null, estimated: true, de: "2026-11-01", ate: null },
    ]);
    expect((await pool.query("SELECT count(*)::int AS n FROM audit_log WHERE action = 'recurring_cost_add'")).rows[0].n).toBe(2);
  });

  it("recusa nome vazio, valor negativo, dia fora de 1 a 31 e mês inválido (422)", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const bad = [{ name: " ", amountBrl: 10 }, { name: "x", amountBrl: -1 }, { name: "x" }, { name: "x", amountBrl: 10, dueDay: 32 }, { name: "x", amountBrl: 10, dueDay: 0 }, { name: "x", amountBrl: 10, dueDay: 1.5 }, { name: "x", amountBrl: 10, month: "11/2026" }];
    for (const b of bad) expect((await handleCreateRecurringCost(await send(admin, "admin", "POST", b), d())).status, JSON.stringify(b)).toBe(422);
    expect(await rows()).toEqual([]);
  });

  it("mudar nome, dia ou 'estimado' vale para o item todo; mudar o valor vale a partir do mês e guarda o histórico", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const a = await create(admin, { name: "VPS", amountBrl: 80, estimated: true, month: "2026-09" });
    const patch = async (id: string, body: object) => handleUpdateRecurringCost(await send(admin, "admin", "PATCH", body), id, d());
    expect((await patch(a.id, { month: "2026-11", name: "Servidor", dueDay: 5, estimated: false })).status).toBe(200);
    expect(await rows()).toEqual([{ name: "Servidor", v: 8000, due_day: 5, estimated: false, de: "2026-09-01", ate: null }]);
    // valor novo em novembro: setembro e outubro continuam com 80; de novembro em diante vale 95
    const res = await patch(a.id, { month: "2026-11", amountBrl: 95 });
    expect(res.status).toBe(200);
    const novo = (await res.json()) as { id: string };
    expect(novo.id).not.toBe(a.id);
    expect(await rows()).toEqual([
      { name: "Servidor", v: 8000, due_day: 5, estimated: false, de: "2026-09-01", ate: "2026-10-01" },
      { name: "Servidor", v: 9500, due_day: 5, estimated: false, de: "2026-11-01", ate: null },
    ]);
    // no mês em que o item começou, o valor muda no próprio item
    const b = await create(admin, { name: "Domínio", amountBrl: 10, month: "2026-11" });
    await patch(b.id, { month: "2026-11", amountBrl: 12 });
    expect((await rows()).filter((r) => r.name === "Domínio")).toEqual([{ name: "Domínio", v: 1200, due_day: null, estimated: false, de: "2026-11-01", ate: null }]);
  });

  it("editar: item inexistente => 404; nada para mudar ou valor/dia inválido => 422", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const a = await create(admin, { name: "VPS", amountBrl: 80, month: "2026-11" });
    const patch = async (id: string, body: object) => handleUpdateRecurringCost(await send(admin, "admin", "PATCH", body), id, d());
    expect((await patch(randomUUID(), { month: "2026-11", amountBrl: 1 })).status).toBe(404);
    expect((await patch(a.id, { month: "2026-11" })).status).toBe(422);
    expect((await patch(a.id, { month: "2026-11", amountBrl: -3 })).status).toBe(422);
    expect((await patch(a.id, { month: "2026-11", dueDay: 40 })).status).toBe(422);
    expect((await patch(a.id, { month: "2026-11", name: "  " })).status).toBe(422);
  });

  it("excluir: no mês em que começou apaga; depois disso só encerra (os meses anteriores continuam com o custo)", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const velho = await create(admin, { name: "Antigo", amountBrl: 50, month: "2026-08" });
    const novo = await create(admin, { name: "Novo", amountBrl: 20, month: "2026-11" });
    const del = async (id: string, mes: string) => handleDeleteRecurringCost(await send(admin, "admin", "DELETE", undefined, `http://x/?mes=${mes}`), id, d());
    expect((await del(novo.id, "2026-11")).status).toBe(200);
    expect((await del(velho.id, "2026-11")).status).toBe(200);
    expect(await rows()).toEqual([{ name: "Antigo", v: 5000, due_day: null, estimated: false, de: "2026-08-01", ate: "2026-10-01" }]);
    expect((await del(novo.id, "2026-11")).status).toBe(404);
  });

  it("só admin (403) e logado (401)", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const u = await seedUser(pool);
    const a = await create(admin, { name: "VPS", amountBrl: 80, month: "2026-11" });
    expect((await handleCreateRecurringCost(await send(u, "user", "POST", { name: "x", amountBrl: 1 }), d())).status).toBe(403);
    expect((await handleUpdateRecurringCost(await send(u, "user", "PATCH", { month: "2026-11", amountBrl: 1 }), a.id, d())).status).toBe(403);
    expect((await handleDeleteRecurringCost(await send(u, "user", "DELETE", undefined, "http://x/?mes=2026-11"), a.id, d())).status).toBe(403);
    expect((await handleCreateRecurringCost(new Request("http://x/", { method: "POST", body: "{}" }), d())).status).toBe(401);
  });
});

describe("limites e pausas", () => {
  it("excluir o limite libera a pausa que ele criou, deixa as outras e audita", async () => {
    const admin = await seedUser(pool, { role: "admin" });
    const u = await seedUser(pool);
    const { id } = (await (await handleCreateLimit(await as(admin, "admin", { scope: "user", userId: u, period: "day", limitMicroUsd: 1, action: "pause" }), d())).json()) as { id: string };
    await pool.query("INSERT INTO pauses (scope, user_id, reason, limit_id, period_key) VALUES ('user',$1,'do limite',$2,'k'), ('user',$1,'outra',NULL,NULL)", [u, id]);
    const del = async (who: string, role: "user" | "admin", limitId: string) => handleDeleteLimit(await as(who, role, {}), limitId, d());
    expect((await del(u, "user", id)).status).toBe(403);
    expect((await del(admin, "admin", id)).status).toBe(200);
    expect((await pool.query("SELECT count(*)::int n FROM cost_limits")).rows[0].n).toBe(0);
    expect((await pool.query("SELECT reason, released_at IS NOT NULL AS solta FROM pauses ORDER BY reason")).rows).toEqual([{ reason: "do limite", solta: true }, { reason: "outra", solta: false }]);
    expect((await pool.query("SELECT count(*)::int n FROM audit_log WHERE action = 'cost_limit_delete'")).rows[0].n).toBe(1);
    expect((await del(admin, "admin", id)).status).toBe(404);
    expect((await del(admin, "admin", "nao-uuid")).status).toBe(404);
  });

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

describe("assinatura no Mercado Pago", () => {
  /** Conta com assinatura ativa e o admin ligado ao mesmo Mercado Pago de mentira. */
  async function subscriber() {
    const w = setup(pool);
    const admin = await seedUser(pool, { role: "admin" });
    const u = await trialUser(pool);
    const r = (await subscribe(w.d, input(u, "pro"))) as { id: string };
    const mpId = (await row(pool, r.id)).mp_id as string;
    w.mp.charge(mpId, "approved", T);
    await syncSubscription(w.d, r.id);
    const deps = { pool, secret: SECRET, billing: w.d };
    return { ...w, admin, u, id: r.id, mpId, deps };
  }
  const plan = async (s: Awaited<ReturnType<typeof subscriber>>, planId: string, deps = s.deps) =>
    handlePlan(await as(s.admin, "admin", { userId: s.u, planId }), deps);
  const text = async (r: Response) => ((await r.json()) as { error?: string; warning?: string });

  it("não troca o plano à mão de quem assina", async () => {
    const s = await subscriber();
    const res = await plan(s, "studio");
    expect(res.status).toBe(422);
    expect((await text(res)).error).toBe("Essa conta tem assinatura no Mercado Pago. Cancele antes de trocar o plano.");
    expect((await pool.query("SELECT plan_id FROM users WHERE id = $1", [s.u])).rows[0].plan_id).toBe("pro");
  });

  it("cancelar cancela no Mercado Pago; sem resposta dele, nada muda", async () => {
    const s = await subscriber();
    s.mp.fail("cancel", 0);
    const res = await plan(s, "cancelar");
    expect(res.status).toBe(502);
    expect((await text(res)).error).toBe("O Mercado Pago não respondeu. Nada mudou; tente de novo.");
    expect((await row(pool, s.id)).status).toBe("active");
    expect((await plan(s, "cancelar", { ...s.deps, billing: null as never })).status).toBe(502);
    expect((await plan(s, "cancelar")).status).toBe(200);
    expect(s.mp.subs.get(s.mpId)!.status).toBe("cancelled");
    expect(await row(pool, s.id)).toMatchObject({ status: "cancelled", end_reason: "admin" });
  });

  it("suspender cancela a assinatura", async () => {
    const s = await subscriber();
    const res = await handleSuspend(await as(s.admin, "admin", { userId: s.u, suspended: true }), s.deps);
    expect(await res.json()).toEqual({ ok: true });
    expect(s.mp.subs.get(s.mpId)!.status).toBe("cancelled");
  });

  it("suspende mesmo se o cancelamento falhar, avisando", async () => {
    const s = await subscriber();
    s.mp.fail("cancel", 500);
    const res = await handleSuspend(await as(s.admin, "admin", { userId: s.u, suspended: true }), s.deps);
    expect(res.status).toBe(200);
    expect((await text(res)).warning).toBe("A assinatura ainda não foi cancelada; o servidor vai tentar de novo.");
    expect((await pool.query("SELECT status FROM users WHERE id = $1", [s.u])).rows[0].status).toBe("suspended");
  });

  it("a lista de usuários diz a situação da assinatura", async () => {
    const s = await subscriber();
    const of = async () => (await usersWithBalance(pool)).find((x) => x.userId === s.u)!.subscription;
    expect(await of()).toBe("active");
    await plan(s, "cancelar");
    expect(await of()).toBeNull();
    await subscribe(s.d, input(s.u, "editor"));
    expect(await of()).toBe("pending");
  });
});
