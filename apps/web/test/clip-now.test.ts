import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { handleClipNow, handleStartMonitor } from "../lib/monitors";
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

async function as(userId: string, url: string, init: RequestInit = {}) {
  const c = await sealSession({ userId, role: "user" }, SECRET);
  return new Request(url, { ...init, headers: { cookie: `${SESSION_COOKIE}=${c}`, "content-type": "application/json" } });
}

describe("modo de detecção na criação do monitor", () => {
  it("repassa chat, audio ou both; desconhecido => 422; ausente => undefined", async () => {
    const u = await seedUser(pool);
    const seen: unknown[] = [];
    const deps = {
      pool,
      secret: SECRET,
      start: async (_u: string, _l: string, o?: { detection?: string }) => (seen.push(o?.detection), { monitorId: "m1", status: "waiting_live" as const }),
    };
    const post = async (body: unknown) => handleStartMonitor(await as(u, "http://x/api/monitors", { method: "POST", body: JSON.stringify(body) }), deps);
    for (const detection of ["chat", "audio", "both"]) expect((await post({ link: "a", detection })).status).toBe(201);
    expect(seen).toEqual(["chat", "audio", "both"]);
    expect((await post({ link: "a", detection: "magia" })).status).toBe(422);
    seen.length = 0;
    await post({ link: "a" });
    expect(seen).toEqual([undefined]);
  });
});

describe("Cortar agora", () => {
  async function monitor(userId: string, o: { status?: string; mode?: string; segments?: boolean } = {}) {
    const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [userId])).rows[0].id;
    const id = (
      await pool.query(
        `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status) VALUES ($1,$2,'c',$3,$4,$5) RETURNING id`,
        [userId, randomUUID().slice(0, 8), o.mode ?? "buffer", prof, o.status ?? "running"],
      )
    ).rows[0].id as string;
    if (o.segments !== false) {
      await pool.query(
        "INSERT INTO buffer_segments (monitor_id, storage_key, start_ts, end_ts, expires_at) VALUES ($1,$2, now() - interval '20 s', now() - interval '16 s', now() + interval '10 min')",
        [id, `k-${id}`],
      );
    }
    return id;
  }
  const clip = async (u: string, id: string, body: unknown = {}) =>
    handleClipNow(await as(u, `http://x/api/monitors/${id}/clip-now`, { method: "POST", body: JSON.stringify(body) }), id, { pool, secret: SECRET });

  it("cria o momento manual (45 s para trás por padrão) e devolve o id", async () => {
    const u = await seedUser(pool);
    const m = await monitor(u);
    const res = await clip(u, m);
    expect(res.status).toBe(201);
    const { momentId } = (await res.json()) as { momentId: string };
    const row = (
      await pool.query("SELECT reason, source, state, score::float AS score, extract(epoch FROM end_ts - start_ts)::int AS dur, signals FROM moments WHERE id = $1", [momentId])
    ).rows[0];
    expect(row).toMatchObject({ reason: "manual", source: "buffer", state: "pending", score: 1, dur: 45 });
    expect(row.signals).toMatchObject({ manual: true, seconds: 45 });
  });

  it("duração aceita de 15 a 120 s; fora disso => 422", async () => {
    const u = await seedUser(pool);
    const m = await monitor(u);
    expect((await clip(u, m, { seconds: 15 })).status).toBe(201);
    await pool.query("UPDATE moments SET created_at = now() - interval '1 minute'");
    expect((await clip(u, m, { seconds: 200 })).status).toBe(422);
    expect((await clip(u, m, { seconds: 5 })).status).toBe(422);
    expect((await clip(u, m, { seconds: "x" })).status).toBe(422);
  });

  it("monitor de outro usuário => 404; parado, sem buffer ou no modo A => 409", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    expect((await clip(a, await monitor(b))).status).toBe(404);
    expect((await clip(a, "xx")).status).toBe(404);
    expect((await clip(a, await monitor(a, { status: "waiting_live" }))).status).toBe(409);
    expect((await clip(a, await monitor(a, { segments: false }))).status).toBe(409);
    expect((await clip(a, await monitor(a, { mode: "official_clip" }))).status).toBe(409);
  });

  it("dois cliques seguidos geram um só corte (429 no segundo)", async () => {
    const u = await seedUser(pool);
    const m = await monitor(u);
    expect((await clip(u, m)).status).toBe(201);
    expect((await clip(u, m)).status).toBe(429);
    expect((await pool.query("SELECT count(*)::int n FROM moments WHERE monitor_id = $1", [m])).rows[0].n).toBe(1);
  });

  it("sem sessão => 401", async () => {
    const u = await seedUser(pool);
    const m = await monitor(u);
    expect((await handleClipNow(new Request("http://x/", { method: "POST" }), m, { pool, secret: SECRET })).status).toBe(401);
  });
});
