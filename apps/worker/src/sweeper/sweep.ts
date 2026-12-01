import type { Pool, PoolClient } from "pg";
import { proxyKey, thumbKey, type S3Like } from "@alx/storage";

/** Apaga do S3 (e marca no banco) os segmentos de buffer, os arquivos (com a cópia leve e a miniatura) e os vídeos exportados vencidos. */
export async function sweepExpired(
  pool: Pool,
  s3: S3Like,
  now: number,
  log: (line: string) => void = () => undefined,
): Promise<{ segments: number; assets: number; exports: number }> {
  const out = { segments: 0, assets: 0, exports: 0 };
  const targets: { table: "buffer_segments" | "assets" | "exports"; counter: keyof typeof out }[] = [
    { table: "buffer_segments", counter: "segments" },
    { table: "assets", counter: "assets" },
    { table: "exports", counter: "exports" },
  ];
  for (const { table, counter } of targets) {
    const rows = (
      await pool.query(
        `SELECT id, storage_key FROM ${table}
         WHERE deleted_at IS NULL AND storage_key IS NOT NULL AND expires_at <= to_timestamp($1::double precision / 1000)`,
        [now],
      )
    ).rows as { id: string; storage_key: string }[];
    for (const r of rows) {
      try {
        await s3.remove(r.storage_key);
        if (table === "assets") {
          await s3.remove(proxyKey(r.id));
          await s3.remove(thumbKey(r.id));
        }
      } catch (err) {
        log(`faxina: não consegui apagar ${r.storage_key}: ${(err as Error).message}`);
        continue; // continua pendente e tenta de novo na próxima rodada
      }
      await pool.query(`UPDATE ${table} SET deleted_at = to_timestamp($2::double precision / 1000) WHERE id = $1`, [r.id, now]);
      out[counter]++;
    }
  }
  return out;
}
/** Roda numa transação e marca como vencidos agora os envios e vídeos exportados dos projetos que saíram. */
async function purge(pool: Pool, now: number, work: (client: PoolClient, at: number) => Promise<{ count: number; projects: string[] }>): Promise<number> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const r = await work(client, now);
    if (r.projects.length) {
      for (const table of ["assets", "exports"]) {
        await client.query(
          `UPDATE ${table} SET expires_at = LEAST(COALESCE(expires_at, to_timestamp($2::double precision / 1000)), to_timestamp($2::double precision / 1000))
           WHERE deleted_at IS NULL AND project_id = ANY($1::uuid[])`,
          [r.projects, now],
        );
      }
    }
    await client.query("COMMIT");
    return r.count;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Exclui sozinho os cortes descartados há mais de `ttlHours` horas (mesmo efeito de "Excluir" na tela: some da lista
 * e o projeto é apagado). `ttlHours` 0 desliga. Devolve quantos excluiu.
 */
export async function purgeDiscarded(pool: Pool, now: number, ttlHours: number): Promise<number> {
  if (!(ttlHours > 0)) return 0;
  return purge(pool, now, async (client) => {
    const ids = (
      await client.query(
        `UPDATE moments SET deleted_at = to_timestamp($2::double precision / 1000)
         WHERE state = 'discarded' AND deleted_at IS NULL AND decided_at <= to_timestamp($1::double precision / 1000) RETURNING id`,
        [now - ttlHours * 3_600_000, now],
      )
    ).rows.map((r) => r.id as string);
    const projects = (
      await client.query(
        "UPDATE projects SET deleted_at = to_timestamp($2::double precision / 1000) WHERE moment_id = ANY($1::uuid[]) AND deleted_at IS NULL RETURNING id",
        [ids, now],
      )
    ).rows.map((r) => r.id as string);
    return { count: ids.length, projects };
  });
}

/**
 * Corte pendente ou aprovado cujo vídeo venceu: sai de Cortes. O projeto (e os arquivos enviados para ele) sai junto,
 * a não ser que tenha um vídeo exportado ainda no prazo, que continua para baixar. A montagem de vários cortes (projeto
 * sem corte, com cópias dos vídeos) sai do mesmo jeito quando as cópias vencem. Devolve quantos cortes saíram.
 */
export async function purgeExpiredCuts(pool: Pool, now: number): Promise<number> {
  const cutExpired = (project: string) =>
    `EXISTS (SELECT 1 FROM assets a WHERE a.project_id = ${project} AND a.origin <> 'upload' AND a.expires_at <= to_timestamp($1::double precision / 1000))`;
  return purge(pool, now, async (client) => {
    const moments = await client.query(
      `UPDATE moments m SET deleted_at = to_timestamp($1::double precision / 1000)
       WHERE m.deleted_at IS NULL AND m.state IN ('pending','approved')
         AND EXISTS (SELECT 1 FROM projects p WHERE p.moment_id = m.id AND ${cutExpired("p.id")})`,
      [now],
    );
    const projects = (
      await client.query(
        `UPDATE projects p SET deleted_at = to_timestamp($1::double precision / 1000)
         WHERE p.deleted_at IS NULL AND ${cutExpired("p.id")}
           AND (p.moment_id IS NULL OR EXISTS (SELECT 1 FROM moments m WHERE m.id = p.moment_id AND m.deleted_at IS NOT NULL))
           AND NOT EXISTS (SELECT 1 FROM exports e WHERE e.project_id = p.id AND e.deleted_at IS NULL
                 AND (e.state IN ('queued','rendering') OR (e.state = 'done' AND (e.expires_at IS NULL OR e.expires_at > to_timestamp($1::double precision / 1000)))))
         RETURNING p.id`,
        [now],
      )
    ).rows.map((r) => r.id as string);
    return { count: moments.rowCount ?? 0, projects };
  });
}
