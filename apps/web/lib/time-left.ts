/** Quanto falta para um arquivo ser apagado, em palavras (sempre arredondando para baixo, para não prometer mais tempo). */
export function timeLeft(expiresAt: number, now: number = Date.now()): string {
  const min = (expiresAt - now) / 60_000;
  if (min <= 0) return "saindo agora";
  if (min < 60) return `some em ${Math.max(1, Math.floor(min))} min`;
  if (min < 48 * 60) return `some em ${Math.floor(min / 60)} h`;
  return `some em ${Math.floor((min + 1) / 1440)} dias`;
}
