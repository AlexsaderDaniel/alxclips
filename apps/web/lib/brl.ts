/** "29", "29,90", "29.90", "1.234,56" ou "R$ 29,90" em reais; NaN para o resto (valor de dinheiro não se adivinha). */
export function parseBrl(text: string): number {
  const t = text.replace(/R\$|\s/g, "");
  const thousands = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t);
  if (!thousands && !/^\d+([.,]\d{1,2})?$/.test(t)) return NaN;
  return Number((thousands ? t.replace(/\./g, "") : t).replace(",", "."));
}

/** O mesmo valor em centavos; undefined se não for um valor. */
export function toMinor(text: string): number | undefined {
  const v = parseBrl(text);
  return Number.isNaN(v) ? undefined : Math.round(v * 100);
}

/** O que o campo de dinheiro mostra enquanto a pessoa digita: os números entram pelos centavos ("2990" = R$ 29,90). */
export function maskBrl(text: string): string {
  // 9 algarismos: até R$ 9.999.999,99, dentro do que o servidor aceita
  const digits = text.replace(/\D/g, "").replace(/^0+/, "").slice(0, 9);
  return digits ? (Number(digits) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "";
}
