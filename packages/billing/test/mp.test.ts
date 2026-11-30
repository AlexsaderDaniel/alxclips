import { describe, expect, it } from "vitest";
import { mpClient, MpError, mpFromEnv } from "../src/index";

type Sent = { url: string; method: string; headers: Record<string, string>; body: unknown };

/** `fetch` falso: guarda o que foi pedido e responde pelo caminho. */
function fake(routes: Record<string, unknown>, status = 200) {
  const sent: Sent[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    sent.push({
      url, method: init.method!, headers: init.headers as Record<string, string>,
      body: init.body ? JSON.parse(init.body as string) : undefined,
    });
    const path = url.replace("https://api.mercadopago.com", "");
    const key = Object.keys(routes).find((k) => path.startsWith(k));
    return new Response(JSON.stringify(key ? routes[key] : {}), { status });
  }) as unknown as typeof fetch;
  return { sent, fetchFn };
}

const input = { reference: "ref-1", reason: "ALXclips Starter", payerEmail: "a@b.com", cardToken: "card-secreto", amountMinor: 2990, backUrl: "https://x/app/planos" };

describe("chaves", () => {
  it("só liga com as duas", () => {
    expect(mpFromEnv({})).toBeNull();
    expect(mpFromEnv({ MP_ACCESS_TOKEN: "a" })).toBeNull();
    expect(mpFromEnv({ MP_PUBLIC_KEY: "p" })).toBeNull();
    expect(mpFromEnv({ MP_ACCESS_TOKEN: " a ", MP_PUBLIC_KEY: "p" })).toEqual({ accessToken: "a", publicKey: "p" });
  });
});

describe("cliente do Mercado Pago", () => {
  it("cria a assinatura autorizada, em reais, com a chave no cabeçalho", async () => {
    const f = fake({ "/preapproval": { id: "mp1", status: "authorized", external_reference: "ref-1" } });
    const r = await mpClient("chave-secreta", f.fetchFn).create(input);
    expect(r).toEqual({ id: "mp1", status: "authorized", externalReference: "ref-1" });
    expect(f.sent[0]).toMatchObject({ url: "https://api.mercadopago.com/preapproval", method: "POST" });
    expect(f.sent[0]!.headers.authorization).toBe("Bearer chave-secreta");
    expect(f.sent[0]!.body).toEqual({
      reason: "ALXclips Starter", external_reference: "ref-1", payer_email: "a@b.com", card_token_id: "card-secreto",
      status: "authorized", back_url: "https://x/app/planos",
      auto_recurring: { frequency: 1, frequency_type: "months", transaction_amount: 29.9, currency_id: "BRL" },
    });
  });

  it("lê as duas grafias de cancelada", async () => {
    for (const status of ["canceled", "cancelled"]) {
      const f = fake({ "/preapproval/mp1": { id: "mp1", status } });
      expect((await mpClient("k", f.fetchFn).get("mp1")).status).toBe("cancelled");
    }
  });

  it("acha a assinatura pela referência entre as do e-mail", async () => {
    const f = fake({ "/preapproval/search": { results: [{ id: "outra", status: "authorized", external_reference: "x" }, { id: "mp1", status: "authorized", external_reference: "ref-1" }] } });
    const mp = mpClient("k", f.fetchFn);
    expect((await mp.find("ref-1", "a+1@b.com"))!.id).toBe("mp1");
    expect(f.sent[0]!.url).toContain("payer_email=a%2B1%40b.com");
    expect(await mp.find("nada", "a@b.com")).toBeNull();
  });

  it("sem achar pelo e-mail, procura entre as mais recentes", async () => {
    const urls: string[] = [];
    const fetchFn = (async (url: string) => {
      urls.push(url);
      const results = url.includes("payer_email") ? [] : [{ id: "mp1", status: "authorized", external_reference: "ref-1" }];
      return new Response(JSON.stringify({ results }));
    }) as unknown as typeof fetch;
    expect((await mpClient("k", fetchFn).find("ref-1", "a@b.com"))!.id).toBe("mp1");
    expect(urls[1]).toContain("sort=date_created%3Adesc");
    expect(urls[1]).not.toContain("payer_email");
  });

  it("cancela e muda o valor", async () => {
    const f = fake({});
    const mp = mpClient("k", f.fetchFn);
    await mp.cancel("mp1");
    await mp.setAmount("mp1", 6990);
    expect(f.sent.map((s) => [s.method, s.url.split(".com")[1], s.body])).toEqual([
      ["PUT", "/preapproval/mp1", { status: "cancelled" }],
      ["PUT", "/preapproval/mp1", { auto_recurring: { transaction_amount: 69.9, currency_id: "BRL" } }],
    ]);
  });

  it("as cobranças vêm do pagamento; fatura ainda sem pagamento fica de fora", async () => {
    const f = fake({
      "/authorized_payments/search": { paging: { total: 3 }, results: [
        { debit_date: "2026-12-01T12:00:00Z", payment: { id: 11 } },
        { debit_date: "2027-01-01T12:00:00Z", payment: { id: 22 } },
        { debit_date: "2027-02-01T12:00:00Z" },
      ] },
      "/v1/payments/11": { status: "approved", transaction_amount: "24.50", date_approved: "2026-12-01T13:00:00Z" },
      "/v1/payments/22": { status: "canceled", transaction_amount: 24.5, date_approved: null },
    });
    expect(await mpClient("k", f.fetchFn).charges("mp1")).toEqual([
      { paymentId: "11", status: "approved", amountMinor: 2450, at: new Date("2026-12-01T13:00:00Z") },
      { paymentId: "22", status: "pending", amountMinor: 2450, at: new Date("2027-01-01T12:00:00Z") },
    ]);
  });

  it("busca todas as páginas de faturas", async () => {
    const urls: string[] = [];
    const fetchFn = (async (url: string) => {
      urls.push(url);
      if (url.includes("/v1/payments/")) return new Response(JSON.stringify({ status: "approved", transaction_amount: 1, date_approved: "2026-12-01T00:00:00Z" }));
      const offset = Number(new URL(url).searchParams.get("offset"));
      return new Response(JSON.stringify({ paging: { total: 2 }, results: [{ payment: { id: offset + 1 } }] }));
    }) as unknown as typeof fetch;
    expect((await mpClient("k", fetchFn).charges("mp1")).map((c) => c.paymentId)).toEqual(["1", "2"]);
  });

  it("reembolsa com chave que não deixa repetir", async () => {
    const f = fake({});
    await mpClient("k", f.fetchFn).refund("11");
    expect(f.sent[0]).toMatchObject({ method: "POST", url: "https://api.mercadopago.com/v1/payments/11/refunds" });
    expect(f.sent[0]!.headers["x-idempotency-key"]).toBe("refund-11");
  });

  it("recusa vira MpError com o código, sem vazar chave, cartão nem e-mail", async () => {
    const f = fake({ "/preapproval": { message: "invalid card-secreto for chave-secreta" } }, 400);
    const err = await mpClient("chave-secreta", f.fetchFn).create(input).catch((e) => e);
    expect(err).toBeInstanceOf(MpError);
    expect(err.status).toBe(400);
    expect(err.message).not.toMatch(/chave-secreta|card-secreto/);
    const g = fake({ "/preapproval/search": {} }, 500);
    const err2 = await mpClient("k", g.fetchFn).find("r", "a@b.com").catch((e) => e);
    expect(err2.message).not.toContain("b.com");
  });

  it("sem resposta é status 0", async () => {
    const down = (async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch;
    await expect(mpClient("k", down).ping()).rejects.toMatchObject({ status: 0 });
  });
});
