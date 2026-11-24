import type { Pool } from "pg";
import { evaluateLimits } from "@alx/admin";

/** Avalia os limites de custo a cada minuto (alerta e pausa). Devolve a função que encerra o laço. */
export function startLimitsJob(pool: Pool, log: (l: string) => void = () => undefined, everyMs = 60_000): () => void {
  const tick = () =>
    evaluateLimits(pool, new Date())
      .then((r) => (r.alerts || r.pauses) && log(`limites: ${r.alerts} alerta(s), ${r.pauses} pausa(s) novas`))
      .catch((err) => log(`limites: erro ${(err as Error).message}`));
  const t = setInterval(tick, everyMs);
  return () => clearInterval(t);
}
