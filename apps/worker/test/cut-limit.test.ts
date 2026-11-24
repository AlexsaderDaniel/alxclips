import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { autoCutAllowed } from "../src/monitor/cut-limit";
import { makeAudioPipeline } from "../src/monitor/extra-detectors";

let pool: Pool;
let userId: string;
let monitorId: string;
let betaDefault: unknown;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
  betaDefault = (await pool.query("SELECT max_auto_cuts_per_hour AS v FROM plans WHERE id = 'beta'")).rows[0].v;
});
afterAll(async () => {
  await pool.end();
});
beforeEach(async () => {
  await pool.query("TRUNCATE users CASCADE");
  await pool.query("UPDATE plans SET max_auto_cuts_per_hour = 10 WHERE id = 'beta'");
  userId = await seedUser(pool);
  const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [userId])).rows[0].id;
  monitorId = (
    await pool.query(
      `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status) VALUES ($1,'1','c','buffer',$2,'running') RETURNING id`,
      [userId, prof],
    )
  ).rows[0].id;
});

async function moments(n: number, o: { reason?: string; ago?: string; monitor?: string } = {}) {
  for (let i = 0; i < n; i++) {
    await pool.query(
      `INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, source, created_at)
       VALUES ($1, now(), now() + interval '9 s', now(), 0.5, $2, 'buffer', now() - $3::interval)`,
      [o.monitor ?? monitorId, o.reason ?? "chat_spike", o.ago ?? "1 minute"],
    );
  }
}

describe("autoCutAllowed (limite de cortes automáticos por hora, por monitor)", () => {
  it("o plano beta sai da migração com 10 por hora", () => {
    expect(betaDefault).toBe(10);
  });

  it("libera até o limite e bloqueia a partir dele", async () => {
    await moments(9);
    expect(await autoCutAllowed(pool, monitorId)).toBe(true);
    await moments(1);
    expect(await autoCutAllowed(pool, monitorId)).toBe(false);
  });

  it("não conta o corte manual, o que tem mais de 1 hora, nem o de outro monitor", async () => {
    await moments(15, { reason: "manual" });
    await moments(15, { ago: "61 minutes" });
    const prof = (await pool.query("SELECT id FROM cut_profiles LIMIT 1")).rows[0].id;
    const other = (await pool.query(`INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status) VALUES ($1,'2','d','buffer',$2,'running') RETURNING id`, [userId, prof])).rows[0].id;
    await moments(15, { monitor: other });
    expect(await autoCutAllowed(pool, monitorId)).toBe(true);
  });

  it("conta também os automáticos já descartados e os de volume", async () => {
    await moments(5, { reason: "hype" });
    await moments(5, { reason: "laughter" });
    await pool.query("UPDATE moments SET state = 'discarded'");
    expect(await autoCutAllowed(pool, monitorId)).toBe(false);
  });

  it("plano sem limite (nulo) libera sempre; monitor inexistente bloqueia", async () => {
    await pool.query("UPDATE plans SET max_auto_cuts_per_hour = NULL WHERE id = 'beta'");
    await moments(50);
    expect(await autoCutAllowed(pool, monitorId)).toBe(true);
    expect(await autoCutAllowed(pool, "00000000-0000-0000-0000-000000000000")).toBe(false);
  });
});

describe("o detector por volume respeita o limite", () => {
  it("com allow=false nenhum momento é criado", async () => {
    const T0 = Date.UTC(2026, 10, 24, 12, 0, 0);
    const profile = { sensitivity: 0.5, minDurationMs: 15_000, maxDurationMs: 60_000, padBeforeMs: 12_000, padAfterMs: 8_000, minGapMs: 60_000 };
    const p = makeAudioPipeline({ pool, monitorId, source: "buffer", profile, allow: async () => false, onMoment: async () => undefined });
    const seg = (i: number, db: number) => ({ startTs: T0 + i * 4000, endTs: T0 + (i + 1) * 4000, meanDb: db });
    for (let i = 0; i < 30; i++) p.onSegment(seg(i, -30));
    p.onSegment(seg(30, -17));
    p.onSegment(seg(31, -17));
    for (let i = 32; i < 40; i++) p.onSegment(seg(i, -30));
    await p.flush();
    expect((await pool.query("SELECT 1 FROM moments")).rowCount).toBe(0);
  });
});
