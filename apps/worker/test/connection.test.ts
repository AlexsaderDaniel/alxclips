import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { migrate } from "@alx/db";
import { resetTestDb } from "@alx/db/testing";
import { loadConnection, saveConnection, updateTokens } from "../src/phase0/connection";
import { parseCallback } from "../src/phase0/login";

const KEY = "ab".repeat(32);
const tokens = { accessToken: "ACCESS-123", refreshToken: "REFRESH-456", expiresAt: 1_700_000_000_000, scopes: ["user:read:chat"] };

let pool: Pool;
beforeAll(async () => {
  pool = await resetTestDb();
  await migrate(pool);
});
afterAll(async () => {
  await pool.end();
});

describe("conexão Twitch", () => {
  it("grava os tokens cifrados e devolve o mesmo conteúdo ao carregar", async () => {
    const { userId } = await saveConnection(pool, { twitchUserId: "42", login: "alx", tokens, encKey: KEY });
    const raw = await pool.query("SELECT access_token_enc, refresh_token_enc, scopes FROM twitch_connections WHERE user_id = $1", [userId]);
    expect(raw.rows[0].access_token_enc.toString("utf8")).not.toContain("ACCESS-123");
    expect(raw.rows[0].refresh_token_enc.toString("utf8")).not.toContain("REFRESH-456");
    expect(raw.rows[0].scopes).toEqual(["user:read:chat"]);
    expect(await loadConnection(pool, userId, KEY)).toEqual({ twitchUserId: "42", tokens });
  });

  it("salvar de novo o mesmo usuário Twitch atualiza em vez de duplicar", async () => {
    const a = await saveConnection(pool, { twitchUserId: "42", login: "alx", tokens, encKey: KEY });
    const b = await saveConnection(pool, { twitchUserId: "42", login: "alx2", tokens: { ...tokens, accessToken: "NOVO" }, encKey: KEY });
    expect(b.userId).toBe(a.userId);
    expect((await pool.query("SELECT count(*)::int AS n FROM users WHERE twitch_user_id = '42'")).rows[0].n).toBe(1);
    expect((await loadConnection(pool, a.userId, KEY))?.tokens.accessToken).toBe("NOVO");
  });

  it("updateTokens troca só os tokens", async () => {
    const { userId } = await saveConnection(pool, { twitchUserId: "43", login: "b", tokens, encKey: KEY });
    await updateTokens(pool, userId, { ...tokens, accessToken: "RENOVADO", expiresAt: 1_800_000_000_000 }, KEY);
    const c = await loadConnection(pool, userId, KEY);
    expect(c?.tokens).toMatchObject({ accessToken: "RENOVADO", expiresAt: 1_800_000_000_000, refreshToken: "REFRESH-456" });
  });

  it("usuário sem conexão devolve null", async () => {
    expect(await loadConnection(pool, "00000000-0000-0000-0000-000000000000", KEY)).toBeNull();
  });
});

describe("parseCallback", () => {
  it("aceita código com state correto", () => {
    expect(parseCallback("/callback?code=C1&state=S1", "S1")).toEqual({ code: "C1" });
  });
  it("recusa state diferente ou ausente", () => {
    expect(parseCallback("/callback?code=C1&state=outro", "S1")).toEqual({ error: "state inválido" });
    expect(parseCallback("/callback?code=C1", "S1")).toEqual({ error: "state inválido" });
  });
  it("devolve o erro enviado pela Twitch", () => {
    expect(parseCallback("/callback?error=access_denied&error_description=negado&state=S1", "S1")).toEqual({ error: "negado" });
  });
  it("recusa retorno sem código", () => {
    expect(parseCallback("/callback?state=S1", "S1")).toEqual({ error: "código ausente" });
  });
});
