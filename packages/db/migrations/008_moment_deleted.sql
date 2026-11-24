-- Cortes: excluir da lista sem apagar a linha (feedback de aprovação e limites por hora apontam para ela).
ALTER TABLE moments ADD COLUMN deleted_at timestamptz;
