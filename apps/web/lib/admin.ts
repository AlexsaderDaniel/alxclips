import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { releasePause } from "@alx/admin";
import { debit, grant, InsufficientCreditsError } from "@alx/credits";
import { guard, isUuid, json, readJson } from "./http";
import { requireAdmin } from "./session";

export type AdminDeps = { pool: Pool; secret?: string };

const bad = (text: string) => json(422, { error: text });
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);

async function audit(pool: Pool, actor: string, action: string, targetType: string, targetId: string, data: unknown) {
  await pool.query("INSERT INTO audit_log (actor_user_id, action, target_type, target_id, data) VALUES ($1,$2,$3,$4,$5)", [actor, action, targetType, targetId, JSON.stringify(data)]);
}

async function userExists(pool: Pool, id: unknown): Promise<boolean> {
  return typeof id === "string" && isUuid(id) && (await pool.query("SELECT 1 FROM users WHERE id = $1", [id])).rowCount === 1;
}

/** Ajusta créditos de um usuário (positivo concede, negativo desconta). */
export function handleCredits(req: Request, d: AdminDeps): Promise<Response> {
  return guard(async () => {
    const admin = await requireAdmin(req, d.secret);
    const b = await readJson(req);
    if (!b || !isInt(b.amount) || b.amount === 0 || Math.abs(b.amount) > 100_000) return bad("Informe um valor inteiro diferente de zero (até 100 mil).");
    if (typeof b.note !== "string" || !b.note.trim() || b.note.length > 200) return bad("Escreva uma nota curta explicando o ajuste.");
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
    await audit(d.pool, admin.userId, "credits_adjust", "user", userId, { amount: b.amount, note: b.note.trim() });
    return json(200, { ok: true });
  });
}

/** Suspende ou reativa um usuário; suspender para os monitores e bloqueia login, monitor novo e exportação. */
export function handleSuspend(req: Request, d: AdminDeps): Promise<Response> {
  return guard(async () => {
    const admin = await requireAdmin(req, d.secret);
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
    return json(200, { ok: true });
  });
}

/** Registra um pagamento manual (no beta a cobrança é feita à mão). */
export function handlePayment(req: Request, d: AdminDeps): Promise<Response> {
  return guard(async () => {
    const admin = await requireAdmin(req, d.secret);
    const b = await readJson(req);
    if (!b || !isInt(b.amountMinor) || b.amountMinor <= 0 || b.amountMinor > 1_000_000_000) return bad("Informe o valor em centavos (inteiro positivo).");
    if (typeof b.currency !== "string" || !/^[A-Z]{3}$/.test(b.currency)) return bad("Informe a moeda com 3 letras maiúsculas (ex.: BRL).");
    if (!(await userExists(d.pool, b.userId))) return json(404, { error: "Usuário não encontrado." });
    const r = await d.pool.query("INSERT INTO payments (user_id, amount_minor, currency, provider, status) VALUES ($1,$2,$3,'manual','paid') RETURNING id", [b.userId, b.amountMinor, b.currency]);
    await audit(d.pool, admin.userId, "payment_manual", "payment", r.rows[0].id, { userId: b.userId, amountMinor: b.amountMinor, currency: b.currency });
    return json(201, { id: r.rows[0].id });
  });
}

const shortText = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= 80;

/** Valor do custo em micro-USD: aceita `amountUsd` (dólares, com centavos) ou `amountMicroUsd` (inteiro). null = ausente; undefined = inválido. */
function amountMicro(b: Record<string, unknown>): number | null | undefined {
  if (b.amountUsd !== undefined) return typeof b.amountUsd === "number" && Number.isFinite(b.amountUsd) && b.amountUsd >= 0 && b.amountUsd <= 1_000_000 ? Math.round(b.amountUsd * 1_000_000) : undefined;
  if (b.amountMicroUsd !== undefined) return isInt(b.amountMicroUsd) && b.amountMicroUsd >= 0 ? b.amountMicroUsd : undefined;
  return null;
}
const DUPLICATE = () => json(409, { error: "Já existe um custo com esse nome neste mês." });

/** Registra um custo fixo do mês (mensalidade do VPS etc.). Valor em dólares (`amountUsd`) ou micro-USD; sem provedor vira "outros". Um por (provedor, nome, mês). */
export function handleFixedCost(req: Request, d: AdminDeps): Promise<Response> {
  return guard(async () => {
    const admin = await requireAdmin(req, d.secret);
    const b = await readJson(req);
    if (!b || !shortText(b.item) || (b.provider !== undefined && !shortText(b.provider))) return bad("Informe o nome do custo.");
    if (typeof b.month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(b.month)) return bad("O mês deve estar no formato AAAA-MM.");
    const micro = amountMicro(b);
    if (typeof micro !== "number") return bad("Informe o valor em dólares (zero ou mais).");
    const provider = b.provider === undefined ? "outros" : (b.provider as string).trim();
    try {
      const r = await d.pool.query("INSERT INTO fixed_costs (provider, item, month, amount_micro_usd) VALUES ($1,$2,$3,$4) RETURNING id", [provider, b.item.trim(), `${b.month}-01`, micro]);
      await audit(d.pool, admin.userId, "fixed_cost_add", "fixed_cost", r.rows[0].id, { provider, item: b.item, month: b.month, amountMicroUsd: micro });
      return json(201, { id: r.rows[0].id });
    } catch (err) {
      if ((err as { code?: string }).code === "23505") return DUPLICATE();
      throw err;
    }
  });
}

/** Edita o nome e/ou o valor de um custo fixo. */
export function handleUpdateFixedCost(req: Request, id: string, d: AdminDeps): Promise<Response> {
  return guard(async () => {
    const admin = await requireAdmin(req, d.secret);
    if (!isUuid(id)) return json(404, { error: "Custo não encontrado." });
    const b = (await readJson(req)) ?? {};
    const hasItem = b.item !== undefined;
    if (hasItem && !shortText(b.item)) return bad("Dê um nome ao custo (até 80 letras).");
    const micro = amountMicro(b);
    if (micro === undefined) return bad("Informe o valor em dólares (zero ou mais).");
    if (!hasItem && micro === null) return bad("Informe o nome ou o valor.");
    try {
      const r = await d.pool.query(
        "UPDATE fixed_costs SET item = COALESCE($2, item), amount_micro_usd = COALESCE($3, amount_micro_usd) WHERE id = $1 RETURNING provider, item, amount_micro_usd::bigint AS v",
        [id, hasItem ? (b.item as string).trim() : null, micro],
      );
      if (!r.rowCount) return json(404, { error: "Custo não encontrado." });
      await audit(d.pool, admin.userId, "fixed_cost_edit", "fixed_cost", id, { item: r.rows[0].item, amountMicroUsd: Number(r.rows[0].v) });
      return json(200, { ok: true });
    } catch (err) {
      if ((err as { code?: string }).code === "23505") return DUPLICATE();
      throw err;
    }
  });
}

export function handleDeleteFixedCost(req: Request, id: string, d: AdminDeps): Promise<Response> {
  return guard(async () => {
    const admin = await requireAdmin(req, d.secret);
    if (!isUuid(id)) return json(404, { error: "Custo não encontrado." });
    const r = await d.pool.query("DELETE FROM fixed_costs WHERE id = $1 RETURNING provider, item, month::text AS month, amount_micro_usd::bigint AS v", [id]);
    if (!r.rowCount) return json(404, { error: "Custo não encontrado." });
    await audit(d.pool, admin.userId, "fixed_cost_delete", "fixed_cost", id, { provider: r.rows[0].provider, item: r.rows[0].item, month: r.rows[0].month, amountMicroUsd: Number(r.rows[0].v) });
    return json(200, { ok: true });
  });
}

/** Cria um limite de custo (alerta ou pausa) para global, provedor ou usuário. */
export function handleCreateLimit(req: Request, d: AdminDeps): Promise<Response> {
  return guard(async () => {
    const admin = await requireAdmin(req, d.secret);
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

export function handleReleasePause(req: Request, pauseId: string, d: AdminDeps): Promise<Response> {
  return guard(async () => {
    const admin = await requireAdmin(req, d.secret);
    if (!isUuid(pauseId) || !(await d.pool.query("SELECT 1 FROM pauses WHERE id = $1", [pauseId])).rowCount) return json(404, { error: "Pausa não encontrada." });
    await releasePause(d.pool, pauseId, admin.userId);
    return json(200, { ok: true });
  });
}
