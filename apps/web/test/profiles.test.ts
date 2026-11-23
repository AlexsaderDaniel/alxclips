import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { handleCreateProfile, handleListProfiles, handleUpdateProfile } from "../lib/profiles";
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

const d = () => ({ pool, secret: SECRET });
async function as(userId: string, url: string, init: RequestInit = {}) {
  const c = await sealSession({ userId, role: "user" }, SECRET);
  return new Request(url, { ...init, headers: { cookie: `${SESSION_COOKIE}=${c}`, "content-type": "application/json" } });
}
const put = (body: unknown) => ({ method: "PUT", body: JSON.stringify(body) });
const valid = { name: "Meu perfil", momentTypes: ["chat_spike"], sensitivity: 0.6, minDurationMs: 15000, maxDurationMs: 45000, padBeforeMs: 10000, padAfterMs: 6000, minGapMs: 60000, aspect: "9:16" };

describe("perfis de corte", () => {
  it("o primeiro GET cria o perfil padrão e o devolve", async () => {
    const u = await seedUser(pool);
    const res = await handleListProfiles(await as(u, "http://x/api/profiles"), d());
    const list = (await res.json()) as { id: string; isDefault: boolean; sensitivity: number }[];
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ isDefault: true, sensitivity: 0.5 });
    const again = (await (await handleListProfiles(await as(u, "http://x/api/profiles"), d())).json()) as unknown[];
    expect(again).toHaveLength(1);
  });

  it("atualiza com valores válidos", async () => {
    const u = await seedUser(pool);
    const [p] = (await (await handleListProfiles(await as(u, "http://x/api/profiles"), d())).json()) as { id: string }[];
    const res = await handleUpdateProfile(await as(u, `http://x/api/profiles/${p!.id}`, put(valid)), p!.id, d());
    expect(res.status).toBe(200);
    const row = (await pool.query("SELECT * FROM cut_profiles WHERE id = $1", [p!.id])).rows[0];
    expect(row).toMatchObject({ name: "Meu perfil", min_duration_ms: 15000, max_duration_ms: 45000, pad_before_ms: 10000, aspect: "9:16" });
    expect(Number(row.sensitivity)).toBeCloseTo(0.6);
  });

  it.each([
    ["sensibilidade acima de 1", { sensitivity: 1.2 }],
    ["sensibilidade negativa", { sensitivity: -0.1 }],
    ["duração mínima abaixo de 5 s", { minDurationMs: 4000 }],
    ["máxima menor que a mínima", { minDurationMs: 30000, maxDurationMs: 20000 }],
    ["formato inválido", { aspect: "1:1" }],
    ["margem negativa", { padBeforeMs: -1 }],
    ["tipo de momento desconhecido", { momentTypes: ["inventado"] }],
    ["nenhum tipo de momento", { momentTypes: [] }],
    ["nome vazio", { name: "  " }],
    ["valor não numérico", { minGapMs: "muito" }],
  ])("recusa %s com 422 e sem gravar", async (_n, patch) => {
    const u = await seedUser(pool);
    const [p] = (await (await handleListProfiles(await as(u, "http://x/api/profiles"), d())).json()) as { id: string }[];
    const before = (await pool.query("SELECT * FROM cut_profiles WHERE id = $1", [p!.id])).rows[0];
    const res = await handleUpdateProfile(await as(u, `http://x/api/profiles/${p!.id}`, put({ ...valid, ...patch })), p!.id, d());
    expect(res.status).toBe(422);
    expect((await pool.query("SELECT * FROM cut_profiles WHERE id = $1", [p!.id])).rows[0]).toEqual(before);
  });

  it("perfil de outro usuário => 404 e nada muda", async () => {
    const a = await seedUser(pool);
    const b = await seedUser(pool);
    const [pb] = (await (await handleListProfiles(await as(b, "http://x/api/profiles"), d())).json()) as { id: string }[];
    const res = await handleUpdateProfile(await as(a, `http://x/api/profiles/${pb!.id}`, put(valid)), pb!.id, d());
    expect(res.status).toBe(404);
    expect((await pool.query("SELECT name FROM cut_profiles WHERE id = $1", [pb!.id])).rows[0].name).not.toBe("Meu perfil");
  });

  it("só um perfil padrão por usuário: marcar outro como padrão tira a marca do anterior", async () => {
    const u = await seedUser(pool);
    await handleListProfiles(await as(u, "http://x/api/profiles"), d());
    const created = await handleCreateProfile(await as(u, "http://x/api/profiles", { method: "POST", body: JSON.stringify({ ...valid, name: "Segundo" }) }), d());
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };
    const res = await handleUpdateProfile(await as(u, `http://x/api/profiles/${id}`, put({ ...valid, name: "Segundo", isDefault: true })), id, d());
    expect(res.status).toBe(200);
    const defaults = (await pool.query("SELECT id FROM cut_profiles WHERE user_id = $1 AND is_default", [u])).rows;
    expect(defaults.map((r) => r.id)).toEqual([id]);
  });

  it("alterar o perfil não mexe em monitores já em execução (eles guardam o id, e a leitura é no início)", async () => {
    const u = await seedUser(pool);
    const [p] = (await (await handleListProfiles(await as(u, "http://x/api/profiles"), d())).json()) as { id: string }[];
    const m = (
      await pool.query(
        `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status) VALUES ($1,'1','c','buffer',$2,'running') RETURNING id`,
        [u, p!.id],
      )
    ).rows[0].id;
    await handleUpdateProfile(await as(u, `http://x/api/profiles/${p!.id}`, put(valid)), p!.id, d());
    expect((await pool.query("SELECT profile_id, status FROM monitors WHERE id = $1", [m])).rows[0]).toEqual({ profile_id: p!.id, status: "running" });
  });

  it("sem sessão => 401; id inválido => 404", async () => {
    expect((await handleListProfiles(new Request("http://x/api/profiles"), d())).status).toBe(401);
    const u = await seedUser(pool);
    expect((await handleUpdateProfile(await as(u, "http://x/api/profiles/xxx", put(valid)), "xxx", d())).status).toBe(404);
  });
});