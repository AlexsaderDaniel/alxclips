-- Enquadramento da facecam marcado pela pessoa, por canal: os cortes novos já saem com ele.
CREATE TABLE channel_framing (
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel_login  text NOT NULL,
  framing        jsonb NOT NULL,
  updated_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, channel_login)
);

-- O gráfico ao vivo dos Monitores lê os últimos segmentos de cada monitor a cada 5 s, e a tabela só cresce.
CREATE INDEX buffer_segments_monitor_idx ON buffer_segments (monitor_id, start_ts);

-- Cortes de até 2 minutos para todos (inclusive monitores retomados); o formato passa a ser escolhido em cada corte.
UPDATE cut_profiles SET max_duration_ms = GREATEST(min_duration_ms, 120000), aspect = '9:16';
