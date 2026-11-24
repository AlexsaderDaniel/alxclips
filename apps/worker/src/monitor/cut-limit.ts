import type { Pool } from "pg";

/**
 * Pode criar mais um corte automático neste monitor? O plano do dono define o máximo por hora (nulo = sem limite).
 * Contam os cortes automáticos (chat e volume) criados na última hora, mesmo os já descartados;
 * o "Cortar agora" (manual) nunca entra na conta nem é barrado.
 */
export async function autoCutAllowed(pool: Pool, monitorId: string): Promise<boolean> {
  const r = (
    await pool.query(
      `SELECT p.max_auto_cuts_per_hour AS lim,
              (SELECT count(*)::int FROM moments x
               WHERE x.monitor_id = m.id AND x.reason <> 'manual' AND x.created_at > now() - interval '1 hour') AS used
       FROM monitors m JOIN users u ON u.id = m.user_id JOIN plans p ON p.id = u.plan_id
       WHERE m.id = $1`,
      [monitorId],
    )
  ).rows[0];
  if (!r) return false;
  return r.lim === null || r.used < r.lim;
}
