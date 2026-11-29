-- Vídeos exportados também têm prazo (docs/lancamento.md §8).
ALTER TABLE exports ADD COLUMN expires_at timestamptz, ADD COLUMN deleted_at timestamptz;

-- Os prazos valem também para o que já existe, contando do dia da publicação.
UPDATE exports SET expires_at = now() + interval '7 days' WHERE state = 'done';

UPDATE assets a SET expires_at = now() + interval '7 days'
FROM projects p JOIN moments m ON m.id = p.moment_id
WHERE a.project_id = p.id AND a.origin <> 'upload' AND a.deleted_at IS NULL AND m.state = 'approved' AND m.deleted_at IS NULL;

UPDATE assets a SET expires_at = now() + interval '1 hour'
FROM projects p JOIN moments m ON m.id = p.moment_id
WHERE a.project_id = p.id AND a.origin <> 'upload' AND a.deleted_at IS NULL AND m.state = 'discarded' AND m.deleted_at IS NULL;
UPDATE moments SET decided_at = now() WHERE state = 'discarded' AND deleted_at IS NULL;

-- Cortes já apagados deixaram a cópia leve no servidor: a faxina passa de novo e apaga.
UPDATE assets SET deleted_at = NULL, expires_at = now() WHERE deleted_at IS NOT NULL AND kind = 'video' AND origin <> 'upload';
