import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { MemoryS3 } from "@alx/storage";
import { purgeDiscarded, sweepExpired } from "../src/sweeper/sweep";

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});

const NOW = Date.UTC(2026, 10, 23, 12, 0, 0);
const at = (offsetMs: number) => new Date(NOW + offsetMs).toISOString();

async function seed() {
  const u = await seedUser(pool);
  const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [u])).rows[0].id;
  const m = (
    await pool.query(
      `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status)
       VALUES ($1,'1','c','buffer',$2,'running') RETURNING id`,
      [u, prof],
    )
  ).rows[0].id;
  return { u, m };
}

describe("sweepExpired", () => {
  it("apaga só os segmentos vencidos e marca deleted_at", async () => {
    const { m } = await seed();
    const s3 = new MemoryS3();
    for (const [k, off] of [["seg/old", -1000], ["seg/edge", 0], ["seg/new", 60_000]] as const) {
      await s3.put(k, "x");
      await pool.query(
        "INSERT INTO buffer_segments (monitor_id, storage_key, start_ts, end_ts, expires_at) VALUES ($1,$2,$3,$4,$5)",
        [m, k, at(-10_000), at(-6000), at(off)],
      );
    }
    const r = await sweepExpired(pool, s3, NOW);
    expect(r).toEqual({ segments: 2, assets: 0 });
    expect(s3.keys()).toEqual(["seg/new"]);
    const rows = (await pool.query("SELECT storage_key, deleted_at IS NOT NULL AS gone FROM buffer_segments ORDER BY storage_key")).rows;
    expect(rows).toEqual([
      { storage_key: "seg/edge", gone: true },
      { storage_key: "seg/new", gone: false },
      { storage_key: "seg/old", gone: true },
    ]);
  });

  it("apaga assets vencidos, preserva os de projeto aprovado (sem prazo) e os dentro do prazo", async () => {
    const { u } = await seed();
    const s3 = new MemoryS3();
    const rows: [string, string | null][] = [["a/venceu", at(-1)], ["a/aprovado", null], ["a/dentro", at(3600_000)]];
    for (const [k, exp] of rows) {
      await s3.put(k, "x");
      await pool.query("INSERT INTO assets (user_id, kind, origin, storage_key, expires_at) VALUES ($1,'video','live_buffer',$2,$3)", [u, k, exp]);
    }
    const r = await sweepExpired(pool, s3, NOW);
    expect(r.assets).toBe(1);
    expect(s3.keys()).toEqual(["a/aprovado", "a/dentro"]);
  });

  it("rodar de novo não conta nem apaga duas vezes", async () => {
    const { m } = await seed();
    const s3 = new MemoryS3();
    await s3.put("seg/dup", "x");
    await pool.query("INSERT INTO buffer_segments (monitor_id, storage_key, start_ts, end_ts, expires_at) VALUES ($1,'seg/dup',$2,$3,$4)", [m, at(-9000), at(-5000), at(-1)]);
    expect((await sweepExpired(pool, s3, NOW)).segments).toBe(1);
    expect(await sweepExpired(pool, s3, NOW)).toEqual({ segments: 0, assets: 0 });
  });

  it("falha ao remover um objeto não derruba a faxina nem marca o item como apagado", async () => {
    const { m } = await seed();
    const s3 = new MemoryS3();
    const flaky = Object.assign(Object.create(s3), {
      remove: async (k: string) => {
        if (k === "seg/ruim") throw new Error("S3 fora do ar");
        return s3.remove(k);
      },
    }) as MemoryS3;
    for (const k of ["seg/ruim", "seg/bom"]) {
      await s3.put(k, "x");
      await pool.query("INSERT INTO buffer_segments (monitor_id, storage_key, start_ts, end_ts, expires_at) VALUES ($1,$2,$3,$4,$5)", [m, k, at(-9000), at(-5000), at(-1)]);
    }
    const r = await sweepExpired(pool, flaky, NOW);
    expect(r.segments).toBe(1);
    expect((await pool.query("SELECT deleted_at IS NULL AS pending FROM buffer_segments WHERE storage_key = 'seg/ruim'")).rows[0].pending).toBe(true);
  });
});
describe("purgeDiscarded", () => {
  const DAY = 86_400_000;
  async function cut(s: { m: string; u: string }, state: string, decidedAgoMs: number | null) {
    const id = (
      await pool.query(
        `INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, source, state, decided_at)
         VALUES ($1, $2, $3, $2, 0.7, 'chat_spike', 'buffer', $4, $5) RETURNING id`,
        [s.m, at(-DAY * 20), at(-DAY * 20 + 20_000), state, decidedAgoMs === null ? null : at(-decidedAgoMs)],
      )
    ).rows[0].id as string;
    const p = (await pool.query("INSERT INTO projects (user_id, moment_id, title, schema_version, doc) VALUES ($1,$2,'t','1.0.0','{}') RETURNING id", [s.u, id])).rows[0].id;
    await pool.query("INSERT INTO assets (project_id, user_id, kind, origin, storage_key) VALUES ($1,$2,'video','live_buffer',$3)", [p, s.u, `k/${id}`]);
    return { id, p };
  }
  const deleted = async (id: string) => (await pool.query("SELECT deleted_at FROM moments WHERE id = $1", [id])).rows[0].deleted_at !== null;

  it("exclui só os descartados há mais de N dias (projeto junto); aprovados, pendentes e recentes ficam", async () => {
    const s = await seed();
    const old = await cut(s, "discarded", 8 * DAY);
    const recent = await cut(s, "discarded", 1 * DAY);
    const approved = await cut(s, "approved", 30 * DAY);
    const pending = await cut(s, "pending", 30 * DAY);
    expect(await purgeDiscarded(pool, NOW, 7)).toBe(1);
    expect(await deleted(old.id)).toBe(true);
    expect((await pool.query("SELECT deleted_at FROM projects WHERE id = $1", [old.p])).rows[0].deleted_at).not.toBeNull();
    for (const c of [recent, approved, pending]) expect(await deleted(c.id)).toBe(false);
  });

  it("rodar de novo não conta duas vezes; prazo 0 desliga a limpeza", async () => {
    const s = await seed();
    await cut(s, "discarded", 40 * DAY);
    expect(await purgeDiscarded(pool, NOW, 0)).toBe(0);
    expect(await purgeDiscarded(pool, NOW, 7)).toBeGreaterThanOrEqual(1);
    expect(await purgeDiscarded(pool, NOW, 7)).toBe(0);
  });
});
