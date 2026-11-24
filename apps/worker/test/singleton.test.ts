import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { resetTestDb } from "@alx/db/testing";
import { acquireSingleton } from "../src/singleton";

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
});
afterAll(async () => {
  await pool.end();
});

describe("acquireSingleton", () => {
  it("o primeiro worker pega a vaga; o segundo é recusado enquanto o primeiro vive", async () => {
    const first = await acquireSingleton(pool, "teste-worker");
    expect(first).not.toBeNull();
    expect(await acquireSingleton(pool, "teste-worker")).toBeNull();
    await first!();
  });

  it("depois que o primeiro solta (ou morre), outro consegue", async () => {
    const a = await acquireSingleton(pool, "teste-worker-2");
    await a!();
    const b = await acquireSingleton(pool, "teste-worker-2");
    expect(b).not.toBeNull();
    await b!();
  });

  it("nomes diferentes não competem entre si", async () => {
    const a = await acquireSingleton(pool, "um");
    const b = await acquireSingleton(pool, "dois");
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    await a!();
    await b!();
  });
});
