-- Limites aprovados em 30/11/2026. O id "editor" fica (assinaturas apontam para ele); só o nome muda.
UPDATE plans SET max_concurrent_monitors = 1, max_recording = 1 WHERE id = 'starter';
UPDATE plans SET storage_gb = 6 WHERE id = 'pro';
UPDATE plans SET name = 'Clipador', storage_gb = 8 WHERE id = 'editor';
UPDATE plans SET max_recording = 8, storage_gb = 12 WHERE id = 'studio';
UPDATE plans SET max_recording = 12, storage_gb = 15 WHERE id = 'business';
