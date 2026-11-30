-- Business à venda (dono, 30/11/2026). O servidor grava no máximo MAX_CONCURRENT_MONITORS ao mesmo tempo: precisa ser 12 ou mais.
UPDATE plans SET active = true WHERE id = 'business';
