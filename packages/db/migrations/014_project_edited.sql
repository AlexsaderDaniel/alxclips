-- edited_at: o projeto foi salvo pelo editor (PUT do projeto). Só isso o faz entrar na aba Projetos; ajustar o início/fim pela aba Cortes
-- também sobe a revisão, mas não é "ir para o editor". Projetos antigos: tem edição do editor quem tem versão 'user' depois da 1.
ALTER TABLE projects ADD COLUMN edited_at timestamptz;
UPDATE projects p SET edited_at = p.updated_at
WHERE p.moment_id IS NOT NULL AND EXISTS (SELECT 1 FROM project_versions v WHERE v.project_id = p.id AND v.created_by_kind = 'user' AND v.revision > 1);
