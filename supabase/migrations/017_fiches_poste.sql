-- Fiche de poste, une par poste. Table séparée : « postes » est lisible par le formulaire public.
CREATE TABLE fiches_poste (
  poste text PRIMARY KEY REFERENCES postes(code) ON DELETE CASCADE,
  contenu text NOT NULL CHECK (length(contenu) <= 8000),
  modifie_le timestamptz NOT NULL DEFAULT now(),
  modifie_par uuid REFERENCES managers(id) ON DELETE SET NULL
);

CREATE FUNCTION public.dater_fiche()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  NEW.modifie_le := now();
  NEW.modifie_par := auth.uid();
  RETURN NEW;
END $$;
CREATE TRIGGER fiches_poste_date BEFORE INSERT OR UPDATE ON fiches_poste
  FOR EACH ROW EXECUTE FUNCTION public.dater_fiche();

ALTER TABLE fiches_poste ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON fiches_poste FROM anon;
CREATE POLICY fiches_poste_admin ON fiches_poste FOR ALL TO authenticated USING (public.est_admin()) WITH CHECK (public.est_admin());

ALTER TABLE appels_ia DROP CONSTRAINT appels_ia_type_check;
ALTER TABLE appels_ia ADD CONSTRAINT appels_ia_type_check CHECK (type IN ('analyse', 'commentaire', 'test', 'questionnaire', 'fiche'));
