import type { Queryable } from "@alx/db";
import { usageByUser } from "./usage";

/**
 * Usuários com saldo, monitores ativos e, no mês informado, custo, receita e margem (tela "Usuários").
 * Quem dá prejuízo vem primeiro; depois, os mais novos. `q` procura no nome, no login e no e-mail.
 */
export async function usersWithBalance(db: Queryable, o: { month?: string; q?: string } = {}) {
  const rows = (
    await db.query(
      `SELECT u.id, u.twitch_login, COALESCE(u.display_name, '@' || u.twitch_login) AS label, u.email, u.country, u.role, u.status, u.plan_id, u.plan_started_at, u.plan_ends_at, u.created_at,
              COALESCE((SELECT SUM(delta) FROM credit_ledger c WHERE c.user_id = u.id),0)::int AS balance,
              (SELECT count(*)::int FROM monitors m WHERE m.user_id = u.id AND m.status IN ('pending','waiting_live','running','paused')) AS active_monitors,
              (SELECT s.status FROM subscriptions s WHERE s.user_id = u.id AND s.status <> 'cancelled' ORDER BY s.status = 'active' DESC LIMIT 1) AS subscription,
              (SELECT COALESCE(json_agg(json_build_object('id', x.id, 'at', x.created_at, 'amount', (x.data->>'amount')::int, 'note', x.data->>'note') ORDER BY x.id DESC), '[]')
               FROM (SELECT id, created_at, data FROM audit_log WHERE action = 'credits_adjust' AND target_id = u.id::text ORDER BY id DESC LIMIT 5) x) AS adjustments
       FROM users u
       WHERE $1::text IS NULL OR position(lower($1) in lower(concat_ws(' ', u.display_name, u.twitch_login, u.email))) > 0
       ORDER BY u.created_at DESC LIMIT 500`,
      [o.q?.trim() || null],
    )
  ).rows;
  const usage = new Map((o.month ? await usageByUser(db, o.month) : []).map((x) => [x.userId, x]));
  return rows
    .map((r) => {
      const u = usage.get(r.id as string);
      return {
        userId: r.id as string, login: r.twitch_login as string | null, label: r.label as string, email: r.email as string | null, country: r.country as string | null, role: r.role as string, status: r.status as string,
        plan: r.plan_id as string, planEndsAt: r.plan_ends_at ? new Date(r.plan_ends_at).toISOString() : null, planStartedAt: r.plan_started_at ? new Date(r.plan_started_at).toISOString() : null, balance: r.balance as number, activeMonitors: r.active_monitors as number,
        subscription: r.subscription as "creating" | "pending" | "active" | null,
        /** Os 5 últimos ajustes de créditos feitos pelo admin. */
        adjustments: r.adjustments as { id: number; at: string; amount: number; note: string }[],
        costMicroUsd: u?.costMicroUsd ?? 0, revenueMinor: u?.revenueMinor ?? 0, marginMinor: u?.marginMinor ?? 0,
      };
    })
    .sort((a, b) => Math.min(0, a.marginMinor) - Math.min(0, b.marginMinor));
}

/** Limites de custo, pausas em vigor e avisos dos últimos 30 dias (tela "Operação"). */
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
  // avisos antigos não guardavam o dono nem o provedor: vêm do limite, se ele ainda existir
  const alerts = (
    await db.query(
      `SELECT a.id, a.created_at, a.data, COALESCE(a.data->>'provider', l.provider) AS provider, COALESCE(u.display_name, u.twitch_login) AS who
       FROM audit_log a
       LEFT JOIN cost_limits l ON l.id::text = split_part(a.target_id, ':', 1)
       LEFT JOIN users u ON u.id::text = COALESCE(a.data->>'userId', l.user_id::text)
       WHERE a.action = 'cost_alert' AND a.created_at > $1::timestamptz - interval '30 days'
       ORDER BY a.created_at DESC LIMIT 50`,
      [now.toISOString()],
    )
  ).rows.map((r) => ({
    id: String(r.id), scope: r.data.scope as string, provider: r.provider as string | null, userLogin: r.who as string | null,
    period: r.data.period as string, limitMicroUsd: Number(r.data.limitMicroUsd), spentMicroUsd: Number(r.data.spentMicroUsd),
    createdAt: new Date(r.created_at).toISOString(),
  }));
  return { limits, pauses, alerts };
}
