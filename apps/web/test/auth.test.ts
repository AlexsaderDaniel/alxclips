import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { handleCallback, handleConnectChannel, handleLogin, handleLogout } from "../lib/auth";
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

  it("primeiro login cria usuário no teste grátis, abre sessão e vai a /app", async () => {
    const { state, stateCookie } = await startFlow();
    const res = await handleCallback(callbackReq(state, stateCookie), { pool, cfg, fetchFn: fakeTwitch({ id: "501", login: "NovaPessoa" }) });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/app");
    const u = (await pool.query("SELECT id, plan_id, role, twitch_login FROM users WHERE twitch_user_id = '501'")).rows[0];
    expect(u.plan_id).toBe("teste");
    expect((await pool.query("SELECT SUM(delta)::int n FROM credit_ledger WHERE user_id = $1", [u.id])).rows[0].n).toBe(50);
    expect(u.role).toBe("user");
    const sess = await getSession(new Request("http://x/", { headers: { cookie: `${SESSION_COOKIE}=${cookieOf(res, SESSION_COOKIE)}` } }), cfg.sessionSecret);
    expect(sess).toEqual({ userId: u.id, role: "user" });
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

  async function entrar(self: { id: string; login: string }, invited: string[]) {
    const { state, stateCookie } = await startFlow();
    return handleCallback(callbackReq(state, stateCookie), { pool, cfg: { ...cfg, invited }, fetchFn: fakeTwitch(self) });
  }

  it("cadastro fechado: pessoa nova sem convite volta à inicial, sem conta e sem sessão", async () => {
    const res = await entrar({ id: "601", login: "intruso" }, []);
    expect(res.headers.get("location")).toBe("/?erro=fechado");
    expect(cookieOf(res, SESSION_COOKIE)).toBeUndefined();
    expect((await pool.query("SELECT 1 FROM users WHERE twitch_user_id = '601'")).rowCount).toBe(0);
  });

  it("cadastro fechado: entram convidado, administrador, conta que já existe e todos com *", async () => {
    const id = await seedUser(pool, { login: "antigo" });
    await pool.query("UPDATE users SET twitch_user_id = '602' WHERE id = $1", [id]);
    for (const [self, invited] of [
      [{ id: "603", login: "Amiga" }, ["amiga"]],
      [{ id: "777", login: "dono" }, []],
      [{ id: "602", login: "antigo" }, []],
      [{ id: "604", login: "qualquer" }, ["*"]],
    ] as const) {
      expect((await entrar(self, [...invited])).headers.get("location")).toBe("/app");
    }
  });

  it("tokens em twitch_connections não ficam em texto claro", async () => {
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

  it("requireUser sem sessão lança 401; requireAdmin de usuário comum lança 403", async () => {
    const none = new Request("http://x/");
    await expect(requireUser(none, cfg.sessionSecret)).rejects.toMatchObject({ status: 401 });
    const user = await sealSession({ userId: "u1", role: "user" }, cfg.sessionSecret);
    const req = new Request("http://x/", { headers: { cookie: `${SESSION_COOKIE}=${user}` } });
    await expect(requireAdmin(req, cfg.sessionSecret)).rejects.toMatchObject({ status: 403 });
    expect((await requireUser(req, cfg.sessionSecret)).userId).toBe("u1");
  });

  it("logout apaga o cookie e volta ao login", async () => {
    const res = await handleLogout(new Request("http://localhost:3000/api/auth/logout", { method: "POST" }), { pool, cfg });
    expect(res.headers.get("location")).toBe("/");
    expect(res.headers.getSetCookie().join(";")).toMatch(/alx_session=;.*Max-Age=0/);
  });
});


describe("conectar o próprio canal (modo A)", () => {
  async function loggedIn(id: string, login: string) {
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