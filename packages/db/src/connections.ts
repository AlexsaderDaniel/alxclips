import type { Pool } from "pg";
import { decryptToken, encryptToken } from "./secrets";

export type TokenSet = { accessToken: string; refreshToken: string; expiresAt: number; scopes: string[] };

/** Cria (ou atualiza) o usuÃ¡rio e guarda os tokens da Twitch sempre cifrados. */
export async function saveConnection(
  pool: Pool,
  o: { twitchUserId: string; login: string; tokens: TokenSet; encKey: string },
): Promise<{ userId: string }> {
  // conta nova entra no teste de 7 dias; quem já existe mantém o plano
  const user = await pool.query<{ id: string }>(
    `INSERT INTO users (twitch_user_id, twitch_login, plan_id, plan_started_at, plan_ends_at)
     VALUES ($1, $2, 'teste', now(), now() + interval '7 days')
     ON CONFLICT (twitch_user_id) DO UPDATE SET twitch_login = EXCLUDED.twitch_login
     RETURNING id`,
    [o.twitchUserId, o.login],
  );
  const userId = (user.rows[0] as { id: string }).id;
  await pool.query(
    `INSERT INTO twitch_connections (user_id, scopes, access_token_enc, refresh_token_enc, expires_at)
     VALUES ($1, $2, $3, $4, to_timestamp($5::double precision / 1000))
     ON CONFLICT (user_id) DO UPDATE SET scopes = EXCLUDED.scopes, access_token_enc = EXCLUDED.access_token_enc,
       refresh_token_enc = EXCLUDED.refresh_token_enc, expires_at = EXCLUDED.expires_at, updated_at = now()`,
    [userId, o.tokens.scopes, encryptToken(o.tokens.accessToken, o.encKey), encryptToken(o.tokens.refreshToken, o.encKey), o.tokens.expiresAt],
  );
  return { userId };
}

export async function updateTokens(pool: Pool, userId: string, tokens: TokenSet, encKey: string): Promise<void> {
  await pool.query(
    `UPDATE twitch_connections SET scopes = $2, access_token_enc = $3, refresh_token_enc = $4,
       expires_at = to_timestamp($5::double precision / 1000), updated_at = now() WHERE user_id = $1`,
    [userId, tokens.scopes, encryptToken(tokens.accessToken, encKey), encryptToken(tokens.refreshToken, encKey), tokens.expiresAt],
  );
}

export async function loadConnection(
  pool: Pool,
  userId: string,
  encKey: string,
): Promise<{ twitchUserId: string; tokens: TokenSet } | null> {
  const { rows } = await pool.query(
    `SELECT u.twitch_user_id, c.scopes, c.access_token_enc, c.refresh_token_enc,
            floor(extract(epoch FROM c.expires_at) * 1000)::bigint AS expires_ms
     FROM twitch_connections c JOIN users u ON u.id = c.user_id WHERE c.user_id = $1`,
    [userId],
  );
  const r = rows[0];
  if (!r) return null;
  return {
    twitchUserId: r.twitch_user_id,
    tokens: {
      accessToken: decryptToken(r.access_token_enc, encKey),
      refreshToken: decryptToken(r.refresh_token_enc, encKey),
      expiresAt: Number(r.expires_ms),
      scopes: r.scopes,
    },
  };
}

