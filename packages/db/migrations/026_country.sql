-- País que a própria pessoa informa (ISO 3166-1, duas letras). Nulo = não informado.
ALTER TABLE users ADD COLUMN country text CHECK (country ~ '^[A-Z]{2}$');
