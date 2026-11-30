import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate, saveConnection } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { recordCost } from "../../costs/src/index";
import { cancelPlan, checkMonitorStart, creditsFor, monitorBlock, cycleOf, debit, getBalance, grant, planState, setPlan, syncPlanCredits } from "../src/index";

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});

const T0 = new Date("2026-11-10T12:00:00Z");
const days = (n: number) => new Date(T0.getTime() + n * 86_400_000);
let n = 0;
const spend = (u: string, amount: number) => debit(pool, u, amount, "render", { type: "export", id: "00000000-0000-0000-0000-000000000000" }, `t:${++n}`);

describe("cycleOf", () => {
  it("conta meses a partir da data da assinatura, encurtando o dia quando o mês é menor", () => {
    const anchor = new Date("2026-01-31T10:00:00Z");
    expect(cycleOf(anchor, new Date("2026-02-28T09:00:00Z"))).toEqual({ start: anchor, end: new Date("2026-02-28T10:00:00Z") });
    expect(cycleOf(anchor, new Date("2026-03-01T00:00:00Z"))).toEqual({ start: new Date("2026-02-28T10:00:00Z"), end: new Date("2026-03-31T10:00:00Z") });
  });
});

describe("conta nova", () => {
  it("entra no teste de 7 dias com 50 créditos, uma vez só", async () => {
    const tokens = { accessToken: "a", refreshToken: "r", expiresAt: Date.now(), scopes: [] };
    const login = () => saveConnection(pool, { twitchUserId: "novo1", login: "novo1", tokens, encKey: "ab".repeat(32) });
    const { userId } = await login();
    await syncPlanCredits(pool, userId);
    await login();
    await syncPlanCredits(pool, userId);
    const s = (await planState(pool, userId))!;
    expect(s).toMatchObject({ planId: "teste", kind: "trial", ended: false, includedMinutes: 600, maxChannels: 1, maxRecording: 1, maxFps: 30, storageGb: 1 });
    expect(Math.round((s.endsAt!.getTime() - Date.now()) / 86_400_000)).toBe(7);
    expect(await getBalance(pool, userId)).toBe(50);
  });

  it("no fim do teste os créditos que sobraram vencem", async () => {
    const u = await seedUser(pool);
    await pool.query("UPDATE users SET plan_id = 'teste', plan_started_at = $2, plan_ends_at = $3 WHERE id = $1", [u, T0, days(7)]);
    await syncPlanCredits(pool, u, T0);
    await spend(u, 10);
    await syncPlanCredits(pool, u, days(6));
    expect(await getBalance(pool, u)).toBe(40);
    await syncPlanCredits(pool, u, days(7));
    await syncPlanCredits(pool, u, days(8));
    expect(await getBalance(pool, u)).toBe(0);
    expect((await planState(pool, u, days(8)))!.ended).toBe(true);
  });
});

describe("conta sem Twitch", () => {
  it("o teste não começou: conta como encerrado (bloqueia) e não dá créditos", async () => {
    const u = await seedUser(pool);
    await pool.query("UPDATE users SET plan_id = 'teste', plan_started_at = NULL, plan_ends_at = $2 WHERE id = $1", [u, T0]);
    await syncPlanCredits(pool, u, days(1));
    expect(await planState(pool, u, days(1))).toMatchObject({ ended: true, notStarted: true });
    expect(await getBalance(pool, u)).toBe(0);
    await pool.query("UPDATE users SET plan_started_at = $2, plan_ends_at = $3 WHERE id = $1", [u, T0, days(7)]);
    expect(await planState(pool, u, days(8))).toMatchObject({ ended: true, notStarted: false });
  });
});

describe("assinatura", () => {
  it("na renovação nada acumula, mas crédito dado pelo admin fica", async () => {
    const u = await seedUser(pool);
    expect(await setPlan(pool, u, "pro", T0)).toBe(true);
    expect(await getBalance(pool, u)).toBe(550);
    await grant(pool, u, 30, "admin_grant", `g:${u}`);
    await spend(u, 100);
    await syncPlanCredits(pool, u, days(31));
    await syncPlanCredits(pool, u, days(32));
    expect(await getBalance(pool, u)).toBe(580);
  });

  it("gastar mais que o plano consome o extra e a renovação não tira nada além disso", async () => {
    const u = await seedUser(pool);
    await setPlan(pool, u, "starter", T0);
    await grant(pool, u, 100, "admin_grant", `g:${u}`);
    await spend(u, 250);
    await syncPlanCredits(pool, u, days(31));
    expect(await getBalance(pool, u)).toBe(60 + 210);
  });

  it("cancelar vale até a renovação; reativar o mesmo plano não zera o ciclo", async () => {
    const u = await seedUser(pool);
    await setPlan(pool, u, "starter", T0);
    await spend(u, 10);
    expect(await cancelPlan(pool, u, days(3))).toBe(true);
    expect((await planState(pool, u, days(3)))!).toMatchObject({ ended: false, endsAt: new Date("2026-12-10T12:00:00Z") });
    await setPlan(pool, u, "starter", days(4));
    expect((await planState(pool, u, days(4)))!.endsAt).toBeNull();
    expect(await getBalance(pool, u)).toBe(200);
    await cancelPlan(pool, u, days(5));
    await syncPlanCredits(pool, u, days(31));
    expect(await getBalance(pool, u)).toBe(0);
    expect((await planState(pool, u, days(31)))!.ended).toBe(true);
  });

  it("trocar de plano vence o saldo do antigo e começa o novo", async () => {
    const u = await seedUser(pool);
    await setPlan(pool, u, "starter", T0);
    await setPlan(pool, u, "pro", days(2));
    expect(await getBalance(pool, u)).toBe(550);
    expect((await planState(pool, u, days(2)))!.cycle!.start).toEqual(days(2));
  });

  it("as horas contam só dentro do ciclo", async () => {
    const u = await seedUser(pool);
    await setPlan(pool, u, "starter", T0);
    const hour = (key: string, at: Date) => recordCost(pool, { provider: "vps", service: "monitor_hour", unit: "hour", units: 10 / 60, unitCostUsd: 0, userId: u, idempotencyKey: `${u}:${key}`, occurredAt: at });
    await hour("antes", days(-1));
    await hour("a", days(1));
    await hour("b", days(2));
    await hour("proximo", days(31));
    expect((await planState(pool, u, days(3)))!.usedMinutes).toBe(20);
    expect((await planState(pool, u, days(32)))!.usedMinutes).toBe(10);
  });

  it("o admin pode dar o Business, com 18 canais e 12 gravando juntos", async () => {
    const u = await seedUser(pool);
    expect(await setPlan(pool, u, "business", T0)).toBe(true);
    expect((await planState(pool, u, T0))!).toMatchObject({ planId: "business", maxChannels: 18, maxRecording: 12, storageGb: 15, ended: false });
  });

  it("não deixa dar o teste nem plano que não existe; contas antigas não ganham créditos", async () => {
    const u = await seedUser(pool);
    for (const id of ["teste", "xyz"]) expect(await setPlan(pool, u, id, T0)).toBe(false);
    await syncPlanCredits(pool, u, T0);
    expect(await getBalance(pool, u)).toBe(0);
    expect((await planState(pool, u, T0))!).toMatchObject({ planId: "beta", kind: "legacy", ended: false, cycle: null, maxRecording: null, maxFps: null });
    expect(await cancelPlan(pool, u, T0)).toBe(false);
  });
});

describe("ligar monitor com plano", () => {
  async function monitor(userId: string) {
    const p = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [userId])).rows[0].id;
    await pool.query("INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status) VALUES ($1,$2,'c','buffer',$3,'waiting_live')", [userId, `m${++n}`, p]);
  }

  it("respeita canais, horas do ciclo e o fim do plano, sem cair para créditos", async () => {
    const u = await seedUser(pool);
    await setPlan(pool, u, "starter", T0);
    await grant(pool, u, 500, "admin_grant", `g:${u}`);
    expect(await checkMonitorStart(pool, u, days(1))).toEqual({ ok: true, billing: "included" });
    await recordCost(pool, { provider: "vps", service: "monitor_hour", unit: "hour", units: 40, unitCostUsd: 0, userId: u, idempotencyKey: `${u}:h`, occurredAt: days(1) });
    expect(await checkMonitorStart(pool, u, days(2))).toEqual({ ok: false, reason: "no_hours" });
    expect(await checkMonitorStart(pool, u, days(31))).toEqual({ ok: true, billing: "included" });
    await monitor(u);
    await monitor(u);
    expect(await checkMonitorStart(pool, u, days(31))).toEqual({ ok: false, reason: "max_concurrent" });
    await cancelPlan(pool, u, days(31));
    expect(await checkMonitorStart(pool, u, days(62))).toEqual({ ok: false, reason: "plan_ended" });
  });
});

describe("preços e armazenamento", () => {
  it("exportar a 60 fps custa o dobro; a voz custa 1 crédito a cada 100 letras", () => {
    expect(creditsFor("render", { seconds: 44, fps: 30 })).toBe(5);
    expect(creditsFor("render", { seconds: 44, fps: 60 })).toBe(10);
    expect(creditsFor("tts", { chars: 1 })).toBe(1);
    expect(creditsFor("tts", { chars: 100 })).toBe(1);
    expect(creditsFor("tts", { chars: 101 })).toBe(2);
  });

  it("armazenamento cheio bloqueia o monitor; arquivo apagado ou vencido não conta; conta antiga não é barrada", async () => {
    const u = await seedUser(pool);
    const old = await seedUser(pool);
    await setPlan(pool, u, "starter", T0);
    const file = (user: string, bytes: number, key: string, expiresAt: Date | null = null) =>
      pool.query("INSERT INTO assets (user_id, kind, origin, storage_key, size_bytes, expires_at) VALUES ($1,'video','upload',$2,$3,$4)", [user, key, bytes, expiresAt]);
    await file(u, 4 * 1024 ** 3, `${u}/vencido`, days(0));
    expect((await planState(pool, u, days(1)))!.storageUsedBytes).toBe(0);
    await file(u, 4 * 1024 ** 3, `${u}/cheio`);
    await file(old, 90 * 1024 ** 3, `${old}/cheio`);
    expect(monitorBlock((await planState(pool, u, days(1)))!)).toBe("storage_full");
    expect(await checkMonitorStart(pool, u, days(1))).toEqual({ ok: false, reason: "storage_full" });
    expect(await checkMonitorStart(pool, old, days(1))).toEqual({ ok: true, billing: "included" });
  });
});

describe("plano pago pelo Mercado Pago", () => {
  const T = new Date("2026-12-01T12:00:00Z");
  it("o crédito do ciclo novo só entra quando o ciclo está pago", async () => {
    const u = await seedUser(pool);
    await setPlan(pool, u, "starter", T);
    await pool.query("UPDATE users SET plan_paid_until = '2027-01-01T12:00Z', plan_ends_at = '2027-01-04T12:00Z' WHERE id = $1", [u]);
    const later = new Date("2027-01-02T12:00:00Z");
    await syncPlanCredits(pool, u, later);
    expect(await getBalance(pool, u)).toBe(0);
    expect((await planState(pool, u, later))!.ended).toBe(false);
    await pool.query("UPDATE users SET plan_paid_until = '2027-02-01T12:00Z', plan_ends_at = '2027-02-04T12:00Z' WHERE id = $1", [u]);
    await syncPlanCredits(pool, u, later);
    await syncPlanCredits(pool, u, later);
    expect(await getBalance(pool, u)).toBe(210);
  });

  it("plano dado pelo admin solta a assinatura", async () => {
    const u = await seedUser(pool);
    await pool.query("UPDATE users SET plan_paid_until = now() WHERE id = $1", [u]);
    await setPlan(pool, u, "pro", T);
    expect((await planState(pool, u, T))!.paidUntil).toBeNull();
  });
});
