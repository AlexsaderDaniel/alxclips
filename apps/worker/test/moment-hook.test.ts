import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate, type MomentView } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { loadMomentView, makeMomentHook } from "../src/monitor/moment-hook";

let pool: Pool;
let userId: string;
let monitorId: string;
let momentId: string;
const END_MS = Date.UTC(2026, 10, 23, 12, 0, 30);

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
      `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status) VALUES ($1,'1','canal_x','buffer',$2,'running') RETURNING id`,
      [userId, prof],
    )
  ).rows[0].id;
  momentId = (
    await pool.query(
      `INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, source)
       VALUES ($1, to_timestamp($2::double precision/1000), to_timestamp($3::double precision/1000), to_timestamp($3::double precision/1000), 0.8, 'chat_spike', 'buffer') RETURNING id`,
      [monitorId, END_MS - 20_000, END_MS],
    )
  ).rows[0].id;
});

function rig(o: { cut?: () => Promise<{ assetId: string; projectId: string } | { expired: true } | { error: string }>; startClock?: number } = {}) {
  let clock = o.startClock ?? END_MS + 1000;
  const published: { userId: string; view: MomentView; at: number }[] = [];
  const waits: number[] = [];
  let releaseCut: () => void = () => undefined;
  const gate = new Promise<void>((r) => (releaseCut = r));
  const logs: string[] = [];
  const hook = makeMomentHook({
    pool,
    mode: "buffer",
    adjustMarginMs: 5000,
    now: () => clock,
    sleep: async (ms) => { waits.push(ms); clock += ms; },
    publish: async (u, view) => void published.push({ userId: u, view, at: clock }),
    cut: async () => {
      await gate;
      return o.cut ? o.cut() : { assetId: "asset-1", projectId: "proj-1" };
    },
    log: (l) => logs.push(l),
  });
  return { hook, published, waits, releaseCut: () => releaseCut(), logs, clock: () => clock };
}

const monitor = () => ({ id: monitorId, userId, channelId: "1", channelLogin: "canal_x" });

describe("makeMomentHook", () => {
  it("publica o momento na hora, sem esperar o corte (o laço do chat não pode travar)", async () => {
    const r = rig();
    await r.hook.onMoment(pool, monitor(), momentId);
    expect(r.published).toHaveLength(1);
    expect(r.published[0]!.view).toMatchObject({ id: momentId, state: "pending", channelLogin: "canal_x" });
    expect(r.published[0]!.view.assetId).toBeUndefined();
    expect(r.published[0]!.userId).toBe(userId);
    r.releaseCut();
    await r.hook.drain();
  });

  it("espera o fim do buffer (fim do momento + margem + folga) e depois publica com assetId", async () => {
    const r = rig();
    await r.hook.onMoment(pool, monitor(), momentId);
    r.releaseCut();
    await r.hook.drain();
    // agora = fim + 1 s; precisa chegar a fim + 5 s + 10 s de folga => espera 14 s
    expect(r.waits.reduce((a, b) => a + b, 0)).toBe(14_000);
    expect(r.published).toHaveLength(2);
    expect(r.published[1]!.view).toMatchObject({ id: momentId, assetId: "asset-1" });
  });

  it("corte expirado publica estado expired", async () => {
    const r = rig({ cut: async () => ({ expired: true }) });
    await r.hook.onMoment(pool, monitor(), momentId);
    r.releaseCut();
    await r.hook.drain();
    expect(r.published[1]!.view.state).toBe("expired");
  });

  it("falha no corte é registrada e não derruba nada", async () => {
    const r = rig({ cut: async () => { throw new Error("ffmpeg quebrou"); } });
    await r.hook.onMoment(pool, monitor(), momentId);
    r.releaseCut();
    await expect(r.hook.drain()).resolves.toBeUndefined();
    expect(r.logs.join("\n")).toMatch(/ffmpeg quebrou/);
    expect(r.published).toHaveLength(1);
  });

  it("erro do modo A (ex.: sem_permissao) fica no log e o momento segue pendente sem arquivo", async () => {
    const r = rig({ cut: async () => ({ error: "sem_permissao" }) });
    await r.hook.onMoment(pool, monitor(), momentId);
    r.releaseCut();
    await r.hook.drain();
    expect(r.logs.join("\n")).toMatch(/sem_permissao/);
    expect(r.published).toHaveLength(1);
  });
});

describe("loadMomentView", () => {
  it("monta a visão com tempos em ms e o canal", async () => {
    const v = await loadMomentView(pool, momentId);
    expect(v).toMatchObject({ id: momentId, monitorId, reason: "chat_spike", state: "pending", startTs: END_MS - 20_000, endTs: END_MS, channelLogin: "canal_x" });
    expect(v.score).toBeCloseTo(0.8);
  });
});