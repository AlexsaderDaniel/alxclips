import type { Pool } from "pg";
import type { StartResult } from "@alx/worker/monitor/start";
import { cutProfile, type ProfileSpec } from "./cut-styles";
import { guard, isUuid, json, readJson } from "./http";
import type { LiveStatus } from "./live-status";
import { requireUser } from "./session";

export type MonitorDeps = { pool: Pool; secret?: string };
export type Detection = "chat" | "audio" | "both";
const ACTIVE = ["pending", "waiting_live", "running", "paused"];
export type StartMonitorDeps = MonitorDeps & {
  start: (userId: string, link: string, opts?: { detection?: Detection; mode?: "buffer" | "official_clip"; sensitivity?: number | null; profile?: ProfileSpec; profileId?: string }) => Promise<StartResult>;
};

/** Monitor lê o chat com a Twitch da própria pessoa: sem ela conectada, não há o que ligar. */
async function needsTwitch(pool: Pool, userId: string): Promise<Response | null> {
  const r = await pool.query("SELECT 1 FROM users WHERE id = $1 AND twitch_user_id IS NULL", [userId]);
  return r.rowCount ? json(409, { error: "Conecte sua conta da Twitch para ligar monitores.", code: "sem_twitch" }) : null;
}

const validSensitivity = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1;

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
  plan_ended: "Seu teste ou assinatura terminou. Veja a tela Planos.",
  no_hours: "As horas do seu plano neste ciclo acabaram.",
  storage_full: "O armazenamento do seu plano está cheio. Exclua cortes ou espere os prazos.",
  paused: "Monitoramento pausado por limite de custo. Fale com o administrador.",
};

function startError(r: Extract<StartResult, { error: string }>): Response {
  const m = MESSAGES[r.error] ?? { status: 400, text: "Não foi possível iniciar o monitoramento." };
  const text = r.error === "limite" && r.detail && LIMIT_DETAIL[r.detail] ? LIMIT_DETAIL[r.detail] : m.text;
  return json(m.status, { error: text, code: r.error, detail: r.detail });
}

export function handleStartMonitor(req: Request, d: StartMonitorDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    const noTwitch = await needsTwitch(d.pool, s.userId);
    if (noTwitch) return noTwitch;
    const body = await readJson(req);
    const link = body?.link;
    if (typeof link !== "string" || !link.trim()) return json(422, { error: MESSAGES.link_invalido!.text });
    const detection = body?.detection;
    if (detection !== undefined && detection !== "chat" && detection !== "audio" && detection !== "both") {
      return json(422, { error: "Escolha a detecção: chat, volume ou os dois." });
    }
    const sensitivity = body?.sensitivity;
    if (sensitivity !== undefined && sensitivity !== null && !validSensitivity(sensitivity)) {
      return json(422, { error: "A sensibilidade vai de 0 a 100%." });
    }
    // perfil só deste monitor: cortes de até 2 minutos, com o ajuste fino se veio
    const p = cutProfile(body?.advanced);
    if (!p.ok) return json(422, { error: p.error });
    const r = await d.start(s.userId, link, { detection, sensitivity: sensitivity ?? null, profile: p.value });
    return "error" in r ? startError(r) : json(201, r);
  });
}

export function handleListMonitors(req: Request, d: MonitorDeps & { live?: LiveStatus }): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    const rows = (
      await d.pool.query(
        `SELECT m.id, m.channel_id AS "channelId", m.channel_login AS "channelLogin", m.status, m.capture_mode AS "captureMode", m.detection_mode AS "detectionMode",
                m.minutes_monitored AS "minutesMonitored", m.started_at AS "startedAt", m.error_message AS "errorMessage",
                m.avatar_url AS "avatarUrl", COALESCE(m.sensitivity, p.sensitivity)::float AS "sensitivity", (m.sensitivity IS NOT NULL) AS "customSensitivity",
                COALESCE(m.session_started_at, m.started_at) AS "sessionStartedAt",
                (SELECT count(*)::int FROM moments x WHERE x.monitor_id = m.id AND x.deleted_at IS NULL AND x.created_at >= COALESCE(m.session_started_at, m.started_at)) AS "sessionMoments",
                (SELECT count(*)::int FROM moments x WHERE x.monitor_id = m.id AND x.deleted_at IS NULL) AS "moments",
                -- pulso ao vivo do cartão: os últimos pontos do volume (detecção por volume) ou das mensagens por segundo
                CASE WHEN m.status <> 'running' THEN ARRAY[]::float[]
                     WHEN m.detection_mode = 'audio' THEN ARRAY(SELECT q.v FROM (SELECT mean_volume_db::float AS v, start_ts AS t FROM buffer_segments
                            WHERE monitor_id = m.id AND mean_volume_db IS NOT NULL AND start_ts > now() - interval '5 minutes' ORDER BY start_ts DESC LIMIT 40) q ORDER BY q.t)
                     ELSE ARRAY(SELECT q.v FROM (SELECT (msgs * 1000.0 / window_ms)::float AS v, window_start AS t FROM chat_windows
                            WHERE monitor_id = m.id AND window_start > now() - interval '5 minutes' ORDER BY window_start DESC LIMIT 40) q ORDER BY q.t)
                END AS "series",
                ARRAY(SELECT a.id::text FROM moments x JOIN projects pj ON pj.moment_id = x.id JOIN assets a ON a.project_id = pj.id AND a.origin <> 'upload' AND a.deleted_at IS NULL
                      WHERE m.status = 'running' AND x.monitor_id = m.id AND x.deleted_at IS NULL AND x.state <> 'discarded' ORDER BY x.created_at DESC LIMIT 4) AS "thumbs"
         FROM monitors m JOIN cut_profiles p ON p.id = m.profile_id
         WHERE m.user_id = $1 AND m.hidden_at IS NULL ORDER BY m.started_at DESC LIMIT 100`,
        [s.userId],
      )
    ).rows;
    // só os parados: nos ativos a própria situação do monitor já diz se a live está no ar
    const idle = rows.filter((m) => !ACTIVE.includes(m.status)).map((m) => m.channelId as string);
    const live = idle.length ? await d.live?.(idle) : undefined;
    return json(200, rows.map(({ channelId, ...m }) => ({ ...m, live: ACTIVE.includes(m.status) ? null : (live?.get(channelId) ?? null) })));
  });
}

/**
 * Ajustes de um monitor, com ele rodando: sensibilidade (0 a 1; null volta a usar a do perfil) e/ou detecção
 * (chat, volume ou os dois). O monitor passa a usar o novo valor em cerca de 10 segundos, sem reiniciar.
 */
export function handleUpdateMonitor(req: Request, monitorId: string, d: MonitorDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    if (!isUuid(monitorId)) return json(404, { error: "Monitor não encontrado." });
    const body = (await readJson(req)) ?? {};
    const hasSens = "sensitivity" in body;
    const hasDet = "detection" in body;
    if (!hasSens && !hasDet) return json(422, { error: "Informe a sensibilidade ou a detecção." });
    if (hasSens && body.sensitivity !== null && !validSensitivity(body.sensitivity)) return json(422, { error: "A sensibilidade vai de 0 a 100%." });
    if (hasDet && body.detection !== "chat" && body.detection !== "audio" && body.detection !== "both") return json(422, { error: "Escolha a detecção: chat, volume ou os dois." });
    const m = (await d.pool.query("SELECT capture_mode FROM monitors WHERE id = $1 AND user_id = $2 AND hidden_at IS NULL", [monitorId, s.userId])).rows[0];
    if (!m) return json(404, { error: "Monitor não encontrado." });
    if (hasDet && body.detection !== "chat" && m.capture_mode !== "buffer") return json(409, { error: "A detecção por volume precisa do vídeo do buffer; esse monitor só usa o chat." });
    await d.pool.query(
      "UPDATE monitors SET sensitivity = CASE WHEN $3::boolean THEN $4::numeric ELSE sensitivity END, detection_mode = CASE WHEN $5::boolean THEN $6::text ELSE detection_mode END WHERE id = $1 AND user_id = $2",
      [monitorId, s.userId, hasSens, hasSens ? body.sensitivity : null, hasDet, hasDet ? body.detection : null],
    );
    return json(200, { ok: true });
  });
}

export function handleStopMonitor(req: Request, monitorId: string, d: MonitorDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    if (!isUuid(monitorId)) return json(404, { error: "Monitor não encontrado." });
    const r = await d.pool.query(
      `UPDATE monitors SET status = 'stopped', error_message = NULL, stopped_at = COALESCE(stopped_at, now())
       WHERE id = $1 AND user_id = $2 RETURNING id`,
      [monitorId, s.userId],
    );
    if (!r.rowCount) return json(404, { error: "Monitor não encontrado." });
    return json(200, { ok: true });
  });
}
/**
 * "Cortar agora": o clipador marca os últimos segundos da live. O site só grava o momento; o processo do monitor
 * (que tem o buffer) o corta. Funciona em qualquer canal, com ou sem chat.
 */
export function handleClipNow(req: Request, monitorId: string, d: MonitorDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    if (!isUuid(monitorId)) return json(404, { error: "Monitor não encontrado." });
    const m = (await d.pool.query("SELECT id, status, capture_mode FROM monitors WHERE id = $1 AND user_id = $2", [monitorId, s.userId])).rows[0];
    if (!m) return json(404, { error: "Monitor não encontrado." });
    const body = await readJson(req);
    const seconds = body?.seconds === undefined ? 45 : body.seconds;
    if (typeof seconds !== "number" || !Number.isInteger(seconds) || seconds < 15 || seconds > 120) {
      return json(422, { error: "Escolha de 15 a 120 segundos." });
    }
    if (m.status !== "running") return json(409, { error: "O monitor ainda não está gravando a live." });
    if (m.capture_mode !== "buffer") return json(409, { error: "Esse monitor não guarda vídeo para cortar agora." });
    const seg = await d.pool.query("SELECT 1 FROM buffer_segments WHERE monitor_id = $1 AND deleted_at IS NULL LIMIT 1", [monitorId]);
    if (!seg.rowCount) return json(409, { error: "Ainda não há vídeo gravado. Tente de novo em alguns segundos." });
    // proteção contra clique duplo: um corte manual a cada 10 s por monitor
    const recent = await d.pool.query("SELECT 1 FROM moments WHERE monitor_id = $1 AND reason = 'manual' AND created_at > now() - interval '10 seconds'", [monitorId]);
    if (recent.rowCount) return json(429, { error: "Espere alguns segundos antes de cortar de novo." });
    const r = await d.pool.query(
      `INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, signals, source)
       VALUES ($1, now() - make_interval(secs => $2), now(), now(), 1, 'manual', $3, 'buffer') RETURNING id`,
      [monitorId, seconds, JSON.stringify({ manual: true, seconds })],
    );
    return json(201, { momentId: r.rows[0].id });
  });
}

/** Tira um monitor parado da lista. O histórico (custos, cortes aprovados) continua no banco. */
export function handleDeleteMonitor(req: Request, monitorId: string, d: MonitorDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    if (!isUuid(monitorId)) return json(404, { error: "Monitor não encontrado." });
    const m = (await d.pool.query("SELECT status FROM monitors WHERE id = $1 AND user_id = $2", [monitorId, s.userId])).rows[0];
    if (!m) return json(404, { error: "Monitor não encontrado." });
    if (ACTIVE.includes(m.status)) return json(409, { error: "Pare o monitor antes de excluir." });
    await d.pool.query("UPDATE monitors SET hidden_at = COALESCE(hidden_at, now()) WHERE id = $1", [monitorId]);
    return json(200, { ok: true });
  });
}

/**
 * Volta a monitorar um canal parado: cria um monitor novo (mesma detecção e mesmo modo de captura), com as mesmas
 * regras de limite de um monitor novo, e só então tira o antigo da lista.
 */
export function handleResumeMonitor(req: Request, monitorId: string, d: StartMonitorDeps): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    const noTwitch = await needsTwitch(d.pool, s.userId);
    if (noTwitch) return noTwitch;
    if (!isUuid(monitorId)) return json(404, { error: "Monitor não encontrado." });
    const m = (
      await d.pool.query(
        "SELECT channel_login, status, detection_mode, capture_mode, profile_id, sensitivity::float AS sensitivity FROM monitors WHERE id = $1 AND user_id = $2 AND hidden_at IS NULL",
        [monitorId, s.userId],
      )
    ).rows[0];
    if (!m) return json(404, { error: "Monitor não encontrado." });
    if (ACTIVE.includes(m.status)) return json(409, { error: "Esse monitor já está ativo." });
    const r = await d.start(s.userId, `https://www.twitch.tv/${m.channel_login}`, { detection: m.detection_mode, mode: m.capture_mode, sensitivity: m.sensitivity, profileId: m.profile_id }); // retomar mantém o estilo do monitor
    if ("error" in r) return startError(r);
    await d.pool.query("UPDATE monitors SET hidden_at = now() WHERE id = $1", [monitorId]);
    return json(201, r);
  });
}
