-- Planos de docs/lancamento.md §8. kind 'legacy' = contas anteriores aos planos (beta, equipe): regras antigas.
ALTER TABLE plans
  ADD COLUMN kind text NOT NULL DEFAULT 'legacy' CHECK (kind IN ('legacy','trial','paid')),
  ADD COLUMN max_recording integer CHECK (max_recording >= 1),
  ADD COLUMN cycle_credits integer CHECK (cycle_credits >= 0),
  ADD COLUMN max_fps integer;

-- max_concurrent_monitors = canais; max_recording = gravando ao mesmo tempo. Business fica inativo ("em breve").
INSERT INTO plans (id, name, kind, price_minor, included_monitor_minutes, max_concurrent_monitors, max_recording, cycle_credits, storage_gb, max_fps, max_auto_cuts_per_hour, active) VALUES
  ('teste',    'Teste',    'trial',     0,   600,  1,  1,   50,  1, 30, 10, true),
  ('starter',  'Starter',  'paid',   2990,  2400,  2,  2,  210,  4, 30, 10, true),
  ('pro',      'Pro',      'paid',   6990,  4500,  3,  3,  550,  8, 60, 10, true),
  ('editor',   'Editor',   'paid',  11990,  9000,  6,  4,  880, 15, 60, 10, true),
  ('studio',   'Studio',   'paid',  19990, 18000, 12,  5, 1200, 25, 60, 10, true),
  ('business', 'Business', 'paid',  84990, 36000, 18, 10, 5000, 80, 60, 10, false);

-- plan_started_at conta os ciclos; plan_ends_at: fim do teste ou assinatura cancelada (nulo = renova).
ALTER TABLE users ADD COLUMN plan_started_at timestamptz, ADD COLUMN plan_ends_at timestamptz;

ALTER TABLE credit_ledger DROP CONSTRAINT credit_ledger_reason_check;
ALTER TABLE credit_ledger ADD CONSTRAINT credit_ledger_reason_check CHECK (reason IN
  ('admin_grant','purchase','plan_grant','plan_expire','monitor_overage','render','tts','stt','ai_video','refund','adjustment'));
