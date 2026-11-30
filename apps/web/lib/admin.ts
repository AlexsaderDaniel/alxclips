import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { monthBr, releasePause } from "@alx/admin";
import { cancelSubscription, MpError, type BillingDeps } from "@alx/billing";
import { cancelPlan, debit, endPlan, grant, InsufficientCreditsError, setPlan } from "@alx/credits";
import { guard, isUuid, json, readJson } from "./http";
import { requireAdmin } from "./session";

export type AdminDeps = { pool: Pool; secret?: string; billing?: BillingDeps | null };

const bad = (text: string) => json(422, { error: text });
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);

async function audit(pool: Pool, actor: string, action: string, targetType: string, targetId: string, data: unknown) {
  await pool.query("INSERT INTO audit_log (actor_user_id, action, target_type, target_id, data) VALUES ($1,$2,$3,$4,$5)", [actor, action, targetType, targetId, JSON.stringify(data)]);
}

/** As assinaturas da conta que ainda podem cobrar. */
async function liveSubscriptions(pool: Pool, userId: string): Promise<string[]> {
  return (await pool.query("SELECT id FROM subscriptions WHERE user_id = $1 AND status <> 'cancelled'", [userId])).rows.map((r) => r.id as string);
}

async function userExists(pool: Pool, id: unknown): Promise<boolean> {
  return typeof id === "string" && isUuid(id) && (await pool.query("SELECT 1 FROM users WHERE id = $1", [id])).rowCount === 1;
}

/** Dá, troca ou cancela o plano de um usuário (enquanto não há pagamento). */
export function handlePlan(req: Request, d: AdminDeps): Promise<Response> {
  return guard(async () => {
    const admin = await requireAdmin(req, d);
    const b = await readJson(req);
    if (!b || typeof b.planId !== "string") return bad("Escolha um plano.");
    if (!(await userExists(d.pool, b.userId))) return json(404, { error: "Usuário não encontrado." });
    const userId = b.userId as string;
    const live = await liveSubscriptions(d.pool, userId);
    const remove = b.planId === "retirar";
    if (remove && userId === admin.userId) return bad("Você não pode retirar o plano da própria conta.");
    // cancelar e retirar: primeiro o Mercado Pago para de cobrar
    if ((b.planId === "cancelar" || remove) && live.length) {
      if (!d.billing) return json(502, { error: "Faltam as chaves do Mercado Pago no servidor. Nada mudou." });
      try {
        for (const id of live) await cancelSubscription(d.billing, id, "admin");
      } catch (err) {
        if (!(err instanceof MpError)) throw err;
        return json(502, { error: "O Mercado Pago não respondeu. Nada mudou; tente de novo." });
      }
    } else if (b.planId === "cancelar") {
      if (!(await cancelPlan(d.pool, userId))) return bad("Essa conta não tem assinatura ativa para cancelar.");
    } else if (!remove && live.length) {
      return bad("Essa conta tem assinatura no Mercado Pago. Cancele antes de trocar o plano.");
    } else if (!remove && !(await setPlan(d.pool, userId, b.planId))) return bad("Esse plano não está disponível.");
    if (remove) await endPlan(d.pool, userId);
    await audit(d.pool, admin.userId, "user_plan", "user", userId, { planId: b.planId });
    return json(200, { ok: true });
  });
}

/** Ajusta créditos de um usuário (positivo concede, negativo desconta). */
export function handleCredits(req: Request, d: AdminDeps): Promise<Response> {
  return guard(async () => {
    const admin = await requireAdmin(req, d);
    const b = await readJson(req);
    if (!b || !isInt(b.amount) || b.amount === 0 || Math.abs(b.amount) > 100_000) return bad("Informe um valor inteiro diferente de zero (até 100 mil).");
    if (typeof b.note !== "string" || !b.note.trim() || b.note.length > 200) return bad("Escreva o motivo do ajuste (até 200 letras).");
    if (!(await userExists(d.pool, b.userId))) return json(404, { error: "Usuário não encontrado." });
    const userId = b.userId as string;
    const key = `admin:${randomUUID()}`;
    try {
      if (b.amount > 0) await grant(d.pool, userId, b.amount, "admin_grant", key);
      else await debit(d.pool, userId, -b.amount, "adjustment", { type: "admin", id: randomUUID() }, key);
    } catch (err) {
      if (err instanceof InsufficientCreditsError) return bad("O desconto é maior que o saldo do usuário.");
      throw err;
    }
    // a chave liga o motivo ao lançamento no extrato da pessoa
    await audit(d.pool, admin.userId, "credits_adjust", "user", userId, { amount: b.amount, note: b.note.trim(), key });
    return json(200, { ok: true });
  });
}

/** Suspende ou reativa um usuário; suspender para os monitores e bloqueia login, monitor novo e exportação. */
export function handleSuspend(req: Request, d: AdminDeps): Promise<Response> {
  return guard(async () => {
    const admin = await requireAdmin(req, d);
    const b = await readJson(req);
    if (!b || typeof b.suspended !== "boolean") return bad("Informe suspended (verdadeiro ou falso).");
    if (!(await userExists(d.pool, b.userId))) return json(404, { error: "Usuário não encontrado." });
    const userId = b.userId as string;
    if (userId === admin.userId) return bad("Você não pode suspender a própria conta.");
    const client = await d.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("UPDATE users SET status = $2 WHERE id = $1", [userId, b.suspended ? "suspended" : "active"]);
      if (b.suspended) {
        await client.query(
          `UPDATE monitors SET status = 'stopped', stopped_at = COALESCE(stopped_at, now())
           WHERE user_id = $1 AND status IN ('pending','waiting_live','running','paused')`,
          [userId],
        );
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
    await audit(d.pool, admin.userId, b.suspended ? "user_suspend" : "user_unsuspend", "user", userId, {});
    if (b.suspended) {
      let pending = false;
      for (const id of await liveSubscriptions(d.pool, userId)) {
        // se falhar, a consulta do worker cancela depois
        if (!d.billing) pending = true;
        else await cancelSubscription(d.billing, id, "admin").catch((err) => ((pending = true), console.error((err as Error).message)));
      }
      if (pending) return json(200, { ok: true, warning: "A assinatura ainda não foi cancelada; o servidor vai tentar de novo." });
    }
    return json(200, { ok: true });
  });
}

/** Registra um pagamento manual (no beta a cobrança é feita à mão). */
export function handlePayment(req: Request, d: AdminDeps): Promise<Response> {
  return guard(async () => {
    const admin = await requireAdmin(req, d);
    const b = await readJson(req);
    if (!b || !isInt(b.amountMinor) || b.amountMinor <= 0 || b.amountMinor > 1_000_000_000) return bad("Informe o valor em reais (ex.: 29,90).");
    if (typeof b.currency !== "string" || !/^[A-Z]{3}$/.test(b.currency)) return bad("Informe a moeda com 3 letras maiúsculas (ex.: BRL).");
    if (!(await userExists(d.pool, b.userId))) return json(404, { error: "Usuário não encontrado." });
    const r = await d.pool.query("INSERT INTO payments (user_id, amount_minor, currency, provider, status) VALUES ($1,$2,$3,'manual','paid') RETURNING id", [b.userId, b.amountMinor, b.currency]);
    await audit(d.pool, admin.userId, "payment_manual", "payment", r.rows[0].id, { userId: b.userId, amountMinor: b.amountMinor, currency: b.currency });
    return json(201, { id: r.rows[0].id });
  });
}

const shortText = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= 80;

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const thisMonth = () => monthBr();
const prevMonth = (m: string) => {
  const [y, mo] = m.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, mo - 2, 1)).toISOString().slice(0, 7);
};
/** Reais (com centavos) em centavos; undefined se não for um número de 0 a 10 milhões. */
const brlToMinor = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 10_000_000 ? Math.round(v * 100) : undefined);
const validDay = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 31;

/** Cria uma despesa fixa que se repete todo mês (valor em reais, dia de pagamento opcional, "estimado" se o valor ainda não está definido). Vale a partir do mês informado. */
export function handleCreateRecurringCost(req: Request, d: AdminDeps): Promise<Response> {
  return guard(async () => {
    const admin = await requireAdmin(req, d);
    const b = await readJson(req);
    if (!b || !shortText(b.name)) return bad("Dê um nome à despesa (até 80 letras).");
    const minor = brlToMinor(b.amountBrl);
    if (minor === undefined) return bad("Informe o valor em reais (zero ou mais).");
    if (b.dueDay !== undefined && b.dueDay !== null && !validDay(b.dueDay)) return bad("O dia do pagamento vai de 1 a 31.");
    const month = b.month === undefined ? thisMonth() : b.month;
    if (typeof month !== "string" || !MONTH_RE.test(month)) return bad("O mês deve estar no formato AAAA-MM.");
    const r = await d.pool.query(
      "INSERT INTO recurring_costs (name, amount_minor, due_day, estimated, from_month) VALUES ($1,$2,$3,$4,$5) RETURNING id",
      [b.name.trim(), minor, b.dueDay ?? null, b.estimated === true, `${month}-01`],
    );
    await audit(d.pool, admin.userId, "recurring_cost_add", "recurring_cost", r.rows[0].id, { name: b.name, amountMinor: minor, dueDay: b.dueDay ?? null, estimated: b.estimated === true, month });
    return json(201, { id: r.rows[0].id });
  });
}

/**
 * Edita uma despesa fixa. Nome, dia e "estimado" mudam no item todo. Valor novo vale a partir do mês informado: a linha antiga termina no mês anterior
 * e nasce outra (os meses passados não mudam); se o item começou neste mês ou depois, o valor muda no próprio item. Devolve o id da linha que vale agora.
 */
export function handleUpdateRecurringCost(req: Request, id: string, d: AdminDeps): Promise<Response> {
  return guard(async () => {
    const admin = await requireAdmin(req, d);
    if (!isUuid(id)) return json(404, { error: "Despesa não encontrada." });
    const b = (await readJson(req)) ?? {};
    const month = b.month === undefined ? thisMonth() : b.month;
    if (typeof month !== "string" || !MONTH_RE.test(month)) return bad("O mês deve estar no formato AAAA-MM.");
    const has = (k: string) => b[k] !== undefined;
    if (!has("name") && !has("amountBrl") && !has("dueDay") && !has("estimated")) return bad("Informe o que mudar.");
    if (has("name") && !shortText(b.name)) return bad("Dê um nome à despesa (até 80 letras).");
    const minor = has("amountBrl") ? brlToMinor(b.amountBrl) : undefined;
    if (has("amountBrl") && minor === undefined) return bad("Informe o valor em reais (zero ou mais).");
    if (has("dueDay") && b.dueDay !== null && !validDay(b.dueDay)) return bad("O dia do pagamento vai de 1 a 31.");
    if (has("estimated") && typeof b.estimated !== "boolean") return bad("Estimado deve ser verdadeiro ou falso.");
    const client = await d.pool.connect();
    try {
      await client.query("BEGIN");
      const cur = (await client.query("SELECT name, amount_minor::bigint AS v, due_day, estimated, from_month::text AS from_month FROM recurring_costs WHERE id = $1 FOR UPDATE", [id])).rows[0];
      if (!cur) {
        await client.query("ROLLBACK");
        return json(404, { error: "Despesa não encontrada." });
      }
      const next = {
        name: has("name") ? (b.name as string).trim() : (cur.name as string),
        due_day: has("dueDay") ? (b.dueDay as number | null) : (cur.due_day as number | null),
        estimated: has("estimated") ? (b.estimated as boolean) : (cur.estimated as boolean),
        v: minor ?? Number(cur.v),
      };
      let resultId = id;
      if (minor !== undefined && minor !== Number(cur.v) && (cur.from_month as string) < `${month}-01`) {
        // valor novo a partir deste mês: encerra a linha antiga e abre outra
        await client.query("UPDATE recurring_costs SET until_month = $2 WHERE id = $1", [id, `${prevMonth(month)}-01`]);
        resultId = (await client.query("INSERT INTO recurring_costs (name, amount_minor, due_day, estimated, from_month) VALUES ($1,$2,$3,$4,$5) RETURNING id", [next.name, next.v, next.due_day, next.estimated, `${month}-01`])).rows[0].id;
      } else {
        await client.query("UPDATE recurring_costs SET name = $2, amount_minor = $3, due_day = $4, estimated = $5 WHERE id = $1", [id, next.name, next.v, next.due_day, next.estimated]);
      }
      await client.query("COMMIT");
      await audit(d.pool, admin.userId, "recurring_cost_edit", "recurring_cost", resultId, { month, ...next });
      return json(200, { id: resultId });
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  });
}

/** Tira uma despesa fixa a partir do mês `?mes=` (padrão: este). Se ela começou nesse mês, apaga; senão só a encerra no mês anterior, e os meses passados continuam com o custo. */
export function handleDeleteRecurringCost(req: Request, id: string, d: AdminDeps): Promise<Response> {
  return guard(async () => {
    const admin = await requireAdmin(req, d);
    if (!isUuid(id)) return json(404, { error: "Despesa não encontrada." });
    const mes = new URL(req.url).searchParams.get("mes") ?? thisMonth();
    if (!MONTH_RE.test(mes)) return bad("O mês deve estar no formato AAAA-MM.");
    const cur = (await d.pool.query("SELECT name, from_month::text AS from_month, until_month::text AS until_month FROM recurring_costs WHERE id = $1", [id])).rows[0];
    if (!cur || (cur.until_month && (cur.until_month as string) < `${mes}-01`)) return json(404, { error: "Despesa não encontrada." });
    if ((cur.from_month as string) >= `${mes}-01`) await d.pool.query("DELETE FROM recurring_costs WHERE id = $1", [id]);
    else await d.pool.query("UPDATE recurring_costs SET until_month = $2 WHERE id = $1", [id, `${prevMonth(mes)}-01`]);
    await audit(d.pool, admin.userId, "recurring_cost_delete", "recurring_cost", id, { name: cur.name, month: mes });
    return json(200, { ok: true });
  });
}

/** Cria um limite de custo (alerta ou pausa) para global, provedor ou usuário. */
export function handleCreateLimit(req: Request, d: AdminDeps): Promise<Response> {
  return guard(async () => {
    const admin = await requireAdmin(req, d);
    const b = await readJson(req);
    if (!b || !["global", "provider", "user"].includes(b.scope as string)) return bad("Escolha o escopo: global, provedor ou usuário.");
    if (!["day", "month"].includes(b.period as string)) return bad("O período deve ser dia ou mês.");
    if (!["alert", "pause"].includes(b.action as string)) return bad("A ação deve ser alertar ou pausar.");
    if (!isInt(b.limitMicroUsd) || b.limitMicroUsd <= 0) return bad("Informe o limite em micro-USD (inteiro positivo).");
    if (b.scope === "provider" && (typeof b.provider !== "string" || !b.provider.trim())) return bad("Informe o provedor.");
    if (b.scope === "user" && !(await userExists(d.pool, b.userId))) return bad("Informe um usuário válido.");
    const r = await d.pool.query(
      "INSERT INTO cost_limits (scope, provider, user_id, period, limit_micro_usd, action) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id",
      [b.scope, b.scope === "provider" ? (b.provider as string).trim() : null, b.scope === "user" ? b.userId : null, b.period, b.limitMicroUsd, b.action],
    );
    await audit(d.pool, admin.userId, "cost_limit_add", "cost_limit", r.rows[0].id, b);
    return json(201, { id: r.rows[0].id });
  });
}

/** Exclui um limite e libera a pausa que ele tiver criado (senão ela continuaria valendo sem o limite). */
export function handleDeleteLimit(req: Request, id: string, d: AdminDeps): Promise<Response> {
  return guard(async () => {
    const admin = await requireAdmin(req, d);
    if (!isUuid(id)) return json(404, { error: "Limite não encontrado." });
    const client = await d.pool.connect();
    try {
      await client.query("BEGIN");
      // a pausa é solta antes: ao excluir o limite o banco esquece quem a criou
      await client.query("UPDATE pauses SET released_at = now() WHERE limit_id = $1 AND released_at IS NULL", [id]);
      const old = (await client.query("DELETE FROM cost_limits WHERE id = $1 RETURNING scope, provider, user_id, period, limit_micro_usd, action", [id])).rows[0];
      if (!old) {
        await client.query("ROLLBACK");
        return json(404, { error: "Limite não encontrado." });
      }
      await client.query("COMMIT");
      await audit(d.pool, admin.userId, "cost_limit_delete", "cost_limit", id, old);
      return json(200, { ok: true });
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  });
}

export function handleReleasePause(req: Request, pauseId: string, d: AdminDeps): Promise<Response> {
  return guard(async () => {
    const admin = await requireAdmin(req, d);
    if (!isUuid(pauseId) || !(await d.pool.query("SELECT 1 FROM pauses WHERE id = $1", [pauseId])).rowCount) return json(404, { error: "Pausa não encontrada." });
    await releasePause(d.pool, pauseId, admin.userId);
    return json(200, { ok: true });
  });
}
