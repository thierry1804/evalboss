-- Référentiels administrables : postes, niveaux de séniorité, collaborateurs
CREATE TABLE postes (
  code text PRIMARY KEY CHECK (code ~ '^[a-z0-9_]+$'),
  libelle text NOT NULL,
  outils_ia text[] NOT NULL DEFAULT '{}',
  actif boolean NOT NULL DEFAULT true,
  ordre integer NOT NULL DEFAULT 0
);
INSERT INTO postes (code, libelle, ordre, outils_ia) VALUES
  ('integrateur_graphiste', 'Intégrateur graphiste', 1, ARRAY['Midjourney','DALL-E','Stable Diffusion','GitHub Copilot','Cursor','Figma AI plugins']),
  ('developpeur', 'Développeur', 2, ARRAY['GitHub Copilot','Cursor','Tabnine','Amazon CodeWhisperer','ChatGPT','Claude']),
  ('tech_lead', 'Tech Lead', 3, ARRAY['GitHub Copilot','ChatGPT','Claude','Hugging Face','CodeReview AI tools','Documentation AI tools']),
  ('lead_dev', 'Lead Dev', 4, ARRAY['GitHub Copilot','ChatGPT','Claude','Project management AI','Code analysis AI','Team productivity AI']),
  ('referent_technique', 'Référent technique', 5, ARRAY['ChatGPT','Claude','Specialized domain AI tools','Documentation AI','Knowledge base AI']),
  ('business_analyst', 'Business Analyst (BA)', 6, ARRAY['ChatGPT','Claude','Data analysis AI tools','Documentation AI','UML generation AI','Process optimization AI']),
  ('chef_projet', 'Chef de Projet (CP)', 7, ARRAY['ChatGPT','Claude','Project planning AI','Risk analysis AI','Reporting AI','Communication AI tools']),
  ('pmo', 'PMO (Project Management Officer)', 8, ARRAY['ChatGPT','Claude','Portfolio management AI','KPI analysis AI','Reporting automation AI','Process optimization AI']);

CREATE TABLE niveaux_seniorite (
  code text PRIMARY KEY CHECK (code ~ '^[a-z0-9_]+$'),
  libelle text NOT NULL,
  actif boolean NOT NULL DEFAULT true,
  ordre integer NOT NULL DEFAULT 0
);
INSERT INTO niveaux_seniorite (code, libelle, ordre) VALUES ('junior', 'Junior', 1), ('confirme', 'Confirmé', 2), ('senior', 'Senior', 3);

CREATE TABLE collaborateurs (
  matricule text PRIMARY KEY CHECK (matricule ~ '^[A-Za-z0-9]+$'),
  nom text NOT NULL,
  prenom text NOT NULL,
  poste text REFERENCES postes(code),
  niveau_seniorite text REFERENCES niveaux_seniorite(code),
  date_integration date,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE evaluations DROP CONSTRAINT IF EXISTS evaluations_poste_check;
ALTER TABLE evaluations DROP CONSTRAINT IF EXISTS evaluations_niveau_seniorite_check;
ALTER TABLE evaluations ADD CONSTRAINT evaluations_poste_fk FOREIGN KEY (poste) REFERENCES postes(code);
ALTER TABLE evaluations ADD CONSTRAINT evaluations_niveau_fk FOREIGN KEY (niveau_seniorite) REFERENCES niveaux_seniorite(code);

ALTER TABLE questions DROP CONSTRAINT IF EXISTS questions_profil_check;
ALTER TABLE questions ADD CONSTRAINT questions_profil_fk FOREIGN KEY (profil) REFERENCES postes(code);
ALTER TABLE questions ADD COLUMN actif boolean NOT NULL DEFAULT true;

DO $$
DECLARE t text; p record;
BEGIN
  FOR p IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'questions' LOOP
    EXECUTE format('DROP POLICY %I ON public.questions', p.policyname);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['postes', 'niveaux_seniorite', 'collaborateurs', 'questions'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.est_membre())', t || '_lecture', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.est_admin()) WITH CHECK (public.est_admin())', t || '_admin', t);
  END LOOP;
END $$;

-- Données publiques nécessaires aux formulaires
CREATE OR REPLACE FUNCTION public.referentiels_publics()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT jsonb_build_object(
    'postes', (SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.ordre, p.libelle), '[]') FROM postes p),
    'niveaux', (SELECT coalesce(jsonb_agg(to_jsonb(n) ORDER BY n.ordre, n.libelle), '[]') FROM niveaux_seniorite n)
  )
$$;
CREATE OR REPLACE FUNCTION public.questions_du_poste(p_poste text)
RETURNS SETOF questions LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT * FROM questions WHERE profil = p_poste AND actif
  ORDER BY array_position(ARRAY['soft_skills','hard_skills','performance_projet'], groupe), ordre, created_at
$$;

-- Pré-remplissage : le référentiel collaborateurs est prioritaire sur l'historique
CREATE OR REPLACE FUNCTION public.prefill_collaborateur(p_matricule text)
RETURNS TABLE (nom text, prenom text, poste text, niveau_seniorite text, date_integration date, date_derniere_eval date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH h AS (
    SELECT * FROM evaluations e WHERE e.matricule = trim(p_matricule) ORDER BY e.created_at DESC LIMIT 1
  ), c AS (
    SELECT * FROM collaborateurs c WHERE c.matricule = trim(p_matricule)
  )
  SELECT coalesce(c.nom, h.nom), coalesce(c.prenom, h.prenom), coalesce(c.poste, h.poste),
         coalesce(c.niveau_seniorite, h.niveau_seniorite), coalesce(c.date_integration, h.date_integration),
         coalesce(
           (SELECT max(s.created_at)::date FROM evaluations s WHERE s.matricule = trim(p_matricule) AND s.statut <> 'brouillon'),
           h.date_derniere_eval
         )
  FROM (SELECT 1) x LEFT JOIN c ON true LEFT JOIN h ON true
  WHERE c.matricule IS NOT NULL OR h.id IS NOT NULL
$$;

REVOKE EXECUTE ON FUNCTION public.referentiels_publics(), public.questions_du_poste(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.referentiels_publics(), public.questions_du_poste(text) TO anon, authenticated, service_role;
