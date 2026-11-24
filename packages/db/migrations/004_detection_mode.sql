-- Fase 1 (modo de deteccao): volume medido por segmento e escolha do detector por monitor.
ALTER TABLE buffer_segments ADD COLUMN mean_volume_db real;
ALTER TABLE monitors ADD COLUMN detection_mode text NOT NULL DEFAULT 'chat' CHECK (detection_mode IN ('chat','audio','both'));
