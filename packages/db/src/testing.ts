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

let seq = 0;
/** Cria um usuário de teste (plano beta) e devolve o id. */
export async function seedUser(
  db: Pick<pg.Pool, "query">,
  o: { role?: "user" | "admin"; status?: "active" | "suspended"; login?: string } = {},
): Promise<string> {
  seq++;
  const login = o.login ?? `user${seq}_${Date.now() % 100000}`;
  const r = await db.query(
    `INSERT INTO users (twitch_user_id, twitch_login, role, status, plan_id)
     VALUES ($1, $2, $3, $4, 'beta') RETURNING id`,
    [`tw_${login}`, login, o.role ?? "user", o.status ?? "active"],
  );
  return r.rows[0].id as string;
}
