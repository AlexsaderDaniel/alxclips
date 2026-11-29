-- Conta com e-mail e senha (docs/superpowers/specs/2026-11-28-login-email-design.md). A Twitch passa a ser conectada depois.
ALTER TABLE users ALTER COLUMN twitch_user_id DROP NOT NULL, ALTER COLUMN twitch_login DROP NOT NULL;
ALTER TABLE users
  ADD COLUMN display_name text,
  ADD COLUMN password_hash text,
  ADD COLUMN session_version integer NOT NULL DEFAULT 0,
  ADD CONSTRAINT users_twitch_or_email CHECK (twitch_user_id IS NOT NULL OR email IS NOT NULL);
CREATE UNIQUE INDEX users_email_idx ON users (lower(email));

-- Link de criar conta ou trocar a senha: só o SHA-256 fica guardado.
CREATE TABLE auth_tokens (
  token_hash text PRIMARY KEY,
  email      text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz
);

-- Tentativas de entrar e pedidos de link, para os limites por janela. Apagadas depois de 1 dia.
CREATE TABLE auth_attempts (
  id  bigserial PRIMARY KEY,
  key text NOT NULL,
  at  timestamptz NOT NULL
);
CREATE INDEX auth_attempts_key_idx ON auth_attempts (key, at);
