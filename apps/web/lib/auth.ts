import { randomBytes } from "node:crypto";
import type { Pool } from "pg";
import { saveConnection } from "@alx/db";
import { buildAuthUrl, createHelix, exchangeCode, type TokenSet } from "@alx/twitch";
import type { WebConfig } from "./config";
import { cookieHeader, readCookie, sealSession, SESSION_COOKIE, SESSION_TTL_SEC, STATE_COOKIE, STATE_TTL_SEC } from "./session";
import { sealData, unsealData } from "iron-session";

export type AuthDeps = { pool: Pool; cfg: WebConfig; fetchFn?: typeof fetch; now?: () => number };

const SCOPES = ["user:read:chat"];

function redirect(location: string, cookies: string[] = [], status = 302): Response {
  const h = new Headers({ location });
  for (const c of cookies) h.append("set-cookie", c);
  return new Response(null, { status, headers: h });
}

function text(status: number, body: string, cookies: string[] = []): Response {
  const h = new Headers({ "content-type": "text/plain; charset=utf-8" });
  for (const c of cookies) h.append("set-cookie", c);
  return new Response(body, { status, headers: h });
}

export async function handleLogin(_req: Request, d: AuthDeps): Promise<Response> {
  const state = randomBytes(16).toString("hex");
  const url = buildAuthUrl({
    clientId: d.cfg.clientId,
    redirectUri: d.cfg.redirectUri,
    scopes: SCOPES,
    state,
    oauthBase: d.cfg.oauthBase,
  });
  const sealed = await sealData({ state }, { password: d.cfg.sessionSecret, ttl: STATE_TTL_SEC });
  return redirect(url, [cookieHeader(STATE_COOKIE, sealed, { maxAgeSec: STATE_TTL_SEC, secure: d.cfg.secureCookies })]);
}

export async function handleCallback(req: Request, d: AuthDeps): Promise<Response> {
  const q = new URL(req.url).searchParams;
  if (q.get("error")) return redirect("/login?erro=negado");

  const given = q.get("state");
  const rawState = readCookie(req, STATE_COOKIE);
  let expected: string | undefined;
  if (rawState) {
    try {
      expected = (await unsealData<{ state?: string }>(rawState, { password: d.cfg.sessionSecret, ttl: STATE_TTL_SEC })).state;
    } catch {
      expected = undefined;
    }
  }
  const code = q.get("code");
  if (!given || !expected || given !== expected || !code) return text(400, "Pedido de login inválido ou expirado. Tente entrar de novo.");

  let tokens: TokenSet;
  let self: { id: string; login: string };
  try {
    tokens = await exchangeCode(
      { clientId: d.cfg.clientId, clientSecret: d.cfg.clientSecret, redirectUri: d.cfg.redirectUri, code, oauthBase: d.cfg.oauthBase },
      d.fetchFn,
      d.now,
    );
    self = await createHelix({ clientId: d.cfg.clientId, getToken: async () => tokens.accessToken, baseUrl: d.cfg.apiBase, fetchFn: d.fetchFn }).getSelf();
  } catch {
    return text(502, "Não foi possível falar com a Twitch agora. Tente de novo em instantes.");
  }

  const existing = (await d.pool.query("SELECT status FROM users WHERE twitch_user_id = $1", [self.id])).rows[0];
  if (existing?.status === "suspended") return text(403, "Sua conta está suspensa. Fale com o administrador.");

  const { userId } = await saveConnection(d.pool, { twitchUserId: self.id, login: self.login, tokens, encKey: d.cfg.encKey });
  if (d.cfg.adminTwitchIds.includes(self.id)) await d.pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [userId]);
  const role = (await d.pool.query("SELECT role FROM users WHERE id = $1", [userId])).rows[0].role as "user" | "admin";

  const session = await sealSession({ userId, role }, d.cfg.sessionSecret);
  return redirect("/app", [
    cookieHeader(SESSION_COOKIE, session, { maxAgeSec: SESSION_TTL_SEC, secure: d.cfg.secureCookies }),
    cookieHeader(STATE_COOKIE, "", { maxAgeSec: 0, secure: d.cfg.secureCookies }),
  ]);
}

export async function handleLogout(_req: Request, d: AuthDeps): Promise<Response> {
  return redirect("/login", [cookieHeader(SESSION_COOKIE, "", { maxAgeSec: 0, secure: d.cfg.secureCookies })]);
}
