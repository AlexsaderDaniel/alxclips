const DEFAULT_OAUTH_BASE = "https://id.twitch.tv/oauth2";

export type TokenSet = { accessToken: string; refreshToken: string; expiresAt: number; scopes: string[] };

export class TwitchOAuthError extends Error {
  constructor(readonly status: number, detail?: string) {
    super(`Twitch OAuth falhou (HTTP ${status})${detail ? `: ${detail}` : ""}`);
  }
}

export function buildAuthUrl(o: { clientId: string; redirectUri: string; scopes: string[]; state: string; forceVerify?: boolean; oauthBase?: string }): string {
  const url = new URL(`${o.oauthBase ?? DEFAULT_OAUTH_BASE}/authorize`);
  url.searchParams.set("client_id", o.clientId);
  url.searchParams.set("redirect_uri", o.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", o.scopes.join(" "));
  url.searchParams.set("state", o.state);
  if (o.forceVerify) url.searchParams.set("force_verify", "true");
  return url.toString();
}

async function tokenRequest(body: Record<string, string>, fetchFn: typeof fetch, now: () => number, oauthBase = DEFAULT_OAUTH_BASE): Promise<TokenSet> {
  const res = await fetchFn(`${oauthBase}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
  });
  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string[];
    message?: string;
  };
  if (!res.ok) throw new TwitchOAuthError(res.status, json.message); // nunca inclui o corpo enviado
  if (!json.access_token || !json.refresh_token || typeof json.expires_in !== "number") {
    throw new TwitchOAuthError(res.status, "resposta sem tokens");
  }
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresAt: now() + json.expires_in * 1000,
    scopes: json.scope ?? [],
  };
}

export function exchangeCode(
  o: { clientId: string; clientSecret: string; redirectUri: string; code: string; oauthBase?: string },
  fetchFn: typeof fetch = fetch,
  now: () => number = Date.now,
): Promise<TokenSet> {
  return tokenRequest(
    { client_id: o.clientId, client_secret: o.clientSecret, code: o.code, grant_type: "authorization_code", redirect_uri: o.redirectUri },
    fetchFn,
    now,
    o.oauthBase,
  );
}

export function refreshToken(
  o: { clientId: string; clientSecret: string; refreshToken: string; oauthBase?: string },
  fetchFn: typeof fetch = fetch,
  now: () => number = Date.now,
): Promise<TokenSet> {
  return tokenRequest(
    { grant_type: "refresh_token", refresh_token: o.refreshToken, client_id: o.clientId, client_secret: o.clientSecret },
    fetchFn,
    now,
    o.oauthBase,
  );
}


/** Token de aplicativo (client credentials): serve para Get Streams em lote, sem usuário. */
export async function appAccessToken(
  o: { clientId: string; clientSecret: string; oauthBase?: string },
  fetchFn: typeof fetch = fetch,
  now: () => number = Date.now,
): Promise<{ accessToken: string; expiresAt: number }> {
  const res = await fetchFn(`${o.oauthBase ?? DEFAULT_OAUTH_BASE}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: o.clientId, client_secret: o.clientSecret, grant_type: "client_credentials" }),
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; message?: string };
  if (!res.ok) throw new TwitchOAuthError(res.status, json.message);
  if (!json.access_token || typeof json.expires_in !== "number") throw new TwitchOAuthError(res.status, "resposta sem token");
  return { accessToken: json.access_token, expiresAt: now() + json.expires_in * 1000 };
}