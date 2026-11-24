-- Limite de cortes automaticos por hora, por monitor (nulo = sem limite). Cada plano da assinatura define o seu.
ALTER TABLE plans ADD COLUMN max_auto_cuts_per_hour integer CHECK (max_auto_cuts_per_hour IS NULL OR max_auto_cuts_per_hour >= 1);
UPDATE plans SET max_auto_cuts_per_hour = 10 WHERE id = 'beta';
