import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { MemoryS3, proxyKey, thumbKey } from "@alx/storage";
import { purgeEndedPlans } from "../src/sweeper/ended-plans";
import { sweepExpired } from "../src/sweeper/sweep";

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});
beforeEach(async () => {
  await pool.query("TRUNCATE users CASCADE");
});

const DAY = 86_400_000;
const NOW = Date.UTC(2027, 0, 20, 12, 0, 0);
const at = (days: number) => new Date(NOW + days * DAY);

/** Conta com um corte, um projeto com envio (sem prazo) e um vídeo exportado. */
async function account(plan: string, endsAt: Date | null, createdAt = at(-20)) {
  const u = await seedUser(pool);
  await pool.query("UPDATE users SET plan_id = $2, plan_started_at = $3, plan_ends_at = $4 WHERE id = $1", [u, plan, at(-40), endsAt]);
  const prof = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [u])).rows[0].id;
  const monitor = (
    await pool.query("INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status) VALUES ($1,'1','c','buffer',$2,'stopped') RETURNING id", [u, prof])
  ).rows[0].id;
  const moment = (
    await pool.query(
      `INSERT INTO moments (monitor_id, start_ts, end_ts, peak_ts, score, reason, source, state, created_at)
       VALUES ($1,$2,$2::timestamptz + interval '30 seconds',$2,0.5,'manual','buffer','approved',$2) RETURNING id`,
      [monitor, createdAt],
    )
  ).rows[0].id;
  const project = (
    await pool.query("INSERT INTO projects (user_id, moment_id, schema_version, doc, created_at) VALUES ($1,$2,'1','{}',$3) RETURNING id", [u, moment, createdAt])
  ).rows[0].id;
  const asset = randomUUID();
  await pool.query(
    "INSERT INTO assets (id, project_id, user_id, kind, origin, storage_key, size_bytes, created_at) VALUES ($1,$2,$3,'video','upload',$4,10,$5)",
    [asset, project, u, `a/${asset}`, createdAt],
  );
  const exp = (
    await pool.query(
      "INSERT INTO exports (project_id, project_revision, user_id, aspect, state, storage_key, size_bytes, expires_at, created_at) VALUES ($1,1,$2,'9:16','done',$3,10,$4,$5) RETURNING id",
      [project, u, `e/${asset}`, at(5), createdAt],
    )
  ).rows[0].id;
  return { u, moment, project, asset, exp };
}

/** O que ainda está de pé: corte, projeto, envio e exportado. */
async function alive(a: Awaited<ReturnType<typeof account>>) {
  const r = await pool.query(
    `SELECT (SELECT deleted_at IS NULL FROM moments WHERE id = $1) AS moment,
            (SELECT deleted_at IS NULL FROM projects WHERE id = $2) AS project,
            (SELECT expires_at IS NULL OR expires_at > $5 FROM assets WHERE id = $3) AS asset,
            (SELECT expires_at IS NULL OR expires_at > $5 FROM exports WHERE id = $4) AS export`,
    [a.moment, a.project, a.asset, a.exp, at(0)],
  );
  return Object.values(r.rows[0] as Record<string, boolean>);
}
const ALL = [true, true, true, true];
const NONE = [false, false, false, false];

async function subscription(userId: string, status: string, syncedAt: Date | null, governs = true) {
  const id = (
    await pool.query(
      `INSERT INTO subscriptions (user_id, plan_id, payer_email, status, amount_minor, full_amount_minor, synced_at)
       VALUES ($1,'pro','p@exemplo.com',$2,6990,6990,$3) RETURNING id`,
      [userId, status, syncedAt],
    )
  ).rows[0].id;
  if (governs) await pool.query("UPDATE users SET subscription_id = $2 WHERE id = $1", [userId, id]);
}

describe("arquivos de plano pago que terminou", () => {
  it("3 dias depois do fim apaga cortes, projetos, envios (com a cópia leve e a miniatura) e exportados", async () => {
    const gone = await account("pro", at(-3));
    const other = await account("pro", null);
    const s3 = new MemoryS3();
    for (const k of [`a/${gone.asset}`, proxyKey(gone.asset), thumbKey(gone.asset), `e/${gone.asset}`, `a/${other.asset}`]) await s3.put(k, "x");
    expect(await purgeEndedPlans(pool, NOW)).toBe(1);
    expect(await alive(gone)).toEqual(NONE);
    expect(await alive(other)).toEqual(ALL);
    await sweepExpired(pool, s3, NOW);
    expect(s3.keys()).toEqual([`a/${other.asset}`]);
    expect(await purgeEndedPlans(pool, NOW)).toBe(0); // já limpa
  });

  it("antes dos 3 dias, e sem fim marcado ou com fim no futuro, não toca em nada", async () => {
    const accounts = [await account("pro", at(-2.9)), await account("pro", null), await account("pro", at(10))];
    expect(await purgeEndedPlans(pool, NOW)).toBe(0);
    for (const a of accounts) expect(await alive(a)).toEqual(ALL);
  });

  it("não vale para teste grátis nem contas anteriores aos planos", async () => {
    const accounts = [await account("teste", at(-30)), await account("beta", at(-30)), await account("equipe", at(-30))];
    expect(await purgeEndedPlans(pool, NOW)).toBe(0);
    for (const a of accounts) expect(await alive(a)).toEqual(ALL);
  });

  it("espera o Mercado Pago ser consultado depois do prazo (worker ou MP fora do ar não apagam)", async () => {
    const never = await account("pro", at(-4));
    await subscription(never.u, "cancelled", null);
    const early = await account("pro", at(-4));
    await subscription(early.u, "active", at(-1.5)); // o prazo venceu em at(-1)
    const stale = await account("pro", at(-4));
    await subscription(stale.u, "cancelled", at(-2));
    expect(await purgeEndedPlans(pool, NOW)).toBe(0);
    await pool.query("UPDATE subscriptions SET synced_at = $1", [at(-0.5)]);
    expect(await purgeEndedPlans(pool, NOW)).toBe(3);
    expect(await alive(early)).toEqual(NONE);
  });

  it("quem está assinando de novo não perde nada", async () => {
    const a = await account("pro", at(-10));
    await subscription(a.u, "cancelled", at(-0.5));
    await subscription(a.u, "pending", at(-0.5), false);
    expect(await purgeEndedPlans(pool, NOW)).toBe(0);
    expect(await alive(a)).toEqual(ALL);
  });

  it("o que foi criado depois do prazo fica", async () => {
    const a = await account("pro", at(-10), at(-1));
    expect(await purgeEndedPlans(pool, NOW)).toBe(0);
    expect(await alive(a)).toEqual(ALL);
  });
});
