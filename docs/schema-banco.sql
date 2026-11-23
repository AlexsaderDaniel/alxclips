-- ALXclips: schema do banco v1 (PostgreSQL 15+)
-- SNAPSHOT da migração 001. A fonte de verdade é packages/db/migrations (001_init.sql, 002_chat_only.sql, ...).
-- Convenções
--   * ids uuid (gen_random_uuid), exceto livros de lançamento (bigserial).
--   * custo em micro-USD (1 USD = 1_000_000) em bigint: os provedores cobram em dólar.
--   * receita em unidade mínima da moeda (centavos) + coluna currency; moeda de cobrança ainda em aberto.
--   * créditos são inteiros; o saldo é a soma do livro, nunca uma coluna editável.
--   * enums como text + CHECK, para evoluir sem migração de tipo.
--   * chat bruto NÃO é guardado; só janelas agregadas (privacidade e custo).

BEGIN;

-- ───────── Planos e usuários ─────────

CREATE TABLE plans (
  id                       text PRIMARY KEY,
  name                     text NOT NULL,
  price_minor              integer NOT NULL DEFAULT 0 CHECK (price_minor >= 0),
  currency                 text NOT NULL DEFAULT 'BRL',
  included_monitor_minutes integer NOT NULL CHECK (included_monitor_minutes >= 0),
  max_concurrent_monitors  integer NOT NULL CHECK (max_concurrent_monitors >= 1),
  storage_gb               integer NOT NULL CHECK (storage_gb >= 0),
  daily_credit_limit       integer CHECK (daily_credit_limit IS NULL OR daily_credit_limit >= 0),
  active                   boolean NOT NULL DEFAULT true
);

CREATE TABLE users (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  twitch_user_id    text NOT NULL UNIQUE,
  twitch_login      text NOT NULL,
  email             text,
  role              text NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  status            text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  plan_id           text NOT NULL REFERENCES plans(id),
  locale            text NOT NULL DEFAULT 'pt-BR',
  terms_version     text,
  terms_accepted_at timestamptz,           -- aceite: o usuário responde pelo que publica
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- Tokens da Twitch, sempre cifrados na aplicação antes de gravar.
CREATE TABLE twitch_connections (
  user_id           uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  scopes            text[] NOT NULL,
  access_token_enc  bytea NOT NULL,
  refresh_token_enc bytea NOT NULL,
  expires_at        timestamptz NOT NULL,
  -- true quando o usuário autorizou o próprio canal (editor:manage:clips ou channel:manage:clips):
  -- habilita o modo A com download oficial do clipe.
  own_channel_id    text,
  can_download_clips boolean NOT NULL DEFAULT false,
  updated_at        timestamptz NOT NULL DEFAULT now()
);

-- ───────── Créditos e pagamentos ─────────

CREATE TABLE credit_ledger (
  id               bigserial PRIMARY KEY,
  user_id          uuid NOT NULL REFERENCES users(id),
  delta            integer NOT NULL CHECK (delta <> 0),
  reason           text NOT NULL CHECK (reason IN
                     ('admin_grant','purchase','plan_grant','monitor_overage','render','tts','stt','ai_video','refund','adjustment')),
  ref_type         text,
  ref_id           uuid,
  idempotency_key  text NOT NULL UNIQUE,   -- repetir um job nunca duplica a cobrança
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX credit_ledger_user_idx ON credit_ledger (user_id, created_at DESC);

CREATE VIEW v_credit_balance AS
  SELECT user_id, COALESCE(SUM(delta),0)::bigint AS balance FROM credit_ledger GROUP BY user_id;

-- Receita. No beta fechado é lançada à mão pelo admin; depois vem do gateway.
CREATE TABLE payments (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users(id),
  amount_minor  integer NOT NULL CHECK (amount_minor > 0),
  currency      text NOT NULL,
  provider      text NOT NULL DEFAULT 'manual',
  status        text NOT NULL DEFAULT 'paid' CHECK (status IN ('pending','paid','refunded','failed')),
  external_ref  text,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- ───────── Monitoramento ─────────

CREATE TABLE cut_profiles (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name              text NOT NULL,
  moment_types      text[] NOT NULL DEFAULT ARRAY['chat_spike'],
  sensitivity       numeric(3,2) NOT NULL DEFAULT 0.50 CHECK (sensitivity BETWEEN 0 AND 1),
  min_duration_ms   integer NOT NULL DEFAULT 15000 CHECK (min_duration_ms >= 5000),
  max_duration_ms   integer NOT NULL DEFAULT 60000 CHECK (max_duration_ms >= min_duration_ms),
  pad_before_ms     integer NOT NULL DEFAULT 12000 CHECK (pad_before_ms >= 0),
  pad_after_ms      integer NOT NULL DEFAULT 8000 CHECK (pad_after_ms >= 0),
  min_gap_ms        integer NOT NULL DEFAULT 60000 CHECK (min_gap_ms >= 0),  -- intervalo mínimo entre cortes
  aspect            text NOT NULL DEFAULT '9:16' CHECK (aspect IN ('9:16','16:9')),
  is_default        boolean NOT NULL DEFAULT false,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX cut_profiles_one_default ON cut_profiles (user_id) WHERE is_default;

CREATE TABLE monitors (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES users(id),
  platform          text NOT NULL DEFAULT 'twitch' CHECK (platform IN ('twitch')),
  channel_id        text NOT NULL,
  channel_login     text NOT NULL,
  capture_mode      text NOT NULL CHECK (capture_mode IN ('buffer','official_clip')),  -- B | A
  profile_id        uuid NOT NULL REFERENCES cut_profiles(id),
  status            text NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending','waiting_live','running','paused','stopped','error')),
  stream_id         text,
  worker_id         text,
  last_heartbeat_at timestamptz,
  minutes_monitored integer NOT NULL DEFAULT 0,
  error_message     text,
  started_at        timestamptz NOT NULL DEFAULT now(),
  stopped_at        timestamptz
);
-- um usuário não monitora o mesmo canal duas vezes ao mesmo tempo
CREATE UNIQUE INDEX monitors_one_active ON monitors (user_id, channel_id)
  WHERE status IN ('pending','waiting_live','running','paused');
CREATE INDEX monitors_status_idx ON monitors (status, last_heartbeat_at);

-- Janelas agregadas do chat (sem texto de mensagem). Base da pontuação e da Fase 0.
CREATE TABLE chat_windows (
  monitor_id      uuid NOT NULL REFERENCES monitors(id) ON DELETE CASCADE,
  window_start    timestamptz NOT NULL,
  window_ms       integer NOT NULL DEFAULT 5000,
  msgs            integer NOT NULL,
  unique_chatters integer NOT NULL,
  emote_msgs      integer NOT NULL DEFAULT 0,
  laugh_msgs      integer NOT NULL DEFAULT 0,   -- "kkkk", "rsrs", emotes de risada
  score           numeric(5,4),
  PRIMARY KEY (monitor_id, window_start)
);

-- Buffer temporário da live (modo B). Retenção curta imposta por expires_at.
CREATE TABLE buffer_segments (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  monitor_id   uuid NOT NULL REFERENCES monitors(id) ON DELETE CASCADE,
  storage_key  text NOT NULL UNIQUE,
  start_ts     timestamptz NOT NULL,
  end_ts       timestamptz NOT NULL CHECK (end_ts > start_ts),
  expires_at   timestamptz NOT NULL,
  deleted_at   timestamptz
);
CREATE INDEX buffer_segments_expiry_idx ON buffer_segments (expires_at) WHERE deleted_at IS NULL;

CREATE TABLE moments (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  monitor_id    uuid NOT NULL REFERENCES monitors(id) ON DELETE CASCADE,
  start_ts      timestamptz NOT NULL,
  end_ts        timestamptz NOT NULL CHECK (end_ts > start_ts),
  peak_ts       timestamptz NOT NULL,
  score         numeric(5,4) NOT NULL CHECK (score BETWEEN 0 AND 1),
  reason        text NOT NULL CHECK (reason IN ('chat_spike','laughter','scream','hype','manual')),
  signals       jsonb NOT NULL DEFAULT '{}',
  source        text NOT NULL CHECK (source IN ('buffer','official_clip')),
  twitch_clip_id text,                      -- modo A
  state         text NOT NULL DEFAULT 'pending'
                  CHECK (state IN ('pending','approved','discarded','expired')),
  decided_at    timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX moments_monitor_idx ON moments (monitor_id, created_at DESC);
CREATE INDEX moments_pending_idx ON moments (monitor_id) WHERE state = 'pending';

-- Alimenta a calibração do limite e a taxa de aprovação (métrica do PRD).
CREATE TABLE moment_feedback (
  id               bigserial PRIMARY KEY,
  moment_id        uuid NOT NULL REFERENCES moments(id) ON DELETE CASCADE,
  user_id          uuid NOT NULL REFERENCES users(id),
  decision         text NOT NULL CHECK (decision IN ('approved','discarded')),
  start_adjust_ms  integer NOT NULL DEFAULT 0,
  end_adjust_ms    integer NOT NULL DEFAULT 0,
  created_at       timestamptz NOT NULL DEFAULT now()
);

-- ───────── Projetos e arquivos ─────────

CREATE TABLE projects (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES users(id),
  moment_id       uuid REFERENCES moments(id) ON DELETE SET NULL,
  title           text NOT NULL DEFAULT 'Sem título',
  schema_version  text NOT NULL,
  revision        integer NOT NULL DEFAULT 1,   -- salvamento otimista: UPDATE ... WHERE revision = $n
  doc             jsonb NOT NULL,               -- projeto JSON v1 (docs/schemas/projeto.v1.schema.json)
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  deleted_at      timestamptz
);
CREATE INDEX projects_user_idx ON projects (user_id, updated_at DESC) WHERE deleted_at IS NULL;

CREATE TABLE project_versions (
  project_id      uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  revision        integer NOT NULL,
  schema_version  text NOT NULL,
  doc             jsonb NOT NULL,
  created_by_kind text NOT NULL CHECK (created_by_kind IN ('ai','user','system')),
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, revision)
);

CREATE TABLE assets (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id   uuid REFERENCES projects(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES users(id),
  kind         text NOT NULL CHECK (kind IN ('video','audio','image')),
  origin       text NOT NULL CHECK (origin IN ('live_buffer','twitch_clip','upload','tts','ai_image','ai_video')),
  storage_key  text NOT NULL UNIQUE,
  size_bytes   bigint NOT NULL DEFAULT 0 CHECK (size_bytes >= 0),
  duration_ms  integer,
  expires_at   timestamptz,                    -- corte descartado ou projeto apagado: o arquivo some
  created_at   timestamptz NOT NULL DEFAULT now(),
  deleted_at   timestamptz
);
CREATE INDEX assets_user_idx ON assets (user_id) WHERE deleted_at IS NULL;

-- ───────── Jobs e exportações ─────────

CREATE TABLE jobs (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid REFERENCES users(id),
  type             text NOT NULL CHECK (type IN ('cut','render','tts','stt','ai_video')),
  state            text NOT NULL DEFAULT 'queued'
                     CHECK (state IN ('queued','running','succeeded','failed','canceled')),
  attempts         integer NOT NULL DEFAULT 0,
  max_attempts     integer NOT NULL DEFAULT 3,
  idempotency_key  text NOT NULL UNIQUE,
  payload          jsonb NOT NULL DEFAULT '{}',
  result           jsonb,
  error            text,
  run_after        timestamptz NOT NULL DEFAULT now(),
  queued_at        timestamptz NOT NULL DEFAULT now(),
  started_at       timestamptz,
  finished_at      timestamptz
);
CREATE INDEX jobs_pick_idx ON jobs (type, run_after) WHERE state = 'queued';

CREATE TABLE exports (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id        uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  project_revision  integer NOT NULL,          -- exatamente a revisão que foi renderizada
  user_id           uuid NOT NULL REFERENCES users(id),
  aspect            text NOT NULL CHECK (aspect IN ('9:16','16:9')),
  state             text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','rendering','done','failed')),
  job_id            uuid REFERENCES jobs(id),
  storage_key       text,
  size_bytes        bigint,
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- ───────── Custos (livro append-only) ─────────

CREATE TABLE cost_events (
  id                    bigserial PRIMARY KEY,
  occurred_at           timestamptz NOT NULL DEFAULT now(),
  provider              text NOT NULL,          -- twitch, elevenlabs, gemini, vps, s3 ...
  service               text NOT NULL,          -- chat_hour, tts, stt, render_second, storage_gb_day ...
  unit                  text NOT NULL,
  units                 numeric(18,6) NOT NULL CHECK (units >= 0),
  unit_cost_usd         numeric(18,8) NOT NULL CHECK (unit_cost_usd >= 0),
  total_cost_micro_usd  bigint NOT NULL CHECK (total_cost_micro_usd >= 0),
  price_source          text NOT NULL DEFAULT 'list_price' CHECK (price_source IN ('list_price','invoice')),
  user_id               uuid REFERENCES users(id),
  monitor_id            uuid REFERENCES monitors(id),
  job_id                uuid REFERENCES jobs(id),
  idempotency_key       text NOT NULL UNIQUE,   -- repetir uma chamada não duplica o custo
  metadata              jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX cost_events_month_idx ON cost_events (provider, occurred_at);
CREATE INDEX cost_events_user_idx ON cost_events (user_id, occurred_at);

-- O livro não se edita: correção é um novo lançamento.
CREATE FUNCTION forbid_ledger_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% é append-only; faça um lançamento de correção', TG_TABLE_NAME;
END $$;
CREATE TRIGGER cost_events_immutable BEFORE UPDATE OR DELETE ON cost_events
  FOR EACH ROW EXECUTE FUNCTION forbid_ledger_change();
CREATE TRIGGER credit_ledger_immutable BEFORE UPDATE OR DELETE ON credit_ledger
  FOR EACH ROW EXECUTE FUNCTION forbid_ledger_change();

CREATE TABLE fixed_costs (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider          text NOT NULL,
  item              text NOT NULL,
  month             date NOT NULL CHECK (month = date_trunc('month', month)::date),
  amount_micro_usd  bigint NOT NULL CHECK (amount_micro_usd >= 0),
  UNIQUE (provider, item, month)
);

-- Conferência mensal com a fatura real: a diferença fica registrada.
CREATE TABLE provider_invoices (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider           text NOT NULL,
  month              date NOT NULL CHECK (month = date_trunc('month', month)::date),
  invoice_micro_usd  bigint NOT NULL CHECK (invoice_micro_usd >= 0),
  estimated_micro_usd bigint NOT NULL CHECK (estimated_micro_usd >= 0),
  note               text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, month)
);

CREATE TABLE cost_limits (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope            text NOT NULL CHECK (scope IN ('global','provider','user')),
  provider         text,
  user_id          uuid REFERENCES users(id) ON DELETE CASCADE,
  period           text NOT NULL CHECK (period IN ('day','month')),
  limit_micro_usd  bigint NOT NULL CHECK (limit_micro_usd > 0),
  action           text NOT NULL CHECK (action IN ('alert','pause')),
  CHECK ((scope = 'provider') = (provider IS NOT NULL)),
  CHECK ((scope = 'user') = (user_id IS NOT NULL))
);

-- Visões usadas pelo painel admin.
CREATE VIEW v_cost_by_provider_month AS
  SELECT date_trunc('month', occurred_at)::date AS month, provider,
         SUM(total_cost_micro_usd)::bigint AS cost_micro_usd
  FROM cost_events GROUP BY 1, 2;

CREATE VIEW v_cost_by_user_month AS
  SELECT date_trunc('month', occurred_at)::date AS month, user_id,
         SUM(total_cost_micro_usd)::bigint AS cost_micro_usd
  FROM cost_events WHERE user_id IS NOT NULL GROUP BY 1, 2;

-- ───────── Conformidade e auditoria ─────────

CREATE TABLE takedown_requests (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_name text,
  reporter_email text NOT NULL,
  target_url    text,
  project_id    uuid REFERENCES projects(id) ON DELETE SET NULL,
  description   text NOT NULL,
  status        text NOT NULL DEFAULT 'open' CHECK (status IN ('open','removed','rejected')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  resolved_at   timestamptz
);

CREATE TABLE audit_log (
  id             bigserial PRIMARY KEY,
  actor_user_id  uuid REFERENCES users(id),
  action         text NOT NULL,
  target_type    text,
  target_id      text,
  data           jsonb NOT NULL DEFAULT '{}',
  created_at     timestamptz NOT NULL DEFAULT now()
);

INSERT INTO plans (id, name, included_monitor_minutes, max_concurrent_monitors, storage_gb)
VALUES ('beta', 'Beta fechado', 6000, 2, 20);

COMMIT;
