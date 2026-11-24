-- Sensibilidade por monitor: nula = usa a do perfil de corte; com valor = vale só para esse monitor.
ALTER TABLE monitors ADD COLUMN sensitivity numeric(4,3) CHECK (sensitivity IS NULL OR (sensitivity >= 0 AND sensitivity <= 1));
