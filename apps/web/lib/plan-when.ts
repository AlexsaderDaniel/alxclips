const HOUR = 3_600_000;
const day = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" });

type Row = { plan: string; planStartedAt: string | null; planEndsAt: string | null; subscription: string | null };

/** O pedaço depois de "Plano X" na tela Usuários: quanto falta, quando acabou ou por que ainda não começou. */
export function planWhen(u: Row, now: Date = new Date()): string {
  if (u.plan === "teste" && !u.planStartedAt) return " · teste não começou (falta conectar a Twitch)";
  // assinatura em dia renova sozinha: a data guardada inclui a tolerância e confundiria
  if (!u.planEndsAt || u.subscription === "active") return "";
  const ends = new Date(u.planEndsAt);
  const left = ends.getTime() - now.getTime();
  if (left <= 0) return ` · encerrado em ${day(ends)}`;
  const days = Math.ceil(left / (24 * HOUR));
  const hours = Math.floor(left / HOUR);
  const text = left >= 24 * HOUR ? `${days === 1 ? "falta 1 dia" : `faltam ${days} dias`}` : hours < 1 ? "falta menos de 1 h" : `faltam ${hours} h`;
  return ` · ${text} (até ${day(ends)})`;
}
