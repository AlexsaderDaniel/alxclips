/**
 * O relatório que o dono manda ao Claude quando algo quebra. Sai do servidor por e-mail: passa inteiro por
 * `sanitize`, que erra para o lado de apagar demais.
 */
import type { HealthCheck } from "./health";
import type { Entry } from "./vigia";

/** Variáveis do .env cujo valor nunca pode aparecer. */
const SECRET_NAMES = /KEY|SECRET|TOKEN|PASSWORD|DATABASE_URL|EMAIL|MAIL|IDS|HEALTHCHECK/;

const RULES: [RegExp, string][] = [
  [/\b[a-z][a-z0-9+.-]*:\/\/[^\s/@]+:[^\s/@]+@\S+/gi, "<url>"],
  [/(https?:\/\/[^\s?]+)\?\S+/gi, "$1?<...>"],
  [/(twitch\.tv\/)[A-Za-z0-9_]+/gi, "$1<canal>"],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+/g, "<email>"],
  [/(^|[\s(])@[A-Za-z0-9_]{3,25}(?![\w/])/gm, "$1@<canal>"],
  [/\bbearer\s+\S+/gi, "Bearer <segredo>"],
  [/\b(password|passwd|senha|secret|token|api[_-]?key|authorization)(\s*[=:]\s*)(?!<)\S+/gi, "$1$2<segredo>"],
  [/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "<id>"],
  [/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "<ip>"],
  // IPv6 inteiro ou abreviado com "::" (um horário como 14:05:03 não casa)
  [/\b(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}\b|\b(?:[0-9a-f]{1,4}:){1,7}:(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4})*)?/gi, "<ip>"],
];

export function sanitize(text: string, env: Record<string, string | undefined>): string {
  let out = text;
  for (const [name, value] of Object.entries(env)) {
    if (value && value.length >= 6 && SECRET_NAMES.test(name)) out = out.split(value).join("<segredo>");
  }
  for (const [pattern, to] of RULES) out = out.replace(pattern, to);
  // sequência longa com letra e número é quase sempre chave
  return out.replace(/[A-Za-z0-9_+=-]{24,}/g, (m) => (/\d/.test(m) && /[A-Za-z]/.test(m) ? "<segredo>" : m));
}

const STATE = { ok: "ok", warn: "atenção", down: "parado" } as const;

export function buildReport(r: { now: Date; open: Entry[]; checks: HealthCheck[]; machine: string; logs: string; env: Record<string, string | undefined> }): string {
  return sanitize(
    [
      "# Relatório do vigia do ALXclips",
      `Gerado em ${r.now.toISOString()}.`,
      "## O que parou",
      ...r.open.map((e) => `- ${e.label}: ${e.detail} (desde ${e.since})`),
      "## Todas as checagens",
      ...r.checks.map((c) => `- ${c.label} (${c.id}): ${STATE[c.state]}. ${c.detail}`),
      "## Máquina",
      r.machine,
      "## Últimas linhas dos serviços",
      "```",
      r.logs,
      "```",
    ].join("\n"),
    r.env,
  );
}
