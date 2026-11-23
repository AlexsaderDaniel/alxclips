type Price = { unit: string; unitCostUsd: number };

function fromEnv(name: string, fallback: number): number {
  const v = Number(process.env[name]);
  return process.env[name] !== undefined && Number.isFinite(v) && v >= 0 ? v : fallback;
}

/** Preços de lista. Valores iniciais a medir no beta; as variáveis de ambiente têm prioridade. */
export function priceOf(provider: string, service: string): Price {
  const key = `${provider}:${service}`;
  switch (key) {
    case "vps:monitor_hour":
      return { unit: "hour", unitCostUsd: fromEnv("MONITOR_HOUR_COST_USD", 0.01) };
    case "vps:render_second":
      return { unit: "second", unitCostUsd: fromEnv("RENDER_SECOND_COST_USD", 0.0005) };
    case "vps:cut_second":
      return { unit: "second", unitCostUsd: fromEnv("CUT_SECOND_COST_USD", 0.0002) };
    default:
      throw new Error(`Sem preço para ${key}`);
  }
}
