const fmt = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Custo em dólar a partir de micro-USD: 3_000_000 vira "US$ 3,00". */
export const formatUsd = (microUsd: number): string => `US$ ${fmt.format(microUsd / 1_000_000)}`;

/** Receita a partir de centavos: 5000 vira "R$ 50,00". */
export const formatBrl = (minor: number): string => `R$ ${fmt.format(minor / 100)}`;

/** Câmbio usado só para comparar custo (US$) com receita (R$): estimativa, variável FX_USD_BRL. */
export const fxUsdBrl = (): number => {
  const v = Number(process.env.FX_USD_BRL);
  return Number.isFinite(v) && v > 0 ? v : 5;
};

/** Micro-USD em centavos de real, no câmbio acima. */
export const microUsdToBrlMinor = (micro: number): number => Math.round((micro / 1_000_000) * fxUsdBrl() * 100);

/** Centavos de real em micro-USD, no câmbio acima (para somar despesas em reais ao custo em dólar). */
export const brlMinorToMicroUsd = (minor: number): number => Math.round((minor / 100 / fxUsdBrl()) * 1_000_000);

/** 'AAAA-MM' em intervalo [início, fim) em UTC, mais o início do mês anterior e os dias do mês. */
/** Brasília é UTC−3 e não tem horário de verão desde 2019. */
const BRT_HOURS = 3;
/** O mês corrente ("AAAA-MM") no horário de Brasília. */
export const monthBr = (now: Date = new Date()): string => new Date(now.getTime() - BRT_HOURS * 3_600_000).toISOString().slice(0, 7);

export function monthRange(month: string): { start: Date; end: Date; prevStart: Date; days: number } {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  if (!m) throw new Error(`Mês inválido: "${month}" (use AAAA-MM)`);
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const start = new Date(Date.UTC(y, mo, 1, BRT_HOURS));
  const end = new Date(Date.UTC(y, mo + 1, 1, BRT_HOURS));
  return { start, end, prevStart: new Date(Date.UTC(y, mo - 1, 1, BRT_HOURS)), days: Math.round((end.getTime() - start.getTime()) / 86_400_000) };
}
