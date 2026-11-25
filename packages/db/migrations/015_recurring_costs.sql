-- Despesas fixas que se repetem todo mês (assinaturas, servidor): valem do mês em que começam até o mês em que terminam (inclusive).
-- O valor é em reais (centavos). Mudar o valor encerra a linha antiga e cria uma nova, para o histórico dos meses passados não mudar.
-- due_day: dia do mês em que se paga (opcional). estimated: valor ainda não definido.
CREATE TABLE recurring_costs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         text NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor >= 0),
  due_day      smallint CHECK (due_day BETWEEN 1 AND 31),
  estimated    boolean NOT NULL DEFAULT false,
  from_month   date NOT NULL CHECK (from_month = date_trunc('month', from_month)::date),
  until_month  date CHECK (until_month IS NULL OR (until_month = date_trunc('month', until_month)::date AND until_month >= from_month)),
  created_at   timestamptz NOT NULL DEFAULT now()
);
