import { describe, expect, it } from "vitest";
import { appAccessToken, buildAuthUrl, exchangeCode, refreshToken, TwitchOAuthError } from "../src/oauth";

const NOW = 1_700_000_000_000;
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

describe("buildAuthUrl", () => {
  it("monta a URL de autorização com code, escopos e state", () => {
    const url = new URL(
      buildAuthUrl({ clientId: "cid", redirectUri: "http://localhost:3939/callback", scopes: ["user:read:chat"], state: "xyz" }),
    );
    expect(url.origin + url.pathname).toBe("https://id.twitch.tv/oauth2/authorize");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("client_id")).toBe("cid");
    expect(url.searchParams.get("redirect_uri")).toBe("http://localhost:3939/callback");
    expect(url.searchParams.get("scope")).toBe("user:read:chat");
    expect(url.searchParams.get("state")).toBe("xyz");
    expect(url.search).toContain("scope=user%3Aread%3Achat");
  });

  it("separa vários escopos por espaço", () => {
    const url = new URL(buildAuthUrl({ clientId: "c", redirectUri: "http://x/cb", scopes: ["a:b", "c:d"], state: "s" }));
    expect(url.searchParams.get("scope")).toBe("a:b c:d");
  });
});

describe("exchangeCode", () => {
  it("troca o código e calcula expiresAt a partir do relógio", async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    const fetchFn = (async (url: string, init: RequestInit) => {
      seen = { url, init };
      return ok({ access_token: "A", refresh_token: "R", expires_in: 14000, scope: ["user:read:chat"], token_type: "bearer" });
    }) as unknown as typeof fetch;
    const t = await exchangeCode(
      { clientId: "cid", clientSecret: "sec", redirectUri: "http://x/cb", code: "CODE" },
      fetchFn,
      () => NOW,
    );
    expect(t).toEqual({ accessToken: "A", refreshToken: "R", expiresAt: NOW + 14_000_000, scopes: ["user:read:chat"] });
    expect(seen?.url).toBe("https://id.twitch.tv/oauth2/token");
    expect(seen?.init.method).toBe("POST");
    const body = new URLSearchParams(String(seen?.init.body));
    expect(Object.fromEntries(body)).toEqual({
      client_id: "cid",
      client_secret: "sec",
      code: "CODE",
      grant_type: "authorization_code",
      redirect_uri: "http://x/cb",
    });
  });

  it("resposta 400 lança com o status e sem vazar o segredo", async () => {
    const fetchFn = (async () => new Response(JSON.stringify({ message: "Invalid authorization code" }), { status: 400 })) as unknown as typeof fetch;
    const p = exchangeCode({ clientId: "cid", clientSecret: "SEGREDO", redirectUri: "x", code: "c" }, fetchFn, () => NOW);
    await expect(p).rejects.toBeInstanceOf(TwitchOAuthError);
    await expect(p).rejects.toThrow(/400/);
    const err = (await p.catch((e: unknown) => e)) as Error;
    expect(err.message).not.toContain("SEGREDO");
  });
});

describe("refreshToken", () => {
  it("envia grant_type=refresh_token", async () => {
    let body = new URLSearchParams();
    const fetchFn = (async (_u: string, init: RequestInit) => {
      body = new URLSearchParams(String(init.body));
      return ok({ access_token: "A2", refresh_token: "R2", expires_in: 100, scope: [], token_type: "bearer" });
    }) as unknown as typeof fetch;
    const t = await refreshToken({ clientId: "cid", clientSecret: "sec", refreshToken: "R1" }, fetchFn, () => NOW);
    expect(Object.fromEntries(body)).toEqual({ grant_type: "refresh_token", refresh_token: "R1", client_id: "cid", client_secret: "sec" });
    expect(t).toMatchObject({ accessToken: "A2", refreshToken: "R2", expiresAt: NOW + 100_000 });
  });

  it("401 (refresh token inválido) lança com status 401", async () => {
    const fetchFn = (async () => new Response("{}", { status: 401 })) as unknown as typeof fetch;
    await expect(refreshToken({ clientId: "c", clientSecret: "s", refreshToken: "r" }, fetchFn, () => NOW)).rejects.toMatchObject({ status: 401 });
  });
});

describe("oauthBase configurável (servidor OAuth falso)", () => {
  it("buildAuthUrl usa a base informada", () => {
    const url = new URL(buildAuthUrl({ clientId: "c", redirectUri: "http://x/cb", scopes: ["a"], state: "s", oauthBase: "http://localhost:4000/oauth2" }));
    expect(url.origin + url.pathname).toBe("http://localhost:4000/oauth2/authorize");
  });

  it("exchangeCode posta na base informada", async () => {
    let called = "";
    const fetchFn = (async (u: string) => {
      called = u;
      return ok({ access_token: "a", refresh_token: "r", expires_in: 10, scope: [] });
    }) as unknown as typeof fetch;
    await exchangeCode({ clientId: "c", clientSecret: "s", redirectUri: "http://x/cb", code: "k", oauthBase: "http://localhost:4000/oauth2" }, fetchFn, () => NOW);
    expect(called).toBe("http://localhost:4000/oauth2/token");
  });
});

describe("appAccessToken", () => {
  it("pede client_credentials e devolve o token com validade", async () => {
    let body = "";
    const fetchFn = (async (_u: string, init: RequestInit) => {
      body = String(init.body);
      return ok({ access_token: "APP", expires_in: 100, token_type: "bearer" });
    }) as unknown as typeof fetch;
    const t = await appAccessToken({ clientId: "c", clientSecret: "s" }, fetchFn, () => NOW);
    expect(body).toContain("grant_type=client_credentials");
    expect(t).toEqual({ accessToken: "APP", expiresAt: NOW + 100_000 });
  });

  it("erro HTTP vira TwitchOAuthError", async () => {
    const fetchFn = (async () => new Response("{}", { status: 400 })) as unknown as typeof fetch;
    await expect(appAccessToken({ clientId: "c", clientSecret: "s" }, fetchFn)).rejects.toBeInstanceOf(TwitchOAuthError);
  });
});
