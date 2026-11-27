import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import type { HelixCore as Helix } from "@alx/twitch";
import { startMonitor } from "../src/monitor/start";

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
  await pool.query("UPDATE plans SET max_concurrent_monitors = 5 WHERE id = 'beta'"); // vários monitores por pessoa nestes testes
});
afterAll(async () => {
  await pool.end();
});

const helix: Helix = {
  async getSelf() { return { id: "0", login: "x" }; },
  async getUserByLogin(login) { return { id: `id_${login}`, login }; },
  async getStream() { return null; },
  async getLatestArchive() { return null; },
};
const deps = () => ({ pool, helix, captureModeBEnabled: true });
const spec = { minDurationMs: 10000, maxDurationMs: 30000, padBeforeMs: 8000, padAfterMs: 4000, minGapMs: 45000, aspect: "16:9" as const };

describe("startMonitor com estilo de corte (perfil próprio do monitor)", () => {
  it("cria um perfil só desse monitor, com os valores do estilo, sem mexer no perfil padrão", async () => {
    const u = await seedUser(pool);
    const r = await startMonitor(deps(), u, "canal_a", { profile: spec });
    expect("monitorId" in r).toBe(true);
    const row = (await pool.query(
      `SELECT p.min_duration_ms, p.max_duration_ms, p.pad_before_ms, p.pad_after_ms, p.min_gap_ms, p.aspect, p.is_default
       FROM monitors m JOIN cut_profiles p ON p.id = m.profile_id WHERE m.id = $1`,
      [(r as { monitorId: string }).monitorId],
    )).rows[0];
    expect(row).toEqual({ min_duration_ms: 10000, max_duration_ms: 30000, pad_before_ms: 8000, pad_after_ms: 4000, min_gap_ms: 45000, aspect: "16:9", is_default: false });
    // um segundo monitor sem estilo continua usando o perfil padrão do usuário (15–60 s)
    const b = await startMonitor(deps(), u, "canal_b");
    const def = (await pool.query("SELECT p.max_duration_ms, p.is_default FROM monitors m JOIN cut_profiles p ON p.id = m.profile_id WHERE m.id = $1", [(b as { monitorId: string }).monitorId])).rows[0];
    expect(def).toEqual({ max_duration_ms: 60000, is_default: true });
  });

  it("se o monitor não é criado (canal já monitorado), não sobra perfil solto", async () => {
    const u = await seedUser(pool);
    await startMonitor(deps(), u, "canal_c", { profile: spec });
    const before = (await pool.query("SELECT count(*)::int AS n FROM cut_profiles WHERE user_id = $1", [u])).rows[0].n;
    const again = await startMonitor(deps(), u, "canal_c", { profile: spec });
    expect(again).toMatchObject({ error: "limite" });
    expect((await pool.query("SELECT count(*)::int AS n FROM cut_profiles WHERE user_id = $1", [u])).rows[0].n).toBe(before);
  });

  it("profileId (retomar) reaproveita o perfil do monitor antigo em vez de criar outro", async () => {
    const u = await seedUser(pool);
    const a = (await startMonitor(deps(), u, "canal_d", { profile: spec })) as { monitorId: string };
    const pid = (await pool.query("SELECT profile_id FROM monitors WHERE id = $1", [a.monitorId])).rows[0].profile_id;
    await pool.query("UPDATE monitors SET status = 'stopped', hidden_at = now() WHERE id = $1", [a.monitorId]);
    const b = (await startMonitor(deps(), u, "canal_d", { profileId: pid })) as { monitorId: string };
    expect((await pool.query("SELECT profile_id FROM monitors WHERE id = $1", [b.monitorId])).rows[0].profile_id).toBe(pid);
  });
});
