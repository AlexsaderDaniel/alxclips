import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/forms";
import { requireEmailVisitor } from "@/lib/auth-page";

export const metadata: Metadata = { title: "Entrar · ALXclips" };
export const dynamic = "force-dynamic";

export default async function EntrarPage() {
  const { siteKey } = await requireEmailVisitor();
  return <AuthCard title="Entrar"><LoginForm siteKey={siteKey} /></AuthCard>;
}
