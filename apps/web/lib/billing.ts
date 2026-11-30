/** Assinaturas pela tela Planos. As regras ficam em @alx/billing; aqui só sessão, validação e os textos de erro. */
import type { Pool } from "pg";
import {
  billingFromEnv, cancelSubscription, MpError, mpFromEnv, offers, refundEligible, refundSubscription, subscribe,
  type BillingDeps, type Offer,
} from "@alx/billing";
import { reserve } from "./attempts";
import { verifyCaptcha } from "./captcha";
import { emailFromEnv } from "./config";
import { CONTACT_EMAIL } from "./contact";
import { guard, isUuid, json, readJson } from "./http";
import { clientIp } from "./rate-limit";
import { requireUser } from "./session";

export type WebBillingDeps = {
  pool: Pool;
  secret?: string;
  /** Null = faltam as chaves do Mercado Pago. */
  billing: BillingDeps | null;
  publicKey: string;
  captcha: { siteKey: string; secretKey: string } | null;
  fetchFn?: typeof fetch;
  now?: () => Date;
};

export type SubscriptionView = {
  id: string; planId: string; planName: string; status: "processing" | "active" | "late" | "cancelled";
  amountMinor: number; fullAmountMinor: number; paidUntil: number | null; endsAt: number | null; refundable: boolean;
};
export type BillingView = {
  enabled: boolean; publicKey: string; siteKey: string; allowed: boolean; offers: Offer[];
  current: SubscriptionView | null; processing: SubscriptionView | null; lastRejected: boolean;
};

export function billingDepsFromEnv(pool: Pool): WebBillingDeps {
  return { pool, billing: billingFromEnv(pool), publicKey: mpFromEnv()?.publicKey ?? "", captcha: emailFromEnv() };
}

const NO_ANSWER = "O Mercado Pago não respondeu. Nada mudou; tente de novo.";
const OFF = "O pagamento ainda não está disponível.";
const REFUSALS = {
  unavailable_plan: [422, "Esse plano não está disponível."],
  not_allowed: [403, "Sua conta não pode assinar. Fale com a gente."],
  processing: [409, "Já há um pagamento em processamento."],
  same_plan: [409, "Você já tem esse plano."],
  price_changed: [409, "O preço mudou. Confira o novo valor e tente de novo."],
  card_refused: [422, "O cartão foi recusado. Confira os dados ou use outro."],
  unavailable: [502, "O Mercado Pago não respondeu. Nada foi cobrado; tente de novo mais tarde."],
} as const;
const fail = (status: number, error: string) => json(status, { error });

async function viewOf(d: BillingDeps, r: Record<string, any>): Promise<SubscriptionView> {
  const now = d.now();
  const status = r.status === "active" ? (r.paid_until < now ? "late" : "active") : r.status === "cancelled" ? "cancelled" : "processing";
  return {
    id: r.id, planId: r.plan_id, planName: r.name, status, amountMinor: r.amount_minor, fullAmountMinor: r.full_amount_minor,
    paidUntil: r.paid_until?.getTime() ?? null, endsAt: r.ends_at?.getTime() ?? null, refundable: await refundEligible(d.pool, r.id, now),
  };
}

export function handleBilling(req: Request, d: WebBillingDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    const user = (await d.pool.query("SELECT u.subscription_id, p.kind FROM users u JOIN plans p ON p.id = u.plan_id WHERE u.id = $1", [s.userId])).rows[0];
    const allowed = user.kind !== "legacy";
    const b = d.billing;
    if (!b || !d.captcha) {
      return json(200, { enabled: false, publicKey: "", siteKey: "", allowed, offers: [], current: null, processing: null, lastRejected: false } satisfies BillingView);
    }
    const subs = (
      await d.pool.query(
        `SELECT s.*, p.name, CASE WHEN u.subscription_id = s.id THEN u.plan_ends_at END AS ends_at, COALESCE(u.subscription_id = s.id, false) AS governs
         FROM subscriptions s JOIN plans p ON p.id = s.plan_id JOIN users u ON u.id = s.user_id
         WHERE s.user_id = $1 ORDER BY s.created_at DESC`,
        [s.userId],
      )
    ).rows;
    // a que manda no plano some da tela quando o período pago de uma cancelada acaba
    const current = subs.find((r) => r.governs && (r.status === "active" || r.paid_until > b.now()));
    const processing = subs.find((r) => r.status === "creating" || r.status === "pending");
    return json(200, {
      enabled: true, publicKey: d.publicKey, siteKey: d.captcha.siteKey, allowed,
      offers: await offers(b, s.userId),
      current: current ? await viewOf(b, current) : null,
      processing: processing ? await viewOf(b, processing) : null,
      lastRejected: subs[0]?.status === "cancelled" && subs[0].end_reason === "rejected",
    } satisfies BillingView);
  });
}

export function handleSubscribe(req: Request, d: WebBillingDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    if (!d.billing || !d.captcha) return fail(503, OFF);
    const b = await readJson(req);
    const text = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max;
    const price = b?.amountMinor; // o preço que a tela mostrou; quem cobra é o do banco
    if (!b || !text(b.planId, 40) || !text(b.cardToken, 200) || !text(b.email, 254) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email) || !Number.isInteger(price)) {
      return fail(422, "Confira os dados do cartão e tente de novo.");
    }
    if (!(await verifyCaptcha(b.captcha, clientIp(req), d.captcha.secretKey, d.fetchFn))) return fail(422, "Confirme que você não é um robô.");
    const limit = [{ key: `assinar:${s.userId}`, max: 5, windowMs: 24 * 3600_000 }];
    if (!(await reserve(d.pool, limit, d.now?.() ?? new Date()))) return fail(429, "Muitas tentativas hoje. Tente de novo amanhã.");
    const r = await subscribe(d.billing, { userId: s.userId, planId: b.planId, cardToken: b.cardToken, payerEmail: b.email, expectedAmountMinor: price as number });
    if (!r.ok) {
      const [status, error] = REFUSALS[r.reason];
      return fail(status, error);
    }
    return json(202, { id: r.id, state: r.state });
  });
}

/** A sessão, a assinatura (só a da própria pessoa) e o Mercado Pago ligado; senão, a resposta de erro. */
async function own(req: Request, id: string, d: WebBillingDeps): Promise<BillingDeps | Response> {
  const s = await requireUser(req, d);
  const found = isUuid(id) && (await d.pool.query("SELECT 1 FROM subscriptions WHERE id = $1 AND user_id = $2", [id, s.userId])).rowCount;
  if (!found) return fail(404, "Assinatura não encontrada.");
  return d.billing ?? fail(503, OFF);
}

const answered = async (fn: () => Promise<Response>): Promise<Response> => {
  try {
    return await fn();
  } catch (err) {
    if (!(err instanceof MpError)) throw err;
    console.error(err.message);
    return fail(502, NO_ANSWER);
  }
};

export function handleCancel(req: Request, id: string, d: WebBillingDeps): Promise<Response> {
  return guard(async () => {
    const b = await own(req, id, d);
    if (b instanceof Response) return b;
    return answered(async () => {
      await cancelSubscription(b, id, "user");
      return json(200, { ok: true });
    });
  });
}

export function handleRefund(req: Request, id: string, d: WebBillingDeps): Promise<Response> {
  return guard(async () => {
    const b = await own(req, id, d);
    if (b instanceof Response) return b;
    return answered(async () => {
      const r = await refundSubscription(b, id);
      if (r === "ok") return json(200, { ok: true });
      return r === "not_eligible"
        ? fail(422, "O reembolso pelo site vale só nos 7 primeiros dias da primeira assinatura.")
        : fail(502, `A cobrança foi cancelada, mas o reembolso falhou. Escreva para ${CONTACT_EMAIL}.`);
    });
  });
}
