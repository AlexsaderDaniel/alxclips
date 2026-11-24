-- Foto de perfil do canal (URL da Twitch), mostrada nos cartões de monitor. Nula = ainda não buscada (a tela usa um degradê).
ALTER TABLE monitors ADD COLUMN avatar_url text;
