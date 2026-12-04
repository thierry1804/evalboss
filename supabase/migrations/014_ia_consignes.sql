-- Consignes propres à l'aide au commentaire manager (la colonne consignes concerne l'analyse).
-- Une valeur vide signifie : consignes par défaut du service api.
ALTER TABLE parametres_ia ADD COLUMN consignes_commentaire text NOT NULL DEFAULT '';
