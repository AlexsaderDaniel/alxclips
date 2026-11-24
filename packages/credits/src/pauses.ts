import type { Queryable } from "@alx/db";

/** Há uma pausa de custo valendo para este usuário e/ou provedor (ou global)? Pausa automática acaba no fim do período. */
export async function checkPaused(
  db: Queryable,
  o: { userId?: string; provider?: string },
  now: Date = new Date(),
): Promise<{ paused: boolean; reason?: string }> {
  const r = await db.query(
    `SELECT reason FROM pauses
     WHERE released_at IS NULL AND (period_end IS NULL OR period_end > $3)
       AND (scope = 'global' OR (scope = 'user' AND user_id = $1) OR (scope = 'provider' AND provider = $2))
     ORDER BY created_at LIMIT 1`,
    [o.userId ?? null, o.provider ?? null, now.toISOString()],
  );
  return r.rows[0] ? { paused: true, reason: r.rows[0].reason as string } : { paused: false };
}
