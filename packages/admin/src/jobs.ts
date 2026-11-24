import type { Queryable } from "@alx/db";

/** Fila por tipo de job: aguardando, rodando e falhos nas últimas 24 h. */
export async function jobsOverview(db: Queryable): Promise<{ type: string; queued: number; running: number; failed24h: number }[]> {
  const rows = (
    await db.query(
      `SELECT type,
              count(*) FILTER (WHERE state = 'queued')::int AS queued,
              count(*) FILTER (WHERE state = 'running')::int AS running,
              count(*) FILTER (WHERE state = 'failed' AND finished_at > now() - interval '24 hours')::int AS failed24h
       FROM jobs GROUP BY type ORDER BY type`,
    )
  ).rows;
  return rows.map((r) => ({ type: r.type as string, queued: r.queued as number, running: r.running as number, failed24h: r.failed24h as number }));
}
