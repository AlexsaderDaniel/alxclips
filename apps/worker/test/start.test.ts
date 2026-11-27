import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { grant } from "@alx/credits";
import type { HelixCore as Helix } from "@alx/twitch";
import { startMonitor } from "../src/monitor/start";

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
  await pool.query("UPDATE plans SET max_concurrent_monitors = 5 WHERE id = 'beta'"); // vários monitores por pessoa nestes testes
});
afterAll(async () => {
  await pool.end();
});

const channels: Record<string, { id: string; login: string }> = {
  canal_x: { id: "1001", login: "canal_x" },
  canal_y: { id: "1002", login: "canal_y" },
  canal_z: { id: "1003", login: "canal_z" },
  dono_ch: { id: "2001", login: "dono_ch" },
};
const live = new Set(["1002"]);
const helix: Helix = {
  async getSelf() { return { id: "0", login: "x" }; },
  async getUserByLogin(login) { return channels[login] ?? null; },
  async getStream(id) { return live.has(id) ? { id: "s1", startedAt: 1 } : null; },
  async getLatestArchive() { return null; },
};
const deps = (modeB = true) => ({ pool, helix, captureModeBEnabled: modeB });

describe("startMonitor", () => {
  it("dois pedidos ao mesmo tempo não furam o limite de monitores", async () => {
    await pool.query("UPDATE plans SET max_concurrent_monitors = 1 WHERE id = 'beta'");
    const u = await seedUser(pool);
    await Promise.all(Array.from({ length: 8 }, () => pool.query("SELECT pg_sleep(0.05)"))); // conexões já abertas: os pedidos correm juntos
    const r = await Promise.all(["canal_x", "canal_y", "canal_z"].map((c) => startMonitor(deps(), u, c)));
    await pool.query("UPDATE plans SET max_concurrent_monitors = 5 WHERE id = 'beta'");
    expect(r.filter((x) => "monitorId" in x)).toHaveLength(1);
    expect((await pool.query("SELECT 1 FROM monitors WHERE user_id = $1", [u])).rowCount).toBe(1);
  });

  it("link inv�lido => link_invalido", async () => {
    const u = await seedUser(pool);
    expect(await startMonitor(deps(), u, "twitch.tv/videos/123")).toEqual({ error: "link_invalido" });
  });

  it("canal inexistente => canal_inexistente", async () => {
    const u = await seedUser(pool);
    expect(await startMonitor(deps(), u, "canal_que_nao_existe")).toMatchObject({ error: "canal_inexistente" });
  });

  it("modo B desligado => modo_b_desativado", async () => {
    const u = await seedUser(pool);
    expect(await startMonitor(deps(false), u, "canal_x")).toMatchObject({ error: "modo_b_desativado" });
  });

  it("canal offline grava waiting_live; online grava pending", async () => {
    const u = await seedUser(pool);
    const off = await startMonitor(deps(), u, "https://www.twitch.tv/canal_x");
    expect(off).toMatchObject({ status: "waiting_live" });
    const on = await startMonitor(deps(), u, "canal_y");
    expect(on).toMatchObject({ status: "pending" });
    const row = (await pool.query("SELECT status, capture_mode, channel_login FROM monitors WHERE id = $1", [(on as any).monitorId])).rows[0];
    expect(row).toEqual({ status: "pending", capture_mode: "buffer", channel_login: "canal_y" });
  });

  it("cria o perfil padr�o no primeiro uso e reaproveita nos seguintes", async () => {
    const u = await seedUser(pool);
    await startMonitor(deps(), u, "canal_x");
    await startMonitor(deps(), u, "canal_y");
    expect((await pool.query("SELECT 1 FROM cut_profiles WHERE user_id = $1 AND is_default", [u])).rowCount).toBe(1);
  });

  it("official_clip pedido por quem n�o � dono do canal => modo_a_indisponivel", async () => {
    const u = await seedUser(pool);
    expect(await startMonitor(deps(), u, "canal_x", { mode: "official_clip" })).toMatchObject({ error: "modo_a_indisponivel" });
  });

  it("official_clip no pr�prio canal conectado funciona", async () => {
    const u = await seedUser(pool);
    await pool.query(
      `INSERT INTO twitch_connections (user_id, scopes, access_token_enc, refresh_token_enc, expires_at, own_channel_id, can_download_clips)
       VALUES ($1, ARRAY['x'], decode('00','hex'), decode('00','hex'), now(), '2001', true)`,
      [u],
    );
    const r = await startMonitor(deps(false), u, "dono_ch", { mode: "official_clip" });
    expect(r).toMatchObject({ status: "waiting_live" });
  });

  it("limite de monitores simult�neos => limite", async () => {
    await pool.query("UPDATE plans SET max_concurrent_monitors = 2 WHERE id = 'beta'"); // fixa o limite do teste
    const u = await seedUser(pool);
    await startMonitor(deps(), u, "canal_x");
    await startMonitor(deps(), u, "canal_y");
    expect(await startMonitor(deps(), u, "canal_z")).toMatchObject({ error: "limite" });
    await pool.query("UPDATE plans SET max_concurrent_monitors = 5 WHERE id = 'beta'");
  });

  it("mesmo canal ativo duas vezes => limite (�ndice �nico)", async () => {
    const u = await seedUser(pool);
    await startMonitor(deps(), u, "canal_x");
    expect(await startMonitor(deps(), u, "canal_x")).toMatchObject({ error: "limite" });
  });

  it("sem franquia e sem saldo => limite com detalhe no_credits; com saldo passa", async () => {
    const u = await seedUser(pool);
    const p = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [u])).rows[0].id;
    await pool.query(
      `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status, minutes_monitored)
       VALUES ($1,'9','velho','buffer',$2,'stopped',6000)`,
      [u, p],
    );
    expect(await startMonitor(deps(), u, "canal_x")).toEqual({ error: "limite", detail: "no_credits" });
    await grant(pool, u, 5, "admin_grant", `g:${u}`);
    expect(await startMonitor(deps(), u, "canal_x")).toMatchObject({ status: "waiting_live" });
  });

  it("usuario com pausa de custo => limite_de_custo", async () => {
    const u = await seedUser(pool);
    await pool.query("INSERT INTO pauses (scope, user_id, reason) VALUES ('user', $1, 'teste')", [u]);
    expect(await startMonitor(deps(), u, "canal_x")).toEqual({ error: "limite_de_custo" });
  });

  it("modo de detecção: padrão chat; áudio e os dois valem no modo B; no modo A fica sempre chat", async () => {
    const u = await seedUser(pool);
    const a = await startMonitor(deps(), u, "canal_x");
    const b = await startMonitor(deps(), u, "canal_y", { detection: "both" });
    const modes = (await pool.query("SELECT channel_login, detection_mode FROM monitors WHERE user_id = $1 ORDER BY channel_login", [u])).rows;
    expect(modes).toEqual([{ channel_login: "canal_x", detection_mode: "chat" }, { channel_login: "canal_y", detection_mode: "both" }]);
    expect("monitorId" in a && "monitorId" in b).toBe(true);
    const o = await seedUser(pool);
    await pool.query("INSERT INTO twitch_connections (user_id, scopes, access_token_enc, refresh_token_enc, expires_at, own_channel_id, can_download_clips) VALUES ($1, ARRAY['x'], decode('00','hex'), decode('00','hex'), now(), '2001', true)", [o]);
    await startMonitor(deps(false), o, "dono_ch", { mode: "official_clip", detection: "audio" });
    expect((await pool.query("SELECT detection_mode FROM monitors WHERE user_id = $1", [o])).rows[0].detection_mode).toBe("chat");
  });
});
