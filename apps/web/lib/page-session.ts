import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSession, SESSION_COOKIE, type Session } from "./session";

/** Para páginas e layouts (Server Components): a sessão de quem está vendo, ou null. */
export async function getPageSession(): Promise<Session | null> {
  const jar = await cookies();
  const value = jar.get(SESSION_COOKIE)?.value;
  return value ? getSession(new Request("http://local/", { headers: { cookie: `${SESSION_COOKIE}=${value}` } })) : null;
}

/** Devolve a sessão ou manda para a página inicial (onde se entra). */
export async function requirePageSession(role?: "admin"): Promise<Session> {
  const s = await getPageSession();
  if (!s) redirect("/");
  if (role === "admin" && s.role !== "admin") redirect("/app");
  return s;
}
