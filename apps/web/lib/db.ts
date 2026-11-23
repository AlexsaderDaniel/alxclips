import pg from "pg";

const g = globalThis as unknown as { __alxPool?: pg.Pool };

/** Um pool por processo (sobrevive ao hot reload do Next em desenvolvimento). */
export function getPool(): pg.Pool {
  g.__alxPool ??= new pg.Pool({
    connectionString: process.env.DATABASE_URL ?? "postgres://postgres:dev@localhost:5433/alx",
    max: 10,
  });
  return g.__alxPool;
}
