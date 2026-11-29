import { createHash } from "node:crypto";
import type { Pool } from "pg";

const lockKey = (name: string) => createHash("sha256").update(`alx:${name}`).digest().readBigInt64BE(0).toString();

/** Algum processo com este nome está vivo? Só olha a trava no banco, sem tentar pegá-la. */
export async function singletonHeld(pool: Pool, name: string): Promise<boolean> {
  // trava de um número de 64 bits aparece partida em duas colunas (parte alta e baixa), com objsubid 1
  const r = await pool.query(
    `SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND granted AND objsubid = 1
       AND database = (SELECT oid FROM pg_database WHERE datname = current_database())
       AND ((classid::bigint << 32) | objid::bigint) = $1::bigint`,
    [lockKey(name)],
  );
  return (r.rowCount ?? 0) > 0;
}

/**
 * Garante um único processo com este nome (por exemplo, um só worker): pega uma trava do Postgres numa conexão dedicada.
 * Se outro processo já tem a trava, devolve null. A trava some sozinha se o processo morrer. Chame o resultado para soltar.
 */
export async function acquireSingleton(pool: Pool, name: string): Promise<(() => Promise<void>) | null> {
  const key = lockKey(name);
  const client = await pool.connect();
  try {
    const ok = (await client.query("SELECT pg_try_advisory_lock($1::bigint) AS ok", [key])).rows[0].ok as boolean;
    if (!ok) {
      client.release();
      return null;
    }
  } catch (err) {
    client.release();
    throw err;
  }
  return async () => {
    try {
      await client.query("SELECT pg_advisory_unlock($1::bigint)", [key]);
    } finally {
      client.release();
    }
  };
}
