import type { Queryable } from "@alx/db";
import { getBalance } from "./ledger";
import { checkPaused } from "./pauses";

export type MonitorStartCheck =
  | { ok: true; billing: "included" | "credits" }
  | { ok: false; reason: "suspended" | "max_concurrent" | "no_credits" | "paused" };

/** Minutos monitorados no mês de `now` (UTC), somando os monitores iniciados nele. */
export async function minutesUsedThisMonth(db: Queryable, userId: string, now: Date): Promise<number> {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const r = await db.query(
    `SELECT COALESCE(SUM(minutes_monitored),0)::int AS m FROM monitors
     WHERE user_id = $1 AND started_at >= $2 AND started_at < $3`,
    [userId, start.toISOString(), end.toISOString()],
  );
  return r.rows[0].m;
}

export async function checkMonitorStart(db: Queryable, userId: string, now: Date = new Date()): Promise<MonitorStartCheck> {
  const u = (
    await db.query(
      `SELECT u.status, p.included_monitor_minutes, p.max_concurrent_monitors
       FROM users u JOIN plans p ON p.id = u.plan_id WHERE u.id = $1`,
      [userId],
    )
  ).rows[0];
  if (!u || u.status === "suspended") return { ok: false, reason: "suspended" };
  if ((await checkPaused(db, { userId }, now)).paused) return { ok: false, reason: "paused" };
  const active = (
    await db.query(
      `SELECT count(*)::int AS c FROM monitors WHERE user_id = $1 AND status IN ('pending','waiting_live','running','paused')`,
      [userId],
    )
  ).rows[0].c;
  if (active >= u.max_concurrent_monitors) return { ok: false, reason: "max_concurrent" };
  if ((await minutesUsedThisMonth(db, userId, now)) < u.included_monitor_minutes) return { ok: true, billing: "included" };
  return (await getBalance(db, userId)) > 0 ? { ok: true, billing: "credits" } : { ok: false, reason: "no_credits" };
}
