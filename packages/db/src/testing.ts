import pg from "pg";

const ADMIN_URL =
  process.env.TEST_ADMIN_DATABASE_URL ?? "postgres://postgres:dev@localhost:5433/postgres";
const TEST_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:dev@localhost:5433/alx_test";

/** Garante o banco alx_test, apaga tudo do schema public e devolve um pool novo. */
export async function resetTestDb(): Promise<pg.Pool> {
  const admin = new pg.Client({ connectionString: ADMIN_URL });
  await admin.connect();
  try {
    const found = await admin.query("SELECT 1 FROM pg_database WHERE datname = 'alx_test'");
    if (found.rowCount === 0) await admin.query("CREATE DATABASE alx_test");
  } finally {
    await admin.end();
  }
  const pool = new pg.Pool({ connectionString: TEST_URL });
  await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  return pool;
}
