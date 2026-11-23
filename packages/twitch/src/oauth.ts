const AUTHORIZE_URL = "https://id.twitch.tv/oauth2/authorize";
const TOKEN_URL = "https://id.twitch.tv/oauth2/token";

export type TokenSet = { accessToken: string; refreshToken: string; expiresAt: number; scopes: string[] };

export class TwitchOAuthError extends Error {
  constructor(readonly status: number, detail?: string) {
    super(`Twitch OAuth falhou (HTTP ${status})${detail ? `: ${detail}` : ""}`);
  }
}

export function buildAuthUrl(o: { clientId: string; redirectUri: string; scopes: string[]; state: string; forceVerify?: boolean }): string {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set("client_id", o.clientId);
  url.searchParams.set("redirect_uri", o.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", o.scopes.join(" "));
  url.searchParams.set("state", o.state);
  if (o.forceVerify) url.searchParams.set("force_verify", "true");
  return url.toString();
}

async function tokenRequest(body: Record<string, string>, fetchFn: typeof fetch, now: () => number): Promise<TokenSet> {
  const res = await fetchFn(TOKEN_URL, {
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
  o: { clientId: string; clientSecret: string; redirectUri: string; code: string },
  fetchFn: typeof fetch = fetch,
  now: () => number = Date.now,
): Promise<TokenSet> {
  return tokenRequest(
    { client_id: o.clientId, client_secret: o.clientSecret, code: o.code, grant_type: "authorization_code", redirect_uri: o.redirectUri },
    fetchFn,
    now,
  );
}

export function refreshToken(
  o: { clientId: string; clientSecret: string; refreshToken: string },
  fetchFn: typeof fetch = fetch,
  now: () => number = Date.now,
): Promise<TokenSet> {
  return tokenRequest(
    { grant_type: "refresh_token", refresh_token: o.refreshToken, client_id: o.clientId, client_secret: o.clientSecret },
    fetchFn,
    now,
  );
}
