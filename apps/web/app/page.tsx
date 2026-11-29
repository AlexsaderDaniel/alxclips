import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Landing } from "@/components/landing";
import { emailFromEnv } from "@/lib/config";
import { getPageSession } from "@/lib/page-session";

export const metadata: Metadata = {
  title: "ALXclips: cortes das melhores partes da live",
  description: "Cole o link de uma live da Twitch, receba cortes com nota e motivo, edite no navegador e exporte em MP4.",
};

export default async function Home({ searchParams }: { searchParams?: Promise<{ erro?: string }> } = {}) {
  if (await getPageSession()) redirect("/app");
  return <Landing erro={(await searchParams)?.erro} emailAuth={!!emailFromEnv()} />;
}
