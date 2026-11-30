/**
 * Quando o vigia avisa o dono (docs/superpowers/specs/2026-11-30-vigia-e-avisos-design.md). Só as regras: checagens,
 * envio, sinal de fora e relatório entram como funções. Roda a cada 5 minutos por scripts/vigia.ts.
 */
import type { HealthCheck } from "./health";

export type Mail = { subject: string; text: string; attachment?: { filename: string; content: string } };
/** O que o vigia lembra de uma checagem. `open` = problema confirmado; `told` = o dono sabe que está aberto. */
export type Entry = { label: string; detail: string; bad: number; good: number; open: boolean; told: boolean; since: string };
export type VigiaState = { checks: Record<string, Entry>; lastMail?: string; day?: string; sent: number; week?: string };
export type VigiaDeps = {
  checks: () => Promise<HealthCheck[]>;
  /** Null = sem e-mail configurado. */
  send: ((mail: Mail) => Promise<void>) | null;
  /** Sinal de vida ao vigia de fora; `fail` pede que ele avise o dono. */
  ping: (fail: boolean) => Promise<void>;
  report: (open: Entry[], checks: HealthCheck[]) => Promise<string>;
  now: Date;
};

export const emptyState = (): VigiaState => ({ checks: {}, sent: 0 });

/** Duas conferências seguidas confirmam o problema, e duas boas confirmam que voltou. */
const CONFIRM = 2;
const REMIND_MS = 12 * 3600_000;
/** O Resend grátis dá 100 por dia, que também servem ao cadastro. */
const DAILY_MAX = 10;
/** Itens em que "atenção" já é problema; nos outros só "parado". */
const WARN_COUNTS = new Set(["disk", "memory", "backup", "cert"]);

const HINTS: Record<string, string> = {
  site: "As pessoas podem não estar conseguindo abrir o site.",
  worker: "Enquanto durar, nenhuma live é gravada.",
  mercadopago: "Quem tentar assinar pode não conseguir.",
  backup: "Não deixe acumular: sem cópia nova, um problema no servidor perde mais dados.",
  disk: "Com o disco cheio o site e as gravações param.",
};

const local = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", ...o }).format(d);
const when = (iso: string) => local(new Date(iso), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(",", "");

/** "AAAA-MM-DD" e hora em São Paulo, e se é segunda-feira. */
function saoPaulo(now: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour), time: `${parts.hour}${parts.minute}`, monday: parts.weekday === "Mon" };
}

const line = (e: Entry) => `- ${e.label}: ${e.detail} (desde ${when(e.since)})`;

function alert(news: [string, Entry][], back: Entry[], still: Entry[]): Mail {
  const names = (list: Entry[]) => list.map((e) => e.label).join(", ");
  const fresh = news.map(([, e]) => e);
  const subject = fresh.length
    ? `ALXclips: problema em ${names(fresh)}`
    : back.length
      ? `ALXclips: voltou ao normal: ${names(back)}`
      : `ALXclips: ainda com problema em ${names(still)}`;
  const blocks: string[] = [];
  if (news.length) {
    blocks.push(["Parou ou precisa de atenção:", ...news.map(([id, e]) => (HINTS[id] ? `${line(e)}\n  ${HINTS[id]}` : line(e)))].join("\n"));
    blocks.push("O que fazer: mande o relatório em anexo para o Claude.");
  }
  if (back.length) blocks.push(["Voltou ao normal:", ...back.map((e) => `- ${e.label}`)].join("\n"));
  if (still.length) blocks.push(["Continua com problema:", ...still.map(line)].join("\n"));
  return { subject, text: blocks.join("\n\n") };
}

function summary(open: Entry[], checks: HealthCheck[]): Mail {
  return {
    subject: `ALXclips: resumo da semana, ${open.length ? "há problema em aberto" : "tudo em ordem"}`,
    text: [
      open.length ? ["Em aberto:", ...open.map(line)].join("\n") : "Nenhum problema em aberto.",
      ["Agora:", ...checks.map((c) => `- ${c.label}: ${c.detail}`)].join("\n"),
      "Este resumo sai toda segunda. Se ele não chegar, o vigia pode estar parado.",
    ].join("\n\n"),
  };
}

export async function runVigia(state: VigiaState, d: VigiaDeps): Promise<VigiaState> {
  const results = await d.checks();
  const checks: Record<string, Entry> = { ...state.checks };
  for (const c of results) {
    const e = { ...(checks[c.id] ?? { bad: 0, good: 0, open: false, told: false, since: d.now.toISOString() }), label: c.label, detail: c.detail };
    if (c.state === "down" || (c.state === "warn" && WARN_COUNTS.has(c.id))) {
      if (!e.bad && !e.open) e.since = d.now.toISOString();
      e.bad++;
      e.good = 0;
      e.open ||= e.bad >= CONFIRM;
    } else {
      e.good++;
      e.bad = 0;
      if (e.good >= CONFIRM) e.open = false;
    }
    checks[c.id] = e;
  }
  const all = Object.entries(checks);
  const open = all.map(([, e]) => e).filter((e) => e.open);
  const news = all.filter(([, e]) => e.open && !e.told);
  const back = all.map(([, e]) => e).filter((e) => e.told && !e.open);
  const due = !state.lastMail || d.now.getTime() - Date.parse(state.lastMail) >= REMIND_MS;
  const still = due ? open.filter((e) => e.told) : [];

  const sp = saoPaulo(d.now);
  const today = d.now.toISOString().slice(0, 10); // o dia da cota do Resend é UTC
  const next: VigiaState = { ...state, checks, day: today, sent: state.day === today ? state.sent : 0 };
  const alerting = news.length + back.length + still.length > 0;
  // um problema ainda por confirmar adia o resumo: ele não pode dizer "tudo em ordem" no meio de uma falha
  const unsure = all.some(([, e]) => e.bad > 0 && !e.open);
  const weekly = !alerting && !unsure && sp.monday && sp.hour >= 9 && state.week !== sp.date;
  let failed = false;
  if (alerting || weekly) {
    const mail = alerting ? alert(news, back, still) : summary(open, results);
    if (news.length) {
      const content = await d.report(open, results).catch((err) => (console.error(`vigia: relatório: ${(err as Error).message}`), null));
      if (content !== null) mail.attachment = { filename: `relatorio-${sp.date.replaceAll("-", "")}-${sp.time}.md`, content };
    }
    try {
      if (!d.send) throw new Error("e-mail não configurado");
      if (next.sent >= DAILY_MAX) throw new Error("limite de e-mails do dia");
      await d.send(mail);
      next.sent++;
      if (weekly) next.week = sp.date;
      else {
        next.lastMail = d.now.toISOString();
        for (const e of Object.values(checks)) e.told = e.open;
      }
    } catch (err) {
      console.error(`vigia: aviso não enviado: ${(err as Error).message}`);
      // só um problema sem aviso faz o vigia de fora chamar o dono (um "voltou" ou o resumo esperam a próxima rodada)
      failed = news.length + still.length > 0;
    }
  }
  await d.ping(failed).catch((err) => console.error(`vigia: sinal de fora: ${(err as Error).message}`));
  return next;
}
