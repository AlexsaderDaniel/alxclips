import type { Pool } from "pg";
import { loadConnection, updateTokens } from "@alx/db";
import { refreshToken } from "./oauth";

const REFRESH_MARGIN_MS = 5 * 60_000;

/** Devolve uma função que entrega o token de acesso do usuário, renovando-o 5 min antes de expirar. */
export function makeUserTokenProvider(o: {
  pool: Pool;
  userId: string;
  encKey: string;
  clientId: string;
  clientSecret: string;
  oauthBase?: string;
  fetchFn?: typeof fetch;
  now?: () => number;
}): () => Promise<string> {
  const now = o.now ?? Date.now;
  let inflight: Promise<string> | null = null;

  async function fresh(): Promise<string> {
    const conn = await loadConnection(o.pool, o.userId, o.encKey);
    if (!conn) throw new Error("Usuário sem conexão com a Twitch: entre de novo com a Twitch");
    if (conn.tokens.expiresAt - now() > REFRESH_MARGIN_MS) return conn.tokens.accessToken;
    const next = await refreshToken(
      { clientId: o.clientId, clientSecret: o.clientSecret, refreshToken: conn.tokens.refreshToken, oauthBase: o.oauthBase },
      o.fetchFn,
      now,
    );
    await updateTokens(o.pool, o.userId, next, o.encKey);
    return next.accessToken;
  }

  return () => {
    inflight ??= fresh().finally(() => {
      inflight = null;
    });
    return inflight;
  };
}
