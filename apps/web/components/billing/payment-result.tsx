import { Button } from "@/components/ui/button";
import { Mascot, type MascotPose } from "@/components/ui/mascot";
import type { BillingView } from "@/lib/billing";

export type PaymentStatus = "processing" | "confirmed" | "refused";

/** O que aconteceu com a assinatura que acabou de ser enviada. */
export function paymentStatus(billing: BillingView | null, id: string): PaymentStatus {
  if (billing?.current?.id === id) return "confirmed";
  if (billing?.lastRejected && !billing.processing) return "refused";
  return "processing";
}

const SCREEN: Record<PaymentStatus, { pose: MascotPose; title: string; text: (plan: string) => string; note?: string; button: string }> = {
  processing: {
    pose: "joinha",
    title: "Pagamento enviado!",
    text: (plan) => `Estamos confirmando a cobrança com o Mercado Pago. O plano ${plan} é liberado assim que a cobrança for aprovada, o que costuma levar cerca de 1 hora.`,
    note: "Pode fechar: a tela Planos mostra a situação.",
    button: "Entendi",
  },
  confirmed: {
    pose: "comemorando",
    title: "Pagamento confirmado!",
    text: (plan) => `O plano ${plan} está liberado, com as horas e os créditos do mês.`,
    button: "Pronto",
  },
  refused: {
    pose: "confuso",
    title: "O pagamento não foi aprovado",
    text: () => "O cartão foi recusado na cobrança e nada foi cobrado. Tente outro cartão.",
    button: "Fechar",
  },
};

/** Tela que fica depois de pagar; muda sozinha quando a cobrança é aprovada ou recusada. */
export function PaymentResult({ planName, status, onClose }: { planName: string; status: PaymentStatus; onClose: () => void }) {
  const s = SCREEN[status];
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <Mascot pose={s.pose} className="h-32 w-auto" />
      <div role="status" className="flex flex-col gap-2">
        <h2 className="font-display text-2xl font-extrabold">{s.title}</h2>
        <p className="text-[15px] text-text-2">{s.text(planName)}</p>
        {s.note && <p className="text-[13px] text-text-3">{s.note}</p>}
      </div>
      <Button variant="primary" size="lg" className="mt-2 w-full" onClick={onClose}>{s.button}</Button>
    </div>
  );
}
