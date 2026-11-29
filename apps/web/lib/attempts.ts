import type { Pool } from "pg";

export type Limit = { key: string; max: number; windowMs: number };

/**
 * Janela deslizante no Postgres. A tentativa é gravada antes de ser contada, para pedidos em paralelo não furarem o
 * limite. Devolve null quando passou; senão, `release()` apaga a tentativa (ex.: login certo não conta).
 */
export async function reserve(pool: Pool, limits: Limit[], now: Date): Promise<{ release(): Promise<void> } | null> {
  await pool.query("DELETE FROM auth_attempts WHERE at < $1", [new Date(now.getTime() - 24 * 3600_000)]);
  const ids: string[] = [];
  const release = async () => void (await pool.query("DELETE FROM auth_attempts WHERE id = ANY($1::bigint[])", [ids]));
  for (const l of limits) {
    ids.push((await pool.query("INSERT INTO auth_attempts (key, at) VALUES ($1,$2) RETURNING id", [l.key, now])).rows[0].id);
    const n = (await pool.query("SELECT count(*)::int AS n FROM auth_attempts WHERE key = $1 AND at > $2", [l.key, new Date(now.getTime() - l.windowMs)])).rows[0].n;
    if (n > l.max) {
      await release();
      return null;
    }
  }
  return { release };
}
