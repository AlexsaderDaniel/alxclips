import type { Pool } from "pg";
import type { S3Like } from "@alx/storage";

/** Apaga do S3 (e marca no banco) os segmentos de buffer e os arquivos de corte que passaram da validade. */
export async function sweepExpired(
  pool: Pool,
  s3: S3Like,
  now: number,
  log: (line: string) => void = () => undefined,
): Promise<{ segments: number; assets: number }> {
  const out = { segments: 0, assets: 0 };
  const targets: { table: "buffer_segments" | "assets"; counter: "segments" | "assets" }[] = [
    { table: "buffer_segments", counter: "segments" },
    { table: "assets", counter: "assets" },
  ];
  for (const { table, counter } of targets) {
    const rows = (
      await pool.query(
        `SELECT id, storage_key FROM ${table}
         WHERE deleted_at IS NULL AND expires_at IS NOT NULL AND expires_at <= to_timestamp($1::double precision / 1000)`,
        [now],
      )
    ).rows as { id: string; storage_key: string }[];
    for (const r of rows) {
      try {
        await s3.remove(r.storage_key);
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
/**
 * Exclui sozinho os cortes descartados há mais de `ttlDays` dias (mesmo efeito de "Excluir" na tela: some da lista
 * e o projeto é apagado; o vídeo já foi para a faxina ao descartar). `ttlDays` 0 desliga. Devolve quantos excluiu.
 */
export async function purgeDiscarded(pool: Pool, now: number, ttlDays: number): Promise<number> {
  if (!(ttlDays > 0)) return 0;
  const cutoff = now - ttlDays * 86_400_000;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const ids = (
      await client.query(
        `UPDATE moments SET deleted_at = to_timestamp($2::double precision / 1000)
         WHERE state = 'discarded' AND deleted_at IS NULL AND decided_at <= to_timestamp($1::double precision / 1000) RETURNING id`,
        [cutoff, now],
      )
    ).rows.map((r) => r.id as string);
    if (ids.length) {
      await client.query("UPDATE projects SET deleted_at = to_timestamp($2::double precision / 1000) WHERE moment_id = ANY($1::uuid[]) AND deleted_at IS NULL", [ids, now]);
      await client.query(
        `UPDATE assets SET expires_at = LEAST(COALESCE(expires_at, to_timestamp($2::double precision / 1000)), to_timestamp($2::double precision / 1000))
         WHERE deleted_at IS NULL AND project_id IN (SELECT id FROM projects WHERE moment_id = ANY($1::uuid[]))`,
        [ids, now],
      );
    }
    await client.query("COMMIT");
    return ids.length;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
