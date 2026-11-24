-- Pausas automáticas e manuais por limite de custo (Fase 1, Tarefa 20).
CREATE TABLE pauses (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope       text NOT NULL CHECK (scope IN ('global','provider','user')),
  provider    text,
  user_id     uuid REFERENCES users(id) ON DELETE CASCADE,
  reason      text NOT NULL,
  -- pausa automática vale até o fim do período (dia/mês) do limite que a gerou; sem isso o dia seguinte herdaria a pausa
  limit_id    uuid REFERENCES cost_limits(id) ON DELETE SET NULL,
  period_key  text,
  period_end  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  released_at timestamptz,
  CHECK ((scope = 'provider') = (provider IS NOT NULL)),
  CHECK ((scope = 'user') = (user_id IS NOT NULL))
);
CREATE INDEX pauses_active_idx ON pauses (scope, user_id, provider) WHERE released_at IS NULL;
-- liberar à mão vale para o período inteiro: a avaliação seguinte não recria a pausa daquele período
CREATE UNIQUE INDEX pauses_one_per_period ON pauses (limit_id, period_key) WHERE limit_id IS NOT NULL;
