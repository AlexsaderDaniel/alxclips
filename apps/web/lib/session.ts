import { sealData, unsealData } from "iron-session";
import type { Pool } from "pg";
import { isUuid } from "./http";

export const SESSION_COOKIE = "alx_session";
export const STATE_COOKIE = "alx_oauth_state";
export const SESSION_TTL_SEC = 14 * 24 * 3600;
export const STATE_TTL_SEC = 600;

/** `v` acompanha users.session_version: trocar a senha muda o número e derruba os cookies antigos. */
export type Session = { userId: string; role: "user" | "admin"; v?: number };

export function sealSession(s: Session, secret: string, ttlSec = SESSION_TTL_SEC): Promise<string> {
  return sealData(s, { password: secret, ttl: ttlSec });
}

export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return undefined;
}

export function cookieHeader(name: string, value: string, o: { maxAgeSec: number; secure: boolean }): string {
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${o.maxAgeSec}${o.secure ? "; Secure" : ""}`;
}

function secretFromEnv(): string {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET não definida");
  return s;
}

export async function getSession(req: Request, secret: string = secretFromEnv()): Promise<Session | null> {
  const raw = readCookie(req, SESSION_COOKIE);
  if (!raw) return null;
  try {
    const s = await unsealData<Partial<Session>>(raw, { password: secret, ttl: SESSION_TTL_SEC });
    if (typeof s.userId === "string" && (s.role === "user" || s.role === "admin")) return { userId: s.userId, role: s.role, ...(s.v ? { v: s.v } : {}) };
  } catch {
    // cookie adulterado ou expirado
  }
  return null;
}

/** A sessão do cookie só vale se a conta ainda existe, não está suspensa e não trocou a senha depois. */
export async function liveSession(req: Request, pool: Pool, secret?: string): Promise<Session | null> {
  const s = await getSession(req, secret);
  if (!s || !isUuid(s.userId)) return null;
  const r = await pool.query("SELECT 1 FROM users WHERE id = $1 AND status = 'active' AND session_version = $2", [s.userId, s.v ?? 0]);
  return r.rowCount ? s : null;
}

export type SessionDeps = { pool: Pool; secret?: string };

/** Lança uma Response 401/403 quando não há permissão; as rotas a devolvem como estão. */
export async function requireUser(req: Request, d: SessionDeps): Promise<Session> {
  const s = await liveSession(req, d.pool, d.secret);
  if (!s) throw new Response(JSON.stringify({ error: "Entre na sua conta para continuar." }), { status: 401, headers: { "content-type": "application/json" } });
  return s;
}

export async function requireAdmin(req: Request, d: SessionDeps): Promise<Session> {
  const s = await requireUser(req, d);
  if (s.role !== "admin") throw new Response(JSON.stringify({ error: "Acesso restrito." }), { status: 403, headers: { "content-type": "application/json" } });
  return s;
}
