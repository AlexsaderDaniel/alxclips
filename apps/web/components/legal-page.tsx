import Link from "next/link";
import { Logo } from "@/components/ui/logo";

export const CONTACT_EMAIL = "contatoalxclips@gmail.com";

export type LegalSection = { title: string; text?: string[]; items?: string[] };

/** Página de texto legal (privacidade e termos): mesmo desenho, legível no celular. */
export function LegalPage({ title, updated, sections, more }: { title: string; updated: string; sections: LegalSection[]; more: { href: string; label: string } }) {
  return (
    // data-landing: tira a largura mínima de computador, para ler no celular
    <div data-landing className="mx-auto max-w-[760px] px-5 py-8 text-[15px]">
      <Link href="/" aria-label="Página inicial" className="inline-block"><Logo size="lg" /></Link>
      <main>
        <h1 className="mb-2 mt-10 font-display text-[34px] font-extrabold leading-tight tracking-[-0.025em]">{title}</h1>
        <p className="mb-8 text-[13px] text-text-3">Atualizada em {updated}.</p>
        {sections.map((s) => (
          <section key={s.title} className="mb-8">
            <h2 className="mb-3 font-display text-xl font-bold">{s.title}</h2>
            {s.items && (
              <ul className="mb-3 list-disc space-y-2 pl-5 leading-relaxed text-text-2">
                {s.items.map((t) => <li key={t}>{t}</li>)}
              </ul>
            )}
            {s.text?.map((t) => <p key={t} className="mb-3 leading-relaxed text-text-2">{t}</p>)}
          </section>
        ))}
        <section className="rounded-card border border-line bg-surface p-6">
          <h2 className="mb-2 font-display text-xl font-bold">Contato</h2>
          <a href={`mailto:${CONTACT_EMAIL}`} className="font-bold">{CONTACT_EMAIL}</a>
          <p className="mt-3"><Link href={more.href} className="text-[13px] font-semibold text-text-2 hover:text-text">{more.label}</Link></p>
        </section>
      </main>
    </div>
  );
}
