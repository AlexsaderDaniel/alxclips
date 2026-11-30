import { createHash } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Pool } from "pg";
import { planState } from "@alx/credits";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { configFromEnv, type WebConfig } from "../lib/config";
import { handleLink, handlePasswordLogin, handleSetPassword, tokenInfo, type EmailAuthDeps } from "../lib/email-auth";
import { hashPassword, verifyPassword } from "../lib/password";
import { getSession, SESSION_COOKIE } from "../lib/session";

const cfg: WebConfig = {
  clientId: "cid", clientSecret: "cs", redirectUri: "https://alxclips.test/api/auth/callback",
  sessionSecret: "s".repeat(40), encKey: "ab".repeat(32), adminTwitchIds: [], secureCookies: false,
  email: { siteKey: "site", secretKey: "secreto", resendKey: "re_x", from: "ALXclips <nao-responda@alxclips.test>" },
};

let pool: Pool;
let now = Date.parse("2026-11-29T12:00:00Z");
let sent: { to: string; text: string }[] = [];
let robot = false;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});
beforeEach(async () => {
  await pool.query("TRUNCATE users, auth_tokens, auth_attempts CASCADE");
  sent = [];
  robot = false;
  now = Date.parse("2026-11-29T12:00:00Z");
});

const turnstile = (async () => new Response(JSON.stringify({ success: !robot }), { status: 200 })) as unknown as typeof fetch;
const d = (over: Partial<EmailAuthDeps> = {}): EmailAuthDeps => ({ pool, cfg, fetchFn: turnstile, now: () => now, send: async (to, _s, text) => void sent.push({ to, text }), ...over });
const post = (body: unknown, ip = "1.1.1.1") =>
  new Request("http://localhost:3000/api/auth/x", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip, host: "malicioso.example" }, body: JSON.stringify(body) });
const askLink = (email: string, ip?: string) => handleLink(post({ email, captcha: "t" }, ip), d());
const tokenOf = (text: string) => /senha\?token=([\w-]+)/.exec(text)![1]!;
async function signUp(email = "ana@exemplo.com", password = "senha-bem-boa", name = "Ana") {
  await askLink(email);
  return handleSetPassword(post({ token: tokenOf(sent.at(-1)!.text), password, name, accept: true }), d());
}
const login = (email: string, password: string, ip?: string) => handlePasswordLogin(post({ email, password, captcha: "t" }, ip), d());
const sessionOf = (res: Response) => {
  const c = res.headers.getSetCookie().find((x) => x.startsWith(`${SESSION_COOKIE}=`));
  return c ? getSession(new Request("http://x/", { headers: { cookie: c.split(";")[0]! } }), cfg.sessionSecret) : Promise.resolve(null);
};
const body = async (r: Response) => (await r.json()) as { error?: string; message?: string };

describe("país no cadastro", () => {
  const create = async (email: string, extra: object) => {
    await askLink(email);
    return handleSetPassword(post({ token: tokenOf(sent.at(-1)!.text), password: "senha-bem-boa", name: "Ana", accept: true, ...extra }), d());
  };
  const countryOf = async (email: string) => (await pool.query("SELECT country FROM users WHERE email = $1", [email])).rows[0]?.country;

  it("é opcional, é guardado quando vem e o que não é um país é recusado", async () => {
    expect((await create("a@exemplo.com", {})).status).toBe(200);
    expect((await create("b@exemplo.com", { country: "PT" })).status).toBe(200);
    expect((await create("c@exemplo.com", { country: "ZZ" })).status).toBe(422);
    expect([await countryOf("a@exemplo.com"), await countryOf("b@exemplo.com"), await countryOf("c@exemplo.com")]).toEqual([null, "PT", undefined]);
  });
});

describe("senha", () => {
  it("confere a certa, recusa a errada e não guarda a senha", async () => {
    const h = await hashPassword("senha-bem-boa");
    expect(h).toMatch(/^scrypt\$32768\$8\$3\$/);
    expect(h).not.toContain("senha-bem-boa");
    expect(await verifyPassword("senha-bem-boa", h)).toBe(true);
    expect(await verifyPassword("senha-bem-ruim", h)).toBe(false);
    expect(await hashPassword("senha-bem-boa")).not.toBe(h);
  });
});

describe("pedir o link", () => {
  it("manda o link para o endereço do site (nunca o Host do pedido) e guarda só o hash", async () => {
    const res = await askLink("  Ana@Exemplo.com ");
    expect(res.status).toBe(200);
    expect(sent[0]!.to).toBe("ana@exemplo.com");
    expect(sent[0]!.text).toContain("https://alxclips.test/senha?token=");
    const row = (await pool.query("SELECT token_hash, email FROM auth_tokens")).rows[0];
    expect(row).toEqual({ token_hash: createHash("sha256").update(tokenOf(sent[0]!.text)).digest("hex"), email: "ana@exemplo.com" });
  });

  it("responde igual para e-mail com e sem conta", async () => {
    await signUp();
    const a = await askLink("ana@exemplo.com", "2.2.2.2");
    const b = await askLink("ninguem@exemplo.com", "3.3.3.3");
    expect([a.status, await body(a)]).toEqual([b.status, await body(b)]);
    expect(sent.map((m) => m.to)).toContain("ninguem@exemplo.com");
  });

  it("recusa e-mail inválido e captcha reprovado, sem enviar nada", async () => {
    expect((await askLink("sem-arroba")).status).toBe(422);
    robot = true;
    expect((await askLink("ana@exemplo.com")).status).toBe(400);
    expect(sent).toEqual([]);
  });

  it("Cloudflare fora do ar recusa", async () => {
    const down = (async () => { throw new Error("rede"); }) as unknown as typeof fetch;
    expect((await handleLink(post({ email: "ana@exemplo.com", captcha: "t" }), d({ fetchFn: down }))).status).toBe(400);
  });

  it("limita a 3 por e-mail e 5 por IP por hora", async () => {
    for (let i = 0; i < 3; i++) expect((await askLink("ana@exemplo.com", `9.0.0.${i}`)).status).toBe(200);
    expect((await askLink("ana@exemplo.com", "9.0.0.9")).status).toBe(429);
    for (let i = 0; i < 5; i++) expect((await askLink(`p${i}@exemplo.com`, "7.7.7.7")).status).toBe(200);
    expect((await askLink("p9@exemplo.com", "7.7.7.7")).status).toBe(429);
    now += 61 * 60_000;
    expect((await askLink("ana@exemplo.com", "7.7.7.7")).status).toBe(200);
  });

  it("falha no envio avisa a pessoa", async () => {
    const res = await handleLink(post({ email: "ana@exemplo.com", captcha: "t" }), d({ send: async () => { throw new Error("resend"); } }));
    expect(res.status).toBe(502);
  });

  it("sem as chaves (produção não configurada) as três rotas recusam", async () => {
    const off = d({ cfg: { ...cfg, email: null } });
    for (const h of [handleLink, handleSetPassword, handlePasswordLogin]) expect((await h(post({}), off)).status).toBe(503);
  });
});

describe("criar a conta pelo link", () => {
  it("cria a conta com nome, aceite dos termos, teste ainda não começado, e já entra", async () => {
    const res = await signUp("ana@exemplo.com", "senha-bem-boa", "  Ana Clips ");
    expect(res.status).toBe(200);
    const u = (await pool.query("SELECT * FROM users")).rows[0];
    expect(u).toMatchObject({ email: "ana@exemplo.com", display_name: "Ana Clips", plan_id: "teste", plan_started_at: null, role: "user", twitch_user_id: null, terms_version: "2026-11-29" });
    expect(u.terms_accepted_at.getTime()).toBe(now);
    expect(await sessionOf(res)).toEqual({ userId: u.id, role: "user" });
    expect(await planState(pool, u.id, new Date(now))).toMatchObject({ ended: true, notStarted: true });
  });

  it("exige senha de 8 a 200, nome de 2 a 40 e o aceite", async () => {
    await askLink("ana@exemplo.com");
    const token = tokenOf(sent[0]!.text);
    for (const bad of [
      { password: "curta", name: "Ana", accept: true },
      { password: "x".repeat(201), name: "Ana", accept: true },
      { password: "senha-bem-boa", name: " A ", accept: true },
      { password: "senha-bem-boa", name: "x".repeat(41), accept: true },
      { password: "senha-bem-boa", name: "Ana" },
      { password: "senha-bem-boa", name: "Ana", accept: "sim" },
    ]) expect((await handleSetPassword(post({ token, ...bad }), d())).status).toBe(422);
    expect((await pool.query("SELECT 1 FROM users")).rowCount).toBe(0);
    expect(await tokenInfo(pool, token, new Date(now))).toEqual({ email: "ana@exemplo.com", isNew: true });
  });

  it("o link vale uma vez, mesmo com dois envios juntos", async () => {
    await askLink("ana@exemplo.com");
    const send = () => handleSetPassword(post({ token: tokenOf(sent[0]!.text), password: "senha-bem-boa", name: "Ana", accept: true }), d());
    const both = await Promise.all([send(), send()]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 410]);
    expect((await pool.query("SELECT 1 FROM users")).rowCount).toBe(1);
    expect((await send()).status).toBe(410);
  });

  it("link vencido, inventado ou substituído por um novo não vale", async () => {
    await askLink("ana@exemplo.com");
    const old = tokenOf(sent[0]!.text);
    await askLink("ana@exemplo.com");
    expect(await tokenInfo(pool, old, new Date(now))).toBeNull();
    expect(await tokenInfo(pool, "inventado", new Date(now))).toBeNull();
    now += 61 * 60_000;
    const res = await handleSetPassword(post({ token: tokenOf(sent[1]!.text), password: "senha-bem-boa", name: "Ana", accept: true }), d());
    expect(res.status).toBe(410);
  });

  it("quem já tem conta só troca a senha, e as sessões antigas deixam de valer", async () => {
    await signUp();
    now += 61 * 60_000;
    await askLink("ana@exemplo.com");
    const token = tokenOf(sent.at(-1)!.text);
    expect(await tokenInfo(pool, token, new Date(now))).toEqual({ email: "ana@exemplo.com", isNew: false });
    const res = await handleSetPassword(post({ token, password: "outra-senha-boa" }), d());
    expect(res.status).toBe(200);
    expect(await sessionOf(res)).toMatchObject({ v: 1 });
    expect((await pool.query("SELECT display_name, session_version FROM users")).rows).toEqual([{ display_name: "Ana", session_version: 1 }]);
    expect((await login("ana@exemplo.com", "senha-bem-boa")).status).toBe(401);
    expect((await login("ana@exemplo.com", "outra-senha-boa")).status).toBe(200);
  });

  it("conta suspensa não troca a senha nem ganha sessão", async () => {
    await signUp();
    await pool.query("UPDATE users SET status = 'suspended'");
    now += 61 * 60_000;
    await askLink("ana@exemplo.com");
    const res = await handleSetPassword(post({ token: tokenOf(sent.at(-1)!.text), password: "outra-senha-boa" }), d());
    expect(res.status).toBe(403);
    expect(await sessionOf(res)).toBeNull();
  });
});

describe("entrar com e-mail e senha", () => {
  it("entra com a senha certa, sem ligar para maiúsculas no e-mail", async () => {
    await signUp();
    const res = await login(" ANA@exemplo.com", "senha-bem-boa");
    expect(res.status).toBe(200);
    expect(await sessionOf(res)).toMatchObject({ role: "user" });
  });

  it("senha errada, conta inexistente e conta só da Twitch respondem igual", async () => {
    await signUp();
    const tw = await seedUser(pool);
    await pool.query("UPDATE users SET email = 'tw@exemplo.com' WHERE id = $1", [tw]);
    const out = [];
    for (const [e, p] of [["ana@exemplo.com", "errada-1234"], ["ninguem@exemplo.com", "errada-1234"], ["tw@exemplo.com", "errada-1234"]] as const) {
      const r = await login(e, p);
      out.push([r.status, (await body(r)).error]);
    }
    expect(new Set(out.map(String))).toEqual(new Set(["401,E-mail ou senha incorretos."]));
  });

  it("captcha reprovado não confere a senha", async () => {
    await signUp();
    robot = true;
    expect((await login("ana@exemplo.com", "senha-bem-boa")).status).toBe(400);
  });

  it("conta suspensa não entra", async () => {
    await signUp();
    await pool.query("UPDATE users SET status = 'suspended'");
    const res = await login("ana@exemplo.com", "senha-bem-boa");
    expect(res.status).toBe(403);
    expect(await sessionOf(res)).toBeNull();
  });

  it("5 erros do mesmo IP travam por 15 minutos; acertos não contam", async () => {
    await signUp();
    for (let i = 0; i < 8; i++) expect((await login("ana@exemplo.com", "senha-bem-boa")).status).toBe(200);
    for (let i = 0; i < 5; i++) expect((await login("ana@exemplo.com", "errada-1234")).status).toBe(401);
    expect((await login("ana@exemplo.com", "senha-bem-boa")).status).toBe(429);
    expect((await login("ana@exemplo.com", "senha-bem-boa", "4.4.4.4")).status).toBe(200);
    now += 16 * 60_000;
    expect((await login("ana@exemplo.com", "senha-bem-boa")).status).toBe(200);
  });

  it("20 erros por IP e 20 por e-mail também travam", async () => {
    for (let i = 0; i < 20; i++) await login(`p${i}@exemplo.com`, "errada-1234", "5.5.5.5");
    expect((await login("outra@exemplo.com", "errada-1234", "5.5.5.5")).status).toBe(429);
    for (let i = 0; i < 20; i++) await login("alvo@exemplo.com", "errada-1234", `6.0.0.${i}`);
    expect((await login("alvo@exemplo.com", "errada-1234", "6.1.1.1")).status).toBe(429);
  });

  it("tentativas em paralelo não passam do limite", async () => {
    const all = await Promise.all(Array.from({ length: 12 }, () => login("ana@exemplo.com", "errada-1234")));
    expect(all.filter((r) => r.status === 401).length).toBeLessThanOrEqual(5);
  });
});

describe("chaves do cadastro por e-mail", () => {
  const keys = ["RESEND_API_KEY", "MAIL_FROM", "TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"];
  const env = (vars: Record<string, string>) => {
    vi.unstubAllEnvs();
    for (const k of ["SESSION_SECRET", "TWITCH_CLIENT_ID", "TWITCH_CLIENT_SECRET", "TOKEN_ENC_KEY"]) vi.stubEnv(k, "x".repeat(40));
    for (const k of keys) vi.stubEnv(k, "");
    for (const [k, v] of Object.entries(vars)) vi.stubEnv(k, v);
    return configFromEnv().email;
  };
  afterAll(() => vi.unstubAllEnvs());

  it("produção só liga com as quatro; fora dela usa as chaves de teste e o link vai para o terminal", () => {
    expect(env({ NODE_ENV: "production" })).toBeNull();
    expect(env({ NODE_ENV: "production", RESEND_API_KEY: "a", MAIL_FROM: "b", TURNSTILE_SITE_KEY: "c" })).toBeNull();
    expect(env({ NODE_ENV: "production", RESEND_API_KEY: "a", MAIL_FROM: "b", TURNSTILE_SITE_KEY: "c", TURNSTILE_SECRET_KEY: "d" })).toEqual({ resendKey: "a", from: "b", siteKey: "c", secretKey: "d" });
    expect(env({ NODE_ENV: "development" })).toMatchObject({ siteKey: "1x00000000000000000000AA", resendKey: undefined });
  });
});
