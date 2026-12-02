import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { retryLostCuts } from "../src/cutter/retry";

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});

const MIN = 60_000;
const NOW = Date.UTC(2026, 11, 2, 3, 0, 0);

async function monitor(source: "buffer" | "official_clip" = "buffer") {
  const u = await seedUser(pool);
  const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [u])).rows[0].id;
  const m = (await pool.query("INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status) VALUES ($1,'1','c',$2,$3,'waiting_live') RETURNING id", [u, source, prof])).rows[0].id as string;
  return { u, m, source };
}
/** Momento criado há `agoMin` minutos. */
async function moment(mo: Awaited<ReturnType<typeof monitor>>, agoMin: number, o: { state?: string; withProject?: boolean; deleted?: boolean } = {}) {
  const created = new Date(NOW - agoMin * MIN).toISOString();
  const id = (
    await pool.query(
      `INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, source, state, created_at, deleted_at)
       VALUES ($1, $2::timestamptz - interval '90 s', $2::timestamptz - interval '10 s', $2::timestamptz - interval '30 s', 0.7, 'hype', $3, $4, $2, $5) RETURNING id`,
      [mo.m, created, mo.source, o.state ?? "pending", o.deleted ? created : null],
    )
  ).rows[0].id as string;
  if (o.withProject) await pool.query("INSERT INTO projects (user_id, moment_id, title, schema_version, doc) VALUES ($1,$2,'t','1.0.0','{}')", [mo.u, id]);
  return id;
}

describe("refazer corte que ficou sem vídeo", () => {
  it("refaz só o pendente de buffer sem projeto, com mais de 3 min e ainda dentro do buffer", async () => {
    const buf = await monitor();
    const certo = await moment(buf, 5);
    await moment(buf, 1); // recente: o corte normal ainda pode estar rodando
    await moment(buf, 20); // o buffer (15 min) já passou
    await moment(buf, 5, { withProject: true });
    await moment(buf, 5, { state: "discarded" });
    await moment(buf, 5, { state: "expired" });
    await moment(buf, 5, { deleted: true });
    await moment(await monitor("official_clip"), 5); // clipe oficial não vem do buffer
    const done: string[] = [];
    expect(await retryLostCuts(pool, async (id) => void done.push(id), NOW)).toBe(1);
    expect(done).toEqual([certo]);
  });

  it("um corte que falha não impede os outros nem derruba a rodada, e no máximo 3 por vez", async () => {
    const buf = await monitor();
    const ids = [await moment(buf, 4), await moment(buf, 5), await moment(buf, 6), await moment(buf, 7)];
    const tried: string[] = [];
    const logs: string[] = [];
    const n = await retryLostCuts(pool, async (id) => {
      tried.push(id);
      if (id === ids[2]) throw new Error("sem arquivo");
    }, NOW, (l) => logs.push(l));
    expect(tried).toHaveLength(3);
    expect(n).toBe(2);
    expect(logs.join("\n")).toMatch(/sem arquivo/);
  });
});
