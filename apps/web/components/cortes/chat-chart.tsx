/** Números do chat em volta do corte (linha de base, pico) usados pela faixa de ajuste e pelo texto do motivo. */
export const fmtNum = (v: number): string => String(Math.round(v * 10) / 10).replace(".", ",");

export function chatStats(series: number[]) {
  const sorted = [...series].sort((a, b) => a - b);
  const base = Math.max(0.5, sorted[Math.floor(sorted.length * 0.4)] ?? 0);
  const peak = Math.max(...series);
  return { base, peak, ratio: peak / base, pk: series.indexOf(peak) };
}
