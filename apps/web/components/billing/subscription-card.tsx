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
type Props = { view: SubscriptionView; onCancel: (id: string) => void; onRefund: (id: string) => void };

/** A situação da assinatura, com cancelar e pedir o dinheiro de volta, os dois confirmados. */
export function SubscriptionCard({ view, onCancel, onRefund }: Props) {
  const [ask, setAsk] = useState<Ask | null>(null);
  const confirm = () => {
    (ask === "refund" ? onRefund : onCancel)(view.id);
    setAsk(null);
  };
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4">
      <div>
        <b>Assinatura {view.planName}</b>
        <p role="status" className="mt-1 text-[14px] text-text-2">{text(view)}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {view.status !== "cancelled" && <Button size="sm" variant="outline" onClick={() => setAsk("cancel")}>Cancelar assinatura</Button>}
        {view.refundable && <Button size="sm" variant="danger" onClick={() => setAsk("refund")}>Cancelar e receber o dinheiro de volta</Button>}
      </div>
      <Modal open={ask !== null} onClose={() => setAsk(null)} title="Confirmar">
        <p className="mb-5 text-[15px]">{ask && cancelQuestion(view, ask)}</p>
        <div className="flex justify-end gap-2">
          <Button onClick={() => setAsk(null)}>Voltar</Button>
          <Button variant="danger" onClick={confirm}>Confirmar</Button>
        </div>
      </Modal>
    </div>
  );
}
