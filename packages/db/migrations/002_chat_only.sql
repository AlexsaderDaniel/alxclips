-- Fase 0: momentos detectados só por chat, sem vídeo capturado.
ALTER TABLE moments
  DROP CONSTRAINT moments_source_check,
  ADD CONSTRAINT moments_source_check CHECK (source IN ('buffer','official_clip','chat_only'));

ALTER TABLE monitors
  DROP CONSTRAINT monitors_capture_mode_check,
  ADD CONSTRAINT monitors_capture_mode_check CHECK (capture_mode IN ('buffer','official_clip','chat_only'));
