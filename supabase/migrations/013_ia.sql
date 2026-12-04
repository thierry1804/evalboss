-- Configuration de l'IA : accessible uniquement au service api (rôle service_role)
CREATE TABLE parametres_ia (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  actif boolean NOT NULL DEFAULT false,
  modele text NOT NULL DEFAULT 'gemini-3-flash-preview',
  consignes text NOT NULL DEFAULT '',
  cle_api_chiffree text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO parametres_ia (id) VALUES (1);
ALTER TABLE parametres_ia ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON parametres_ia FROM anon, authenticated;
