import { syncDue, type BillingDeps } from "@alx/billing";

/** Pergunta ao Mercado Pago o que mudou nas assinaturas, uma rodada por vez. Devolve a função que encerra o laço. */
export function startBillingJob(d: BillingDeps | null, everyMs = 60_000): () => void {
  if (!d) return () => undefined;
  let busy = false;
  const tick = () => {
    if (busy) return;
    busy = true;
    syncDue(d)
      .catch((err) => d.log?.(`erro ao consultar as assinaturas: ${(err as Error).message}`))
      .finally(() => (busy = false));
  };
  tick();
  const t = setInterval(tick, everyMs);
  return () => clearInterval(t);
}
