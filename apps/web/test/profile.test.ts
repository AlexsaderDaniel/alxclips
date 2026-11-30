import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { MemoryS3 } from "@alx/storage";
import type { WebConfig } from "../lib/config";
import { handlePasswordLink } from "../lib/email-auth";
import { handleMe } from "../lib/me";
import { handleGetAvatar, handleLogoutAll, handleProfile, handleRemoveAvatar, handleSetAvatar } from "../lib/profile";
import { requireUser, sealSession, SESSION_COOKIE } from "../lib/session";

const SECRET = "s".repeat(40);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 4, 5, 6]);

let pool: Pool;
let s3: MemoryS3;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});
beforeEach(async () => {
  await pool.query("TRUNCATE users, auth_tokens, auth_attempts CASCADE");
  s3 = new MemoryS3();
});

async function as(userId: string, init: { method?: string; body?: BodyInit; type?: string } = {}) {
  const c = await sealSession({ userId, role: "user" }, SECRET);
  return new Request("http://x/api/account", { method: init.method ?? "POST", body: init.body, headers: { cookie: `${SESSION_COOKIE}=${c}`, "content-type": init.type ?? "application/json" } });
}
const d = (twitchPhoto: (id: string) => Promise<Buffer | null> = async () => null) => ({ pool, secret: SECRET, s3, twitchPhoto });
const upload = async (u: string, bytes: Buffer) => handleSetAvatar(await as(u, { body: new Uint8Array(bytes), type: "image/png" }), d());
const me = async (u: string) => (await (await handleMe(await as(u, { method: "GET" }), d())).json()) as { login: string; avatar: string | null; country: string | null };
const get = async (u: string) => handleGetAvatar(await as(u, { method: "GET" }), d());

describe("nome no perfil", () => {
  const rename = async (u: string, name: unknown) => handleProfile(await as(u, { method: "PATCH", body: JSON.stringify({ name }) }), d());

  it("troca o nome que aparece no site, aparando os espaços", async () => {
    const u = await seedUser(pool, { login: "alice" });
    expect((await rename(u, "  Alice Cortes ")).status).toBe(200);
    expect((await me(u)).login).toBe("Alice Cortes");
  });

  it("recusa curto, longo ou que não é texto, e quem não entrou", async () => {
    const u = await seedUser(pool, { login: "alice" });
    for (const name of [" a ", "x".repeat(41), 123, undefined]) expect((await rename(u, name)).status, String(name)).toBe(422);
    expect((await handleProfile(new Request("http://x/", { method: "PATCH" }), d())).status).toBe(401);
    expect((await me(u)).login).toBe("alice");
  });
});

describe("país no perfil", () => {
  const set = async (u: string, country: unknown) => handleProfile(await as(u, { method: "PATCH", body: JSON.stringify({ country }) }), d());

  it("guarda o país escolhido, sem mexer no nome, e deixa tirar", async () => {
    const u = await seedUser(pool, { login: "alice" });
    expect((await set(u, "PT")).status).toBe(200);
    expect(await me(u)).toMatchObject({ login: "alice", country: "PT" });
    expect((await set(u, "")).status).toBe(200);
    expect(await me(u)).toMatchObject({ country: null });
  });

  it("recusa o que não é um país da lista", async () => {
    const u = await seedUser(pool);
    for (const c of ["ZZ", "brasil", 7]) expect((await set(u, c)).status, String(c)).toBe(422);
    expect(await me(u)).toMatchObject({ country: null });
  });
});

describe("foto de perfil", () => {
  it("guarda a imagem, entrega só à própria pessoa e a troca apaga a anterior", async () => {
    const u = await seedUser(pool);
    const other = await seedUser(pool);
    expect((await me(u)).avatar).toBeNull();
    expect((await upload(u, PNG)).status).toBe(200);
    const first = (await me(u)).avatar!;
    expect(first).toMatch(/^\/api\/account\/avatar\?v=/);
    const res = await get(u);
    expect([res.status, res.headers.get("content-type"), res.headers.get("x-content-type-options")]).toEqual([200, "image/png", "nosniff"]);
    expect(Buffer.from(await res.arrayBuffer())).toEqual(PNG);
    expect((await get(other)).status).toBe(404);

    expect((await upload(u, JPG)).status).toBe(200);
    expect((await me(u)).avatar).not.toBe(first);
    expect(s3.keys()).toHaveLength(1);
    expect(s3.keys()[0]).toMatch(new RegExp(`^avatars/${u}/.+\\.jpg$`));
    expect((await get(u)).headers.get("content-type")).toBe("image/jpeg");

    expect((await handleRemoveAvatar(await as(u, { method: "DELETE" }), d())).status).toBe(200);
    expect([(await me(u)).avatar, s3.keys(), (await get(u)).status]).toEqual([null, [], 404]);
  });

  it("recusa o que não é JPG, PNG ou WEBP (mesmo dizendo que é) e o que passa de 1 MB", async () => {
    const u = await seedUser(pool);
    expect((await upload(u, Buffer.from("<svg onload=alert(1)>"))).status).toBe(422);
    expect((await upload(u, Buffer.concat([PNG, Buffer.alloc(1024 * 1024)]))).status).toBe(413);
    expect((await upload(u, Buffer.from("RIFF0000WEBPVP8 "))).status).toBe(200);
    expect(s3.keys()).toHaveLength(1);
  });

  it("usa a foto da Twitch conectada; sem Twitch ou sem foto, não muda nada", async () => {
    const u = await seedUser(pool, { login: "alice" });
    const email = (await pool.query("INSERT INTO users (email, display_name, plan_id) VALUES ('a@b.com','Ana','teste') RETURNING id")).rows[0].id as string;
    const asked: string[] = [];
    const fromTwitch = async (who: string, photo: Buffer | null) =>
      handleSetAvatar(await as(who, { body: JSON.stringify({ source: "twitch" }) }), d(async (id) => (asked.push(id), photo)));
    expect((await fromTwitch(email, PNG)).status).toBe(409);
    expect((await fromTwitch(u, null)).status).toBe(502);
    expect(s3.keys()).toEqual([]);
    expect((await fromTwitch(u, PNG)).status).toBe(200);
    expect(asked).toEqual(["tw_alice", "tw_alice"]);
    expect(Buffer.from(await (await get(u)).arrayBuffer())).toEqual(PNG);
  });
});

describe("configurações", () => {
  it("sair de todos os aparelhos derruba os cookies antigos, inclusive este", async () => {
    const u = await seedUser(pool);
    const old = await as(u);
    const res = await handleLogoutAll(await as(u), { pool, secret: SECRET, secureCookies: false });
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain(`${SESSION_COOKIE}=;`);
    await expect(requireUser(old, { pool, secret: SECRET })).rejects.toMatchObject({ status: 401 });
  });

  it("pede o link da senha para o e-mail da própria conta, no máximo 3 por hora", async () => {
    const sent: string[] = [];
    const cfg = {
      redirectUri: "https://alxclips.test/api/auth/callback", sessionSecret: SECRET,
      email: { siteKey: "s", secretKey: "x", from: "a@alxclips.test" },
    } as WebConfig;
    const link = async (u: string) => handlePasswordLink(await as(u, { body: JSON.stringify({ email: "outro@exemplo.test" }) }), { pool, cfg, send: async (to) => void sent.push(to) });
    const semEmail = await seedUser(pool);
    expect((await link(semEmail)).status).toBe(409);
    const u = (await pool.query("INSERT INTO users (email, display_name, plan_id) VALUES ('ana@exemplo.test','Ana','teste') RETURNING id")).rows[0].id as string;
    expect([(await link(u)).status, (await link(u)).status, (await link(u)).status, (await link(u)).status]).toEqual([200, 200, 200, 429]);
    expect(sent).toEqual(["ana@exemplo.test", "ana@exemplo.test", "ana@exemplo.test"]);
    expect((await pool.query("SELECT email FROM auth_tokens")).rows).toEqual([{ email: "ana@exemplo.test" }]);
  });
});
