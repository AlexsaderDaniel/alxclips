import type { Queryable } from "@alx/db";

const OWNER = "COALESCE(u.display_name, '@' || u.twitch_login, u.email)";

/** Monitores ativos e com erro (até a pessoa excluir): dono, saúde (último sinal) e produção. Os com erro vêm primeiro. */
export async function liveMonitors(db: Queryable) {
  const rows = (
    await db.query(
      `SELECT m.id, m.channel_login, m.status, m.error_message, ${OWNER} AS owner,
              CASE WHEN m.last_heartbeat_at IS NULL THEN NULL ELSE floor(extract(epoch FROM now() - m.last_heartbeat_at))::int END AS stale,
              (SELECT count(*)::int FROM moments x WHERE x.monitor_id = m.id AND x.created_at > now() - interval '1 hour') AS moments_hour
       FROM monitors m JOIN users u ON u.id = m.user_id
       WHERE m.status IN ('pending','waiting_live','running','paused') OR (m.status = 'error' AND m.hidden_at IS NULL)
       ORDER BY (m.status = 'error') DESC, m.started_at DESC`,
    )
  ).rows;
  return rows.map((r) => ({
    monitorId: r.id as string,
    channel: r.channel_login as string,
    status: r.status as string,
    errorMessage: r.error_message as string | null,
    owner: r.owner as string,
    staleSec: r.stale as number | null,
    momentsLastHour: r.moments_hour as number,
  }));
}

/**
 * Cortes das últimas 24 h que ficaram sem vídeo (o corte não passa pela fila de jobs, por isso não aparece nela):
 * momento sem projeto há mais de 5 minutos do fim (`lost` = o trecho já não estava no buffer).
 */
export async function failedCuts(db: Queryable) {
  const rows = (
    await db.query(
      `SELECT x.id, x.state, m.channel_login, ${OWNER} AS owner, x.end_ts
       FROM moments x JOIN monitors m ON m.id = x.monitor_id JOIN users u ON u.id = m.user_id
       WHERE x.deleted_at IS NULL AND x.state IN ('pending','expired') AND x.created_at > now() - interval '24 hours'
         AND x.end_ts < now() - interval '5 minutes' AND NOT EXISTS (SELECT 1 FROM projects p WHERE p.moment_id = x.id)
       ORDER BY x.end_ts DESC LIMIT 50`,
    )
  ).rows;
  return rows.map((r) => ({
    momentId: r.id as string,
    channel: r.channel_login as string,
    owner: r.owner as string,
    lost: r.state === "expired",
    endedAt: new Date(r.end_ts).toISOString(),
  }));
}
