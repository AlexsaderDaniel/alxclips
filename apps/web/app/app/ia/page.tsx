import Link from "next/link";
import { Clapperboard, FileText, Mic, Users } from "lucide-react";

const COMING = [
  { icon: FileText, title: "Do roteiro às cenas", text: "Você cola o roteiro e a IA divide em cenas, descrevendo o que deve aparecer em cada uma. Você revisa tudo num storyboard antes de gerar." },
  { icon: Users, title: "Imagens e personagens", text: "Imagens criadas para cada cena, mantendo o mesmo mascote ou personagem do começo ao fim, no estilo que você escolher." },
  { icon: Mic, title: "Narração e legendas", text: "A voz lê o roteiro, as cenas se ajustam ao tempo da fala e as legendas entram sozinhas." },
  { icon: Clapperboard, title: "Direto para o editor", text: "O vídeo montado abre no mesmo editor do ALXclips, com zoom, transições e música, pronto para ajustar e exportar." },
];

/** Aba "Geração de IA": avisa que a criação de vídeo com IA está a caminho (ainda sem data) e aponta para o que já funciona. */
export default function IaPage() {
  return (
    <div className="mx-auto max-w-[960px] px-10 pb-16 pt-11">
      <div className="relative overflow-hidden rounded-[26px] bg-[linear-gradient(120deg,#16246e_0%,#2f5bff_55%,#5b8cff_100%)] px-9 py-10 text-white shadow-[0_10px_40px_-14px_rgba(47,91,255,0.6)]">
        <span className="rounded-full bg-white/20 px-3 py-1 text-[12px] font-extrabold uppercase tracking-[.08em]">Em breve</span>
        <h1 className="mb-2 mt-4 font-display text-[36px] font-extrabold leading-[1.1] tracking-[-0.025em]">Geração de IA</h1>
        <p className="max-w-[560px] text-[16px] leading-relaxed text-white/85">Transforme um roteiro em vídeo: a IA planeja as cenas, cria as imagens e monta o projeto para você editar. Estamos construindo, e vai chegar aos poucos.</p>
      </div>

      <h2 className="mb-3.5 mt-9 font-display text-[19px] font-bold">O que vem por aí</h2>
      <div className="grid grid-cols-2 gap-4">
        {COMING.map((c) => (
          <div key={c.title} className="rounded-2xl border border-line bg-surface p-5">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent-soft"><c.icon size={20} aria-hidden /></div>
            <div className="mb-1 font-bold">{c.title}</div>
            <p className="text-[13.5px] leading-relaxed text-text-2">{c.text}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[12.5px] text-text-3">Ainda sem data de lançamento. As novidades aparecem aqui e no menu quando estiverem prontas.</p>

      <h2 className="mb-3.5 mt-9 font-display text-[19px] font-bold">Já disponível</h2>
      <Link href="/app/voz" className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-5 text-text transition hover:border-accent hover:text-text">
        <div className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-accent/15 text-accent-soft"><Mic size={22} aria-hidden /></div>
        <div className="min-w-0 flex-1">
          <div className="font-bold">Voz IA</div>
          <p className="text-[13.5px] text-text-2">Escreva um roteiro, escolha uma voz em português e ouça, baixe ou leve para um projeto.</p>
        </div>
        <span className="flex-none rounded-[10px] bg-accent px-4 py-2 text-[13.5px] font-bold text-white">Abrir</span>
      </Link>
    </div>
  );
}
