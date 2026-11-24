-- Início da sessão atual do monitor (quando ele começa a acompanhar ESTA live). Nulo = não há sessão registrada;
-- a tela usa a criação do monitor como reserva. Reinicia a cada nova live, mas não quando o filho cai e volta.
ALTER TABLE monitors ADD COLUMN session_started_at timestamptz;

-- Monitores que já estão rodando: a sessão começou no primeiro segmento gravado depois da última pausa de 10 min na gravação
-- (sem gravação, vale a criação do monitor).
UPDATE monitors m SET session_started_at = COALESCE((
  SELECT min(s.start_ts) FROM buffer_segments s
  WHERE s.monitor_id = m.id
    AND s.start_ts > COALESCE((
      SELECT max(g.end_ts) FROM (
        SELECT end_ts, lead(start_ts) OVER (ORDER BY start_ts) AS nxt FROM buffer_segments WHERE monitor_id = m.id
      ) g WHERE g.nxt IS NOT NULL AND g.nxt - g.end_ts > interval '10 minutes'
    ), '-infinity'::timestamptz)
), m.started_at)
WHERE m.status = 'running';
