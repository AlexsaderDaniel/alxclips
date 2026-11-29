import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth/auth-card";
import { PasswordForm } from "@/components/auth/forms";
import { emailFromEnv } from "@/lib/config";
import { getPool } from "@/lib/db";
import { tokenInfo } from "@/lib/email-auth";

export const metadata: Metadata = { title: "Escolher senha · ALXclips" };
export const dynamic = "force-dynamic";

/** Só confere o link; ele é gasto no envio do formulário (leitor de e-mail que abre links não o desperdiça). */
export default async function SenhaPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  if (!emailFromEnv()) redirect("/");
  const { token } = await searchParams;
  const info = typeof token === "string" ? await tokenInfo(getPool(), token) : null;
  if (!info) {
    return (
      <AuthCard title="Esse link não vale mais">
        <p className="mb-4 text-text-2">Ele já foi usado, passou de 1 hora ou você pediu outro depois.</p>
        <Link href="/esqueci-senha" className="font-bold">Pedir um link novo</Link>
      </AuthCard>
    );
  }
  return (
    <AuthCard title={info.isNew ? "Criar sua conta" : "Nova senha"}>
      <PasswordForm token={token!} email={info.email} isNew={info.isNew} />
    </AuthCard>
  );
}
