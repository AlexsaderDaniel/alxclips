import pg from "pg";

const g = globalThis as unknown as { __alxPool?: pg.Pool };

/** Um pool por processo (sobrevive ao hot reload do Next em desenvolvimento). */
export function getPool(): pg.Pool {
  g.__alxPool ??= new pg.Pool({
    connectionString: process.env.DATABASE_URL ?? "postgres://postgres:dev@localhost:5433/alx",
    max: 10,
    // limites para um pedido preso (ex.: esperando uma trava) não segurar o pool para sempre
    connectionTimeoutMillis: 10_000,
    statement_timeout: 30_000,
  });
  return g.__alxPool;
}
