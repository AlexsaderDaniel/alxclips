/** Teto "redondo" do eixo: o menor 1, 2 ou 5 vezes uma potência de 10 que cobre o valor. Sem dados (0, negativo ou inválido), 100. */
export function niceMax(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return 100;
  const exp = 10 ** Math.floor(Math.log10(v));
  const f = v / exp;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * exp;
}

/** Marcas do eixo: zero, metade e o teto. */
export const ticksFor = (max: number): number[] => [0, max / 2, max];
