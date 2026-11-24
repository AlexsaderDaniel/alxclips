/** Mês da consulta (?mes=AAAA-MM); sem valor válido, o mês corrente em UTC. */
export function currentMonth(param?: string): string {
  if (param && /^\d{4}-(0[1-9]|1[0-2])$/.test(param)) return param;
  return new Date().toISOString().slice(0, 7);
}
