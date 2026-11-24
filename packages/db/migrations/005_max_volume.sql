-- Pico de volume por segmento: separa som sustentado (voz, risada) de som seco (tosse, batida).
ALTER TABLE buffer_segments ADD COLUMN max_volume_db real;
