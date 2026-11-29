import type { Queryable } from "@alx/db";

/** Usuários com saldo de créditos e monitores ativos (tela "Usuários e créditos"). */
export async function usersWithBalance(db: Queryable) {
  const rows = (
    await db.query(
      `SELECT u.id, u.twitch_login, COALESCE(u.display_name, '@' || u.twitch_login) AS label, u.email, u.role, u.status, u.plan_id, u.plan_ends_at, u.created_at,
              COALESCE((SELECT SUM(delta) FROM credit_ledger c WHERE c.user_id = u.id),0)::int AS balance,
              (SELECT count(*)::int FROM monitors m WHERE m.user_id = u.id AND m.status IN ('pending','waiting_live','running','paused')) AS active_monitors
       FROM users u ORDER BY u.created_at DESC LIMIT 500`,
    )
  ).rows;
  return rows.map((r) => ({
    userId: r.id as string, login: r.twitch_login as string | null, label: r.label as string, email: r.email as string | null, role: r.role as string, status: r.status as string,
    plan: r.plan_id as string, planEndsAt: r.plan_ends_at ? new Date(r.plan_ends_at).toISOString() : null, balance: r.balance as number, activeMonitors: r.active_monitors as number,
  }));
}

/** Limites de custo configurados e pausas em vigor (tela "Alertas e limites"). */
export async function limitsAndPauses(db: Queryable, now: Date = new Date()) {
  const limits = (
    await db.query(
      `SELECT l.id, l.scope, l.provider, l.user_id, l.period, l.limit_micro_usd::bigint AS lim, l.action, COALESCE(u.display_name, u.twitch_login) AS who
       FROM cost_limits l LEFT JOIN users u ON u.id = l.user_id ORDER BY l.scope, l.period`,
    )
  ).rows.map((r) => ({
    id: r.id as string, scope: r.scope as string, provider: r.provider as string | null, userLogin: r.who as string | null,
    period: r.period as string, limitMicroUsd: Number(r.lim), action: r.action as string,
  }));
  const pauses = (
    await db.query(
      `SELECT p.id, p.scope, p.provider, p.reason, p.created_at, COALESCE(u.display_name, u.twitch_login) AS who
       FROM pauses p LEFT JOIN users u ON u.id = p.user_id
       WHERE p.released_at IS NULL AND (p.period_end IS NULL OR p.period_end > $1) ORDER BY p.created_at DESC`,
      [now.toISOString()],
    )
  ).rows.map((r) => ({
    id: r.id as string, scope: r.scope as string, provider: r.provider as string | null, userLogin: r.who as string | null,
    reason: r.reason as string, createdAt: new Date(r.created_at).toISOString(),
  }));
  return { limits, pauses };
}
