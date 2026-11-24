import { createHash } from "node:crypto";
import type { Pool } from "pg";

/**
 * Garante um único processo com este nome (por exemplo, um só worker): pega uma trava do Postgres numa conexão dedicada.
 * Se outro processo já tem a trava, devolve null. A trava some sozinha se o processo morrer. Chame o resultado para soltar.
 */
export async function acquireSingleton(pool: Pool, name: string): Promise<(() => Promise<void>) | null> {
  const key = createHash("sha256").update(`alx:${name}`).digest().readBigInt64BE(0).toString();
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
