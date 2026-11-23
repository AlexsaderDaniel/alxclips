import { sealData, unsealData } from "iron-session";

export const SESSION_COOKIE = "alx_session";
export const STATE_COOKIE = "alx_oauth_state";
export const SESSION_TTL_SEC = 14 * 24 * 3600;
export const STATE_TTL_SEC = 600;

export type Session = { userId: string; role: "user" | "admin" };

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
    if (typeof s.userId === "string" && (s.role === "user" || s.role === "admin")) return { userId: s.userId, role: s.role };
  } catch {
    // cookie adulterado ou expirado
  }
  return null;
}

/** Lança uma Response 401/403 quando não há permissão; as rotas a devolvem como estão. */
export async function requireUser(req: Request, secret?: string): Promise<Session> {
  const s = await getSession(req, secret);
  if (!s) throw new Response(JSON.stringify({ error: "Entre com a Twitch para continuar." }), { status: 401, headers: { "content-type": "application/json" } });
  return s;
}

export async function requireAdmin(req: Request, secret?: string): Promise<Session> {
  const s = await requireUser(req, secret);
  if (s.role !== "admin") throw new Response(JSON.stringify({ error: "Acesso restrito." }), { status: 403, headers: { "content-type": "application/json" } });
  return s;
}
