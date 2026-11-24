import type { Queryable } from "@alx/db";

/** Monitores ativos: saúde (último sinal) e produção (momentos na última hora). */
export async function liveMonitors(db: Queryable) {
  const rows = (
    await db.query(
      `SELECT m.id, m.channel_login, m.status,
              CASE WHEN m.last_heartbeat_at IS NULL THEN NULL ELSE floor(extract(epoch FROM now() - m.last_heartbeat_at))::int END AS stale,
              (SELECT count(*)::int FROM moments x WHERE x.monitor_id = m.id AND x.created_at > now() - interval '1 hour') AS moments_hour
       FROM monitors m WHERE m.status IN ('pending','waiting_live','running','paused') ORDER BY m.started_at DESC`,
    )
  ).rows;
  return rows.map((r) => ({
    monitorId: r.id as string,
    channel: r.channel_login as string,
    status: r.status as string,
    staleSec: r.stale as number | null,
    momentsLastHour: r.moments_hour as number,
  }));
}
