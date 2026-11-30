import type { Metadata } from "next";
import { getPool } from "@/lib/db";
import { requirePageSession } from "@/lib/page-session";
import { ContaPanel } from "./conta-panel";

export const metadata: Metadata = { title: "Minha conta · ALXclips" };
export const dynamic = "force-dynamic";

export default async function ContaPage({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const s = await requirePageSession();
  const { aba } = await searchParams;
  const u = (await getPool().query("SELECT email FROM users WHERE id = $1", [s.userId])).rows[0];
  return <ContaPanel tab={aba === "configuracoes" ? "configuracoes" : "perfil"} email={(u?.email as string | null) ?? null} />;
}
