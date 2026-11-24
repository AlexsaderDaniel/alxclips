import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { makeAudioPipeline, makeManualClipPoller } from "../src/monitor/extra-detectors";

let pool: Pool;
let userId: string;
let monitorId: string;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});
beforeEach(async () => {
  await pool.query("TRUNCATE users CASCADE");
  userId = await seedUser(pool);
  const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [userId])).rows[0].id;
  monitorId = (
    await pool.query(
      `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status, detection_mode) VALUES ($1,'1','canal','buffer',$2,'running','audio') RETURNING id`,
      [userId, prof],
    )
  ).rows[0].id;
});

const T0 = Date.UTC(2026, 10, 24, 12, 0, 0);
const profile = { sensitivity: 0.5, minDurationMs: 15_000, maxDurationMs: 60_000, padBeforeMs: 12_000, padAfterMs: 8_000, minGapMs: 60_000 };
const seg = (i: number, meanDb: number | null) => ({ startTs: T0 + i * 4000, endTs: T0 + (i + 1) * 4000, meanDb });

describe("makeAudioPipeline", () => {
  it("pico de volume vira momento no banco (origem do monitor, motivo hype) e avisa onMoment", async () => {
    const ids: string[] = [];
    const p = makeAudioPipeline({ pool, monitorId, source: "buffer", profile, onMoment: async (id) => void ids.push(id) });
    for (let i = 0; i < 30; i++) p.onSegment(seg(i, -30));
    p.onSegment(seg(30, -17));
    p.onSegment(seg(31, -17));
    for (let i = 32; i < 40; i++) p.onSegment(seg(i, -30));
    await p.flush();
    const rows = (await pool.query("SELECT id, source, reason, score::float AS score, signals FROM moments WHERE monitor_id = $1", [monitorId])).rows;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ source: "buffer", reason: "hype" });
    expect(rows[0].score).toBeGreaterThan(0.5);
    expect(rows[0].signals).toMatchObject({ source: "audio", meanDb: -17 });
    expect(ids).toEqual([rows[0].id]);
  });

  it("desligado (enabled=false) não grava momento, mas mantém a linha de base aquecida para quando ligar", async () => {
    let on = false;
    const p = makeAudioPipeline({ pool, monitorId, source: "buffer", profile, enabled: () => on, onMoment: async () => undefined });
    for (let i = 0; i < 30; i++) p.onSegment(seg(i, -30));
    p.onSegment(seg(30, -17)); // pico com a detecção por volume desligada
    p.onSegment(seg(31, -17));
    for (let i = 32; i < 50; i++) p.onSegment(seg(i, -30));
    await p.flush();
    expect((await pool.query("SELECT 1 FROM moments")).rowCount).toBe(0);
    // ligar depois: com a linha de base aquecida durante o tempo desligado, o primeiro pico já vale
    const q = makeAudioPipeline({ pool, monitorId, source: "buffer", profile, enabled: () => on, onMoment: async () => undefined });
    on = false;
    for (let i = 0; i < 30; i++) q.onSegment(seg(i, -30));
    on = true;
    q.onSegment(seg(30, -17));
    q.onSegment(seg(31, -17));
    for (let i = 32; i < 45; i++) q.onSegment(seg(i, -30));
    await q.flush();
    expect((await pool.query("SELECT 1 FROM moments")).rowCount).toBe(1);
  });

  it("segmento sem áudio (null) é ignorado e não quebra nada", async () => {
    const p = makeAudioPipeline({ pool, monitorId, source: "buffer", profile, onMoment: async () => undefined });
    for (let i = 0; i < 40; i++) p.onSegment(seg(i, i % 3 === 0 ? null : -30));
    await p.flush();
    expect((await pool.query("SELECT 1 FROM moments")).rowCount).toBe(0);
  });

  it("falha ao gravar um momento não derruba o fluxo dos segmentos seguintes", async () => {
    const p = makeAudioPipeline({ pool, monitorId, source: "buffer", profile, onMoment: async () => { throw new Error("cortador fora"); } });
    for (let i = 0; i < 30; i++) p.onSegment(seg(i, -30));
    p.onSegment(seg(30, -17));
    p.onSegment(seg(31, -17));
    for (let i = 32; i < 45; i++) p.onSegment(seg(i, -30));
    await expect(p.flush()).resolves.toBeUndefined();
    expect((await pool.query("SELECT 1 FROM moments")).rowCount).toBe(1);
  });
});

describe("makeManualClipPoller", () => {
  async function manual(createdAgo = "1 second", withProject = false) {
    const id = (
      await pool.query(
        `INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, source, created_at)
         VALUES ($1, now() - interval '45 s', now(), now(), 1, 'manual', 'buffer', now() - $2::interval) RETURNING id`,
        [monitorId, createdAgo],
      )
    ).rows[0].id as string;
    if (withProject) await pool.query("INSERT INTO projects (user_id, moment_id, title, schema_version, doc) VALUES ($1,$2,'t','1.0.0','{}')", [userId, id]);
    return id;
  }

  it("entrega cada corte manual pendente uma única vez", async () => {
    const a = await manual();
    const b = await manual();
    const got: string[] = [];
    const poll = makeManualClipPoller({ pool, monitorId, onMoment: async (id) => void got.push(id) });
    await poll();
    await poll();
    expect(got.sort()).toEqual([a, b].sort());
  });

  it("ignora o que já tem projeto, o que é de outro motivo e o que é muito antigo", async () => {
    await manual("1 second", true);
    await manual("2 hours");
    await pool.query(`INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, source) VALUES ($1, now(), now() + interval '9 s', now(), 0.5, 'chat_spike', 'buffer')`, [monitorId]);
    const got: string[] = [];
    await makeManualClipPoller({ pool, monitorId, onMoment: async (id) => void got.push(id) })();
    expect(got).toEqual([]);
  });

  it("se onMoment falha, tenta de novo na próxima rodada", async () => {
    const id = await manual();
    let calls = 0;
    const poll = makeManualClipPoller({ pool, monitorId, onMoment: async () => { if (++calls === 1) throw new Error("falhou"); } });
    await poll();
    await poll();
    expect(calls).toBe(2);
    await poll();
    expect(calls).toBe(2);
    expect(id).toBeTruthy();
  });
});
