import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { Supervisor, type ChildHandle } from "../src/monitor/supervisor";

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});
beforeEach(async () => {
  await pool.query("TRUNCATE cost_events, monitors CASCADE");
});

const T0 = Date.UTC(2026, 10, 23, 12, 0, 0); // alinhado a 10 min

type Fake = { id: string; killed: boolean; exit: (code: number | null) => void };
function world(o: { maxConcurrent?: number; live?: Set<string> } = {}) {
  let clock = T0;
  const spawned: Fake[] = [];
  const liveCalls: string[][] = [];
  const live = o.live ?? new Set<string>();
  const sup = new Supervisor({
    pool,
    now: () => clock,
    maxConcurrent: o.maxConcurrent ?? 10,
    liveChannels: async (ids) => {
      liveCalls.push(ids);
      return new Set(ids.filter((i) => live.has(i)));
    },
    spawn: (monitorId): ChildHandle => {
      let cb: (code: number | null) => void = () => undefined;
      const fake: Fake = { id: monitorId, killed: false, exit: (c) => cb(c) };
      spawned.push(fake);
      return { kill: () => { fake.killed = true; }, onExit: (f) => { cb = f; } };
    },
  });
  return {
    sup, spawned, liveCalls, live,
    advance: (ms: number) => { clock += ms; },
    now: () => clock,
    heartbeat: async (id: string) => { await pool.query("UPDATE monitors SET last_heartbeat_at = to_timestamp($2::double precision/1000) WHERE id = $1", [id, clock]); },
  };
}

let seq = 0;
async function addMonitor(userId: string, status = "pending", channelId?: string): Promise<string> {
  const p = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [userId])).rows[0].id;
  seq++;
  return (
    await pool.query(
      `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status)
       VALUES ($1,$2,$3,'buffer',$4,$5) RETURNING id`,
      [userId, channelId ?? `ch${seq}_${randomUUID().slice(0, 4)}`, `canal${seq}`, p, status],
    )
  ).rows[0].id;
}
const statusOf = async (id: string) => (await pool.query("SELECT status, error_message FROM monitors WHERE id = $1", [id])).rows[0];

describe("Supervisor", () => {
  it("sobe um filho para monitor pending e marca running", async () => {
    const u = await seedUser(pool);
    const id = await addMonitor(u);
    const w = world();
    await w.sup.tick();
    expect(w.spawned.map((s) => s.id)).toEqual([id]);
    expect((await statusOf(id)).status).toBe("running");
  });

  describe("início da sessão (para mostrar 'monitorando há X min')", () => {
    const sessionMs = async (id: string) => {
      const r = (await pool.query("SELECT floor(extract(epoch FROM session_started_at)*1000)::bigint AS s FROM monitors WHERE id = $1", [id])).rows[0].s;
      return r === null ? null : Number(r);
    };

    it("ao subir o filho pela primeira vez, a sessão começa naquele instante", async () => {
      const u = await seedUser(pool);
      const id = await addMonitor(u);
      const w = world();
      await w.sup.tick();
      expect(await sessionMs(id)).toBe(T0);
    });

    it("queda e reinício do filho (ou do worker) não reiniciam a sessão", async () => {
      const u = await seedUser(pool);
      const id = await addMonitor(u);
      const w = world();
      await w.sup.tick();
      w.spawned[0]!.exit(1);
      w.advance(30_000);
      await w.sup.tick();
      expect(w.spawned).toHaveLength(2);
      expect(await sessionMs(id)).toBe(T0);
    });

    it("a live acabou e o streamer reabriu: é uma sessão nova (começa de novo)", async () => {
      const u = await seedUser(pool);
      const id = await addMonitor(u, "waiting_live", "777");
      const live = new Set(["777"]);
      const w = world({ live });
      await w.sup.tick();
      await w.sup.tick();
      const first = await sessionMs(id);
      expect(first).toBe(T0);
      live.delete("777");
      w.spawned[0]!.exit(0);
      w.advance(3_600_000);
      await w.sup.tick();
      live.add("777");
      w.advance(30_000);
      await w.sup.tick();
      await w.sup.tick();
      expect(await sessionMs(id)).toBe(w.now());
      expect(w.now()).toBeGreaterThan(first!);
    });
  });

  it("filho que morre é reiniciado com backoff 5 s, 10 s, 20 s e segue running", async () => {
    const u = await seedUser(pool);
    const id = await addMonitor(u);
    const w = world();
    await w.sup.tick();
    for (const delay of [5000, 10_000, 20_000]) {
      const before = w.spawned.length;
      w.spawned[before - 1]!.exit(1);
      w.advance(delay - 1000);
      await w.sup.tick();
      expect(w.spawned.length).toBe(before); // ainda esperando
      w.advance(1000);
      await w.sup.tick();
      expect(w.spawned.length).toBe(before + 1);
      expect((await statusOf(id)).status).toBe("running");
    }
  });

  it("backoff para em 60 s", async () => {
    const u = await seedUser(pool);
    await addMonitor(u);
    const w = world();
    await w.sup.tick();
    const delays = [5000, 10_000, 20_000, 40_000, 60_000, 60_000];
    for (const d of delays) {
      w.spawned[w.spawned.length - 1]!.exit(1);
      w.advance(d);
      await w.sup.tick();
    }
    expect(w.spawned.length).toBe(delays.length + 1);
  });

  it("heartbeat parado há mais de 45 s mata e reinicia", async () => {
    const u = await seedUser(pool);
    const id = await addMonitor(u);
    const w = world();
    await w.sup.tick();
    await w.heartbeat(id);
    w.advance(45_000);
    await w.sup.tick();
    expect(w.spawned[0]!.killed).toBe(false);
    w.advance(1000);
    await w.sup.tick();
    expect(w.spawned[0]!.killed).toBe(true);
    w.advance(5000);
    await w.sup.tick();
    expect(w.spawned.length).toBe(2);
  });

  it("5 monitores com maxConcurrent=3 => só 3 filhos", async () => {
    const u1 = await seedUser(pool), u2 = await seedUser(pool), u3 = await seedUser(pool);
    for (const u of [u1, u1, u2, u2, u3]) await addMonitor(u);
    const w = world({ maxConcurrent: 3 });
    await w.sup.tick();
    expect(w.spawned).toHaveLength(3);
    const waiting = (await pool.query("SELECT count(*)::int c FROM monitors WHERE status = 'pending'")).rows[0].c;
    expect(waiting).toBe(2);
  });

  it("status stopped no banco mata o filho", async () => {
    const u = await seedUser(pool);
    const id = await addMonitor(u);
    const w = world();
    await w.sup.tick();
    await pool.query("UPDATE monitors SET status = 'stopped' WHERE id = $1", [id]);
    await w.sup.tick();
    expect(w.spawned[0]!.killed).toBe(true);
    w.advance(60_000);
    await w.sup.tick();
    expect(w.spawned).toHaveLength(1);
  });

  it("filho que sai com código 0 (live acabou) => volta a aguardar a live e retoma sozinho quando ela reabre", async () => {
    const u = await seedUser(pool);
    const id = await addMonitor(u, "waiting_live", "555");
    const live = new Set(["555"]);
    const w = world({ live });
    await w.sup.tick(); // entra no ar: sobe o filho
    await w.sup.tick();
    expect(w.spawned).toHaveLength(1);
    live.delete("555");
    w.spawned[0]!.exit(0); // a live acabou
    w.advance(60_000);
    await w.sup.tick();
    expect((await statusOf(id)).status).toBe("waiting_live");
    expect(w.spawned).toHaveLength(1); // não reinicia com a live fora do ar
    w.advance(60_000);
    await w.sup.tick();
    expect(w.spawned).toHaveLength(1);
    live.add("555"); // o streamer reabriu
    w.advance(30_000);
    await w.sup.tick();
    await w.sup.tick();
    expect(w.spawned).toHaveLength(2);
    expect((await statusOf(id)).status).toBe("running");
  });

  it("monitor parado pelo usuário enquanto aguarda não volta sozinho", async () => {
    const u = await seedUser(pool);
    const id = await addMonitor(u, "waiting_live", "556");
    const live = new Set<string>();
    const w = world({ live });
    await w.sup.tick();
    await pool.query("UPDATE monitors SET status = 'stopped' WHERE id = $1", [id]);
    live.add("556");
    w.advance(60_000);
    await w.sup.tick();
    await w.sup.tick();
    expect(w.spawned).toHaveLength(0);
    expect((await statusOf(id)).status).toBe("stopped");
  });

  it("10 quedas seguidas => status error com mensagem", async () => {
    const u = await seedUser(pool);
    const id = await addMonitor(u);
    const w = world();
    await w.sup.tick();
    for (let i = 0; i < 10; i++) {
      w.spawned[w.spawned.length - 1]!.exit(1);
      w.advance(60_000);
      await w.sup.tick();
    }
    const s = await statusOf(id);
    expect(s.status).toBe("error");
    expect(s.error_message).toMatch(/falhou/i);
  });

  it("waiting_live: um único lote por consulta, a cada 30 s, e sobe quando entra no ar", async () => {
    const u = await seedUser(pool);
    const id = await addMonitor(u, "waiting_live", "777");
    const w = world();
    await w.sup.tick();
    expect(w.liveCalls).toEqual([["777"]]);
    w.advance(20_000);
    await w.sup.tick();
    expect(w.liveCalls).toHaveLength(1);
    w.live.add("777");
    w.advance(10_000);
    await w.sup.tick();
    expect(w.liveCalls).toHaveLength(2);
    await w.sup.tick();
    expect(w.spawned.map((s) => s.id)).toEqual([id]);
  });

  it("waiting_live: lotes de no máximo 100 ids", async () => {
    const users = await Promise.all([seedUser(pool), seedUser(pool), seedUser(pool)]);
    for (let i = 0; i < 101; i++) await addMonitor(users[i % 3]!, "waiting_live", `c${i}`);
    const w = world();
    await w.sup.tick();
    expect(w.liveCalls.map((c) => c.length).sort((a, b) => b - a)).toEqual([100, 1]);
  });

  it("130 min de relógio => minutes_monitored = 130 e um custo por bloco de 10 min", async () => {
    const u = await seedUser(pool);
    const id = await addMonitor(u);
    const w = world();
    await w.sup.tick();
    for (let i = 0; i < 260; i++) {
      w.advance(30_000);
      await w.heartbeat(id);
      await w.sup.tick();
    }
    expect((await pool.query("SELECT minutes_monitored m FROM monitors WHERE id = $1", [id])).rows[0].m).toBe(130);
    expect((await pool.query("SELECT count(*)::int c FROM cost_events WHERE monitor_id = $1 AND service = 'monitor_hour'", [id])).rows[0].c).toBe(13);
  });

  it("reiniciar no meio do bloco não duplica custo nem minutos", async () => {
    const u = await seedUser(pool);
    const id = await addMonitor(u);
    const w = world();
    await w.sup.tick();
    for (let i = 0; i < 20; i++) {
      w.advance(30_000);
      await w.heartbeat(id);
      if (i === 4) { w.spawned[w.spawned.length - 1]!.exit(1); }
      await w.sup.tick();
    }
    // 10 min decorridos: no máximo um bloco cobrado, mesmo com a queda no meio
    const minutes = (await pool.query("SELECT minutes_monitored m FROM monitors WHERE id = $1", [id])).rows[0].m;
    const costs = (await pool.query("SELECT count(*)::int c, count(DISTINCT idempotency_key)::int d FROM cost_events WHERE monitor_id = $1", [id])).rows[0];
    expect(minutes).toBeLessThanOrEqual(10);
    expect(costs.c).toBe(costs.d);
    expect(costs.c).toBe(minutes / 10);
  });
});

describe("limites do plano", () => {
  async function planUser(planId: string, o: { startedAt?: Date; endsAt?: Date } = {}): Promise<string> {
    const u = await seedUser(pool);
    await pool.query("UPDATE users SET plan_id = $2, plan_started_at = $3, plan_ends_at = $4 WHERE id = $1", [u, planId, o.startedAt ?? new Date(T0 - 86_400_000), o.endsAt ?? null]);
    return u;
  }
  const monitorRow = async (id: string) => (await pool.query("SELECT status, error_message AS msg FROM monitors WHERE id = $1", [id])).rows[0];
  const used = (userId: string, hours: number) =>
    pool.query(
      `INSERT INTO cost_events (provider, service, unit, units, unit_cost_usd, total_cost_micro_usd, user_id, idempotency_key, occurred_at)
       VALUES ('vps','monitor_hour','hour',$2,0,0,$1,$3,$4)`,
      [userId, hours, randomUUID(), new Date(T0 - 3_600_000)],
    );

  it("teste vencido: o monitor para com o motivo e não sobe", async () => {
    const u = await planUser("teste", { startedAt: new Date(T0 - 8 * 86_400_000), endsAt: new Date(T0 - 86_400_000) });
    const id = await addMonitor(u);
    const w = world();
    await w.sup.tick();
    expect(w.spawned).toHaveLength(0);
    expect(await monitorRow(id)).toMatchObject({ status: "stopped", msg: expect.stringContaining("terminou") });
  });

  it("acabaram as horas no meio da live: o filho é morto e o monitor para, sem gastar créditos", async () => {
    const u = await planUser("starter");
    await used(u, 39 + 50 / 60);
    const id = await addMonitor(u);
    const w = world();
    await w.sup.tick();
    expect(w.spawned).toHaveLength(1);
    for (let i = 0; i < 22; i++) {
      w.advance(30_000);
      await w.heartbeat(id);
      await w.sup.tick();
    }
    expect(w.spawned[0]!.killed).toBe(true);
    expect(await monitorRow(id)).toMatchObject({ status: "stopped", msg: expect.stringContaining("horas") });
    expect((await pool.query("SELECT count(*)::int n FROM credit_ledger WHERE user_id = $1", [u])).rows[0].n).toBe(0);
  });

  it("grava só até o limite do plano ao mesmo tempo; o resto espera na fila e sobe quando abre vaga", async () => {
    const u = await planUser("teste", { endsAt: new Date(T0 + 86_400_000) });
    const a = await addMonitor(u);
    const b = await addMonitor(u);
    const w = world();
    await w.sup.tick();
    expect(w.spawned).toHaveLength(1);
    const [first, second] = w.spawned[0]!.id === a ? [a, b] : [b, a];
    expect(await monitorRow(second)).toMatchObject({ status: "pending", msg: expect.stringContaining("fila") });
    await pool.query("UPDATE monitors SET status = 'stopped' WHERE id = $1", [first]);
    w.advance(5000);
    await w.sup.tick();
    expect(w.spawned.map((f) => f.id)).toEqual([first, second]);
    expect(await monitorRow(second)).toEqual({ status: "running", msg: null });
  });

  it("no máximo 3 testes gravando juntos, sem barrar assinantes", async () => {
    for (let i = 0; i < 4; i++) await addMonitor(await planUser("teste", { endsAt: new Date(T0 + 86_400_000) }));
    const paid = await addMonitor(await planUser("pro"));
    const w = world();
    await w.sup.tick();
    expect(w.spawned).toHaveLength(4);
    expect(w.spawned.map((f) => f.id)).toContain(paid);
  });
});
