import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { handleDeleteMonitor, handleListMonitors, handleResumeMonitor, handleUpdateMonitor } from "../lib/monitors";
import { sealSession, SESSION_COOKIE } from "../lib/session";

const SECRET = "s".repeat(40);
let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});
beforeEach(async () => {
  await pool.query("TRUNCATE users CASCADE");
});

async function as(userId: string, init: RequestInit = {}) {
  const c = await sealSession({ userId, role: "user" }, SECRET);
  return new Request("http://x/", { ...init, headers: { cookie: `${SESSION_COOKIE}=${c}`, "content-type": "application/json" } });
}
async function monitor(userId: string, o: { status?: string; login?: string; detection?: string; mode?: string } = {}) {
  const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [userId])).rows[0].id;
  return (
    await pool.query(
      `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status, detection_mode)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [userId, randomUUID().slice(0, 8), o.login ?? "canal_x", o.mode ?? "buffer", prof, o.status ?? "stopped", o.detection ?? "chat"],
    )
  ).rows[0].id as string;
}
const d = () => ({ pool, secret: SECRET });

describe("monitores ao mesmo tempo", () => {
  it("1 por pessoa no beta; 4 no plano da equipe (administrador)", async () => {
    const r = await pool.query("SELECT id, max_concurrent_monitors m FROM plans WHERE id IN ('beta','equipe') ORDER BY id");
    expect(r.rows).toEqual([{ id: "beta", m: 1 }, { id: "equipe", m: 4 }]);
  });
});

describe("excluir da lista", () => {
  it("monitor parado some da lista; o histórico continua no banco", async () => {
    const u = await seedUser(pool);
    const m = await monitor(u, { status: "stopped" });
    const keep = await monitor(u, { status: "stopped", login: "outro" });
    expect((await handleDeleteMonitor(await as(u, { method: "DELETE" }), m, d())).status).toBe(200);
    const list = (await (await handleListMonitors(await as(u), d())).json()) as { id: string }[];
    expect(list.map((x) => x.id)).toEqual([keep]);
    expect((await pool.query("SELECT hidden_at IS NOT NULL AS h FROM monitors WHERE id = $1", [m])).rows[0].h).toBe(true);
  });

  it("monitor ativo => 409 (pare antes); erro também pode ser excluído; repetir é idempotente", async () => {
    const u = await seedUser(pool);
    for (const s of ["pending", "waiting_live", "running", "paused"]) {
      expect((await handleDeleteMonitor(await as(u, { method: "DELETE" }), await monitor(u, { status: s, login: `c_${s}` }), d())).status).toBe(409);
    }
    const err = await monitor(u, { status: "error" });
    expect((await handleDeleteMonitor(await as(u, { method: "DELETE" }), err, d())).status).toBe(200);
    expect((await handleDeleteMonitor(await as(u, { method: "DELETE" }), err, d())).status).toBe(200);
  });

  it("monitor de outro usuário => 404 e nada muda; id ruim => 404; sem sessão => 401", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    const mb = await monitor(b);
    expect((await handleDeleteMonitor(await as(a, { method: "DELETE" }), mb, d())).status).toBe(404);
    expect((await handleDeleteMonitor(await as(a, { method: "DELETE" }), "xx", d())).status).toBe(404);
    expect((await pool.query("SELECT hidden_at FROM monitors WHERE id = $1", [mb])).rows[0].hidden_at).toBeNull();
    expect((await handleDeleteMonitor(new Request("http://x/", { method: "DELETE" }), mb, d())).status).toBe(401);
  });
});

describe("retomar", () => {
  const start = (calls: unknown[], result: unknown = { monitorId: "novo", status: "waiting_live" }) =>
    async (userId: string, link: string, opts?: unknown) => (calls.push({ userId, link, opts }), result as never);

  it("cria um monitor novo do mesmo canal, com a mesma detecção e captura, e tira o antigo da lista", async () => {
    const u = await seedUser(pool);
    const old = await monitor(u, { login: "Canal_X", detection: "both", mode: "buffer" });
    const calls: unknown[] = [];
    const res = await handleResumeMonitor(await as(u, { method: "POST" }), old, { ...d(), start: start(calls) });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ monitorId: "novo", status: "waiting_live" });
    // retomar mantém o perfil (estilo de corte) do monitor antigo
    const profileId = (await pool.query("SELECT profile_id FROM monitors WHERE id = $1", [old])).rows[0].profile_id;
    expect(calls).toEqual([{ userId: u, link: "https://www.twitch.tv/Canal_X", opts: { detection: "both", mode: "buffer", sensitivity: null, profileId } }]);
    expect((await pool.query("SELECT hidden_at IS NOT NULL AS h FROM monitors WHERE id = $1", [old])).rows[0].h).toBe(true);
  });

  it("se não dá para iniciar (limite, canal sumiu), devolve o erro e o antigo continua na lista", async () => {
    const u = await seedUser(pool);
    const old = await monitor(u);
    const res = await handleResumeMonitor(await as(u, { method: "POST" }), old, { ...d(), start: start([], { error: "limite", detail: "max_concurrent" }) });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: string }).error).toMatch(/todos os monitores/);
    expect((await pool.query("SELECT hidden_at FROM monitors WHERE id = $1", [old])).rows[0].hidden_at).toBeNull();
  });

  it("monitor ativo => 409; de outro usuário => 404; já excluído => 404", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    const calls: unknown[] = [];
    const deps = { ...d(), start: start(calls) };
    expect((await handleResumeMonitor(await as(a, { method: "POST" }), await monitor(a, { status: "running" }), deps)).status).toBe(409);
    expect((await handleResumeMonitor(await as(a, { method: "POST" }), await monitor(b), deps)).status).toBe(404);
    const gone = await monitor(a);
    await pool.query("UPDATE monitors SET hidden_at = now() WHERE id = $1", [gone]);
    expect((await handleResumeMonitor(await as(a, { method: "POST" }), gone, deps)).status).toBe(404);
    expect(calls).toEqual([]);
  });

  it("a lista informa a detecção e a captura de cada monitor (a tela usa para retomar)", async () => {
    const u = await seedUser(pool);
    await monitor(u, { detection: "audio" });
    const list = (await (await handleListMonitors(await as(u), d())).json()) as { detectionMode: string; captureMode: string }[];
    expect(list[0]).toMatchObject({ detectionMode: "audio", captureMode: "buffer" });
  });
});

describe("sensibilidade por monitor (API)", () => {
  const patch = async (u: string, id: string, body: unknown) => handleUpdateMonitor(await as(u, { method: "PATCH", body: JSON.stringify(body) }), id, d());
  const sensOf = async (id: string) => (await pool.query("SELECT sensitivity::float AS s FROM monitors WHERE id = $1", [id])).rows[0].s;

  it("a lista mostra a sensibilidade efetiva (própria ou a do perfil) e se é personalizada", async () => {
    const u = await seedUser(pool);
    const a = await monitor(u, { login: "a" });
    const b = await monitor(u, { login: "b" });
    await pool.query("UPDATE cut_profiles SET sensitivity = 0.4 WHERE user_id = $1", [u]);
    await pool.query("UPDATE monitors SET sensitivity = 0.9 WHERE id = $1", [b]);
    const list = (await (await handleListMonitors(await as(u), d())).json()) as { id: string; sensitivity: number; customSensitivity: boolean }[];
    const byId = Object.fromEntries(list.map((x) => [x.id, x]));
    expect(byId[a]).toMatchObject({ sensitivity: 0.4, customSensitivity: false });
    expect(byId[b]).toMatchObject({ sensitivity: 0.9, customSensitivity: true });
  });

  it("PATCH grava a sensibilidade (0 a 1) e null volta a usar a do perfil", async () => {
    const u = await seedUser(pool);
    const m = await monitor(u, { status: "running" });
    expect((await patch(u, m, { sensitivity: 0.65 })).status).toBe(200);
    expect(await sensOf(m)).toBeCloseTo(0.65);
    expect((await patch(u, m, { sensitivity: null })).status).toBe(200);
    expect(await sensOf(m)).toBeNull();
  });

  it("valor inválido => 422; monitor de outro usuário => 404; sem sessão => 401", async () => {
    const u = await seedUser(pool);
    const o = await seedUser(pool);
    const m = await monitor(u, { status: "running" });
    for (const bad of [{ sensitivity: 1.5 }, { sensitivity: -0.1 }, { sensitivity: "alta" }, {}]) expect((await patch(u, m, bad)).status).toBe(422);
    expect((await patch(o, m, { sensitivity: 0.5 })).status).toBe(404);
    expect(await sensOf(m)).toBeNull();
    expect((await handleUpdateMonitor(new Request("http://x/", { method: "PATCH", body: "{}" }), m, d())).status).toBe(401);
  });

  it("ao retomar um monitor parado, a sensibilidade personalizada acompanha", async () => {
    const u = await seedUser(pool);
    const m = await monitor(u, { status: "stopped" });
    await pool.query("UPDATE monitors SET sensitivity = 0.8 WHERE id = $1", [m]);
    let received: unknown;
    const res = await handleResumeMonitor(await as(u, { method: "POST" }), m, { ...d(), start: async (_u, _l, opts) => ((received = opts), { monitorId: "novo", status: "pending" as const }) });
    expect(res.status).toBe(201);
    expect(received).toMatchObject({ sensitivity: 0.8 });
  });
});

describe("trocar a detecção de um monitor (API)", () => {
  const patch = async (u: string, id: string, body: unknown) => handleUpdateMonitor(await as(u, { method: "PATCH", body: JSON.stringify(body) }), id, d());
  const detOf = async (id: string) => (await pool.query("SELECT detection_mode AS d FROM monitors WHERE id = $1", [id])).rows[0].d;

  it("troca entre chat, volume e os dois (monitor rodando ou não)", async () => {
    const u = await seedUser(pool);
    const m = await monitor(u, { status: "running", detection: "chat" });
    for (const det of ["both", "audio", "chat"]) {
      expect((await patch(u, m, { detection: det })).status).toBe(200);
      expect(await detOf(m)).toBe(det);
    }
  });

  it("detecção inválida => 422; volume em monitor sem buffer (clipe oficial) => 409; outro usuário => 404", async () => {
    const u = await seedUser(pool);
    const o = await seedUser(pool);
    const m = await monitor(u, { status: "running", detection: "chat" });
    expect((await patch(u, m, { detection: "radar" })).status).toBe(422);
    const clip = await monitor(u, { status: "running", login: "clip", mode: "official_clip", detection: "chat" });
    expect((await patch(u, clip, { detection: "audio" })).status).toBe(409);
    expect((await patch(u, clip, { detection: "chat" })).status).toBe(200);
    expect((await patch(o, m, { detection: "both" })).status).toBe(404);
    expect(await detOf(m)).toBe("chat");
  });

  it("detecção e sensibilidade podem vir juntas na mesma chamada", async () => {
    const u = await seedUser(pool);
    const m = await monitor(u, { status: "running" });
    expect((await patch(u, m, { detection: "both", sensitivity: 0.7 })).status).toBe(200);
    expect(await detOf(m)).toBe("both");
    expect((await pool.query("SELECT sensitivity::float AS s FROM monitors WHERE id = $1", [m])).rows[0].s).toBeCloseTo(0.7);
  });
});

describe("foto do canal na lista de monitores", () => {
  it("devolve avatarUrl (ou null quando ainda não há foto)", async () => {
    const u = await seedUser(pool);
    const a = await monitor(u, { login: "com_foto" });
    const b = await monitor(u, { login: "sem_foto" });
    await pool.query("UPDATE monitors SET avatar_url = 'https://img/a.png' WHERE id = $1", [a]);
    const list = (await (await handleListMonitors(await as(u), d())).json()) as { id: string; avatarUrl: string | null }[];
    const byId = Object.fromEntries(list.map((x) => [x.id, x.avatarUrl]));
    expect(byId[a]).toBe("https://img/a.png");
    expect(byId[b]).toBeNull();
  });
});

describe("sessão atual do monitor na lista", () => {
  it("devolve o início da sessão e só os cortes feitos nela (os de lives anteriores não entram)", async () => {
    const u = await seedUser(pool);
    const m = await monitor(u, { status: "running", login: "sessao" });
    const mk = (agoMin: number) =>
      pool.query(
        `INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, source, created_at)
         VALUES ($1, now(), now() + interval '20 s', now(), 0.7, 'chat_spike', 'buffer', now() - ($2 || ' minutes')::interval)`,
        [m, String(agoMin)],
      );
    await mk(300); // live de ontem
    await mk(200);
    await mk(5); // da sessão atual
    await pool.query("UPDATE monitors SET started_at = now() - interval '6 hours', session_started_at = now() - interval '10 minutes' WHERE id = $1", [m]);
    const [row] = (await (await handleListMonitors(await as(u), d())).json()) as { sessionStartedAt: string; sessionMoments: number; startedAt: string }[];
    expect(row!.sessionMoments).toBe(1);
    const mins = (Date.now() - new Date(row!.sessionStartedAt).getTime()) / 60000;
    expect(mins).toBeGreaterThan(9);
    expect(mins).toBeLessThan(12);
  });

  it("sem início de sessão registrado, usa a criação do monitor como reserva", async () => {
    const u = await seedUser(pool);
    const m = await monitor(u, { status: "stopped", login: "antigo" });
    const [row] = (await (await handleListMonitors(await as(u), d())).json()) as { id: string; sessionStartedAt: string; startedAt: string }[];
    expect(row!.id).toBe(m);
    expect(row!.sessionStartedAt).toBe(row!.startedAt);
  });
});

describe("canal online ou offline na lista", () => {
  it("só os monitores parados dizem se o canal está no ar", async () => {
    const u = await seedUser(pool);
    const stopped = await monitor(u, { status: "stopped", login: "parado" });
    const running = await monitor(u, { status: "running", login: "rodando" });
    const asked: string[][] = [];
    const live = async (ids: string[]) => (asked.push(ids), new Map(ids.map((id) => [id, true])));
    const list = (await (await handleListMonitors(await as(u), { ...d(), live })).json()) as { id: string; live: boolean | null; channelId?: string }[];
    expect(Object.fromEntries(list.map((m) => [m.id, m.live]))).toEqual({ [stopped]: true, [running]: null });
    expect(asked.map((ids) => ids.length)).toEqual([1]);
    expect(list.some((m) => "channelId" in m)).toBe(false);
  });
});
