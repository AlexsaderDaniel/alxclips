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