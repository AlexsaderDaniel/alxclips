import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { MemoryS3 } from "@alx/storage";
import { sweepExpired } from "../src/sweeper/sweep";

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