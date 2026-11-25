-- "Excluir" na aba Projetos de um projeto que veio de um corte só tira o projeto da lista (o corte e o vídeo continuam em Cortes).
-- shelved_at marca o projeto tirado da lista; salvar uma edição nova (ou criar outro projeto) o traz de volta.
ALTER TABLE projects ADD COLUMN shelved_at timestamptz;
