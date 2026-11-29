import { randomBytes } from "node:crypto";
import type { Pool } from "pg";
import { syncPlanCredits } from "@alx/credits";
import { saveConnection } from "@alx/db";
import { buildAuthUrl, createHelix, exchangeCode, type TokenSet } from "@alx/twitch";
import type { WebConfig } from "./config";
import { cookieHeader, getSession, readCookie, sealSession, SESSION_COOKIE, SESSION_TTL_SEC, STATE_COOKIE, STATE_TTL_SEC } from "./session";
import { sealData, unsealData } from "iron-session";

export type AuthDeps = { pool: Pool; cfg: WebConfig; fetchFn?: typeof fetch; now?: () => number };

const SCOPES = ["user:read:chat"];
// Modo A (clipe oficial do próprio canal): o dono autoriza criar e baixar clipes.
const CONNECT_SCOPES = ["user:read:chat", "clips:edit", "channel:manage:clips"];

type StatePayload = { state?: string; purpose?: "login" | "connect"; userId?: string };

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
  const sealed = await sealData({ state, purpose: "login" } satisfies StatePayload, { password: d.cfg.sessionSecret, ttl: STATE_TTL_SEC });
  return redirect(url, [cookieHeader(STATE_COOKIE, sealed, { maxAgeSec: STATE_TTL_SEC, secure: d.cfg.secureCookies })]);
}

/** Começa a autorização extra (clipes) para o dono do canal; só com sessão aberta. */
export async function handleConnectChannel(req: Request, d: AuthDeps): Promise<Response> {
  const s = await getSession(req, d.cfg.sessionSecret);
  if (!s) return text(401, "Entre com a Twitch para continuar.");
  const state = randomBytes(16).toString("hex");
  const url = buildAuthUrl({
    clientId: d.cfg.clientId,
    redirectUri: d.cfg.redirectUri,
    scopes: CONNECT_SCOPES,
    state,
    oauthBase: d.cfg.oauthBase,
    forceVerify: true,
  });
  const sealed = await sealData({ state, purpose: "connect", userId: s.userId } satisfies StatePayload, { password: d.cfg.sessionSecret, ttl: STATE_TTL_SEC });
  return redirect(url, [cookieHeader(STATE_COOKIE, sealed, { maxAgeSec: STATE_TTL_SEC, secure: d.cfg.secureCookies })]);
}

export async function handleCallback(req: Request, d: AuthDeps): Promise<Response> {
  const q = new URL(req.url).searchParams;
  if (q.get("error")) return redirect("/?erro=negado");

  const given = q.get("state");
  const rawState = readCookie(req, STATE_COOKIE);
  let payload: StatePayload = {};
  if (rawState) {
    try {
      payload = await unsealData<StatePayload>(rawState, { password: d.cfg.sessionSecret, ttl: STATE_TTL_SEC });
    } catch {
      payload = {};
    }
  }
  const expected = payload.state;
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

  if (payload.purpose === "connect") {
    const me = (await d.pool.query("SELECT twitch_user_id FROM users WHERE id = $1", [payload.userId ?? null])).rows[0];
    if (!me || me.twitch_user_id !== self.id) return text(403, "Essa conta da Twitch não é a mesma da sua sessão.");
    await saveConnection(d.pool, { twitchUserId: self.id, login: self.login, tokens, encKey: d.cfg.encKey });
    await d.pool.query("UPDATE twitch_connections SET own_channel_id = $2, can_download_clips = $3 WHERE user_id = $1", [
      payload.userId,
      self.id,
      tokens.scopes.includes("channel:manage:clips"),
    ]);
    return redirect("/app/perfil", [cookieHeader(STATE_COOKIE, "", { maxAgeSec: 0, secure: d.cfg.secureCookies })]);
  }

  const existing = (await d.pool.query("SELECT status FROM users WHERE twitch_user_id = $1", [self.id])).rows[0];
  if (existing?.status === "suspended") return text(403, "Sua conta está suspensa. Fale com o administrador.");
  const { invited } = d.cfg;
  const allowed = !invited || invited.includes("*") || invited.includes(self.login.toLowerCase()) || d.cfg.adminTwitchIds.includes(self.id);
  if (!existing && !allowed) {
    return redirect("/?erro=fechado", [cookieHeader(STATE_COOKIE, "", { maxAgeSec: 0, secure: d.cfg.secureCookies })]);
  }

  const { userId } = await saveConnection(d.pool, { twitchUserId: self.id, login: self.login, tokens, encKey: d.cfg.encKey });
  await syncPlanCredits(d.pool, userId); // conta nova já entra com os créditos do teste
  if (d.cfg.adminTwitchIds.includes(self.id)) await d.pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [userId]);
  const role = (await d.pool.query("SELECT role FROM users WHERE id = $1", [userId])).rows[0].role as "user" | "admin";

  const session = await sealSession({ userId, role }, d.cfg.sessionSecret);
  return redirect("/app", [
    cookieHeader(SESSION_COOKIE, session, { maxAgeSec: SESSION_TTL_SEC, secure: d.cfg.secureCookies }),
    cookieHeader(STATE_COOKIE, "", { maxAgeSec: 0, secure: d.cfg.secureCookies }),
  ]);
}

export async function handleLogout(_req: Request, d: AuthDeps): Promise<Response> {
  return redirect("/", [cookieHeader(SESSION_COOKIE, "", { maxAgeSec: 0, secure: d.cfg.secureCookies })]);
}
