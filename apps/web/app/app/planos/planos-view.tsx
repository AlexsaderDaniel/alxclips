import Link from "next/link";
import type { Me } from "@/components/app-shell";
import { SubscriptionCard } from "@/components/billing/subscription-card";
import { PlanCards } from "@/components/plan-cards";
import type { BillingView } from "@/lib/billing";

const day = (ts: number) => new Date(ts).toLocaleDateString("pt-BR", { day: "numeric", month: "long", timeZone: "America/Sao_Paulo" });
const pt = (v: number) => v.toLocaleString("pt-BR");

function status(p: Me["plan"]): string {
  if (p.kind === "legacy") return "Conta anterior aos planos: continua como antes, sem cobrança.";
  if (p.notStarted) return "Conecte sua conta da Twitch na tela Monitores para começar o teste grátis de 7 dias.";
  if (p.ended) {
    const download = p.filesDeleteAt !== null && p.filesDeleteAt <= Date.now() ? "O prazo para baixar os arquivos terminou" : "Você ainda baixa o que não venceu";
    return `${p.kind === "trial" ? "Seu teste terminou" : "Sua assinatura terminou"}. ${download}, mas não monitora, não exporta e não gera voz.`;
  }
  if (p.kind === "trial") return `Teste grátis até ${day(p.endsAt!)}.`;
  return p.endsAt ? `Cancelado: vale até ${day(p.endsAt)}.` : `Renova em ${day(p.renewsAt!)}. O que sobrar de horas e créditos não acumula.`;
}

type Props = {
  me: Me | null;
  billing: BillingView | null;
  error?: string;
  onSubscribe: (planId: string) => void;
  onCancel: (id: string) => void;
  onRefund: (id: string) => void;
};

/** A tela Planos: o plano de hoje com o uso, a assinatura e a tabela de planos. */
export function PlanosView({ me, billing, error, onSubscribe, onCancel, onRefund }: Props) {
  const on = billing?.enabled === true;
  const current = on ? billing.current : null;
  const processing = on ? billing.processing : null;
  const canBuy = on && billing.allowed && !processing;
  return (
    <div className="mx-auto flex max-w-[1100px] flex-col gap-4 px-10 pt-6">
      <h1 className="font-display text-[28px] font-extrabold tracking-[-0.025em]">Planos</h1>

      {me && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[16px] border-[1.5px] border-accent bg-[#141a30] px-[22px] py-4">
          <div className="min-w-0 flex-1">
            <div className="font-display text-2xl font-extrabold tracking-[-0.02em]">{me.plan.name}</div>
            {/* com assinatura, quem conta a situação é o cartão dela (o fim guardado inclui a tolerância) */}
            {(!current || me.plan.ended) && <div className="text-[14px] text-text-2">{status(me.plan)}</div>}
            <div className="mt-1.5 flex flex-wrap gap-x-6 gap-y-1 text-[14px] text-text-2">
              <span><b className="text-text">{pt(me.usedHours)}</b> de {pt(me.plan.includedHours)} h monitoradas</span>
              <span><b className="text-text">{pt(me.storageUsedGb)}</b> de {me.plan.storageGb} GB usados</span>
              <span><b className="text-text">{pt(me.credits)}</b> créditos</span>
            </div>
          </div>
          <Link href="/app/creditos" className="flex-none rounded-[9px] bg-accent px-3 py-[7px] text-[13px] font-extrabold text-white hover:bg-accent-hover hover:text-white">Ver meus créditos</Link>
        </div>
      )}

      {on && billing.lastRejected && !processing && <p role="alert" className="text-[14px] text-danger-text">O cartão foi recusado na cobrança. Tente outro.</p>}
      {error && <p role="alert" className="text-[14px] text-danger-text">{error}</p>}
      {processing && <SubscriptionCard view={processing} onCancel={onCancel} onRefund={onRefund} />}
      {current && <SubscriptionCard view={current} onCancel={onCancel} onRefund={onRefund} />}
      {!processing && me?.plan.filesDeleteAt != null && me.plan.filesDeleteAt > Date.now() && (
        <p role="status" className="text-[14px] font-semibold text-warning-text">Seus cortes, projetos e arquivos serão apagados em {day(me.plan.filesDeleteAt)}. Assine de novo antes disso para manter.</p>
      )}

      <PlanCards
        current={me?.plan.id}
        offers={canBuy ? billing.offers : undefined}
        onSubscribe={canBuy ? onSubscribe : undefined}
        subscribed={current?.planId}
      />

      <ul className="grid list-disc grid-cols-2 gap-x-10 gap-y-1 rounded-xl border border-line bg-surface py-3 pl-9 pr-4 text-[13px] leading-[1.5] text-text-2">
        {on ? (
          <li><b className="text-text">Assinatura no cartão,</b> cobrada todo mês. Cancele quando quiser. Se a renovação for recusada, o plano para 3 dias depois.</li>
        ) : (
          <li><b className="text-text">Pagamento em breve.</b> Por enquanto o plano é liberado pela equipe.</li>
        )}
        <li>Exportar 10 segundos usa 1 crédito (30 fps) ou 2 (60 fps). Voz IA usa 1 crédito a cada 100 letras.</li>
        <li>Acabaram as horas ou o armazenamento, o monitor para. Sem créditos, não exporta nem gera voz.</li>
        <li>Cortes descartados somem em 1 hora, pendentes em 48 horas, aprovados em 7 dias; vídeos exportados, em 7 dias.</li>
        <li>Se o plano pago terminar, os arquivos são apagados 3 dias depois.</li>
      </ul>
    </div>
  );
}
