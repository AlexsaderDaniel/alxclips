import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { checkMonitorStart, grant, minutesUsedThisMonth } from "../src/index";

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});

const NOW = new Date("2026-11-15T12:00:00Z");
let n = 0;

async function profile(userId: string): Promise<string> {
  const r = await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [userId]);
  return r.rows[0].id;
}
async function monitor(userId: string, o: { status?: string; minutes?: number; startedAt?: string } = {}) {
  const pid = await profile(userId);
  await pool.query(
    `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status, minutes_monitored, started_at)
     VALUES ($1,$2,$3,'buffer',$4,$5,$6,$7)`,
    [userId, `ch${++n}`, `canal${n}`, pid, o.status ?? "running", o.minutes ?? 0, o.startedAt ?? NOW.toISOString()],
  );
}

describe("checkMonitorStart", () => {
  it("usuário suspenso é bloqueado", async () => {
    const u = await seedUser(pool, { status: "suspended" });
    expect(await checkMonitorStart(pool, u, NOW)).toEqual({ ok: false, reason: "suspended" });
  });

  it("monitores ativos no limite do plano bloqueiam o próximo (max_concurrent)", async () => {
    await pool.query("UPDATE plans SET max_concurrent_monitors = 2 WHERE id = 'beta'"); // fixa o limite do teste
    const u = await seedUser(pool);
    await monitor(u, { status: "running" });
    await monitor(u, { status: "waiting_live" });
    expect(await checkMonitorStart(pool, u, NOW)).toEqual({ ok: false, reason: "max_concurrent" });
    await pool.query("UPDATE plans SET max_concurrent_monitors = 5 WHERE id = 'beta'");
  });

  it("monitor parado não conta como ativo", async () => {
    const u = await seedUser(pool);
    await monitor(u, { status: "stopped" });
    await monitor(u, { status: "stopped" });
    expect(await checkMonitorStart(pool, u, NOW)).toEqual({ ok: true, billing: "included" });
  });

  it("minutos do mês abaixo do incluso => included", async () => {
    const u = await seedUser(pool);
    await monitor(u, { status: "stopped", minutes: 5999 });
    expect(await checkMonitorStart(pool, u, NOW)).toEqual({ ok: true, billing: "included" });
  });

  it("estourou os minutos e tem saldo => credits", async () => {
    const u = await seedUser(pool);
    await monitor(u, { status: "stopped", minutes: 6000 });
    await grant(pool, u, 5, "admin_grant", `g:${u}`);
    expect(await checkMonitorStart(pool, u, NOW)).toEqual({ ok: true, billing: "credits" });
  });

  it("estourou os minutos e sem saldo => no_credits", async () => {
    const u = await seedUser(pool);
    await monitor(u, { status: "stopped", minutes: 6000 });
    expect(await checkMonitorStart(pool, u, NOW)).toEqual({ ok: false, reason: "no_credits" });
  });

  it("minutos do mês anterior não contam (virada de mês)", async () => {
    const u = await seedUser(pool);
    await monitor(u, { status: "stopped", minutes: 9000, startedAt: "2026-10-20T12:00:00Z" });
    expect(await minutesUsedThisMonth(pool, u, NOW)).toBe(0);
    expect(await checkMonitorStart(pool, u, NOW)).toEqual({ ok: true, billing: "included" });
  });
});
