import type { Pool } from "pg";

const MIN = 60_000;
/** Menos que isso, o corte normal ainda pode estar rodando; mais que isso, o buffer (15 min) já apagou o trecho. */
const AFTER_MS = 3 * MIN;
const BEFORE_MS = 14 * MIN;
const PER_ROUND = 3;

/**
 * Corte que ficou sem vídeo (o monitor reiniciou, o worker foi publicado ou caiu no meio do corte): refaz enquanto o buffer
 * ainda guarda o trecho. Sem segmentos, o próprio corte marca o momento como expirado e a rodada seguinte o ignora.
 * Devolve quantos cortes deram certo.
 */
export async function retryLostCuts(pool: Pool, cut: (momentId: string) => Promise<unknown>, now: number, log: (line: string) => void = () => undefined): Promise<number> {
  const rows = (
    await pool.query(
      `SELECT m.id FROM moments m
       WHERE m.state = 'pending' AND m.deleted_at IS NULL AND m.source = 'buffer'
         AND m.created_at < to_timestamp($1::double precision / 1000) AND m.created_at > to_timestamp($2::double precision / 1000)
         AND NOT EXISTS (SELECT 1 FROM projects p WHERE p.moment_id = m.id)
       ORDER BY m.created_at LIMIT $3`,
      [now - AFTER_MS, now - BEFORE_MS, PER_ROUND],
    )
  ).rows as { id: string }[];
  let done = 0;
  for (const { id } of rows) {
    try {
      await cut(id);
      done++;
      log(`corte refeito: momento ${id}`);
    } catch (err) {
      log(`momento ${id}: não consegui refazer o corte (${(err as Error).message})`);
    }
  }
  return done;
}
