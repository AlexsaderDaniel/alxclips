import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { loadConnection, migrate, saveConnection } from "@alx/db";
import { resetTestDb } from "@alx/db/testing";
import { makeUserTokenProvider } from "../src/user-token";

const KEY = "ab".repeat(32);
const NOW = 1_700_000_000_000;
let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});

async function seed(expiresAt: number) {
  return (await saveConnection(pool, { twitchUserId: `t${expiresAt}`, login: `u${expiresAt}`, tokens: { accessToken: "OLD", refreshToken: "R1", expiresAt, scopes: ["user:read:chat"] }, encKey: KEY })).userId;
}

const refreshFetch = (calls: string[]) =>
  (async (_u: string, init: RequestInit) => {
    calls.push(String((init.body as URLSearchParams).get("refresh_token")));
    await new Promise((r) => setTimeout(r, 20));
    return new Response(JSON.stringify({ access_token: "NEW", refresh_token: "R2", expires_in: 3600, scope: ["user:read:chat"] }), { status: 200 });
  }) as unknown as typeof fetch;

describe("makeUserTokenProvider", () => {
  it("token válido por mais de 5 min não chama a Twitch", async () => {
    const userId = await seed(NOW + 3_600_000);
    const calls: string[] = [];
    const get = makeUserTokenProvider({ pool, userId, encKey: KEY, clientId: "c", clientSecret: "s", fetchFn: refreshFetch(calls), now: () => NOW });
    expect(await get()).toBe("OLD");
    expect(calls).toHaveLength(0);
  });

  it("perto de expirar renova, grava os tokens novos e junta chamadas simultâneas", async () => {
    const userId = await seed(NOW + 60_000);
    const calls: string[] = [];
    const get = makeUserTokenProvider({ pool, userId, encKey: KEY, clientId: "c", clientSecret: "s", fetchFn: refreshFetch(calls), now: () => NOW });
    const [a, b] = await Promise.all([get(), get()]);
    expect([a, b]).toEqual(["NEW", "NEW"]);
    expect(calls).toEqual(["R1"]);
    expect((await loadConnection(pool, userId, KEY))?.tokens.refreshToken).toBe("R2");
  });

  it("usuário sem conexão lança erro claro", async () => {
    const get = makeUserTokenProvider({ pool, userId: "00000000-0000-0000-0000-000000000000", encKey: KEY, clientId: "c", clientSecret: "s", now: () => NOW });
    await expect(get()).rejects.toThrow(/conex/i);
  });
});
