import { redirect } from "next/navigation";
import { emailFromEnv } from "./config";
import { getPageSession } from "./page-session";

/** Telas de entrar e pedir link: sem as chaves do e-mail voltam à inicial; quem já entrou vai ao app. */
export async function requireEmailVisitor(): Promise<{ siteKey: string }> {
  const email = emailFromEnv();
  if (!email) redirect("/");
  if (await getPageSession()) redirect("/app");
  return { siteKey: email.siteKey };
}
