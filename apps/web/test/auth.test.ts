import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { handleCallback, handleConnectChannel, handleLinkTwitch, handleLogin, handleLogout } from "../lib/auth";
import { getSession, requireAdmin, requireUser, sealSession, SESSION_COOKIE, STATE_COOKIE } from "../lib/session";
import type { WebConfig } from "../lib/config";

const cfg: WebConfig = {
  clientId: "cid",
  clientSecret: "csecret",
  redirectUri: "http://localhost:3000/api/auth/callback",
  sessionSecret: "s".repeat(40),
  encKey: "ab".repeat(32),
  adminTwitchIds: ["777"],
  secureCookies: false,
};

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});
beforeEach(async () => {
  await pool.query("DELETE FROM twitch_connections");
});

function fakeTwitch(self: { id: string; login: string }) {
  return (async (input: string | URL | Request) => {
    const url = String(input);
    if (url.endsWith("/token")) {
      return new Response(
        JSON.stringify({ access_token: "ACCESS-SECRET", refresh_token: "REFRESH-SECRET", expires_in: 3600, scope: ["user:read:chat"] }),
        { status: 200 },
      );
    }
    if (url.includes("/users")) return new Response(JSON.stringify({ data: [{ id: self.id, login: self.login }] }), { status: 200 });
    return new Response("{}", { status: 404 });
  }) as unknown as typeof fetch;
}

function cookieOf(res: Response, name: string): string | undefined {
  const all = res.headers.getSetCookie();
  const hit = all.find((c) => c.startsWith(`${name}=`));
  return hit?.split(";")[0]?.slice(name.length + 1);
}

/** Conta que já existe com essa Twitch. */
async function account(twitchId: string, login: string) {
  const id = await seedUser(pool, { login: `${login}_${twitchId}` });
  await pool.query("UPDATE users SET twitch_user_id = $2 WHERE id = $1", [id, twitchId]);
  return id;
}

async function startFlow() {
  const login = await handleLogin(new Request("http://localhost:3000/api/auth/login"), { pool, cfg });
  const state = new URL(login.headers.get("location") as string).searchParams.get("state") as string;
  return { login, state, stateCookie: cookieOf(login, STATE_COOKIE) as string };
}

function callbackReq(state: string, stateCookie?: string, extra = "") {
  return new Request(`http://localhost:3000/api/auth/callback?code=abc&state=${state}${extra}`, {
    headers: stateCookie ? { cookie: `${STATE_COOKIE}=${stateCookie}` } : {},
  });
}

describe("login", () => {
  it("redireciona para a Twitch pedindo só user:read:chat e guarda o state", async () => {
    const { login, state, stateCookie } = await startFlow();
    expect(login.status).toBe(302);
    const url = new URL(login.headers.get("location") as string);
    expect(url.origin + url.pathname).toBe("https://id.twitch.tv/oauth2/authorize");
    expect(url.searchParams.get("scope")).toBe("user:read:chat");
    expect(url.searchParams.get("client_id")).toBe("cid");
    expect(state.length).toBeGreaterThanOrEqual(16);
    expect(stateCookie).toBeTruthy();
  });
});

describe("callback", () => {
  it("state diferente => 400", async () => {
    const { stateCookie } = await startFlow();
    const res = await handleCallback(callbackReq("outro-state", stateCookie), { pool, cfg, fetchFn: fakeTwitch({ id: "1", login: "a" }) });
    expect(res.status).toBe(400);
    expect(cookieOf(res, SESSION_COOKIE)).toBeUndefined();
  });

  it("sem cookie de state => 400", async () => {
    const res = await handleCallback(callbackReq("x"), { pool, cfg, fetchFn: fakeTwitch({ id: "1", login: "a" }) });
    expect(res.status).toBe(400);
  });

  it("usuário negou na Twitch => volta ao login com aviso", async () => {
    const res = await handleCallback(new Request("http://localhost:3000/api/auth/callback?error=access_denied&state=x"), { pool, cfg });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/?erro=negado");
  });

  it("quem já tem conta entra: abre sessão e vai a /app", async () => {
    const id = await account("501", "pessoa");
    const { state, stateCookie } = await startFlow();
    const res = await handleCallback(callbackReq(state, stateCookie), { pool, cfg, fetchFn: fakeTwitch({ id: "501", login: "PessoaNova" }) });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/app");
    expect((await pool.query("SELECT twitch_login FROM users WHERE id = $1", [id])).rows[0].twitch_login).toBe("PessoaNova");
    const sess = await getSession(new Request("http://x/", { headers: { cookie: `${SESSION_COOKIE}=${cookieOf(res, SESSION_COOKIE)}` } }), cfg.sessionSecret);
    expect(sess).toEqual({ userId: id, role: "user" });
  });

  it("Twitch sem conta não cria uma: volta à inicial pedindo o cadastro por e-mail", async () => {
    const { state, stateCookie } = await startFlow();
    const res = await handleCallback(callbackReq(state, stateCookie), { pool, cfg, fetchFn: fakeTwitch({ id: "601", login: "novato" }) });
    expect(res.headers.get("location")).toBe("/?erro=sem-conta");
    expect(cookieOf(res, SESSION_COOKIE)).toBeUndefined();
    expect((await pool.query("SELECT 1 FROM users WHERE twitch_user_id = '601'")).rowCount).toBe(0);
  });

  it("id listado em ADMIN_TWITCH_IDS vira admin", async () => {
    const { state, stateCookie } = await startFlow();
    const res = await handleCallback(callbackReq(state, stateCookie), { pool, cfg, fetchFn: fakeTwitch({ id: "777", login: "dono" }) });
    const sess = await getSession(new Request("http://x/", { headers: { cookie: `${SESSION_COOKIE}=${cookieOf(res, SESSION_COOKIE)}` } }), cfg.sessionSecret);
    expect(sess?.role).toBe("admin");
  });

  it("usuário suspenso => 403, sem sessão e sem gravar tokens", async () => {
    const id = await seedUser(pool, { status: "suspended", login: "banido" });
    await pool.query("UPDATE users SET twitch_user_id = '900' WHERE id = $1", [id]);
    const { state, stateCookie } = await startFlow();
    const res = await handleCallback(callbackReq(state, stateCookie), { pool, cfg, fetchFn: fakeTwitch({ id: "900", login: "banido" }) });
    expect(res.status).toBe(403);
    expect(cookieOf(res, SESSION_COOKIE)).toBeUndefined();
    expect((await pool.query("SELECT 1 FROM twitch_connections WHERE user_id = $1", [id])).rowCount).toBe(0);
  });

  it("tokens em twitch_connections não ficam em texto claro", async () => {
    await account("502", "outra");
    const { state, stateCookie } = await startFlow();
    await handleCallback(callbackReq(state, stateCookie), { pool, cfg, fetchFn: fakeTwitch({ id: "502", login: "outra" }) });
    const row = (await pool.query("SELECT access_token_enc, refresh_token_enc FROM twitch_connections")).rows[0];
    expect(row.access_token_enc.toString("utf8")).not.toContain("ACCESS-SECRET");
    expect(row.refresh_token_enc.toString("utf8")).not.toContain("REFRESH-SECRET");
  });
});

describe("sessão", () => {
  it("cookie adulterado => null", async () => {
    const good = await sealSession({ userId: "u1", role: "user" }, cfg.sessionSecret);
    const mid = Math.floor(good.length / 2);
    const tampered = good.slice(0, mid) + (good[mid] === "A" ? "B" : "A") + good.slice(mid + 1);
    const req = new Request("http://x/", { headers: { cookie: `${SESSION_COOKIE}=${tampered}` } });
    expect(await getSession(req, cfg.sessionSecret)).toBeNull();
  });

  const withSession = async (userId: string, v?: number) =>
    new Request("http://x/", { headers: { cookie: `${SESSION_COOKIE}=${await sealSession({ userId, role: "user", v }, cfg.sessionSecret)}` } });
  const dep = () => ({ pool, secret: cfg.sessionSecret });

  it("requireUser sem sessão lança 401; requireAdmin de usuário comum lança 403", async () => {
    await expect(requireUser(new Request("http://x/"), dep())).rejects.toMatchObject({ status: 401 });
    const u = await seedUser(pool);
    await expect(requireAdmin(await withSession(u), dep())).rejects.toMatchObject({ status: 403 });
    expect((await requireUser(await withSession(u), dep())).userId).toBe(u);
  });

  it("cookie antigo (sem versão) vale; depois de trocar a senha só vale o novo", async () => {
    const u = await seedUser(pool);
    expect((await requireUser(await withSession(u), dep())).userId).toBe(u);
    await pool.query("UPDATE users SET session_version = 1 WHERE id = $1", [u]);
    await expect(requireUser(await withSession(u), dep())).rejects.toMatchObject({ status: 401 });
    expect((await requireUser(await withSession(u, 1), dep())).userId).toBe(u);
  });

  it("conta suspensa ou que não existe perde o acesso", async () => {
    const u = await seedUser(pool, { status: "suspended" });
    for (const id of [u, "u1", "00000000-0000-0000-0000-000000000000"]) {
      await expect(requireUser(await withSession(id), dep()), id).rejects.toMatchObject({ status: 401 });
    }
  });

  it("logout apaga o cookie e volta ao login", async () => {
    const res = await handleLogout(new Request("http://localhost:3000/api/auth/logout", { method: "POST" }), { pool, cfg });
    expect(res.headers.get("location")).toBe("/");
    expect(res.headers.getSetCookie().join(";")).toMatch(/alx_session=;.*Max-Age=0/);
  });
});


describe("conectar o próprio canal (modo A)", () => {
  async function loggedIn(id: string, login: string) {
    await account(id, login);
    const { state, stateCookie } = await startFlow();
    const res = await handleCallback(callbackReq(state, stateCookie), { pool, cfg, fetchFn: fakeTwitch({ id, login }) });
    return `${SESSION_COOKIE}=${cookieOf(res, SESSION_COOKIE)}`;
  }

  it("sem sessão => 401", async () => {
    const res = await handleConnectChannel(new Request("http://localhost:3000/api/auth/connect-channel"), { pool, cfg });
    expect(res.status).toBe(401);
  });

  it("redireciona à Twitch pedindo leitura de chat, clips:edit e channel:manage:clips", async () => {
    const cookie = await loggedIn("601", "dono1");
    const res = await handleConnectChannel(new Request("http://localhost:3000/api/auth/connect-channel", { headers: { cookie } }), { pool, cfg });
    expect(res.status).toBe(302);
    const scope = new URL(res.headers.get("location") as string).searchParams.get("scope");
    expect(scope?.split(" ").sort()).toEqual(["channel:manage:clips", "clips:edit", "user:read:chat"]);
  });

  it("callback de conexão marca o canal próprio e libera o download, mantendo a mesma conta", async () => {
    const cookie = await loggedIn("602", "dono2");
    const start = await handleConnectChannel(new Request("http://localhost:3000/api/auth/connect-channel", { headers: { cookie } }), { pool, cfg });
    const state = new URL(start.headers.get("location") as string).searchParams.get("state") as string;
    const stateCookie = cookieOf(start, STATE_COOKIE) as string;
    const fetchFn = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith("/token")) {
        return new Response(JSON.stringify({ access_token: "A2", refresh_token: "R2", expires_in: 3600, scope: ["user:read:chat", "clips:edit", "channel:manage:clips"] }), { status: 200 });
      }
      return new Response(JSON.stringify({ data: [{ id: "602", login: "dono2" }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const res = await handleCallback(
      new Request(`http://localhost:3000/api/auth/callback?code=abc&state=${state}`, { headers: { cookie: `${cookie}; ${STATE_COOKIE}=${stateCookie}` } }),
      { pool, cfg, fetchFn },
    );
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/app/perfil");
    const row = (await pool.query("SELECT c.own_channel_id, c.can_download_clips FROM twitch_connections c JOIN users u ON u.id = c.user_id WHERE u.twitch_user_id = '602'")).rows[0];
    expect(row).toEqual({ own_channel_id: "602", can_download_clips: true });
  });

  it("se a Twitch devolver outra conta, recusa (403) e não grava nada", async () => {
    const cookie = await loggedIn("603", "dono3");
    const start = await handleConnectChannel(new Request("http://localhost:3000/api/auth/connect-channel", { headers: { cookie } }), { pool, cfg });
    const state = new URL(start.headers.get("location") as string).searchParams.get("state") as string;
    const stateCookie = cookieOf(start, STATE_COOKIE) as string;
    const res = await handleCallback(
      new Request(`http://localhost:3000/api/auth/callback?code=abc&state=${state}`, { headers: { cookie: `${cookie}; ${STATE_COOKIE}=${stateCookie}` } }),
      { pool, cfg, fetchFn: fakeTwitch({ id: "999", login: "intruso" }) },
    );
    expect(res.status).toBe(403);
    expect((await pool.query("SELECT 1 FROM users WHERE twitch_user_id = '999'")).rowCount).toBe(0);
  });
});

describe("conectar a Twitch numa conta de e-mail", () => {
  const NOW = Date.parse("2026-11-29T12:00:00Z");
  const daysAgo = (n: number) => new Date(NOW - n * 86_400_000).toISOString();
  let seq = 0;

  async function emailAccount(plan = "teste") {
    const r = await pool.query(
      "INSERT INTO users (email, display_name, plan_id, plan_ends_at) VALUES ($1,'Ana',$2,$3) RETURNING id",
      [`ana${++seq}@exemplo.com`, plan, plan === "teste" ? new Date(NOW) : null],
    );
    const id = r.rows[0].id as string;
    return { id, cookie: `${SESSION_COOKIE}=${await sealSession({ userId: id, role: "user" }, cfg.sessionSecret)}` };
  }
  const start = (cookie: string) => handleLinkTwitch(new Request("http://localhost:3000/api/auth/conectar-twitch", { headers: { cookie } }), { pool, cfg });
  const twitch = (self: { id: string; login: string; created_at?: string }) =>
    (async (input: string | URL | Request) =>
      new Response(
        JSON.stringify(String(input).endsWith("/token") ? { access_token: "A", refresh_token: "R", expires_in: 3600, scope: ["user:read:chat"] } : { data: [self] }),
        { status: 200 },
      )) as unknown as typeof fetch;
  async function connect(cookie: string, self: { id: string; login: string; created_at?: string }, callbackCookie = cookie, at = NOW) {
    const s = await start(cookie);
    const state = new URL(s.headers.get("location") as string).searchParams.get("state") as string;
    return handleCallback(
      new Request(`http://localhost:3000/api/auth/callback?code=abc&state=${state}`, { headers: { cookie: `${callbackCookie}; ${STATE_COOKIE}=${cookieOf(s, STATE_COOKIE)}` } }),
      { pool, cfg, fetchFn: twitch(self), now: () => at },
    );
  }
  const row = async (id: string) =>
    (await pool.query("SELECT u.twitch_user_id, u.twitch_login, u.role, u.plan_id, u.plan_started_at, u.plan_ends_at, (SELECT count(*)::int FROM twitch_connections c WHERE c.user_id = u.id) AS conns, (SELECT COALESCE(SUM(delta),0)::int FROM credit_ledger l WHERE l.user_id = u.id) AS credits FROM users u WHERE u.id = $1", [id])).rows[0];

  it("sem sessão vai para a entrada", async () => {
    const res = await start("");
    expect(res.headers.get("location")).toBe("/entrar");
  });

  it("pede só a leitura do chat, deixando escolher a conta na Twitch", async () => {
    const { cookie } = await emailAccount();
    const url = new URL((await start(cookie)).headers.get("location") as string);
    expect(url.searchParams.get("scope")).toBe("user:read:chat");
    expect(url.searchParams.get("force_verify")).toBe("true");
  });

  it("com 60 dias conecta e o teste de 7 dias começa ali, com os créditos", async () => {
    const a = await emailAccount();
    const res = await connect(a.cookie, { id: "t1", login: "canal", created_at: daysAgo(60) });
    expect(res.headers.get("location")).toBe("/app?twitch=ok");
    expect(await row(a.id)).toEqual({ twitch_user_id: "t1", twitch_login: "canal", role: "user", plan_id: "teste", plan_started_at: new Date(NOW), plan_ends_at: new Date(NOW + 7 * 86_400_000), conns: 1, credits: 50 });
    const { state, stateCookie } = await startFlow();
    const login = await handleCallback(callbackReq(state, stateCookie), { pool, cfg, fetchFn: twitch({ id: "t1", login: "canal" }) });
    const sess = await getSession(new Request("http://x/", { headers: { cookie: `${SESSION_COOKIE}=${cookieOf(login, SESSION_COOKIE)}` } }), cfg.sessionSecret);
    expect(sess?.userId).toBe(a.id);
  });

  it("com menos de 60 dias, ou sem data, não salva nada", async () => {
    const a = await emailAccount();
    for (const self of [{ id: "t2", login: "novo", created_at: daysAgo(59) }, { id: "t2", login: "novo" }]) {
      expect((await connect(a.cookie, self)).headers.get("location")).toBe("/app?twitch=nova");
    }
    expect(await row(a.id)).toMatchObject({ twitch_user_id: null, plan_started_at: null, conns: 0, credits: 0 });
  });

  it("conectar de novo a mesma Twitch não recomeça o teste", async () => {
    const a = await emailAccount();
    await connect(a.cookie, { id: "t3", login: "c", created_at: daysAgo(90) });
    await connect(a.cookie, { id: "t3", login: "c", created_at: daysAgo(90) }, a.cookie, NOW + 3 * 86_400_000);
    expect((await row(a.id)).plan_started_at).toEqual(new Date(NOW));
  });

  it("Twitch de outra conta é recusada (um teste por Twitch) e a conta com Twitch não troca", async () => {
    const a = await emailAccount();
    await connect(a.cookie, { id: "t4", login: "c", created_at: daysAgo(90) });
    const b = await emailAccount();
    expect((await connect(b.cookie, { id: "t4", login: "c", created_at: daysAgo(90) })).headers.get("location")).toBe("/app?twitch=ocupada");
    expect(await row(b.id)).toMatchObject({ twitch_user_id: null, plan_started_at: null, conns: 0, credits: 0 });
    expect((await connect(a.cookie, { id: "t5", login: "d", created_at: daysAgo(90) })).headers.get("location")).toBe("/app?twitch=outra");
    expect((await row(a.id)).twitch_user_id).toBe("t4");
  });

  it("plano dado pelo admin não é mexido; conectar não dá papel de administrador", async () => {
    const a = await emailAccount("pro");
    await pool.query("UPDATE users SET twitch_user_id = 'antiga' WHERE twitch_user_id = '777'"); // o dono (ID de admin) ainda sem conta
    await connect(a.cookie, { id: "777", login: "dono", created_at: daysAgo(900) });
    expect(await row(a.id)).toMatchObject({ twitch_user_id: "777", plan_id: "pro", plan_ends_at: null, role: "user" });
  });

  it("o retorno só vale para quem começou o pedido", async () => {
    const a = await emailAccount();
    const b = await emailAccount();
    const res = await connect(a.cookie, { id: "t6", login: "c", created_at: daysAgo(90) }, b.cookie);
    expect(res.status).toBe(403);
    expect((await row(a.id)).conns + (await row(b.id)).conns).toBe(0);
  });
});
