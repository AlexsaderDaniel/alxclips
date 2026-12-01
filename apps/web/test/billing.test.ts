import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { billingFromEnv, syncSubscription } from "@alx/billing";
import { setup, T, trialUser, row } from "../../../packages/billing/test/helpers";
import { handleBilling, handleCancel, handleRefund, handleSubscribe, type BillingView, type WebBillingDeps } from "../lib/billing";
import { handleMe } from "../lib/me";
import { sealSession, SESSION_COOKIE } from "../lib/session";

const SECRET = "s".repeat(40);
let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});
beforeEach(async () => {
  await pool.query("TRUNCATE users, auth_attempts CASCADE");
});
afterEach(() => vi.restoreAllMocks());

function world(o: Partial<WebBillingDeps> = {}) {
  const w = setup(pool);
  const captcha = { ok: true };
  const d: WebBillingDeps = {
    pool, secret: SECRET, billing: w.d, publicKey: "chave-publica", captcha: { siteKey: "site", secretKey: "segredo" },
    fetchFn: (async () => new Response(JSON.stringify({ success: captcha.ok }))) as unknown as typeof fetch,
    now: () => w.clock.now, ...o,
  };
  return { ...w, web: d, captcha };
}
async function req(userId: string | null, method = "GET", body?: unknown) {
  const headers: Record<string, string> = {};
  if (userId) headers.cookie = `${SESSION_COOKIE}=${await sealSession({ userId, role: "user" }, SECRET)}`;
  return new Request("http://x/api/subscriptions", { method, headers, body: body ? JSON.stringify(body) : undefined });
}
const PRICE: Record<string, number> = { starter: 2990, pro: 6990, editor: 11990, studio: 19990, business: 84990 };
const form = (o: Record<string, unknown> = {}) => ({ planId: "pro", cardToken: "tok-cartao", email: "pagador@exemplo.com", captcha: "c", amountMinor: PRICE[(o.planId as string) ?? "pro"], ...o });
const send = async (w: ReturnType<typeof world>, u: string, o: Record<string, unknown> = {}) => handleSubscribe(await req(u, "POST", form(o)), w.web);
const view = async (w: ReturnType<typeof world>, u: string) => (await (await handleBilling(await req(u), w.web)).json()) as BillingView;
const error = async (r: Response) => [r.status, ((await r.json()) as { error: string }).error];
async function paid(w: ReturnType<typeof world>, u: string, planId = "pro") {
  const { id } = (await (await send(w, u, { planId })).json()) as { id: string };
  const mpId = (await row(pool, id)).mp_id as string;
  w.mp.charge(mpId, "approved", w.clock.now);
  await syncSubscription(w.d, id);
  return { id, mpId };
}

describe("dependências do servidor", () => {
  it("sem as chaves fica desligado; o retorno só usa endereço https", () => {
    expect(billingFromEnv(pool, {})).toBeNull();
    const keys = { MP_ACCESS_TOKEN: "a", MP_PUBLIC_KEY: "p" };
    expect(billingFromEnv(pool, keys)!.backUrl).toBe("https://www.mercadopago.com.br");
    expect(billingFromEnv(pool, { ...keys, WEB_REDIRECT_URI: "http://localhost:3000/api/auth/callback" })!.backUrl).toBe("https://www.mercadopago.com.br");
    const live = billingFromEnv(pool, { ...keys, WEB_REDIRECT_URI: "https://site.com/api/auth/callback", LAUNCH_PROMO_FROM: "2026-12-03", LAUNCH_PROMO_UNTIL: "2026-12-10" })!;
    expect(live).toMatchObject({ backUrl: "https://site.com/app/planos", promoFrom: "2026-12-03", promoUntil: "2026-12-10" });
  });
});

describe("GET /api/subscriptions", () => {
  it("ligado: planos à venda e chaves públicas, nada de segredo", async () => {
    const w = world();
    const v = await view(w, await trialUser(pool));
    expect(v).toMatchObject({ enabled: true, publicKey: "chave-publica", siteKey: "site", allowed: true, current: null, processing: null, lastRejected: false });
    expect(v.offers.map((o) => o.planId)).toEqual(["starter", "pro", "editor", "studio", "business"]);
    expect(JSON.stringify(v)).not.toContain("segredo");
  });

  it("desligado sem chaves ou sem captcha; conta antiga não pode", async () => {
    for (const o of [{ billing: null }, { captcha: null }]) {
      expect(await view(world(o), await trialUser(pool))).toMatchObject({ enabled: false, publicKey: "", siteKey: "", offers: [] });
    }
    expect((await view(world(), await seedUser(pool))).allowed).toBe(false);
  });

  it("acompanha: processando, ativa, atrasada, cancelada e recusada", async () => {
    const w = world();
    const u = await trialUser(pool);
    const { id } = (await (await send(w, u)).json()) as { id: string };
    expect((await view(w, u)).processing).toMatchObject({ id, planId: "pro", planName: "Pro", status: "processing", amountMinor: 6990 });
    const mpId = (await row(pool, id)).mp_id as string;
    w.mp.charge(mpId, "approved", T);
    await syncSubscription(w.d, id);
    expect(await view(w, u)).toMatchObject({ processing: null, current: { id, status: "active", paidUntil: Date.parse("2027-01-01T12:00:00Z"), refundable: true } });
    w.clock.now = new Date("2027-01-02T12:00:00Z");
    expect((await view(w, u)).current).toMatchObject({ status: "late", endsAt: Date.parse("2027-01-04T12:00:00Z"), refundable: false });
    await handleCancel(await req(u, "DELETE"), id, w.web);
    w.clock.now = T;
    expect((await view(w, u)).current).toMatchObject({ status: "cancelled" });
    w.clock.now = new Date("2027-03-01T00:00:00Z");
    expect((await view(w, u)).current).toBeNull();

    const other = await trialUser(pool);
    w.clock.now = T;
    const s = (await (await send(w, other)).json()) as { id: string };
    w.mp.charge((await row(pool, s.id)).mp_id, "rejected", T);
    await syncSubscription(w.d, s.id);
    expect(await view(w, other)).toMatchObject({ current: null, processing: null, lastRejected: true });
  });

  it("/api/me mostra a renovação de quem assina e o fim de quem cancelou", async () => {
    const w = world();
    const u = await trialUser(pool);
    await paid(w, u);
    const me = async () => ((await (await handleMe(await req(u), { pool, secret: SECRET })).json()) as { plan: { endsAt: number | null; renewsAt: number | null } }).plan;
    // as datas do teste são futuras em relação ao relógio real
    await pool.query("UPDATE users SET plan_paid_until = now() + interval '20 days', plan_ends_at = now() + interval '23 days' WHERE id = $1", [u]);
    expect(await me()).toMatchObject({ endsAt: null, renewsAt: expect.any(Number) });
    await pool.query("UPDATE users SET plan_ends_at = plan_paid_until WHERE id = $1", [u]);
    expect(await me()).toMatchObject({ endsAt: expect.any(Number), renewsAt: null });
  });
});

describe("assinar", () => {
  it("202 e o preço é o do banco, mesmo que o navegador mande outro", async () => {
    const w = world();
    const res = await send(w, await trialUser(pool), { amount: 1, priceMinor: 1 });
    expect(res.status).toBe(202);
    expect(await res.json()).toMatchObject({ state: "pending" });
    expect([...w.mp.subs.values()][0]!.amountMinor).toBe(6990);
  });

  it("recusa cada caso com o texto combinado", async () => {
    const u = await trialUser(pool);
    expect(await error(await send(world({ billing: null }), u))).toEqual([503, "O pagamento ainda não está disponível."]);
    const w = world();
    for (const bad of [{ email: "x" }, { email: `${"a".repeat(250)}@b.com` }, { cardToken: "" }, { cardToken: "t".repeat(201) }, { planId: 3 }]) {
      expect(await error(await send(w, u, bad))).toEqual([422, "Confira os dados do cartão e tente de novo."]);
    }
    w.captcha.ok = false;
    expect(await error(await send(w, u))).toEqual([422, "Confirme que você não é um robô."]);
    w.captcha.ok = true;
    expect(await error(await send(w, u, { planId: "teste", amountMinor: 1 }))).toEqual([422, "Esse plano não está disponível."]);
    expect(await error(await send(w, await seedUser(pool)))).toEqual([403, "Sua conta não pode assinar. Fale com a gente."]);
    w.mp.fail("create", 400);
    expect(await error(await send(w, u))).toEqual([422, "O cartão foi recusado. Confira os dados ou use outro."]);
    w.mp.fail("create", 401);
    expect(await error(await send(w, u))).toEqual([502, "O Mercado Pago não respondeu. Nada foi cobrado; tente de novo mais tarde."]);
  });

  it("preço diferente do que a pessoa viu: avisa e não cobra", async () => {
    const w = world();
    const u = await trialUser(pool);
    expect(await error(await send(w, u, { amountMinor: 1 }))).toEqual([409, "O preço mudou. Confira o novo valor e tente de novo."]);
    for (const amountMinor of [undefined, "6990", 69.9]) expect((await send(w, u, { amountMinor })).status).toBe(422);
    expect(w.mp.subs.size).toBe(0);
  });

  it("já processando e mesmo plano", async () => {
    const w = world();
    const u = await trialUser(pool);
    await send(w, u);
    expect(await error(await send(w, u))).toEqual([409, "Já há um pagamento em processamento."]);
    const v = await trialUser(pool);
    await paid(w, v);
    expect(await error(await send(w, v))).toEqual([409, "Você já tem esse plano."]);
  });

  it("a 6ª tentativa do dia é barrada antes de chegar ao Mercado Pago", async () => {
    const w = world();
    const u = await trialUser(pool);
    for (let i = 0; i < 5; i++) {
      w.mp.fail("create", 400);
      expect((await send(w, u)).status).toBe(422);
    }
    expect(await error(await send(w, u))).toEqual([429, "Muitas tentativas hoje. Tente de novo amanhã."]);
    expect(w.mp.calls.filter((c) => c.startsWith("create"))).toHaveLength(5);
    w.clock.now = new Date(T.getTime() + 25 * 3600_000);
    expect((await send(w, u)).status).toBe(202);
  });

  it("o código do cartão não aparece na resposta nem no log", async () => {
    const logs: string[] = [];
    for (const m of ["log", "error", "warn"] as const) vi.spyOn(console, m).mockImplementation((...a) => void logs.push(a.join(" ")));
    const w = world();
    w.d.log = (l) => logs.push(l);
    const u = await trialUser(pool);
    w.mp.fail("create", 400);
    const body = await (await send(w, u)).text();
    expect(body + logs.join("\n")).not.toContain("tok-cartao");
  });
});

describe("cancelar e reembolsar", () => {
  it("sem sessão => 401 nas quatro", async () => {
    const w = world();
    const anon = await req(null, "POST", form());
    expect((await handleBilling(await req(null), w.web)).status).toBe(401);
    expect((await handleSubscribe(anon, w.web)).status).toBe(401);
    expect((await handleCancel(await req(null, "DELETE"), "x", w.web)).status).toBe(401);
    expect((await handleRefund(await req(null, "POST"), "x", w.web)).status).toBe(401);
  });

  it("assinatura de outra pessoa não existe para você", async () => {
    const w = world();
    const owner = await trialUser(pool);
    const { id, mpId } = await paid(w, owner);
    const intruder = await trialUser(pool);
    for (const target of [id, "nao-e-uuid"]) {
      expect(await error(await handleCancel(await req(intruder, "DELETE"), target, w.web))).toEqual([404, "Assinatura não encontrada."]);
      expect(await error(await handleRefund(await req(intruder, "POST"), target, w.web))).toEqual([404, "Assinatura não encontrada."]);
    }
    expect(w.mp.subs.get(mpId)!.status).toBe("authorized");
  });

  it("cancela; com o Mercado Pago fora, avisa que nada mudou", async () => {
    const w = world();
    const u = await trialUser(pool);
    const { id } = await paid(w, u);
    w.mp.fail("cancel", 0);
    expect(await error(await handleCancel(await req(u, "DELETE"), id, w.web))).toEqual([502, "O Mercado Pago não respondeu. Nada mudou; tente de novo."]);
    expect((await row(pool, id)).status).toBe("active");
    expect((await handleCancel(await req(u, "DELETE"), id, w.web)).status).toBe(200);
    expect((await row(pool, id)).status).toBe("cancelled");
  });

  it("reembolso: ok, falha e fora do prazo", async () => {
    const w = world();
    const u = await trialUser(pool);
    const { id } = await paid(w, u);
    w.mp.fail("cancel", 0);
    expect(await error(await handleRefund(await req(u, "POST"), id, w.web))).toEqual([502, "O Mercado Pago não respondeu. Nada mudou; tente de novo."]);
    w.mp.fail("refund", 500);
    expect(await error(await handleRefund(await req(u, "POST"), id, w.web))).toEqual([502, "A cobrança foi cancelada, mas o reembolso falhou. Escreva para contato@alxclips.online."]);
    expect((await handleRefund(await req(u, "POST"), id, w.web)).status).toBe(200);
    expect(await error(await handleRefund(await req(u, "POST"), id, w.web))).toEqual([422, "O reembolso pelo site vale só nos 7 primeiros dias da primeira assinatura."]);
  });
});
