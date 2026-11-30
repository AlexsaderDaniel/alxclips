import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { grant } from "@alx/credits";
import { handleMe } from "../lib/me";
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
  await pool.query("TRUNCATE users CASCADE");
});

async function as(userId: string, role: "user" | "admin" = "user") {
  const c = await sealSession({ userId, role }, SECRET);
  return new Request("http://x/api/me", { headers: { cookie: `${SESSION_COOKIE}=${c}` } });
}

describe("GET /api/me", () => {
  it("devolve login, papel, saldo, plano, uso do mês e cortes pendentes", async () => {
    const u = await seedUser(pool, { login: "alice" });
    await grant(pool, u, 42, "admin_grant", `g:${u}`);
    const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [u])).rows[0].id;
    const m = (
      await pool.query(
        `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status, minutes_monitored) VALUES ($1,'1','c','buffer',$2,'running',90) RETURNING id`,
        [u, prof],
      )
    ).rows[0].id;
    for (const state of ["pending", "pending", "approved"]) {
      await pool.query(
        `INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, source, state) VALUES ($1, now(), now() + interval '9 s', now(), 0.5, 'chat_spike','buffer',$2)`,
        [m, state],
      );
    }
    const res = await handleMe(await as(u), { pool, secret: SECRET });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      login: "alice",
      twitch: "alice",
      avatar: null,
      country: null,
      role: "user",
      credits: 42,
      plan: { id: "beta", name: "Beta fechado", kind: "legacy", ended: false, notStarted: false, endsAt: null, renewsAt: null, filesDeleteAt: null, includedHours: 100, maxConcurrentMonitors: 1, maxRecording: null, maxAutoCutsPerHour: 10, maxFps: null, storageGb: 20 },
      storageUsedGb: 0,
      usedHours: 1.5,
      pendingMoments: 2,
      activeMonitors: 1,
    });
  });

  it("conta por e-mail mostra o nome, sem Twitch e com o teste por começar", async () => {
    const r = await pool.query("INSERT INTO users (email, display_name, plan_id, plan_ends_at) VALUES ('a@b.com','Ana','teste',now()) RETURNING id");
    const body = (await (await handleMe(await as(r.rows[0].id), { pool, secret: SECRET })).json()) as { login: string; twitch: string | null; plan: { notStarted: boolean } };
    expect(body).toMatchObject({ login: "Ana", twitch: null, plan: { notStarted: true } });
  });

  it("plano pago com fim marcado diz quando os arquivos são apagados; assinatura em dia, não", async () => {
    const u = await seedUser(pool);
    const end = new Date("2100-01-01T12:00:00Z");
    const filesAt = async () => ((await (await handleMe(await as(u), { pool, secret: SECRET })).json()) as { plan: { filesDeleteAt: number | null } }).plan.filesDeleteAt;
    await pool.query("UPDATE users SET plan_id = 'pro', plan_started_at = now(), plan_ends_at = $2 WHERE id = $1", [u, end]);
    expect(await filesAt()).toBe(Date.parse("2100-01-04T12:00:00Z"));
    await pool.query("UPDATE users SET plan_paid_until = $2 WHERE id = $1", [u, new Date("2099-12-29T12:00:00Z")]); // renova: o fim inclui a tolerância
    expect(await filesAt()).toBeNull();
  });

  it("admin aparece como admin; usuário novo tem saldo 0 e nada pendente", async () => {
    const u = await seedUser(pool, { role: "admin" });
    const body = (await (await handleMe(await as(u, "admin"), { pool, secret: SECRET })).json()) as Record<string, unknown>;
    expect(body).toMatchObject({ role: "admin", credits: 0, pendingMoments: 0, activeMonitors: 0, usedHours: 0 });
  });

  it("sem sessão => 401", async () => {
    expect((await handleMe(new Request("http://x/api/me"), { pool, secret: SECRET })).status).toBe(401);
  });
});
