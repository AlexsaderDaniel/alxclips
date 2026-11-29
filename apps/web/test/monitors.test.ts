import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { handleListMonitors, handleResumeMonitor, handleStartMonitor, handleStopMonitor } from "../lib/monitors";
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

async function as(userId: string, url: string, init: RequestInit = {}) {
  const c = await sealSession({ userId, role: "user" }, SECRET);
  return new Request(url, { ...init, headers: { cookie: `${SESSION_COOKIE}=${c}`, "content-type": "application/json", ...(init.headers ?? {}) } });
}
const post = (link: unknown) => ({ method: "POST", body: JSON.stringify({ link }) });

async function insertMonitor(userId: string, status = "running") {
  const p = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [userId])).rows[0].id;
  return (
    await pool.query(
      `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status)
       VALUES ($1,$2,'c','buffer',$3,$4) RETURNING id`,
      [userId, randomUUID().slice(0, 8), p, status],
    )
  ).rows[0].id as string;
}

describe("rotas de monitor", () => {
  it("sem sessão => 401", async () => {
    const deps = { pool, secret: SECRET, start: async () => ({ error: "link_invalido" as const }) };
    const res = await handleStartMonitor(new Request("http://x/api/monitors", { method: "POST" }), deps);
    expect(res.status).toBe(401);
  });

  it("conta sem Twitch conectada não liga monitor: pede para conectar", async () => {
    const u = await seedUser(pool);
    await pool.query("UPDATE users SET twitch_user_id = NULL, twitch_login = NULL, email = $2 WHERE id = $1", [u, `${u}@exemplo.com`]);
    let called = false;
    const start = async () => ((called = true), { error: "link_invalido" as const });
    const m = await insertMonitor(u, "stopped");
    for (const res of [
      await handleStartMonitor(await as(u, "http://x/api/monitors", post("a")), { pool, secret: SECRET, start }),
      await handleResumeMonitor(await as(u, "http://x/api/monitors", { method: "POST" }), m, { pool, secret: SECRET, start }),
    ]) {
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: "Conecte sua conta da Twitch para ligar monitores.", code: "sem_twitch" });
    }
    expect(called).toBe(false);
  });

  it("link inválido => 422 com mensagem em português", async () => {
    const u = await seedUser(pool);
    const deps = { pool, secret: SECRET, start: async () => ({ error: "link_invalido" as const }) };
    const res = await handleStartMonitor(await as(u, "http://x/api/monitors", post("javascript:alert(1)")), deps);
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe("Esse link não é de um canal da Twitch.");
  });

  it("limite => 409; sucesso => 201 com o id", async () => {
    const u = await seedUser(pool);
    const lim = await handleStartMonitor(await as(u, "http://x/api/monitors", post("a")), { pool, secret: SECRET, start: async () => ({ error: "limite" as const, detail: "max_concurrent" }) });
    expect(lim.status).toBe(409);
    const ok = await handleStartMonitor(await as(u, "http://x/api/monitors", post("a")), { pool, secret: SECRET, start: async () => ({ monitorId: "m1", status: "waiting_live" as const }) });
    expect(ok.status).toBe(201);
    expect(await ok.json()).toEqual({ monitorId: "m1", status: "waiting_live" });
  });

  it("todo monitor ganha o perfil de até 2 minutos (com o ajuste fino); estilo e formato antigos são ignorados; ajuste inválido => 422", async () => {
    const u = await seedUser(pool);
    const seen: unknown[] = [];
    const start = async (_u: string, _l: string, opts?: unknown) => (seen.push(opts), { monitorId: "m1", status: "waiting_live" as const });
    const body = (b: object) => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ link: "a", ...b }) });
    const call = async (b: object) => handleStartMonitor(await as(u, "http://x/api/monitors", body(b)), { pool, secret: SECRET, start });
    expect((await call({ style: "curto", aspect: "16:9" })).status).toBe(201);
    expect(seen[0]).toMatchObject({ profile: { minDurationMs: 15000, maxDurationMs: 120000, aspect: "9:16" } });
    expect((await call({ advanced: { padBeforeS: 5 } })).status).toBe(201);
    expect(seen[1]).toMatchObject({ profile: { padBeforeMs: 5000, padAfterMs: 8000, maxDurationMs: 120000 } });
    expect((await call({ advanced: { minGapS: 5 } })).status).toBe(422);
    expect(seen).toHaveLength(2);
  });

  it("a lista traz o pulso ao vivo (chat ou volume) e as miniaturas dos cortes, só de quem está rodando e só do dono", async () => {
    const u = await seedUser(pool);
    const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [u])).rows[0].id;
    const monitor = async (channel: string, status: string, detection: string) =>
      (await pool.query("INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status, detection_mode) VALUES ($1,$2,$2,'buffer',$3,$4,$5) RETURNING id", [u, channel, prof, status, detection])).rows[0].id as string;
    const chat = await monitor("chat", "running", "both");
    const som = await monitor("som", "running", "audio");
    const parado = await monitor("parado", "stopped", "chat");
    for (const id of [chat, parado]) {
      await pool.query("INSERT INTO chat_windows (monitor_id, window_start, window_ms, msgs, unique_chatters) VALUES ($1, now() - interval '10 s', 5000, 20, 3), ($1, now() - interval '5 s', 5000, 50, 3), ($1, now() - interval '1 hour', 5000, 999, 3)", [id]);
    }
    await pool.query("INSERT INTO buffer_segments (monitor_id, storage_key, start_ts, end_ts, expires_at, mean_volume_db) VALUES ($1,'k', now() - interval '4 s', now(), now() + interval '1 hour', -21.5)", [som]);
    const list = (await (await handleListMonitors(await as(u, "http://x/api/monitors"), { pool, secret: SECRET })).json()) as { id: string; series: number[]; thumbs: string[] }[];
    const of = (id: string) => list.find((m) => m.id === id)!;
    expect(of(chat).series).toEqual([4, 10]);
    expect(of(som).series).toEqual([-21.5]);
    expect(of(parado).series).toEqual([]);
    expect(of(chat).thumbs).toEqual([]);
    const outro = await seedUser(pool);
    expect(await (await handleListMonitors(await as(outro, "http://x/api/monitors"), { pool, secret: SECRET })).json()).toEqual([]);
  });

  it("corpo sem link => 422", async () => {
    const u = await seedUser(pool);
    const res = await handleStartMonitor(await as(u, "http://x/api/monitors", { method: "POST", body: "{}" }), { pool, secret: SECRET, start: async () => ({ error: "link_invalido" as const }) });
    expect(res.status).toBe(422);
  });

  it("lista só os monitores do próprio usuário", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    const ma = await insertMonitor(a);
    await insertMonitor(b);
    const res = await handleListMonitors(await as(a, "http://x/api/monitors"), { pool, secret: SECRET });
    const body = (await res.json()) as { id: string }[];
    expect(body.map((m) => m.id)).toEqual([ma]);
  });

  it("parar monitor de outro usuário => 404 e nada muda", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    const mb = await insertMonitor(b);
    const res = await handleStopMonitor(await as(a, `http://x/api/monitors/${mb}/stop`, { method: "POST" }), mb, { pool, secret: SECRET });
    expect(res.status).toBe(404);
    expect((await pool.query("SELECT status FROM monitors WHERE id = $1", [mb])).rows[0].status).toBe("running");
  });

  it("parar o próprio monitor marca stopped (e é idempotente)", async () => {
    const a = await seedUser(pool);
    const ma = await insertMonitor(a);
    for (let i = 0; i < 2; i++) {
      const res = await handleStopMonitor(await as(a, `http://x/api/monitors/${ma}/stop`, { method: "POST" }), ma, { pool, secret: SECRET });
      expect(res.status).toBe(200);
    }
    expect((await pool.query("SELECT status FROM monitors WHERE id = $1", [ma])).rows[0].status).toBe("stopped");
  });
});