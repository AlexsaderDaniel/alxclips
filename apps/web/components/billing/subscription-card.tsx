"use client";

import { useState } from "react";
import { brl, promoText } from "@/components/plan-cards";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import type { SubscriptionView } from "@/lib/billing";

const day = (ts: number) => new Date(ts).toLocaleDateString("pt-BR", { day: "numeric", month: "long", timeZone: "America/Sao_Paulo" });

function text(v: SubscriptionView): string {
  if (v.status === "processing") return "Processando o pagamento. A liberação leva cerca de 1 hora.";
  if (v.status === "late") return `Pagamento não aprovado. O plano para em ${day(v.endsAt!)}. Os arquivos são apagados 3 dias depois disso.`;
  if (v.status === "cancelled") return `Cancelada: vale até ${day(v.endsAt ?? v.paidUntil!)}.`;
  const price = v.amountMinor < v.fullAmountMinor ? promoText(v.amountMinor, v.fullAmountMinor) : `R$ ${brl(v.amountMinor)} por mês`;
  return `Assinatura ativa: ${price}. Próxima cobrança por volta de ${day(v.paidUntil!)}.`;
}

type Ask = "cancel" | "refund";

/** O que a pessoa confirma. Os 3 dias são `FILES_AFTER_END_DAYS` (@alx/credits, que não entra no navegador). */
export function cancelQuestion(v: SubscriptionView, ask: Ask): string {
  if (ask === "refund") return "Cancelar e receber o dinheiro de volta? O reembolso é total, o plano acaba agora e seus cortes, projetos e arquivos são apagados em 3 dias.";
  if (v.status === "processing") return "Cancelar a assinatura? Nada será liberado.";
  return `Cancelar a assinatura? Não há nova cobrança e o plano vale até ${day(v.paidUntil!)}. 3 dias depois disso, seus cortes, projetos e arquivos são apagados.`;
}
/** O que dá para escolher ao cancelar: parar de renovar (se ainda não foi cancelada) e, quando vale, o dinheiro de volta. */
export function cancelChoices(v: SubscriptionView): Ask[] {
  return [...(v.status !== "cancelled" ? ["cancel" as const] : []), ...(v.refundable ? ["refund" as const] : [])];
}

const CHOICE: Record<Ask, { title: string; hint: string }> = {
  cancel: { title: "Só parar de renovar", hint: "Você continua com o plano até o fim do período já pago." },
  refund: { title: "Cancelar agora e receber o dinheiro de volta", hint: "Devolvemos tudo o que foi cobrado, e o plano acaba agora." },
};

type Props = { view: SubscriptionView; onCancel: (id: string) => void; onRefund: (id: string) => void };

/** A situação da assinatura e um botão só para cancelar; dentro da janela a pessoa escolhe entre parar de renovar e pedir o dinheiro de volta, e confirma. */
export function SubscriptionCard({ view, onCancel, onRefund }: Props) {
  const choices = cancelChoices(view);
  const [open, setOpen] = useState(false);
  const [ask, setAsk] = useState<Ask>(choices[0] ?? "cancel");
  const picked = choices.includes(ask) ? ask : (choices[0] ?? "cancel");
  const confirm = () => {
    (picked === "refund" ? onRefund : onCancel)(view.id);
    setOpen(false);
  };
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
      <div>
        <b>Assinatura {view.planName}</b>
        <p role="status" className="mt-1 text-[14px] text-text-2">{text(view)}</p>
      </div>
      {choices.length > 0 && (
        <div>
          <Button size="sm" variant="outline" onClick={() => { setAsk(choices[0]!); setOpen(true); }}>Cancelar assinatura</Button>
        </div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Cancelar assinatura">
        {choices.length > 1 && (
          <div role="radiogroup" aria-label="Como cancelar" className="mb-4 flex flex-col gap-2">
            {choices.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={picked === c} onClick={() => setAsk(c)}
                className={`rounded-xl border px-3.5 py-2.5 text-left ${picked === c ? "border-accent bg-accent/10" : "border-line hover:bg-surface-3"}`}>
                <b className="block text-[14.5px]">{CHOICE[c].title}</b>
                <span className="text-[13px] text-text-2">{CHOICE[c].hint}</span>
              </button>
            ))}
          </div>
        )}
        <p className="mb-5 text-[15px]">{cancelQuestion(view, picked)}</p>
        <div className="flex justify-end gap-2">
          <Button onClick={() => setOpen(false)}>Voltar</Button>
          <Button variant="danger" onClick={confirm}>Confirmar</Button>
        </div>
      </Modal>
    </div>
  );
}
