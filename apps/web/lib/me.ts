import type { Pool } from "pg";
import { getBalance, minutesUsedThisMonth } from "@alx/credits";
import { guard, json } from "./http";
import { requireUser } from "./session";

/** Dados da conta para o topo e a barra lateral: saldo, plano, uso do mês e cortes aguardando revisão. */
export function handleMe(req: Request, d: { pool: Pool; secret?: string }): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d.secret);
    const u = (
      await d.pool.query(
        `SELECT u.twitch_login, u.role, p.id AS plan_id, p.name AS plan_name, p.included_monitor_minutes,
                p.max_concurrent_monitors, p.max_auto_cuts_per_hour
         FROM users u JOIN plans p ON p.id = u.plan_id WHERE u.id = $1`,
        [s.userId],
      )
    ).rows[0];
    if (!u) return json(401, { error: "Entre com a Twitch para continuar." });
    const pending = (
      await d.pool.query(
        `SELECT count(*)::int AS n FROM moments m JOIN monitors mo ON mo.id = m.monitor_id WHERE mo.user_id = $1 AND m.state = 'pending' AND m.deleted_at IS NULL`,
        [s.userId],
      )
    ).rows[0].n;
    const active = (
      await d.pool.query(
        `SELECT count(*)::int AS n FROM monitors WHERE user_id = $1 AND hidden_at IS NULL AND status IN ('pending','waiting_live','running','paused')`,
        [s.userId],
      )
    ).rows[0].n;
    const minutes = await minutesUsedThisMonth(d.pool, s.userId, new Date());
    return json(200, {
      login: u.twitch_login,
      role: u.role,
      credits: await getBalance(d.pool, s.userId),
      plan: {
        id: u.plan_id,
        name: u.plan_name,
        includedHours: Math.round(u.included_monitor_minutes / 60),
        maxConcurrentMonitors: u.max_concurrent_monitors,
        maxAutoCutsPerHour: u.max_auto_cuts_per_hour,
      },
      usedHours: Math.round((minutes / 60) * 10) / 10,
      pendingMoments: pending,
      activeMonitors: active,
    });
  });
}
