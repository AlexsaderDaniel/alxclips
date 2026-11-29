import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { LinkForm } from "@/components/auth/forms";
import { requireEmailVisitor } from "@/lib/auth-page";

export const metadata: Metadata = { title: "Esqueci a senha · ALXclips" };
export const dynamic = "force-dynamic";

export default async function EsqueciSenhaPage() {
  const { siteKey } = await requireEmailVisitor();
  return (
    <AuthCard title="Esqueci a senha">
      <LinkForm siteKey={siteKey} intro="Digite o e-mail da sua conta. Enviamos um link para escolher uma senha nova." submit="Enviar link" />
    </AuthCard>
  );
}
