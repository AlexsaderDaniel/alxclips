"use client";

import type { Offer } from "@alx/billing";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Turnstile } from "@/components/auth/turnstile";
import { brl, promoText } from "@/components/plan-cards";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";

type CardData = { token: string; payer?: { email?: string } };
type Controller = { unmount(): void };
type MercadoPagoCtor = new (key: string, o: { locale: string }) => { bricks(): { create(name: string, container: string, settings: unknown): Promise<Controller> } };
const sdk = () => (window as unknown as { MercadoPago?: MercadoPagoCtor }).MercadoPago;

let loading: Promise<MercadoPagoCtor> | undefined;
/** O script do Mercado Pago só entra na página quando o formulário abre. */
function load(): Promise<MercadoPagoCtor> {
  return (loading ??= new Promise<MercadoPagoCtor>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://sdk.mercadopago.com/js/v2";
    s.async = true;
    s.onload = () => resolve(sdk()!);
    s.onerror = () => {
      loading = undefined;
      s.remove();
      reject(new Error("mercadopago"));
    };
    document.head.appendChild(s);
  }));
}

type Props = {
  plan: { id: string; name: string };
  offer: Offer;
  publicKey: string;
  siteKey: string;
  switching: boolean;
  onClose: () => void;
  /** Pagamento enviado: recebe o id da assinatura criada. */
  onDone: (id: string) => void;
};

const BLOCKED = "O formulário do cartão não carregou. Recarregue a página ou desligue o bloqueador de anúncios.";

/** Assinar um plano: captcha e o formulário de cartão do Mercado Pago. O número do cartão não passa por aqui. */
export function SubscribeDialog({ plan, offer, publicKey, siteKey, switching, onClose, onDone }: Props) {
  const box = `mp-card-${useId().replace(/\W/g, "")}`;
  const [captcha, setCaptcha] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const amount = offer.promoPriceMinor ?? offer.priceMinor;
  // o formulário é criado uma vez; o envio precisa ver o captcha e as funções de agora
  const live = useRef({ captcha, onDone });
  live.current = { captcha, onDone };

  const token = useCallback((t: string) => {
    setCaptcha(t);
    if (t) setVerified(true);
  }, []);

  useEffect(() => {
    if (!verified) return;
    let form: Controller | undefined;
    let gone = false;
    const refuse = (message: string) => {
      setError(message);
      setCaptcha("");
      setAttempt((n) => n + 1);
      return new Error(message);
    };
    const submit = async (card: CardData) => {
      setError("");
      if (!live.current.captcha) throw refuse("Confirme que você não é um robô.");
      setSending(true);
      try {
        const r = await fetch("/api/subscriptions", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ planId: plan.id, amountMinor: amount, cardToken: card.token, email: card.payer?.email, captcha: live.current.captcha }),
        }).catch(() => null);
        if (r?.ok) return live.current.onDone(((await r.json()) as { id: string }).id);
        const data = (await r?.json().catch(() => null)) as { error?: string } | null | undefined;
        throw refuse(data?.error ?? "Sem conexão. Confira na tela Planos antes de tentar de novo.");
      } finally {
        setSending(false);
      }
    };
    load()
      .then(async (MercadoPago) => {
        if (gone) return;
        form = await new MercadoPago(publicKey, { locale: "pt-BR" }).bricks().create("cardPayment", box, {
          initialization: { amount: amount / 100 },
          customization: { paymentMethods: { maxInstallments: 1 }, visual: { style: { theme: "dark" } } },
          callbacks: {
            onReady: () => undefined,
            onError: (e: { type?: string }) => e?.type === "critical" && setError(BLOCKED),
            onSubmit: submit,
          },
        });
        if (gone) form.unmount();
      })
      .catch(() => setError(BLOCKED));
    return () => {
      gone = true;
      form?.unmount();
    };
  }, [verified, publicKey, plan.id, amount, box]);

  return (
    <Modal open onClose={sending ? () => undefined : onClose} title={`Assinar ${plan.name}`} className="max-h-[calc(100vh-48px)] w-[520px] overflow-y-auto">
      <div className="flex flex-col gap-4">
        <div>
          <h2 className="font-display text-2xl font-extrabold">Assinar {plan.name}</h2>
          <p className="mt-1 text-[15px]">
            {offer.promoPriceMinor != null ? promoText(offer.promoPriceMinor, offer.priceMinor) : `R$ ${brl(offer.priceMinor)} por mês`}
          </p>
          <p className="mt-1 text-[13px] text-text-2">
            Cobrança todo mês no cartão. Cancele quando quiser nesta tela. Ao assinar você aceita os <Link href="/termos" target="_blank">termos de uso</Link>.
          </p>
        </div>
        {switching && (
          <p className="rounded-xl border border-warning/40 bg-warning/10 px-3.5 py-2.5 text-[13px]">
            O novo plano é cobrado agora, pelo valor cheio. O atual é cancelado quando o pagamento for aprovado, sem desconto dos dias que sobraram.
          </p>
        )}
        <Turnstile key={attempt} siteKey={siteKey} onToken={token} onError={() => setError("O captcha não carregou. Recarregue a página ou desligue o bloqueador de anúncios.")} />
        <div id={box} />
        {error && <p role="alert" className="text-[14px] text-danger-text">{error}</p>}
        <p className="text-[12px] text-text-3">O cartão vai direto para o Mercado Pago; o ALXclips não o vê.</p>
        <Button onClick={onClose} disabled={sending}>Fechar</Button>
      </div>
    </Modal>
  );
}
