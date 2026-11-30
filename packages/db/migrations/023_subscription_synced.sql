-- Última consulta ao Mercado Pago que respondeu (checked_at marca também as que falharam). A limpeza dos arquivos
-- de plano terminado só vale depois dela.
ALTER TABLE subscriptions ADD COLUMN synced_at timestamptz;
