"use client";

import { useCallback, useEffect, useState } from "react";
import { useMe } from "@/components/app-shell";
import { PaymentResult, paymentStatus } from "@/components/billing/payment-result";
import { SubscribeDialog } from "@/components/billing/subscribe-dialog";
import { Modal } from "@/components/ui/modal";
import type { BillingView } from "@/lib/billing";
import { PLAN_TABLE } from "@/lib/plan-table";
import { PlanosView } from "./planos-view";

export function PlanosPanel() {
  const { me, refresh } = useMe();
  const [billing, setBilling] = useState<BillingView | null>(null);
  const [buying, setBuying] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<{ id: string; planName: string } | null>(null);
  const result = sent && paymentStatus(billing, sent.id);

  const load = useCallback(() => {
    fetch("/api/subscriptions")
      .then((r) => (r.ok ? r.json() : null))
      .then((b: BillingView | null) => b && setBilling(b))
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, [load]);

  // enquanto a confirmação está aberta esperando, pergunta mais vezes; aprovado, atualiza o plano na hora
  useEffect(() => {
    if (result === "confirmed") refresh();
    if (result !== "processing") return;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [result, load, refresh]);

  const changed = () => {
    load();
    refresh();
  };
  async function ask(url: string, method: string) {
    setError("");
    const r = await fetch(url, { method }).catch(() => null);
    if (!r?.ok) {
      const data = (await r?.json().catch(() => null)) as { error?: string } | null | undefined;
      setError(data?.error ?? "Sem conexão. Tente de novo.");
    }
    changed();
  }

  const plan = PLAN_TABLE.find((p) => p.id === buying);
  const offer = billing?.offers.find((o) => o.planId === buying);
  return (
    <>
      <PlanosView
        me={me}
        billing={billing}
        error={error}
        onSubscribe={(id) => (setError(""), setBuying(id))}
        onCancel={(id) => void ask(`/api/subscriptions/${id}`, "DELETE")}
        onRefund={(id) => void ask(`/api/subscriptions/${id}/refund`, "POST")}
      />
      {billing && plan && offer && (
        <SubscribeDialog
          plan={plan}
          offer={offer}
          publicKey={billing.publicKey}
          siteKey={billing.siteKey}
          switching={billing.current !== null}
          onClose={() => setBuying(null)}
          onDone={(id) => (setBuying(null), setSent({ id, planName: plan.name }), changed())}
        />
      )}
      {sent && result && (
        <Modal open onClose={() => setSent(null)} title="Pagamento">
          <PaymentResult planName={sent.planName} status={result} onClose={() => setSent(null)} />
        </Modal>
      )}
    </>
  );
}
