"use client";

import Link from "next/link";
import { useMe, type Me } from "@/components/app-shell";
import { PlanCards } from "@/components/plan-cards";

const day = (ts: number) => new Date(ts).toLocaleDateString("pt-BR", { day: "numeric", month: "long" });
const pt = (v: number) => v.toLocaleString("pt-BR");

function status(p: Me["plan"]): string {
  if (p.kind === "legacy") return "Conta anterior aos planos: continua como antes, sem cobrança.";
  if (p.notStarted) return "Conecte sua conta da Twitch na tela Monitores para começar o teste grátis de 7 dias.";
  if (p.ended) return `${p.kind === "trial" ? "Seu teste terminou" : "Sua assinatura terminou"}. Você ainda baixa o que não venceu, mas não monitora, não exporta e não gera voz.`;
  if (p.kind === "trial") return `Teste grátis até ${day(p.endsAt!)}.`;
  return p.endsAt ? `Cancelado: vale até ${day(p.endsAt)}.` : `Renova em ${day(p.renewsAt!)}. O que sobrar de horas e créditos não acumula.`;
}

/** Tela Planos: o plano de hoje, com o uso, e a tabela de planos. Ainda não há pagamento: quem libera o plano é a equipe. */
export function PlanosPanel() {
  const { me } = useMe();
  return (
    <div className="mx-auto flex max-w-[1100px] flex-col gap-6 px-10 pb-12 pt-10">
      <div>
        <h1 className="mb-1.5 font-display text-4xl font-extrabold tracking-[-0.025em]">Planos</h1>
        <div className="text-text-2">Veja o plano que você usa hoje.</div>
      </div>

      {me && (
        <div className="flex flex-col gap-3 rounded-[20px] border-[1.5px] border-accent bg-[#141a30] px-[22px] py-6">
          <div className="font-display text-3xl font-extrabold tracking-[-0.02em]">{me.plan.name}</div>
          <div className="text-text-2">{status(me.plan)}</div>
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-[14px] text-text-2">
            <span><b className="text-text">{pt(me.usedHours)}</b> de {pt(me.plan.includedHours)} h monitoradas</span>
            <span><b className="text-text">{pt(me.storageUsedGb)}</b> de {me.plan.storageGb} GB usados</span>
            <span><b className="text-text">{pt(me.credits)}</b> créditos</span>
          </div>
          <Link href="/app/creditos" className="w-fit rounded-[9px] bg-accent px-3 py-[7px] text-[13px] font-extrabold text-white hover:bg-accent-hover hover:text-white">Ver meus créditos</Link>
        </div>
      )}

      <PlanCards current={me?.plan.id} />

      <ul className="list-disc space-y-1.5 rounded-xl border border-line bg-surface py-3.5 pl-9 pr-4 text-[13.5px] leading-[1.6] text-text-2">
        <li><b className="text-text">Pagamento em breve.</b> Por enquanto o plano é liberado pela equipe.</li>
        <li>Exportar 10 segundos usa 1 crédito (30 fps) ou 2 (60 fps). Voz IA usa 1 crédito a cada 100 letras.</li>
        <li>Acabaram as horas ou o armazenamento, o monitor para. Sem créditos, não exporta nem gera voz.</li>
        <li>Cortes descartados somem em 1 hora, pendentes em 48 horas, aprovados em 7 dias; vídeos exportados, em 7 dias.</li>
      </ul>
    </div>
  );
}
