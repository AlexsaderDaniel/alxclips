import type { Pool } from "pg";
import { FILES_AFTER_END_DAYS } from "@alx/credits";

/**
 * Quem pode ter os arquivos apagados: plano pago que terminou há `FILES_AFTER_END_DAYS` dias. Não apaga se há uma
 * assinatura esperando a primeira cobrança, nem enquanto a assinatura do plano (ou outra ativa) não foi consultada no
 * Mercado Pago depois do prazo: com o worker ou o MP fora do ar, uma renovação paga ainda pode aparecer.
 * Parâmetros: $1 = agora, $2 = dias.
 */
const DUE = `
  SELECT u.id, u.plan_ends_at + make_interval(days => $2::int) AS deadline
  FROM users u JOIN plans p ON p.id = u.plan_id
  WHERE p.kind = 'paid' AND u.plan_ends_at + make_interval(days => $2::int) <= $1
    AND NOT EXISTS (
      SELECT 1 FROM subscriptions s WHERE s.user_id = u.id AND (
        s.status IN ('creating','pending')
        OR ((s.id = u.subscription_id OR s.status = 'active')
            AND (s.synced_at IS NULL OR s.synced_at < u.plan_ends_at + make_interval(days => $2::int)))))`;

/** Linhas que ainda ocupam lugar (criadas até o prazo): arquivo sem data de apagar hoje, projeto ou corte na lista. */
const FILE = "deleted_at IS NULL AND created_at <= $2 AND (expires_at IS NULL OR expires_at > $3)";
const MOMENT = "m.monitor_id = mo.id AND mo.user_id = $1 AND m.deleted_at IS NULL AND m.created_at <= $2";

/**
 * Tira da lista os cortes e projetos e vence agora todos os arquivos de quem passou do prazo; a faxina (`sweepExpired`)
 * apaga do armazenamento. Conta, créditos e pagamentos ficam. Devolve quantas contas foram limpas.
 * shortcut: contas já limpas são conferidas a cada rodada; com milhares delas, marcar na conta que já foi limpa.
 */
export async function purgeEndedPlans(pool: Pool, now: number): Promise<number> {
  const at = new Date(now);
  const due = await pool.query(DUE, [at, FILES_AFTER_END_DAYS]);
  let cleaned = 0;
  for (const { id } of due.rows) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      // a mesma trava das assinaturas: confere de novo, sem ninguém renovando no meio
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`sub:${id}`]);
      const still = (await client.query(`${DUE} AND u.id = $3 FOR UPDATE OF u`, [at, FILES_AFTER_END_DAYS, id])).rows[0];
      let rows = 0;
      if (still) {
        for (const table of ["assets", "exports"]) {
          rows += (await client.query(`UPDATE ${table} SET expires_at = $3 WHERE user_id = $1 AND ${FILE}`, [id, still.deadline, at])).rowCount ?? 0;
        }
        rows += (await client.query("UPDATE projects SET deleted_at = $3 WHERE user_id = $1 AND deleted_at IS NULL AND created_at <= $2", [id, still.deadline, at])).rowCount ?? 0;
        rows += (await client.query(`UPDATE moments m SET deleted_at = $3 FROM monitors mo WHERE ${MOMENT}`, [id, still.deadline, at])).rowCount ?? 0;
      }
      await client.query("COMMIT");
      if (rows) cleaned++;
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }
  return cleaned;
}
