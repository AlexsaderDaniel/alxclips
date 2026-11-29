import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { LinkForm } from "@/components/auth/forms";
import { requireEmailVisitor } from "@/lib/auth-page";

export const metadata: Metadata = { title: "Criar conta · ALXclips" };
export const dynamic = "force-dynamic";

export default async function CriarContaPage() {
  const { siteKey } = await requireEmailVisitor();
  return (
    <AuthCard title="Criar conta">
      <LinkForm siteKey={siteKey} intro="Digite seu e-mail. Enviamos um link para você escolher o nome e a senha." submit="Enviar link" />
    </AuthCard>
  );
}
