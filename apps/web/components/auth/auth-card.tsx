import Link from "next/link";
import { Logo } from "@/components/ui/logo";

/** Moldura das telas de entrar, criar conta e senha. */
export function AuthCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    // data-landing: tira a largura mínima de computador (o link do e-mail costuma ser aberto no celular)
    <main data-landing className="mx-auto flex min-h-screen max-w-[420px] flex-col justify-center px-5 py-10 text-[15px]">
      <Link href="/" aria-label="Página inicial" className="mb-8 inline-block self-center"><Logo size="lg" /></Link>
      <div className="rounded-panel border border-line bg-surface p-6">
        <h1 className="mb-5 font-display text-2xl font-extrabold tracking-[-0.02em]">{title}</h1>
        {children}
      </div>
    </main>
  );
}
