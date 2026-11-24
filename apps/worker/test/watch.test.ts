import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb } from "@alx/db/testing";
import type { ChatMessage, ChatStatus, HelixCore as Helix, connectChat } from "@alx/twitch";
import { runWatch } from "../src/phase0/watch";

const START = 1_700_000_000_000; // múltiplo de 5000
const MIN = 60_000;
let pool: Pool;
let userId: string;

beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});
beforeEach(async () => {
  await pool.query("TRUNCATE users CASCADE");
  userId = (await pool.query("INSERT INTO users (twitch_user_id, twitch_login, plan_id) VALUES ('1','op','beta') RETURNING id")).rows[0].id;
});

type Scripted = { ts: number; text: string };

/** Mundo falso: relógio, Helix, chat e sleep determinísticos (sleep avança o relógio e entrega as mensagens devidas). */
function world(o: { online?: boolean; endsAt?: number; events?: Scripted[]; closeWith?: string }) {
  let clock = START;
  const events = [...(o.events ?? [])].sort((a, b) => a.ts - b.ts);
  let onMessage: (m: ChatMessage) => void = () => undefined;
  let onStatus: (s: ChatStatus, info?: string) => void = () => undefined;
  let chatConnected = 0;
  let chatClosed = false;
  let n = 0;
  const helix: Helix = {
    getSelf: async () => ({ id: "1", login: "op" }),
    getUserByLogin: async (login) => (login === "inexistente" ? null : { id: "777", login }),
    getStream: async () => (o.online === false || (o.endsAt !== undefined && clock >= o.endsAt) ? null : { id: "s1", startedAt: START }),
    getLatestArchive: async () => null,
  };
  const connect: typeof connectChat = (opts) => {
    chatConnected++;
    onMessage = opts.onMessage;
    onStatus = opts.onStatus;
    return { close: () => void (chatClosed = true) };
  };
  const sleep = async (ms: number) => {
    clock += ms;
    while (events.length && (events[0] as Scripted).ts <= clock) {
      const e = events.shift() as Scripted;
      onMessage({ ts: e.ts, messageId: `m${n++}`, chatterId: `c${n % 7}`, text: e.text, emoteCount: 0 });
    }
    if (o.closeWith && clock >= START + 30_000) onStatus("closed", o.closeWith);
  };
  return { deps: { helix, connectChat: connect, now: () => clock, sleep }, chatConnected: () => chatConnected, chatClosed: () => chatClosed };
}

const base = (w: ReturnType<typeof world>) => ({
  pool,
  userId,
  twitchUserId: "1",
  clientId: "cid",
  getToken: async () => "tok",
  channelLogin: "canal",
  deps: w.deps,
});

/** 20 min de chat plano (2 msgs/janela) com um pico de 14 msgs/janela, metade risada, no minuto 10. */
function twentyMinutes(): Scripted[] {
  const out: Scripted[] = [];
  for (let k = 0; k < 240; k++) {
    const spike = k >= 120 && k <= 122;
    const count = spike ? 14 : 2;
    for (let j = 0; j < count; j++) {
      out.push({ ts: START + k * 5000 + 100 + j * 300, text: spike && j % 2 === 0 ? "SEGREDO123 kkkkk" : "SEGREDO123 oi" });
    }
  }
  return out;
}

describe("runWatch", () => {
  it("20 min de chat com um pico gera janelas e pelo menos um momento chat_only, sem guardar texto", async () => {
    const w = world({ events: twentyMinutes(), endsAt: START + 20 * MIN });
    const r = await runWatch(base(w));
    expect(r.status).toBe("stopped");
    expect(r.moments).toBeGreaterThanOrEqual(1);
    const rows = (await pool.query("SELECT * FROM chat_windows WHERE monitor_id = $1", [r.monitorId])).rows;
    expect(rows).toHaveLength(r.windows);
    expect(rows.length).toBeGreaterThanOrEqual(240);
    const moments = (await pool.query("SELECT * FROM moments WHERE monitor_id = $1", [r.monitorId])).rows;
    expect(moments).toHaveLength(r.moments);
    expect(moments[0]).toMatchObject({ source: "chat_only", state: "pending" });
    expect(JSON.stringify([rows, moments])).not.toContain("SEGREDO123");
    const mon = (await pool.query("SELECT * FROM monitors WHERE id = $1", [r.monitorId])).rows[0];
    expect(mon).toMatchObject({ status: "stopped", capture_mode: "chat_only", channel_login: "canal", channel_id: "777" });
    expect(mon.stopped_at).not.toBeNull();
    expect(w.chatClosed()).toBe(true);
  });

  it("o momento cobre o pico (minuto 10) e usa o perfil padrão criado para o usuário", async () => {
    const r = await runWatch(base(world({ events: twentyMinutes(), endsAt: START + 20 * MIN })));
    const m = (await pool.query("SELECT extract(epoch from start_ts)*1000 AS s, extract(epoch from end_ts)*1000 AS e, extract(epoch from peak_ts)*1000 AS p FROM moments WHERE monitor_id = $1", [r.monitorId])).rows[0];
    const spikeStart = START + 120 * 5000;
    expect(Number(m.p)).toBeGreaterThanOrEqual(spikeStart);
    expect(Number(m.p)).toBeLessThanOrEqual(spikeStart + 3 * 5000);
    expect(Number(m.s)).toBeLessThanOrEqual(spikeStart);
    expect(Number(m.e)).toBeGreaterThanOrEqual(spikeStart + 3 * 5000);
    expect((await pool.query("SELECT count(*)::int AS n FROM cut_profiles WHERE user_id = $1 AND is_default", [userId])).rows[0].n).toBe(1);
  });

  it("canal offline: devolve 'offline', não cria monitor e não conecta ao chat", async () => {
    const w = world({ online: false });
    expect(await runWatch(base(w))).toEqual({ status: "offline", windows: 0, moments: 0 });
    expect((await pool.query("SELECT count(*)::int AS n FROM monitors")).rows[0].n).toBe(0);
    expect(w.chatConnected()).toBe(0);
  });

  it("fim da live: grava a última janela com mensagens e fecha o monitor", async () => {
    const events: Scripted[] = [];
    for (let k = 0; k < 20; k++) events.push({ ts: START + k * 5000 + 100, text: "oi" });
    events.push({ ts: START + 20 * 5000 + 100, text: "oi" }, { ts: START + 20 * 5000 + 200, text: "oi" });
    const r = await runWatch(base(world({ events, endsAt: START + 20 * 5000 + 1000 })));
    expect(r.status).toBe("stopped");
    const last = (await pool.query("SELECT msgs FROM chat_windows WHERE monitor_id = $1 AND window_start = to_timestamp($2::double precision / 1000)", [r.monitorId, START + 20 * 5000])).rows[0];
    expect(last?.msgs).toBe(2);
    expect((await pool.query("SELECT status FROM monitors WHERE id = $1", [r.monitorId])).rows[0].status).toBe("stopped");
  });

  it("abortar (Ctrl+C) encerra de forma limpa: grava o que há, fecha o chat e marca 'stopped'", async () => {
    const w = world({ events: twentyMinutes() }); // a live não acaba sozinha
    const ctl = new AbortController();
    const inner = w.deps.sleep;
    w.deps.sleep = async (ms: number) => {
      await inner(ms);
      if (w.deps.now() >= START + 10 * MIN) ctl.abort();
    };
    const r = await runWatch({ ...base(w), signal: ctl.signal });
    expect(r.status).toBe("stopped");
    expect(r.windows).toBeGreaterThanOrEqual(120);
    expect(w.chatClosed()).toBe(true);
    const mon = (await pool.query("SELECT status, stopped_at FROM monitors WHERE id = $1", [r.status === "offline" ? null : r.monitorId])).rows[0];
    expect(mon.status).toBe("stopped");
    expect(mon.stopped_at).not.toBeNull();
  });

  it("canal inexistente rejeita com mensagem em pt-BR", async () => {
    await expect(runWatch({ ...base(world({})), channelLogin: "inexistente" })).rejects.toThrow(/não encontrado/);
  });

  it("se o chat é encerrado pela Twitch, devolve 'error' e marca o monitor com a causa", async () => {
    const r = await runWatch(base(world({ events: twentyMinutes(), closeWith: "assinatura falhou (HTTP 403)" })));
    expect(r).toMatchObject({ status: "error", error: "assinatura falhou (HTTP 403)" });
    const mon = (await pool.query("SELECT status, error_message FROM monitors WHERE id = $1", [r.monitorId])).rows[0];
    expect(mon).toEqual({ status: "error", error_message: "assinatura falhou (HTTP 403)" });
  });
});

describe("runWatch em monitor existente (Fase 1)", () => {
  async function seedMonitor() {
    const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name, is_default) VALUES ($1,'padrão',true) RETURNING id", [userId])).rows[0].id;
    return (
      await pool.query(
        `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status)
         VALUES ($1,'777','canal','buffer',$2,'running') RETURNING id`,
        [userId, prof],
      )
    ).rows[0].id as string;
  }

  it("usa o monitor dado, grava momentos com a origem pedida, avisa onMoment e não mexe no status", async () => {
    const monitorId = await seedMonitor();
    const seen: string[] = [];
    const w = world({ events: twentyMinutes(), endsAt: START + 20 * MIN });
    const r = await runWatch({ ...base(w), monitorId, source: "buffer", onMoment: async (id) => void seen.push(id) });
    expect(r.status).toBe("stopped");
    expect(r.monitorId).toBe(monitorId);
    expect((await pool.query("SELECT count(*)::int n FROM monitors")).rows[0].n).toBe(1);
    const moments = (await pool.query("SELECT id, source FROM moments WHERE monitor_id = $1", [monitorId])).rows;
    expect(moments.length).toBeGreaterThanOrEqual(1);
    expect(moments.every((m) => m.source === "buffer")).toBe(true);
    expect(seen.sort()).toEqual(moments.map((m) => m.id).sort());
    expect((await pool.query("SELECT status FROM monitors WHERE id = $1", [monitorId])).rows[0].status).toBe("running");
  });

  it("monitor existente com live offline no começo não devolve 'offline': o supervisor já decidiu", async () => {
    const monitorId = await seedMonitor();
    const w = world({ online: false });
    const r = await runWatch({ ...base(w), monitorId, source: "buffer" });
    expect(r.status).toBe("stopped");
  });

  it("com detectChat=false grava as janelas mas nenhum momento por chat", async () => {
    const monitorId = await seedMonitor();
    const w = world({ events: twentyMinutes(), endsAt: START + 20 * MIN });
    const r = await runWatch({ ...base(w), monitorId, source: "buffer", detectChat: false });
    expect(r.windows).toBeGreaterThanOrEqual(240);
    expect(r.moments).toBe(0);
    expect((await pool.query("SELECT count(*)::int n FROM moments")).rows[0].n).toBe(0);
  });

  it("detectChat pode ser uma função, relida a cada janela: trocar a detecção com o monitor rodando", async () => {
    const monitorId = await seedMonitor();
    // o pico do chat acontece no minuto 10
    const w1 = world({ events: twentyMinutes(), endsAt: START + 20 * MIN });
    const off = await runWatch({ ...base(w1), monitorId, source: "buffer", detectChat: () => w1.deps.now() >= START + 15 * MIN });
    expect(off.moments).toBe(0); // desligado quando o pico passou
    await pool.query("TRUNCATE moments CASCADE");
    const w2 = world({ events: twentyMinutes(), endsAt: START + 20 * MIN });
    const on = await runWatch({ ...base(w2), monitorId, source: "buffer", detectChat: () => w2.deps.now() < START + 15 * MIN });
    expect(on.moments).toBeGreaterThanOrEqual(1); // ligado durante o pico
  });

  it("com allowMoment=false (limite do plano) as janelas são gravadas e nenhum momento é criado", async () => {
    const monitorId = await seedMonitor();
    const w = world({ events: twentyMinutes(), endsAt: START + 20 * MIN });
    const r = await runWatch({ ...base(w), monitorId, source: "buffer", allowMoment: async () => false });
    expect(r.windows).toBeGreaterThanOrEqual(240);
    expect(r.moments).toBe(0);
  });
});
