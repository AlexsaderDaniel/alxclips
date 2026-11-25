-- Proporções de feed (1:1 e 4:5) além de 9:16 e 16:9 nas exportações (o formato do projeto agora aceita as quatro).
ALTER TABLE exports DROP CONSTRAINT IF EXISTS exports_aspect_check;
ALTER TABLE exports ADD CONSTRAINT exports_aspect_check CHECK (aspect IN ('9:16','16:9','1:1','4:5'));
