import type { Pool } from "pg";
import type { StartResult } from "@alx/worker/monitor/start";
import { guard, isUuid, json, readJson } from "./http";
import { requireUser } from "./session";

export type MonitorDeps = { pool: Pool; secret?: string };
export type StartMonitorDeps = MonitorDeps & { start: (userId: string, link: string) => Promise<StartResult> };

const MESSAGES: Record<string, { status: number; text: string }> = {
  link_invalido: { status: 422, text: "Esse link não é de um canal da Twitch." },
  canal_inexistente: { status: 422, text: "Não encontramos esse canal na Twitch." },
  limite: { status: 409, text: "Você atingiu o limite de monitores do seu plano ou já está monitorando esse canal." },
  modo_b_desativado: { status: 503, text: "O monitoramento por buffer está desativado neste ambiente." },
  limite_de_custo: { status: 403, text: "Monitoramento pausado por limite de custo. Fale com o administrador." },
  modo_a_indisponivel: { status: 403, text: "O modo de clipe oficial só vale para o seu próprio canal, depois de conectá-lo." },
};

const LIMIT_DETAIL: Record<string, string> = {
  suspended: "Sua conta está suspensa.",
  max_concurrent: "Você já está usando todos os monitores do seu plano.",
  no_credits: "Suas horas incluídas acabaram e você está sem créditos.",
  ja_monitorando: "Você já está monitorando esse canal.",
  paused: "Monitoramento pausado por limite de custo. Fale com o administrador.",
};

export function handleStartMonitor(req: Request, d: StartMonitorDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d.secret);
    const body = await readJson(req);
    const link = body?.link;
    if (typeof link !== "string" || !link.trim()) return json(422, { error: MESSAGES.link_invalido!.text });
    const r = await d.start(s.userId, link);
    if ("error" in r) {
      const m = MESSAGES[r.error] ?? { status: 400, text: "Não foi possível iniciar o monitoramento." };
      const text = r.error === "limite" && r.detail && LIMIT_DETAIL[r.detail] ? LIMIT_DETAIL[r.detail] : m.text;
      return json(m.status, { error: text, code: r.error, detail: r.detail });
    }
    return json(201, r);
  });
}

export function handleListMonitors(req: Request, d: MonitorDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d.secret);
    const rows = (
      await d.pool.query(
        `SELECT m.id, m.channel_login AS "channelLogin", m.status, m.capture_mode AS "captureMode",
                m.minutes_monitored AS "minutesMonitored", m.started_at AS "startedAt", m.error_message AS "errorMessage",
                (SELECT count(*)::int FROM moments x WHERE x.monitor_id = m.id) AS "moments"
         FROM monitors m WHERE m.user_id = $1 ORDER BY m.started_at DESC LIMIT 100`,
        [s.userId],
      )
    ).rows;
    return json(200, rows);
  });
}

export function handleStopMonitor(req: Request, monitorId: string, d: MonitorDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d.secret);
    if (!isUuid(monitorId)) return json(404, { error: "Monitor não encontrado." });
    const r = await d.pool.query(
      `UPDATE monitors SET status = 'stopped', stopped_at = COALESCE(stopped_at, now())
       WHERE id = $1 AND user_id = $2 RETURNING id`,
      [monitorId, s.userId],
    );
    if (!r.rowCount) return json(404, { error: "Monitor não encontrado." });
    return json(200, { ok: true });
  });
}