import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSession, SESSION_COOKIE, type Session } from "./session";

/** Para páginas e layouts (Server Components): devolve a sessão ou manda para o login. */
export async function requirePageSession(role?: "admin"): Promise<Session> {
  const jar = await cookies();
  const value = jar.get(SESSION_COOKIE)?.value;
  const s = value ? await getSession(new Request("http://local/", { headers: { cookie: `${SESSION_COOKIE}=${value}` } })) : null;
  if (!s) redirect("/login");
  if (role === "admin" && s.role !== "admin") redirect("/app");
  return s;
}
