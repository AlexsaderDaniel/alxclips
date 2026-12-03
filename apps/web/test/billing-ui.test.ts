import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlanosView } from "../app/app/planos/planos-view";
import type { Me } from "../components/app-shell";
import { PaymentResult, paymentStatus } from "../components/billing/payment-result";
import { SubscribeDialog } from "../components/billing/subscribe-dialog";
import { cancelChoices, cancelQuestion, SubscriptionCard } from "../components/billing/subscription-card";
import { Landing } from "../components/landing";
import { PlanCards } from "../components/plan-cards";
import type { BillingView, SubscriptionView } from "../lib/billing";

const nothing = () => undefined;
const at = (iso: string) => Date.parse(iso);
const sub = (o: Partial<SubscriptionView> = {}): SubscriptionView => ({
  id: "s1", planId: "pro", planName: "Pro", status: "active", amountMinor: 6990, fullAmountMinor: 6990,
  paidUntil: at("2027-01-01T12:00:00Z"), endsAt: at("2027-01-04T12:00:00Z"), refundable: false, ...o,
});
const card = (o: Partial<SubscriptionView> = {}) => renderToStaticMarkup(createElement(SubscriptionCard, { view: sub(o), onCancel: nothing, onRefund: nothing }));

const OFFERS = [
  { planId: "starter", priceMinor: 2990, promoPriceMinor: null },
  { planId: "pro", priceMinor: 6990, promoPriceMinor: 5590 },
];
const billing = (o: Partial<BillingView> = {}): BillingView => ({
  enabled: true, publicKey: "p", siteKey: "s", allowed: true, offers: OFFERS, current: null, processing: null, lastRejected: false, ...o,
});
const me = (o: Partial<Me["plan"]> = {}): Me => ({
  login: "ana", twitch: "ana", avatar: null, country: null, role: "user", credits: 50,
  plan: { id: "teste", name: "Teste", kind: "trial", ended: false, notStarted: false, endsAt: at("2026-12-08T12:00:00Z"), renewsAt: null, filesDeleteAt: null, includedHours: 10, maxConcurrentMonitors: 1, maxRecording: 1, maxAutoCutsPerHour: 10, maxFps: 30, storageGb: 1, ...o },
  usedHours: 0, storageUsedGb: 0, pendingMoments: 0, activeMonitors: 0,
});
const screen = (b: BillingView | null, m: Me = me()) => renderToStaticMarkup(createElement(PlanosView, { me: m, billing: b, onSubscribe: nothing, onCancel: nothing, onRefund: nothing }));

describe("cartão da assinatura", () => {
  it("processando", () => {
    const html = card({ status: "processing", paidUntil: null, endsAt: null });
    expect(html).toContain("Processando o pagamento. A liberação leva cerca de 1 hora.");
    expect(html).toContain("Cancelar assinatura");
    expect(html).not.toContain("receber o dinheiro");
  });
  it("ativa, com a próxima cobrança, a promoção e o reembolso quando vale", () => {
    const html = card({ amountMinor: 5590, refundable: true });
    for (const t of ["R$ 55,90 nas 3 primeiras cobranças, depois R$ 69,90", "1 de janeiro", "Cancelar assinatura"]) expect(html).toContain(t);
    // um botão só: a escolha entre parar de renovar e pedir o dinheiro de volta fica dentro da janela de confirmação
    expect(html).not.toContain("receber o dinheiro");
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(card()).not.toContain("receber o dinheiro");
    expect(card()).toContain("R$ 69,90 por mês");
  });
  it("atrasada diz quando o plano para; cancelada, até quando vale e sem cancelar de novo", () => {
    expect(card({ status: "late" })).toContain("Pagamento não aprovado. O plano para em 4 de janeiro.");
    const gone = card({ status: "cancelled", endsAt: at("2027-01-01T12:00:00Z") });
    expect(gone).toContain("Cancelada: vale até 1 de janeiro.");
    expect(gone).not.toContain("Cancelar assinatura");
  });
});

describe("o que a pessoa pode escolher ao cancelar", () => {
  it("parar de renovar e, só quando vale, o dinheiro de volta", () => {
    expect(cancelChoices(sub())).toEqual(["cancel"]);
    expect(cancelChoices(sub({ refundable: true }))).toEqual(["cancel", "refund"]);
    expect(cancelChoices(sub({ status: "processing", paidUntil: null, endsAt: null }))).toEqual(["cancel"]);
  });
  it("já cancelada: só o dinheiro de volta, e se nem isso vale, nenhum botão", () => {
    expect(cancelChoices(sub({ status: "cancelled", refundable: true }))).toEqual(["refund"]);
    expect(cancelChoices(sub({ status: "cancelled" }))).toEqual([]);
    expect(card({ status: "cancelled", refundable: true })).toContain("Cancelar assinatura");
  });
});

describe("planos à venda", () => {
  const cards = (props: Record<string, unknown>) => renderToStaticMarkup(createElement(PlanCards, props));
  it("sem oferta não há botão nem preço promocional", () => {
    expect(cards({})).not.toMatch(/Assinar|55,90/);
  });
  it("com oferta: Assinar, ou Trocar para quem já assina, e a promoção explicada", () => {
    const html = cards({ offers: OFFERS, onSubscribe: nothing });
    expect(html).toContain("R$ 55,90 nas 3 primeiras cobranças, depois R$ 69,90");
    expect(html.match(/>Assinar</g)).toHaveLength(2);
    const switching = cards({ offers: OFFERS, onSubscribe: nothing, subscribed: "pro" });
    expect(switching.match(/>Trocar para este</g)).toHaveLength(1);
    expect(switching).not.toContain(">Assinar<");
  });
});

describe("tela Planos", () => {
  it("sem pagamento ligado continua em breve", () => {
    for (const b of [null, billing({ enabled: false, offers: [] })]) {
      const html = screen(b);
      expect(html).toContain("Pagamento em breve");
      expect(html).not.toContain(">Assinar<");
    }
  });
  it("ligado: botões e as regras da cobrança", () => {
    const html = screen(billing());
    expect(html).toContain(">Assinar<");
    expect(html).toContain("cobrada todo mês");
    expect(html).not.toContain("Pagamento em breve");
    expect(html).toContain("Teste grátis até");
  });
  it("conta antiga não vê botão; processando esconde os botões", () => {
    expect(screen(billing({ allowed: false }), me({ id: "beta", kind: "legacy", endsAt: null }))).not.toContain(">Assinar<");
    const html = screen(billing({ processing: sub({ status: "processing" }) }));
    expect(html).toContain("Processando o pagamento");
    expect(html).not.toContain(">Assinar<");
  });
  it("cobrança recusada avisa", () => {
    expect(screen(billing({ lastRejected: true }))).toContain("O cartão foi recusado na cobrança. Tente outro.");
  });
  it("quem assina não lê 'Cancelado' quando só atrasou", () => {
    const html = screen(billing({ current: sub({ status: "late" }) }), me({ id: "pro", name: "Pro", kind: "paid", endsAt: at("2027-01-04T12:00:00Z") }));
    expect(html).toContain("Pagamento não aprovado");
    expect(html).not.toContain("Cancelado: vale até");
    expect(html).toContain(">Trocar para este<");
  });
});

describe("aviso da limpeza dos arquivos", () => {
  const paid = (o: Partial<Me["plan"]>) => me({ id: "pro", name: "Pro", kind: "paid", ...o });
  const WARNING = "Seus cortes, projetos e arquivos serão apagados em 4 de janeiro. Assine de novo antes disso para manter.";
  const soon = paid({ endsAt: Date.now() + 86_400_000, filesDeleteAt: Date.UTC(2100, 0, 4, 12) });

  it("plano cancelado ou terminado diz o dia; assinando, não", () => {
    expect(screen(billing(), soon)).toContain(WARNING);
    expect(screen(billing({ current: sub({ status: "cancelled" }) }), soon)).toContain(WARNING);
    expect(screen(billing({ processing: sub({ status: "processing" }) }), soon)).not.toContain("serão apagados");
    expect(screen(billing(), paid({ endsAt: null }))).not.toContain("serão apagados");
  });

  it("passado o prazo não promete mais download", () => {
    const html = screen(billing(), paid({ ended: true, endsAt: at("2020-01-01T12:00:00Z"), filesDeleteAt: at("2020-01-04T12:00:00Z") }));
    expect(html).toContain("O prazo para baixar os arquivos terminou");
    expect(html).not.toContain("Você ainda baixa");
    expect(html).not.toContain("serão apagados");
  });

  it("quem cancela, pede o dinheiro ou atrasa é avisado antes", () => {
    expect(cancelQuestion(sub(), "cancel")).toContain("vale até 1 de janeiro. 3 dias depois disso, seus cortes, projetos e arquivos são apagados.");
    expect(cancelQuestion(sub(), "refund")).toContain("o plano acaba agora e seus cortes, projetos e arquivos são apagados em 3 dias");
    expect(cancelQuestion(sub({ status: "processing" }), "cancel")).toBe("Cancelar a assinatura? Nada será liberado.");
    expect(card({ status: "late" })).toContain("Os arquivos são apagados 3 dias depois disso.");
    expect(screen(billing())).toContain("os arquivos são apagados 3 dias depois");
  });
});

describe("formulário", () => {
  const dialog = (switching: boolean) => renderToStaticMarkup(createElement(SubscribeDialog, { plan: { id: "pro", name: "Pro" }, offer: OFFERS[1]!, publicKey: "p", siteKey: "s", switching, onClose: nothing, onDone: nothing }));
  it("mostra o preço, a promoção e quem vê o cartão; na troca avisa como cobra", () => {
    const html = dialog(false);
    for (const t of ["Assinar Pro", "R$ 55,90 nas 3 primeiras cobranças", "O cartão vai direto para o Mercado Pago; o ALXclips não o vê.", "/termos"]) expect(html).toContain(t);
    expect(html).not.toContain("O novo plano é cobrado agora");
    expect(dialog(true)).toContain("O novo plano é cobrado agora, pelo valor cheio. O atual é cancelado quando o pagamento for aprovado, sem desconto dos dias que sobraram.");
  });
});

describe("confirmação do pagamento", () => {
  const result = (status: "processing" | "confirmed" | "refused") => renderToStaticMarkup(createElement(PaymentResult, { planName: "Pro", status, onClose: nothing }));

  it("depois de enviar, diz que está confirmando e que dá para fechar", () => {
    const html = result("processing");
    for (const t of ["Pagamento enviado!", "O plano Pro é liberado assim que a cobrança for aprovada", "cerca de 1 hora", "Pode fechar", 'role="status"', "/mascote/joinha.webp"]) expect(html).toContain(t);
  });

  it("aprovado comemora; recusado diz que nada foi cobrado", () => {
    const ok = result("confirmed");
    for (const t of ["Pagamento confirmado!", "O plano Pro está liberado", "/mascote/comemorando.webp"]) expect(ok).toContain(t);
    const no = result("refused");
    for (const t of ["O pagamento não foi aprovado", "nada foi cobrado", "Tente outro cartão", "/mascote/confuso.webp"]) expect(no).toContain(t);
  });

  it("a situação vem do que o servidor diz sobre aquela assinatura", () => {
    expect(paymentStatus(null, "s1")).toBe("processing");
    expect(paymentStatus(billing({ processing: sub({ status: "processing" }) }), "s1")).toBe("processing");
    expect(paymentStatus(billing({ current: sub() }), "s1")).toBe("confirmed");
    expect(paymentStatus(billing({ lastRejected: true }), "s1")).toBe("refused");
    // outra assinatura no ar (troca em andamento ou recusada) não conta como esta aprovada
    expect(paymentStatus(billing({ current: sub({ id: "antiga" }), processing: sub({ status: "processing" }) }), "s1")).toBe("processing");
    expect(paymentStatus(billing({ current: sub({ id: "antiga" }), lastRejected: true }), "s1")).toBe("refused");
  });
});

describe("página inicial", () => {
  it("só convida a assinar quando o pagamento está ligado", () => {
    const on = renderToStaticMarkup(createElement(Landing, { paid: true }));
    expect(on).toContain("Assine na tela Planos, com cartão.");
    expect(on).not.toContain("Pagamento em breve");
    expect(renderToStaticMarkup(createElement(Landing))).toContain("Pagamento em breve");
  });
});
