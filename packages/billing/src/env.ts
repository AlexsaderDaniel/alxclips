import type { Pool } from "pg";
import { mpClient, mpFromEnv } from "./mp";
import type { BillingDeps } from "./rules";

/** As dependências reais, para o site e o worker. Null = pagamento desligado (faltam as chaves). */
export function billingFromEnv(pool: Pool, env: Record<string, string | undefined> = process.env, log: (line: string) => void = console.log): BillingDeps | null {
  const keys = mpFromEnv(env);
  if (!keys) return null;
  // o Mercado Pago só aceita retorno em https; no PC vai a página dele
  const site = env.WEB_REDIRECT_URI?.startsWith("https://") ? new URL(env.WEB_REDIRECT_URI).origin : null;
  return {
    pool, mp: mpClient(keys.accessToken), now: () => new Date(),
    backUrl: site ? `${site}/app/planos` : "https://www.mercadopago.com.br",
    promoFrom: env.LAUNCH_PROMO_FROM?.trim() || undefined, promoUntil: env.LAUNCH_PROMO_UNTIL?.trim() || undefined, log,
  };
}
