-- Site publico: 1 monitor por pessoa. O administrador (dono do projeto) fica num plano a parte, com 4.
INSERT INTO plans (id, name, included_monitor_minutes, max_concurrent_monitors, storage_gb, max_auto_cuts_per_hour)
SELECT 'equipe', 'Equipe', included_monitor_minutes, 4, storage_gb, max_auto_cuts_per_hour FROM plans WHERE id = 'beta';
UPDATE plans SET max_concurrent_monitors = 1 WHERE id = 'beta';
UPDATE users SET plan_id = 'equipe' WHERE role = 'admin';
