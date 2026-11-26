type Price = { unit: string; unitCostUsd: number };

function fromEnv(name: string, fallback: number): number {
  const v = Number(process.env[name]);
  return process.env[name] !== undefined && Number.isFinite(v) && v >= 0 ? v : fallback;
}

/**
 * Preço de cada unidade de uso. **Sem VPS contratada não há custo real**, então o padrão é zero: as unidades (horas de monitor, segundos de corte
 * e de render) continuam sendo medidas e gravadas, mas não viram dinheiro inventado no Financeiro. Quando houver servidor, defina no `.env`
 * o custo real de cada unidade (MONITOR_HOUR_COST_USD, CUT_SECOND_COST_USD, RENDER_SECOND_COST_USD), calculado a partir da fatura.
 */
export function priceOf(provider: string, service: string): Price {
  const key = `${provider}:${service}`;
  switch (key) {
    case "vps:monitor_hour":
      return { unit: "hour", unitCostUsd: fromEnv("MONITOR_HOUR_COST_USD", 0) };
    case "vps:render_second":
      return { unit: "second", unitCostUsd: fromEnv("RENDER_SECOND_COST_USD", 0) };
    case "vps:cut_second":
      return { unit: "second", unitCostUsd: fromEnv("CUT_SECOND_COST_USD", 0) };
    default:
      throw new Error(`Sem preço para ${key}`);
  }
}
