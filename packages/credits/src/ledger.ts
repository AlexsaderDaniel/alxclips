import type { Pool, PoolClient } from "pg";
import type { Queryable } from "@alx/db";

export class InsufficientCreditsError extends Error {
  constructor(public needed: number, public balance: number) {
    super(`Créditos insuficientes: precisa de ${needed}, saldo ${balance}`);
    this.name = "InsufficientCreditsError";
  }
}

export async function getBalance(db: Queryable, userId: string): Promise<number> {
  const r = await db.query("SELECT COALESCE(SUM(delta),0)::bigint AS balance FROM credit_ledger WHERE user_id = $1", [userId]);
  return Number(r.rows[0].balance);
}

export async function grant(
  db: Queryable,
  userId: string,
  amount: number,
  reason: "admin_grant" | "plan_grant" | "purchase",
  idemKey: string,
): Promise<void> {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error("amount deve ser inteiro positivo");
  await db.query(
    `INSERT INTO credit_ledger (user_id, delta, reason, idempotency_key) VALUES ($1,$2,$3,$4)
     ON CONFLICT (idempotency_key) DO NOTHING`,
    [userId, amount, reason, idemKey],
  );
}

/**
 * Cobra créditos. Transação com trava por usuário: saldo nunca fica negativo, mesma chave nunca cobra duas vezes.
 * Com um cliente já em mãos (fora de transação), cobra nele, sem pedir outra conexão ao pool nem devolver essa.
 */
export async function debit(
  pool: Pool | PoolClient,
  userId: string,
  amount: number,
  reason: "render" | "tts" | "monitor_overage" | "adjustment",
  ref: { type: string; id: string },
  idemKey: string,
): Promise<{ duplicate: boolean }> {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error("amount deve ser inteiro positivo");
  const own = "release" in pool ? null : await pool.connect();
  const client = own ?? (pool as PoolClient);
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [userId]);
    const dup = await client.query("SELECT 1 FROM credit_ledger WHERE idempotency_key = $1", [idemKey]);
    if (dup.rowCount) {
      await client.query("COMMIT");
      return { duplicate: true };
    }
    const balance = await getBalance(client, userId);
    if (balance < amount) throw new InsufficientCreditsError(amount, balance);
    await client.query(
      `INSERT INTO credit_ledger (user_id, delta, reason, ref_type, ref_id, idempotency_key) VALUES ($1,$2,$3,$4,$5,$6)`,
      [userId, -amount, reason, ref.type, ref.id, idemKey],
    );
    await client.query("COMMIT");
    return { duplicate: false };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    own?.release();
  }
}

/** Devolve um débito, uma vez só (chave própria refund:<idemKey>). Sem débito, não faz nada. */
export async function refund(db: Queryable, idemKeyOfDebit: string): Promise<void> {
  await db.query(
    `INSERT INTO credit_ledger (user_id, delta, reason, ref_type, ref_id, idempotency_key)
     SELECT user_id, -delta, 'refund', ref_type, ref_id, 'refund:' || idempotency_key
     FROM credit_ledger WHERE idempotency_key = $1 AND delta < 0
     ON CONFLICT (idempotency_key) DO NOTHING`,
    [idemKeyOfDebit],
  );
}
