import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { phase1Metrics } from "../src/index";

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
  process.env.FX_USD_BRL = "5";
});
afterAll(async () => {
  await pool.end();
});
beforeEach(async () => {
  await pool.query("TRUNCATE users, cost_events CASCADE");
});

const FROM = new Date("2026-11-01T00:00:00Z");
const TO = new Date("2026-12-01T00:00:00Z");
const day = (n: number, extraSec = 0) => new Date(Date.UTC(2026, 10, n, 12, 0, extraSec)).toISOString();

async function monitor(userId: string, startedAt: string): Promise<string> {
  const p = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [userId])).rows[0].id;
  return (await pool.query("INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status, started_at) VALUES ($1,$2,'c','buffer',$3,'stopped',$4) RETURNING id", [userId, randomUUID().slice(0, 8), p, startedAt])).rows[0].id;
}
async function moment(monitorId: string, createdAt: string, state = "pending", decidedAt: string | null = null): Promise<string> {
  return (
    await pool.query(
      `INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, source, state, created_at, decided_at)
       VALUES ($1, now(), now() + interval '9 s', now(), 0.5, 'chat_spike', 'buffer', $2, $3, $4) RETURNING id`,
      [monitorId, state, createdAt, decidedAt],
    )
  ).rows[0].id;
}
async function cost(service: string, units: number, micro: number, at: string, key: string) {
  await pool.query(
    `INSERT INTO cost_events (occurred_at, provider, service, unit, units, unit_cost_usd, total_cost_micro_usd, idempotency_key) VALUES ($1,'vps',$2,'u',$3,1,$4,$5)`,
    [at, service, units, micro, key],
  );
}

describe("phase1Metrics", () => {
  it("sem dados: tudo null", async () => {
    expect(await phase1Metrics(pool, { from: FROM, to: TO })).toEqual({
      timeToFirstCutSec: null, approvalRate: null, exportRate: null, costPerMonitoredHourMicroUsd: null, grossMarginMinor: null,
    });
  });

  it("tempo até o primeiro corte: mínimo do monitor, percentis p50 e p90", async () => {
    const u = await seedUser(pool);
    for (const sec of [60, 120, 180, 240, 300]) {
      const m = await monitor(u, day(5));
      await moment(m, day(5, sec + 500)); // um corte tardio que não conta
      await moment(m, day(5, sec));
    }
    const r = await phase1Metrics(pool, { from: FROM, to: TO });
    expect(r.timeToFirstCutSec).toEqual({ p50: 180, p90: 300 });
  });

  it("taxa de aprovação = aprovados ÷ decididos (pendentes e expirados não entram)", async () => {
    const u = await seedUser(pool);
    const m = await monitor(u, day(5));
    for (let i = 0; i < 3; i++) await moment(m, day(5), "approved", day(6));
    await moment(m, day(5), "discarded", day(6));
    await moment(m, day(5), "pending");
    await moment(m, day(5), "expired");
    expect((await phase1Metrics(pool, { from: FROM, to: TO })).approvalRate).toBeCloseTo(0.75);
  });

  it("taxa de exportação = aprovados com export pronto ÷ aprovados", async () => {
    const u = await seedUser(pool);
    const m = await monitor(u, day(5));
    for (let i = 0; i < 4; i++) {
      const mid = await moment(m, day(5), "approved", day(6));
      const pid = randomUUID();
      await pool.query("INSERT INTO projects (id, user_id, moment_id, title, schema_version, revision, doc) VALUES ($1,$2,$3,'t','1.0.0',1,'{}')", [pid, u, mid]);
      if (i < 2) await pool.query("INSERT INTO exports (project_id, project_revision, user_id, aspect, state) VALUES ($1,1,$2,'9:16','done')", [pid, u]);
      if (i === 2) await pool.query("INSERT INTO exports (project_id, project_revision, user_id, aspect, state) VALUES ($1,1,$2,'9:16','failed')", [pid, u]);
    }
    expect((await phase1Metrics(pool, { from: FROM, to: TO })).exportRate).toBeCloseTo(0.5);
  });

  it("custo por hora monitorada = (monitor_hour + cut_second + render_second) ÷ horas monitoradas", async () => {
    await cost("monitor_hour", 2, 20_000, day(5), "a");
    await cost("cut_second", 30, 10_000, day(5), "b");
    await cost("render_second", 10, 10_000, day(5), "c");
    await cost("tts", 1, 999_999, day(5), "d"); // outros serviços não entram
    expect((await phase1Metrics(pool, { from: FROM, to: TO })).costPerMonitoredHourMicroUsd).toBe(20_000);
  });

  it("margem bruta = receita (R$) − custo total convertido; fora do período não conta", async () => {
    const u = await seedUser(pool);
    await pool.query("INSERT INTO payments (user_id, amount_minor, currency, created_at) VALUES ($1,1000,'BRL',$2)", [u, day(5)]);
    await pool.query("INSERT INTO payments (user_id, amount_minor, currency, created_at) VALUES ($1,9999,'BRL','2026-10-05')", [u]);
    await cost("monitor_hour", 2, 40_000, day(5), "a"); // US$ 0,04 => R$ 0,20 => 20 centavos
    await cost("monitor_hour", 2, 9_000_000, "2026-10-05", "b");
    expect((await phase1Metrics(pool, { from: FROM, to: TO })).grossMarginMinor).toBe(980);
  });

  it("intervalo invertido lança", async () => {
    await expect(phase1Metrics(pool, { from: TO, to: FROM })).rejects.toThrow();
  });
});
