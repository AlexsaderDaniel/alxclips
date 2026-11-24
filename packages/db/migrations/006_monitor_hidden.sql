-- Monitores: excluir da lista sem apagar o historico (o livro de custos aponta para o monitor) e plano beta com 5 lives simultaneas.
ALTER TABLE monitors ADD COLUMN hidden_at timestamptz;
UPDATE plans SET max_concurrent_monitors = 5 WHERE id = 'beta';
