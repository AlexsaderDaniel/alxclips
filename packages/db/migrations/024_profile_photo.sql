-- Foto de perfil escolhida pela pessoa: a chave do arquivo no armazenamento (avatars/<conta>/...). Nula = iniciais.
ALTER TABLE users ADD COLUMN avatar_key text;
