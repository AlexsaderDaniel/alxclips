import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { grant } from "@alx/credits";
import type { HelixCore as Helix } from "@alx/twitch";
import { ensureProfile } from "../src/phase0/watch";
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
  async getUserByLogin(login) { return { id: `id-${login}`, login }; },
  async getStream() { return null; },
  async getLatestArchive() { return null; },
};
const deps = () => ({ pool, helix, captureModeBEnabled: true });

async function monitorWith(userId: string, profileSens: number, monitorSens: number | null) {
  const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name, sensitivity) VALUES ($1,'p',$2) RETURNING id", [userId, profileSens])).rows[0].id;
  return (
    await pool.query(
      `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status, sensitivity)
       VALUES ($1, gen_random_uuid()::text, 'c', 'buffer', $2, 'stopped', $3) RETURNING id`,
      [userId, prof, monitorSens],
    )
  ).rows[0].id as string;
}

describe("sensibilidade por monitor", () => {
  it("o monitor usa a sensibilidade própria; sem ela, a do perfil", async () => {
    const u = await seedUser(pool);
    const custom = await monitorWith(u, 0.4, 0.9);
    const inherited = await monitorWith(u, 0.4, null);
    expect((await ensureProfile(pool, u, custom)).detector.sensitivity).toBeCloseTo(0.9);
    expect((await ensureProfile(pool, u, inherited)).detector.sensitivity).toBeCloseTo(0.4);
  });

  it("startMonitor grava a sensibilidade escolhida (e deixa nula quando não escolhida)", async () => {
    const u = await seedUser(pool);
    await grant(pool, u, 100, "admin_grant", `g:${u}`);
    const a = await startMonitor(deps(), u, "canal_a", { sensitivity: 0.75 });
    const b = await startMonitor(deps(), u, "canal_b");
    const sens = async (r: unknown) => (await pool.query("SELECT sensitivity::float AS s FROM monitors WHERE id = $1", [(r as { monitorId: string }).monitorId])).rows[0].s;
    expect(await sens(a)).toBeCloseTo(0.75);
    expect(await sens(b)).toBeNull();
  });
});

describe("foto do canal ao iniciar o monitor", () => {
  it("guarda a foto de perfil que a Twitch devolve", async () => {
    const u = await seedUser(pool);
    await grant(pool, u, 100, "admin_grant", `g:${u}`);
    const withPhoto: Helix = { ...helix, async getUserByLogin(login) { return { id: `id-${login}`, login, profileImageUrl: "https://static-cdn.jtvnw.net/canal-70x70.png" }; } };
    const r = await startMonitor({ pool, helix: withPhoto, captureModeBEnabled: true }, u, "canal_foto");
    const row = (await pool.query("SELECT avatar_url FROM monitors WHERE id = $1", [(r as { monitorId: string }).monitorId])).rows[0];
    expect(row.avatar_url).toBe("https://static-cdn.jtvnw.net/canal-70x70.png");
  });
});
