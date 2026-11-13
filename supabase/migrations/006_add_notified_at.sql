-- Colonne présente sur le projet cloud d'origine mais absente des migrations initiales
ALTER TABLE evaluations_manager ADD COLUMN IF NOT EXISTS notified_at timestamp without time zone;
