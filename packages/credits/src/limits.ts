import type { Queryable } from "@alx/db";
import { getBalance } from "./ledger";
import { checkPaused } from "./pauses";
import { monitorBlock, planState, type MonitorBlock } from "./plans";

export type MonitorStartCheck =
  | { ok: true; billing: "included" | "credits" }
  | { ok: false; reason: "suspended" | "max_concurrent" | "no_credits" | "paused" | MonitorBlock };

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
  const u = (await db.query("SELECT status FROM users WHERE id = $1", [userId])).rows[0];
  const plan = u && (await planState(db, userId, now));
  if (!plan || u.status === "suspended") return { ok: false, reason: "suspended" };
  if ((await checkPaused(db, { userId }, now)).paused) return { ok: false, reason: "paused" };
  const block = monitorBlock(plan);
  if (block) return { ok: false, reason: block };
  const active = (
    await db.query(
      `SELECT count(*)::int AS c FROM monitors WHERE user_id = $1 AND status IN ('pending','waiting_live','running','paused')`,
      [userId],
    )
  ).rows[0].c;
  if (active >= plan.maxChannels) return { ok: false, reason: "max_concurrent" };
  // planos novos param quando as horas acabam; só as contas antigas seguem gastando créditos
  if (plan.kind !== "legacy" || plan.usedMinutes < plan.includedMinutes) return { ok: true, billing: "included" };
  return (await getBalance(db, userId)) > 0 ? { ok: true, billing: "credits" } : { ok: false, reason: "no_credits" };
}
