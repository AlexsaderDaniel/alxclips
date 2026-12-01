import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { MemoryS3, proxyKey, thumbKey } from "@alx/storage";
import { purgeDiscarded, purgeExpiredCuts, sweepExpired } from "../src/sweeper/sweep";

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
    expect(r).toEqual({ segments: 2, assets: 0, exports: 0 });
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
    expect(await sweepExpired(pool, s3, NOW)).toEqual({ segments: 0, assets: 0, exports: 0 });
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

  const HOUR = 3_600_000;
  it("exclui só os descartados há mais de N horas (projeto junto); aprovados, pendentes e recentes ficam", async () => {
    const s = await seed();
    const old = await cut(s, "discarded", 2 * HOUR);
    const recent = await cut(s, "discarded", HOUR / 2);
    const approved = await cut(s, "approved", 30 * DAY);
    const pending = await cut(s, "pending", 30 * DAY);
    expect(await purgeDiscarded(pool, NOW, 1)).toBe(1);
    expect(await deleted(old.id)).toBe(true);
    expect((await pool.query("SELECT deleted_at FROM projects WHERE id = $1", [old.p])).rows[0].deleted_at).not.toBeNull();
    for (const c of [recent, approved, pending]) expect(await deleted(c.id)).toBe(false);
  });

  it("rodar de novo não conta duas vezes; prazo 0 desliga a limpeza", async () => {
    const s = await seed();
    await cut(s, "discarded", 40 * DAY);
    expect(await purgeDiscarded(pool, NOW, 0)).toBe(0);
    expect(await purgeDiscarded(pool, NOW, 1)).toBeGreaterThanOrEqual(1);
    expect(await purgeDiscarded(pool, NOW, 1)).toBe(0);
  });
});

describe("prazos dos arquivos", () => {
  async function cut(s: { m: string; u: string }, state: string, expiresAt: string) {
    const id = (
      await pool.query(
        "INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, source, state) VALUES ($1,$2,$2::timestamptz + interval '1 second',$2,0.7,'chat_spike','buffer',$3) RETURNING id",
        [s.m, at(-1000), state],
      )
    ).rows[0].id as string;
    const p = (await pool.query("INSERT INTO projects (user_id, moment_id, title, schema_version, doc) VALUES ($1,$2,'t','1.0.0','{}') RETURNING id", [s.u, id])).rows[0].id as string;
    const asset = async (origin: string, key: string, exp: string | null) =>
      (await pool.query("INSERT INTO assets (project_id, user_id, kind, origin, storage_key, expires_at) VALUES ($1,$2,'video',$3,$4,$5) RETURNING id", [p, s.u, origin, key, exp])).rows[0].id as string;
    const a = await asset("live_buffer", `cut/${id}`, expiresAt);
    await asset("upload", `up/${id}`, null);
    return { id, p, a, asset };
  }
  const exportOf = (userId: string, projectId: string, key: string, expiresAt: string) =>
    pool.query("INSERT INTO exports (project_id, project_revision, user_id, aspect, state, storage_key, expires_at) VALUES ($1,1,$2,'9:16','done',$3,$4)", [projectId, userId, key, expiresAt]);
  const gone = async (table: string, id: string) => (await pool.query(`SELECT deleted_at FROM ${table} WHERE id = $1`, [id])).rows[0].deleted_at !== null;

  it("corte pendente ou aprovado vencido sai com o projeto e os envios; dentro do prazo fica", async () => {
    const s = await seed();
    const pending = await cut(s, "pending", at(-1));
    const approved = await cut(s, "approved", at(-1));
    const ok = await cut(s, "approved", at(3600_000));
    expect(await purgeExpiredCuts(pool, NOW)).toBe(2);
    for (const c of [pending, approved]) {
      expect(await gone("moments", c.id)).toBe(true);
      expect(await gone("projects", c.p)).toBe(true);
    }
    expect(await gone("moments", ok.id)).toBe(false);
    expect((await pool.query("SELECT count(*)::int n FROM assets WHERE project_id = $1 AND expires_at <= to_timestamp($2::double precision/1000)", [approved.p, NOW])).rows[0].n).toBe(2);
    expect(await purgeExpiredCuts(pool, NOW)).toBe(0);
  });

  it("a montagem (projeto sem corte, com cópias de cortes) sai quando as cópias vencem; no prazo ou em branco fica", async () => {
    const s = await seed();
    const project = async (origin: string, exp: string) => {
      const p = (await pool.query("INSERT INTO projects (user_id, title, schema_version, doc) VALUES ($1,'t','1.0.0','{}') RETURNING id", [s.u])).rows[0].id as string;
      await pool.query("INSERT INTO assets (project_id, user_id, kind, origin, storage_key, expires_at) VALUES ($1,$2,'video',$3,$4,$5)", [p, s.u, origin, `m/${p}`, exp]);
      return p;
    };
    const list = [await project("live_buffer", at(-1)), await project("live_buffer", at(3600_000)), await project("upload", at(-1))];
    await purgeExpiredCuts(pool, NOW);
    expect(await Promise.all(list.map((p) => gone("projects", p)))).toEqual([true, false, false]);
  });

  it("o projeto com vídeo exportado no prazo continua (para baixar) e sai quando o exportado vence", async () => {
    const s = await seed();
    const c = await cut(s, "approved", at(-1));
    await exportOf(s.u, c.p, `exp/${c.id}`, at(86_400_000));
    await purgeExpiredCuts(pool, NOW);
    expect(await gone("moments", c.id)).toBe(true);
    expect(await gone("projects", c.p)).toBe(false);
    await purgeExpiredCuts(pool, NOW + 2 * 86_400_000);
    expect(await gone("projects", c.p)).toBe(true);
  });

  it("a faxina apaga o corte com a cópia leve e a miniatura, e os vídeos exportados vencidos", async () => {
    const s = await seed();
    const c = await cut(s, "approved", at(-1));
    const s3 = new MemoryS3();
    for (const k of [`cut/${c.id}`, proxyKey(c.a), thumbKey(c.a), "exp/velho", "exp/novo"]) await s3.put(k, "x");
    await exportOf(s.u, c.p, "exp/velho", at(-1));
    await exportOf(s.u, c.p, "exp/novo", at(3600_000));
    // exportação que falhou não tem arquivo: não há o que apagar
    await pool.query("INSERT INTO exports (project_id, project_revision, user_id, aspect, state, expires_at) VALUES ($1,1,$2,'9:16','failed',$3)", [c.p, s.u, at(-1)]);
    const strict = Object.assign(Object.create(s3), {
      remove: async (k: string) => {
        if (!k) throw new Error("chave vazia");
        return s3.remove(k);
      },
    }) as MemoryS3;
    const logs: string[] = [];
    expect((await sweepExpired(pool, strict, NOW, (l) => logs.push(l))).exports).toBe(1);
    expect(logs).toEqual([]);
    expect(s3.keys()).toEqual(["exp/novo"]);
  });

  it("na publicação, o que já existia ganha prazo a partir daquele dia", async () => {
    const s = await seed();
    const approved = await cut(s, "approved", at(0));
    const discarded = await cut(s, "discarded", at(0));
    const old = await cut(s, "pending", at(0));
    await pool.query("UPDATE assets SET expires_at = NULL WHERE id = $1", [approved.a]);
    await pool.query("UPDATE assets SET deleted_at = now() WHERE id = $1", [old.a]);
    await exportOf(s.u, approved.p, "exp/antigo", at(0));
    await pool.query("ALTER TABLE exports DROP COLUMN expires_at, DROP COLUMN deleted_at").catch(() => undefined);
    await pool.query(readFileSync(new URL("../../../packages/db/migrations/018_file_expiry.sql", import.meta.url), "utf8"));
    const left = async (id: string) => (await pool.query("SELECT round(extract(epoch FROM expires_at - now()) / 3600)::int h, deleted_at FROM assets WHERE id = $1", [id])).rows[0];
    expect(await left(approved.a)).toEqual({ h: 168, deleted_at: null });
    expect(await left(discarded.a)).toEqual({ h: 1, deleted_at: null });
    expect(await left(old.a)).toEqual({ h: 0, deleted_at: null }); // a faxina passa de novo para apagar a cópia leve
    expect((await pool.query("SELECT round(extract(epoch FROM expires_at - now()) / 3600)::int h FROM exports WHERE storage_key = 'exp/antigo'")).rows[0].h).toBe(168);
    expect((await pool.query("SELECT decided_at > now() - interval '1 minute' AS recent FROM moments WHERE id = $1", [discarded.id])).rows[0].recent).toBe(true);
  });
});
