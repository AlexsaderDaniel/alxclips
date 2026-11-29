import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb, seedUser } from "@alx/db/testing";
import { runMonitor } from "../src/monitor/runner";

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});

const env = { DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://postgres:dev@localhost:5433/alx_test", TOKEN_ENC_KEY: "ab".repeat(32), TWITCH_CLIENT_ID: "c", TWITCH_CLIENT_SECRET: "s" };

describe("runMonitor", () => {
  it("monitor inexistente falha com mensagem clara", async () => {
    await expect(runMonitor("00000000-0000-0000-0000-000000000000", env)).rejects.toThrow(/não existe/);
  });

  it("usuário sem conexão com a Twitch falha com mensagem clara", async () => {
    const u = await seedUser(pool);
    const p = (await pool.query("INSERT INTO cut_profiles (user_id, name) VALUES ($1,'p') RETURNING id", [u])).rows[0].id;
    const m = (
      await pool.query(
        `INSERT INTO monitors (user_id, channel_id, channel_login, capture_mode, profile_id, status)
         VALUES ($1,'1','canal','buffer',$2,'running') RETURNING id`,
        [u, p],
      )
    ).rows[0].id;
    await expect(runMonitor(m, env)).rejects.toThrow(/conectou/);
  });
});