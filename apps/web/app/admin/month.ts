/** Mês da consulta (?mes=AAAA-MM); sem valor válido, o mês corrente em UTC. */
export function currentMonth(param?: string): string {
  if (param && /^\d{4}-(0[1-9]|1[0-2])$/.test(param)) return param;
  return new Date().toISOString().slice(0, 7);
}

/** Anda `n` meses (negativo = para trás) a partir de AAAA-MM. */
export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

/** Os `n` meses até `month`, do mais novo ao mais antigo. */
export const lastMonths = (month: string, n: number): string[] => Array.from({ length: n }, (_, i) => shiftMonth(month, -i));

/** "novembro de 2026". */
export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
}
