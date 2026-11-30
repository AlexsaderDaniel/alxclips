import type { Pool } from "pg";
import { FILES_AFTER_END_DAYS, getBalance, planState } from "@alx/credits";
import { guard, json } from "./http";
import { avatarUrl } from "./profile";
import { requireUser } from "./session";

/** Dados da conta para o topo e a barra lateral: saldo, plano, uso do mês e cortes aguardando revisão. */
export function handleMe(req: Request, d: { pool: Pool; secret?: string }): Promise<Response> {
  return guard(async () => {
    const s = await requireUser(req, d);
    const u = (
      await d.pool.query(
        `SELECT u.twitch_login, u.display_name, u.avatar_key, u.country, u.role, p.max_auto_cuts_per_hour FROM users u JOIN plans p ON p.id = u.plan_id WHERE u.id = $1`,
        [s.userId],
      )
    ).rows[0];
    if (!u) return json(401, { error: "Entre na sua conta para continuar." });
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
    const plan = (await planState(d.pool, s.userId))!;
    // assinatura em dia: o fim guardado inclui a tolerância; para a tela, ela renova no fim do período pago
    const renewing = !plan.ended && plan.paidUntil !== null && plan.endsAt !== null && plan.endsAt > plan.paidUntil;
    const endsAt = renewing ? null : plan.endsAt;
    const renewsAt = renewing ? plan.paidUntil : plan.kind === "paid" && !plan.endsAt ? (plan.cycle?.end ?? null) : null;
    const filesDeleteAt = plan.kind === "paid" && endsAt ? endsAt.getTime() + FILES_AFTER_END_DAYS * 86_400_000 : null;
    return json(200, {
      login: u.display_name ?? u.twitch_login,
      twitch: u.twitch_login,
      avatar: avatarUrl(u.avatar_key),
      country: u.country,
      role: u.role,
      credits: await getBalance(d.pool, s.userId),
      plan: {
        id: plan.planId,
        name: plan.name,
        kind: plan.kind,
        ended: plan.ended,
        notStarted: plan.notStarted,
        endsAt: endsAt?.getTime() ?? null,
        renewsAt: renewsAt?.getTime() ?? null,
        filesDeleteAt,
        includedHours: Math.round(plan.includedMinutes / 60),
        maxConcurrentMonitors: plan.maxChannels,
        maxRecording: plan.maxRecording,
        maxAutoCutsPerHour: u.max_auto_cuts_per_hour,
        maxFps: plan.maxFps,
        storageGb: plan.storageGb,
      },
      usedHours: Math.round((plan.usedMinutes / 60) * 10) / 10,
      storageUsedGb: Math.round((plan.storageUsedBytes / 1024 ** 3) * 10) / 10,
      pendingMoments: pending,
      activeMonitors: active,
    });
  });
}
