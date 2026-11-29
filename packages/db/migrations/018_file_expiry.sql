-- Vídeos exportados também têm prazo (docs/lancamento.md §8).
ALTER TABLE exports ADD COLUMN expires_at timestamptz, ADD COLUMN deleted_at timestamptz;
