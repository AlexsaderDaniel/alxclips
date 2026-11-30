/** Cliente da API do Mercado Pago, só com o que as assinaturas usam. Chave, código do cartão e e-mail nunca entram nos erros. */
export type MpConfig = { accessToken: string; publicKey: string };

/** Sem as duas chaves o pagamento fica desligado. */
export function mpFromEnv(env: Record<string, string | undefined> = process.env): MpConfig | null {
  const accessToken = env.MP_ACCESS_TOKEN?.trim();
  const publicKey = env.MP_PUBLIC_KEY?.trim();
  return accessToken && publicKey ? { accessToken, publicKey } : null;
}

export type MpSubscription = { id: string; status: "pending" | "authorized" | "paused" | "cancelled"; externalReference: string | null };
export type MpCharge = { paymentId: string; status: "approved" | "rejected" | "refunded" | "charged_back" | "pending"; amountMinor: number; at: Date };
export type MpClient = {
  create(i: { reference: string; reason: string; payerEmail: string; cardToken: string; amountMinor: number; backUrl: string }): Promise<MpSubscription>;
  get(id: string): Promise<MpSubscription>;
  /** A assinatura criada com essa referência, para quando a resposta da criação se perdeu. */
  find(reference: string, payerEmail: string): Promise<MpSubscription | null>;
  cancel(id: string): Promise<void>;
  setAmount(id: string, amountMinor: number): Promise<void>;
  charges(id: string): Promise<MpCharge[]>;
  refund(paymentId: string): Promise<void>;
  ping(): Promise<void>;
};

/** `status` 0 = sem resposta (não dá para saber se o pedido valeu). */
export class MpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "MpError";
  }
}

const money = (minor: number) => ({ transaction_amount: minor / 100, currency_id: "BRL" });
const CHARGE = new Set(["approved", "rejected", "refunded", "charged_back"]);

type Json = Record<string, any>;

function subscription(r: Json): MpSubscription {
  const status = r.status === "canceled" || r.status === "cancelled" ? "cancelled" : r.status === "authorized" || r.status === "paused" ? r.status : "pending";
  return { id: String(r.id), status, externalReference: r.external_reference == null ? null : String(r.external_reference) };
}

export function mpClient(accessToken: string, fetchFn: typeof fetch = fetch, base = "https://api.mercadopago.com"): MpClient {
  async function call(method: string, path: string, body?: Json, extra: Record<string, string> = {}, timeoutMs = 10_000): Promise<Json> {
    const where = `${method} ${path.split("?")[0]}`; // sem a busca: ela leva o e-mail
    let res: Response;
    try {
      res = await fetchFn(base + path, {
        method,
        headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json", ...extra },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new MpError(0, `Mercado Pago sem resposta (${where})`);
    }
    const data = (await res.json().catch(() => null)) as Json | null;
    if (!res.ok) {
      let why = String(data?.message ?? "").slice(0, 200);
      for (const secret of [accessToken, body?.card_token_id, body?.payer_email]) if (secret) why = why.replaceAll(secret, "•");
      throw new MpError(res.status, `Mercado Pago ${res.status} (${where}) ${why}`.trim());
    }
    if (!data) throw new MpError(0, `Mercado Pago respondeu sem dados (${where})`);
    return data;
  }
  const one = (id: string) => `/preapproval/${encodeURIComponent(id)}`;

  return {
    async create(i) {
      return subscription(
        await call("POST", "/preapproval", {
          reason: i.reason, external_reference: i.reference, payer_email: i.payerEmail, card_token_id: i.cardToken,
          status: "authorized", back_url: i.backUrl,
          auto_recurring: { frequency: 1, frequency_type: "months", ...money(i.amountMinor) },
        }, {}, 30_000), // criar valida o cartão e pode demorar: desistir cedo deixa a assinatura sem dono
      );
    },
    async get(id) {
      return subscription(await call("GET", one(id)));
    },
    async find(reference, payerEmail) {
      // pelo e-mail e, se o Mercado Pago guardou outro, entre as mais recentes
      // shortcut: olha 50 de cada; com mais assinaturas novas por dia que isso, paginar
      for (const by of [`payer_email=${encodeURIComponent(payerEmail)}`, "sort=date_created%3Adesc"]) {
        const r = await call("GET", `/preapproval/search?${by}&limit=50`);
        const found = (r.results as Json[] | undefined)?.find((s) => s.external_reference === reference);
        if (found) return subscription(found);
      }
      return null;
    },
    async cancel(id) {
      await call("PUT", one(id), { status: "cancelled" });
    },
    async setAmount(id, amountMinor) {
      await call("PUT", one(id), { auto_recurring: money(amountMinor) });
    },
    async charges(id) {
      const invoices: Json[] = [];
      for (;;) {
        const page = await call("GET", `/authorized_payments/search?preapproval_id=${encodeURIComponent(id)}&offset=${invoices.length}`);
        const results = (page.results as Json[] | undefined) ?? [];
        invoices.push(...results);
        if (!results.length || invoices.length >= Number(page.paging?.total ?? 0)) break;
      }
      const charges: MpCharge[] = [];
      for (const invoice of invoices) {
        if (!invoice.payment?.id) continue;
        // o status que vale é o do pagamento (a fatura pode não refletir um reembolso feito no painel)
        const paymentId = String(invoice.payment.id);
        const p = await call("GET", `/v1/payments/${encodeURIComponent(paymentId)}`);
        charges.push({
          paymentId,
          status: CHARGE.has(p.status) ? (p.status as MpCharge["status"]) : "pending",
          amountMinor: Math.round(Number(p.transaction_amount) * 100),
          at: new Date(p.date_approved ?? invoice.debit_date ?? p.date_created),
        });
      }
      return charges;
    },
    async refund(paymentId) {
      await call("POST", `/v1/payments/${encodeURIComponent(paymentId)}/refunds`, {}, { "x-idempotency-key": `refund-${paymentId}` });
    },
    async ping() {
      await call("GET", "/preapproval/search?limit=1");
    },
  };
}
