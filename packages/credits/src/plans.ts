import type { Pool } from "pg";
import type { Queryable } from "@alx/db";
import { getBalance } from "./ledger";
import { minutesUsedThisMonth } from "./limits";

export type PlanState = {
  planId: string;
  name: string;
  /** legacy = conta anterior aos planos (beta, equipe): mês do calendário, sem fim, sem créditos automáticos. */
  kind: "legacy" | "trial" | "paid";
  /** Teste vencido ou assinatura cancelada que passou da data: não monitora, não exporta, não gera voz. */
  ended: boolean;
  /** Conta sem Twitch: o teste ainda não começou (também conta como `ended`, para bloquear). */
  notStarted: boolean;
  endsAt: Date | null;
  /** Até quando as cobranças do Mercado Pago pagaram (nulo = plano dado pelo admin, teste ou conta antiga). */
  paidUntil: Date | null;
  cycle: { start: Date; end: Date } | null;
  includedMinutes: number;
  usedMinutes: number;
  maxChannels: number;
  maxRecording: number | null;
  maxFps: number | null;
  storageGb: number;
  cycleCredits: number | null;
  /** Arquivos que ainda existem (cortes, envios e exportados); a cópia leve da prévia não conta. */
  storageUsedBytes: number;
};

/** Quanto ainda cabe no armazenamento do plano. Contas antigas não têm bloqueio. */
export function storageLeft(s: PlanState): number {
  return s.kind === "legacy" ? Infinity : s.storageGb * 1024 ** 3 - s.storageUsedBytes;
}

/** Aviso para quem criou a conta por e-mail e ainda não conectou a Twitch. */
export const TRIAL_NOT_STARTED = "Conecte sua conta da Twitch para começar o teste grátis.";

/** Dias entre o fim de um plano pago e a limpeza dos arquivos dele (assinando de novo antes, nada se perde). */
export const FILES_AFTER_END_DAYS = 3;

export type MonitorBlock = "plan_ended" | "no_hours" | "storage_full";

/** Por que um plano com ciclo não pode gravar agora (null = pode). Contas antigas não passam por aqui. */
export function monitorBlock(s: PlanState): MonitorBlock | null {
  if (s.kind === "legacy") return null;
  if (s.ended) return "plan_ended";
  if (s.usedMinutes >= s.includedMinutes) return "no_hours";
  return storageLeft(s) <= 0 ? "storage_full" : null;
}

function addMonths(d: Date, months: number): Date {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + months;
  const day = Math.min(d.getUTCDate(), new Date(Date.UTC(y, m + 1, 0)).getUTCDate());
  return new Date(Date.UTC(y, m, day, d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds()));
}

/** Ciclo mensal contado da data da assinatura (dia 31 vira o último dia dos meses menores). */
export function cycleOf(anchor: Date, now: Date): { start: Date; end: Date } {
  let k = (now.getUTCFullYear() - anchor.getUTCFullYear()) * 12 + (now.getUTCMonth() - anchor.getUTCMonth());
  if (addMonths(anchor, k) > now) k--;
  k = Math.max(0, k);
  return { start: addMonths(anchor, k), end: addMonths(anchor, k + 1) };
}

export async function planState(db: Queryable, userId: string, now: Date = new Date()): Promise<PlanState | null> {
  const r = (
    await db.query(
      `SELECT p.*, u.plan_started_at, u.plan_ends_at, u.plan_paid_until FROM users u JOIN plans p ON p.id = u.plan_id WHERE u.id = $1`,
      [userId],
    )
  ).rows[0];
  if (!r) return null;
  const legacy = r.kind === "legacy";
  const cycle = !legacy && r.plan_started_at ? cycleOf(r.plan_started_at, now) : null;
  const endsAt = (r.plan_ends_at as Date | null) ?? null;
  let usedMinutes = 0;
  if (legacy) usedMinutes = await minutesUsedThisMonth(db, userId, now);
  else if (cycle) {
    const u = await db.query(
      `SELECT COALESCE(SUM(units),0)::float8 AS h FROM cost_events
       WHERE user_id = $1 AND service = 'monitor_hour' AND occurred_at >= $2 AND occurred_at < $3`,
      [userId, cycle.start, cycle.end],
    );
    usedMinutes = Math.round(u.rows[0].h * 60);
  }
  const files = await db.query(
    `SELECT (SELECT COALESCE(SUM(size_bytes),0) FROM assets WHERE user_id = $1 AND deleted_at IS NULL AND (expires_at IS NULL OR expires_at > $2))::float8
          + (SELECT COALESCE(SUM(size_bytes),0) FROM exports WHERE user_id = $1 AND deleted_at IS NULL AND (expires_at IS NULL OR expires_at > $2))::float8 AS b`,
    [userId, now],
  );
  return {
    storageUsedBytes: files.rows[0].b,
    planId: r.id, name: r.name, kind: r.kind,
    ended: !legacy && endsAt !== null && endsAt <= now,
    notStarted: r.kind === "trial" && !r.plan_started_at,
    endsAt, cycle, usedMinutes,
    paidUntil: (r.plan_paid_until as Date | null) ?? null,
    includedMinutes: r.included_monitor_minutes,
    maxChannels: r.max_concurrent_monitors,
    maxRecording: r.max_recording,
    maxFps: r.max_fps,
    storageGb: r.storage_gb,
    cycleCredits: r.cycle_credits,
  };
}

/**
 * Deixa o saldo em dia com o plano: vence o que sobrou do crédito do ciclo anterior (o crédito do plano é gasto
 * antes do extra) e libera o do ciclo atual. Pode ser chamada quantas vezes quiser.
 */
export async function syncPlanCredits(pool: Pool, userId: string, now: Date = new Date()): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [userId]); // a mesma trava do débito
    const s = await planState(client, userId, now);
    // assinatura pelo Mercado Pago: o crédito do ciclo só entra depois da cobrança dele (a tolerância não dá crédito)
    const paid = !s?.paidUntil || (s.cycle !== null && s.cycle.start < s.paidUntil);
    const want = s?.cycle && !s.ended && paid && s.cycleCredits ? `plan:${userId}:${s.planId}:${s.cycle.start.toISOString()}` : null;
    const last = (
      await client.query(
        "SELECT id, delta, idempotency_key AS key FROM credit_ledger WHERE user_id = $1 AND reason = 'plan_grant' ORDER BY id DESC LIMIT 1",
        [userId],
      )
    ).rows[0];
    if (last && last.key !== want) {
      const spent = (
        await client.query(
          `SELECT GREATEST(0, -COALESCE(SUM(delta),0))::int AS s FROM credit_ledger
           WHERE user_id = $1 AND id > $2 AND reason <> 'plan_expire' AND (delta < 0 OR reason = 'refund')`,
          [userId, last.id],
        )
      ).rows[0].s;
      const expire = Math.min(last.delta - spent, await getBalance(client, userId));
      if (expire > 0) {
        await client.query(
          "INSERT INTO credit_ledger (user_id, delta, reason, idempotency_key) VALUES ($1,$2,'plan_expire',$3) ON CONFLICT (idempotency_key) DO NOTHING",
          [userId, -expire, `expire:${last.key}`],
        );
      }
    }
    if (want && last?.key !== want) {
      await client.query(
        "INSERT INTO credit_ledger (user_id, delta, reason, idempotency_key) VALUES ($1,$2,'plan_grant',$3) ON CONFLICT (idempotency_key) DO NOTHING",
        [userId, s!.cycleCredits, want],
      );
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

/** Renova ou encerra os créditos de todo mundo que tem plano com ciclo. */
export async function renewPlans(pool: Pool, now: Date = new Date()): Promise<void> {
  // shortcut: uma conta por vez a cada rodada; com milhares de contas, filtrar só quem virou o ciclo
  const users = await pool.query("SELECT u.id FROM users u JOIN plans p ON p.id = u.plan_id WHERE p.kind <> 'legacy'");
  for (const u of users.rows) await syncPlanCredits(pool, u.id, now);
}

/** O administrador dá ou troca o plano (enquanto não há pagamento). Repetir o mesmo plano só desfaz o cancelamento. */
export async function setPlan(pool: Pool, userId: string, planId: string, now: Date = new Date()): Promise<boolean> {
  const plan = (await pool.query("SELECT kind FROM plans WHERE id = $1 AND active AND kind <> 'trial'", [planId])).rows[0];
  if (!plan) return false;
  const kept = await pool.query(
    "UPDATE users SET plan_ends_at = NULL, subscription_id = NULL, plan_paid_until = NULL WHERE id = $1 AND plan_id = $2 AND (plan_ends_at IS NULL OR plan_ends_at > $3)",
    [userId, planId, now],
  );
  if (!kept.rowCount) {
    await pool.query("UPDATE users SET plan_id = $2, plan_started_at = $3, plan_ends_at = NULL, subscription_id = NULL, plan_paid_until = NULL WHERE id = $1", [
      userId, planId, plan.kind === "paid" ? now : null,
    ]);
  }
  await syncPlanCredits(pool, userId, now);
  return true;
}

/**
 * O administrador tira o plano na hora; a assinatura no Mercado Pago é cancelada antes, por quem chama. Conta antiga
 * (sem fim) vira um teste encerrado, e o começo é marcado para o teste não recomeçar ao conectar a Twitch.
 */
export async function endPlan(pool: Pool, userId: string, now: Date = new Date()): Promise<void> {
  await pool.query(
    `UPDATE users u SET plan_id = CASE WHEN p.kind = 'legacy' THEN 'teste' ELSE u.plan_id END,
       plan_started_at = COALESCE(u.plan_started_at, $2), plan_ends_at = LEAST(u.plan_ends_at, $2),
       plan_paid_until = NULL, subscription_id = NULL
     FROM plans p WHERE p.id = u.plan_id AND u.id = $1`,
    [userId, now],
  );
  await syncPlanCredits(pool, userId, now);
}

/** Cancelar vale até a data de renovação. */
export async function cancelPlan(pool: Pool, userId: string, now: Date = new Date()): Promise<boolean> {
  const s = await planState(pool, userId, now);
  if (!s || s.kind !== "paid" || s.ended || !s.cycle) return false;
  await pool.query("UPDATE users SET plan_ends_at = COALESCE(plan_ends_at, $2) WHERE id = $1", [userId, s.cycle.end]);
  return true;
}
