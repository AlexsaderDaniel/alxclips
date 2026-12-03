import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Redis } from "ioredis";
import type { Pool } from "pg";
import WebSocket from "ws";
import { migrate, publishMoment, type MomentView } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { sealSession, SESSION_COOKIE } from "../../web/lib/session";
import { listenHost, startRealtime } from "../src/server";

const SECRET = "s".repeat(40);
const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6380";
let pool: Pool;
let pub: Redis;
let rt: { port: number; close(): Promise<void> };

beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
  pub = new Redis(REDIS_URL);
  rt = await startRealtime({ pool, redisUrl: REDIS_URL, sessionSecret: SECRET, port: 0 });
});
afterAll(async () => {
  await rt.close();
  pub.disconnect();
  await pool.end();
});
beforeEach(async () => {
  await pool.query("TRUNCATE users CASCADE");
});

async function connect(userId: string | null, query = "", cookieOverride?: string, port = rt.port): Promise<{ ws: WebSocket; msgs: MomentView[]; closed: Promise<number>; opened: Promise<void> }> {
  const cookie = cookieOverride ?? (userId ? `${SESSION_COOKIE}=${await sealSession({ userId, role: "user" }, SECRET)}` : undefined);
  const ws = new WebSocket(`ws://localhost:${port}/ws${query}`, { headers: cookie ? { cookie } : {} });
  const msgs: MomentView[] = [];
  ws.on("message", (d) => {
    const m = JSON.parse(String(d));
    if (m.type === "moment") msgs.push(m.moment);
  });
  const closed = new Promise<number>((res) => ws.on("close", (code) => res(code)));
  const opened = new Promise<void>((res) => ws.on("open", () => res()));
  ws.on("error", () => undefined);
  return { ws, msgs, closed, opened };
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const view = (id: string, over: Partial<MomentView> = {}): MomentView => ({ id, monitorId: "m", score: 0.7, reason: "chat_spike", state: "pending", startTs: 1, endTs: 2, ...over });

async function seedMoments(userId: string, n: number, state = "pending", offsetSec = 0) {
  const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [userId])).rows[0].id;
  const m = (
    await pool.query(
      `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status) VALUES ($1,$2,'c','buffer',$3,'running') RETURNING id`,
      [userId, `ch${Math.random()}`, prof],
    )
  ).rows[0].id;
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const r = await pool.query(
      `INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, source, state, created_at)
       VALUES ($1, now(), now() + interval '10 s', now(), 0.5, 'chat_spike', 'buffer', $2, now() + ($3 || ' seconds')::interval) RETURNING id`,
      [m, state, String(offsetSec + i)],
    );
    ids.push(r.rows[0].id);
  }
  return { monitorId: m as string, ids };
}

describe("onde escuta", () => {
  it("em produção só o próprio servidor alcança a porta (o Caddy fica na frente); no PC, como antes", async () => {
    expect(listenHost({ NODE_ENV: "production" })).toBe("127.0.0.1");
    expect(listenHost({})).toBeUndefined();
    expect(listenHost({ NODE_ENV: "production", REALTIME_HOST: "0.0.0.0" })).toBe("0.0.0.0");
    const local = await startRealtime({ pool, redisUrl: REDIS_URL, sessionSecret: SECRET, port: 0, host: "127.0.0.1" });
    expect(local.address).toBe("127.0.0.1");
    await local.close();
  });
});

describe("servidor em tempo real", () => {
  it("sem cookie => fecha com 4401", async () => {
    const c = await connect(null);
    expect(await c.closed).toBe(4401);
  });

  it("sessão antiga depois da troca de senha, ou conta suspensa => fecha com 4401", async () => {
    const trocou = await seedUser(pool);
    await pool.query("UPDATE users SET session_version = 1 WHERE id = $1", [trocou]);
    const suspensa = await seedUser(pool, { status: "suspended" });
    for (const id of [trocou, suspensa]) expect(await (await connect(id)).closed).toBe(4401);
  });

  it("cookie adulterado => fecha com 4401", async () => {
    const good = await sealSession({ userId: "x", role: "user" }, SECRET);
    const mid = Math.floor(good.length / 2);
    const bad = good.slice(0, mid) + (good[mid] === "A" ? "B" : "A") + good.slice(mid + 1);
    const c = await connect(null, "", `${SESSION_COOKIE}=${bad}`);
    expect(await c.closed).toBe(4401);
  });

  it("evento do usuário chega em menos de 1 s; o de outro usuário não chega", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    const ca = await connect(a);
    await ca.opened;
    await sleep(200);
    const t0 = Date.now();
    await publishMoment(pub, b, view("para-b"));
    await publishMoment(pub, a, view("para-a"));
    await sleep(700);
    expect(ca.msgs.map((m) => m.id)).toEqual(["para-a"]);
    expect(Date.now() - t0).toBeLessThan(2500);
    ca.ws.close();
  });

  it("?since devolve só os pendentes posteriores, em ordem, e só do próprio usuário", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    const mine = await seedMoments(a, 3);
    await seedMoments(b, 2);
    await pool.query("UPDATE moments SET state = 'approved' WHERE id = $1", [mine.ids[2]]);
    const extra = await seedMoments(a, 1, "pending", 30); // outro monitor, criado bem depois
    const c = await connect(a, `?since=${mine.ids[0]}`);
    await c.opened;
    await sleep(500);
    expect(c.msgs.map((m) => m.id)).toEqual([mine.ids[1], extra.ids[0]]);
    expect(c.msgs.every((m) => m.state === "pending")).toBe(true);
    c.ws.close();
  });

  it("?since de momento alheio é ignorado: nada é reenviado", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    await seedMoments(a, 2);
    const theirs = await seedMoments(b, 1);
    const c = await connect(a, `?since=${theirs.ids[0]}`);
    await c.opened;
    await sleep(400);
    expect(c.msgs).toEqual([]);
    c.ws.close();
  });

  it("reconectar com ?since do último recebido não duplica", async () => {
    const a = await seedUser(pool);
    const s = await seedMoments(a, 2);
    const c1 = await connect(a, `?since=${s.ids[0]}`);
    await c1.opened;
    await sleep(400);
    expect(c1.msgs.map((m) => m.id)).toEqual([s.ids[1]]);
    c1.ws.close();
    await c1.closed;
    const c2 = await connect(a, `?since=${s.ids[1]}`);
    await c2.opened;
    await sleep(300);
    await publishMoment(pub, a, view("novo"));
    await sleep(500);
    expect(c2.msgs.map((m) => m.id)).toEqual(["novo"]);
    c2.ws.close();
  });
});

describe("conexão que já está aberta", () => {
  const sealed = async (userId: string, v?: number, ttlSec?: number) =>
    `${SESSION_COOKIE}=${await sealSession({ userId, role: "user", ...(v ? { v } : {}) }, SECRET, ttlSec)}`;

  it("troca de senha ou suspensão derruba a conexão aberta; o cookie novo da mesma conta segue recebendo", async () => {
    const fast = await startRealtime({ pool, redisUrl: REDIS_URL, sessionSecret: SECRET, port: 0, recheckMs: 100 });
    try {
      const trocou = await seedUser(pool);
      const suspensa = await seedUser(pool);
      const velho = await connect(trocou, "", undefined, fast.port);
      const susp = await connect(suspensa, "", undefined, fast.port);
      await Promise.all([velho.opened, susp.opened]);
      await sleep(200); // o servidor registra a conexão logo depois do "open"
      await pool.query("UPDATE users SET session_version = 1 WHERE id = $1", [trocou]);
      await pool.query("UPDATE users SET status = 'suspended' WHERE id = $1", [suspensa]);
      const novo = await connect(null, "", await sealed(trocou, 1), fast.port);
      await novo.opened;
      expect(await velho.closed).toBe(4401);
      expect(await susp.closed).toBe(4401);
      await sleep(200);
      await publishMoment(pub, trocou, view("depois"));
      await sleep(500);
      expect(velho.msgs).toEqual([]);
      expect(novo.msgs.map((m) => m.id)).toEqual(["depois"]);
      novo.ws.close();
    } finally {
      await fast.close();
    }
  });

  it("a conexão fecha com 4401 quando o cookie vence", async () => {
    const a = await seedUser(pool);
    const c = await connect(null, "", await sealed(a, undefined, 1));
    await c.opened;
    const t0 = Date.now();
    expect(await c.closed).toBe(4401);
    expect(Date.now() - t0).toBeLessThan(2000); // bem antes da conferência periódica (5 s): quem fecha é o vencimento
  });
});
