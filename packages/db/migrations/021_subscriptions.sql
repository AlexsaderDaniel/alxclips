-- Assinaturas no Mercado Pago (docs/superpowers/specs/2026-11-30-assinaturas-mercado-pago-design.md).
CREATE TABLE subscriptions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),  -- vai como external_reference
  user_id           uuid NOT NULL REFERENCES users(id),
  plan_id           text NOT NULL REFERENCES plans(id),
  mp_id             text UNIQUE,
  payer_email       text NOT NULL,
  status            text NOT NULL DEFAULT 'creating' CHECK (status IN ('creating','pending','active','cancelled')),
  end_reason        text CHECK (end_reason IN ('rejected','user','refund','gateway','replaced','admin')),
  amount_minor      integer NOT NULL CHECK (amount_minor > 0),   -- cobrado hoje
  full_amount_minor integer NOT NULL CHECK (full_amount_minor > 0),
  promo             boolean NOT NULL DEFAULT false,
  started_at        timestamptz,                                 -- primeira cobrança aprovada
  paid_until        timestamptz,
  checked_at        timestamptz,
  cancelled_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX subscriptions_user_idx ON subscriptions (user_id, created_at DESC);
CREATE UNIQUE INDEX subscriptions_one_processing_idx ON subscriptions (user_id) WHERE status IN ('creating','pending');
-- subscription_id: a assinatura que manda no plano hoje (nulo = dado pelo admin).
ALTER TABLE users ADD COLUMN subscription_id uuid REFERENCES subscriptions(id), ADD COLUMN plan_paid_until timestamptz;
ALTER TABLE plans ADD COLUMN promo_price_minor integer CHECK (promo_price_minor > 0);
UPDATE plans SET promo_price_minor = v.p FROM (VALUES ('starter',2390),('pro',5590),('editor',9590),('studio',15990)) AS v(id,p) WHERE plans.id = v.id;
CREATE UNIQUE INDEX payments_external_idx ON payments (provider, external_ref) WHERE external_ref IS NOT NULL;
