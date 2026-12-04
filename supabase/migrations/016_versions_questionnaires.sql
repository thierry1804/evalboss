-- Questionnaires versionnés par poste : brouillon, publié (un seul), archivé
CREATE TABLE questionnaires (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poste text NOT NULL REFERENCES postes(code),
  numero integer NOT NULL,
  statut text NOT NULL DEFAULT 'brouillon' CHECK (statut IN ('brouillon', 'publie', 'archive')),
  origine text NOT NULL DEFAULT 'manuel' CHECK (origine IN ('initial', 'manuel', 'ia')),
  base_id uuid REFERENCES questionnaires(id) ON DELETE SET NULL,
  synthese text,
  sources jsonb NOT NULL DEFAULT '[]',
  cree_le timestamptz NOT NULL DEFAULT now(),
  cree_par uuid REFERENCES managers(id) ON DELETE SET NULL,
  publie_le timestamptz,
  publie_par uuid REFERENCES managers(id) ON DELETE SET NULL,
  UNIQUE (poste, numero)
);
CREATE UNIQUE INDEX questionnaires_un_publie ON questionnaires (poste) WHERE statut = 'publie';
CREATE UNIQUE INDEX questionnaires_un_brouillon ON questionnaires (poste) WHERE statut = 'brouillon';

-- « reference » identifie une même question d'une version à l'autre
ALTER TABLE questions ADD COLUMN questionnaire_id uuid REFERENCES questionnaires(id) ON DELETE CASCADE;
ALTER TABLE questions ADD COLUMN reference uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE questions ADD COLUMN motif text;

INSERT INTO questionnaires (poste, numero, statut, origine, publie_le)
SELECT DISTINCT profil, 1, 'publie', 'initial', now() FROM questions;
UPDATE questions q SET questionnaire_id = v.id FROM questionnaires v WHERE v.poste = q.profil;
ALTER TABLE questions ALTER COLUMN questionnaire_id SET NOT NULL;
CREATE INDEX questions_questionnaire ON questions (questionnaire_id);

-- Évaluations existantes : rattachées à la version 1 seulement si les textes concordent exactement
ALTER TABLE evaluations ADD COLUMN questionnaire_id uuid REFERENCES questionnaires(id);
ALTER TABLE evaluations DISABLE TRIGGER USER;
UPDATE evaluations e SET questionnaire_id = v.id
FROM questionnaires v
WHERE v.poste = e.poste AND jsonb_typeof(e.reponses) = 'array'
  AND (SELECT array_agg(r->>'question' ORDER BY r->>'question') FROM jsonb_array_elements(e.reponses) r)
    = (SELECT array_agg(q.question ORDER BY q.question) FROM questions q WHERE q.questionnaire_id = v.id AND q.actif);
ALTER TABLE evaluations ENABLE TRIGGER USER;

-- La version est déduite des questions réellement posées
CREATE FUNCTION public.rattacher_questionnaire()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  NEW.questionnaire_id := NULL;
  IF jsonb_typeof(NEW.reponses) = 'array' THEN
    SELECT q.questionnaire_id INTO NEW.questionnaire_id
    FROM jsonb_array_elements(NEW.reponses) r
    JOIN questions q ON q.id::text = r->>'questionId'
    JOIN questionnaires v ON v.id = q.questionnaire_id AND v.statut <> 'brouillon' AND v.poste = NEW.poste
    LIMIT 1;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER evaluations_questionnaire BEFORE INSERT ON evaluations
  FOR EACH ROW EXECUTE FUNCTION public.rattacher_questionnaire();

-- Droits : lecture par les membres, changements de version uniquement par les fonctions ci-dessous
ALTER TABLE questionnaires ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON questionnaires FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON questionnaires FROM authenticated;
CREATE POLICY questionnaires_lecture ON questionnaires FOR SELECT TO authenticated USING (public.est_membre());

-- Une version publiée ou archivée est figée
DROP POLICY questions_admin ON questions;
CREATE POLICY questions_ajout ON questions FOR INSERT TO authenticated WITH CHECK (
  public.est_admin() AND EXISTS (SELECT 1 FROM questionnaires v WHERE v.id = questionnaire_id AND v.statut = 'brouillon' AND v.poste = profil));
CREATE POLICY questions_modification ON questions FOR UPDATE TO authenticated
  USING (public.est_admin() AND EXISTS (SELECT 1 FROM questionnaires v WHERE v.id = questionnaire_id AND v.statut = 'brouillon'))
  WITH CHECK (public.est_admin() AND EXISTS (SELECT 1 FROM questionnaires v WHERE v.id = questionnaire_id AND v.statut = 'brouillon' AND v.poste = profil));
CREATE POLICY questions_suppression ON questions FOR DELETE TO authenticated USING (
  public.est_admin() AND EXISTS (SELECT 1 FROM questionnaires v WHERE v.id = questionnaire_id AND v.statut = 'brouillon'));

CREATE FUNCTION public.nouveau_brouillon(p_poste text, p_origine text, p_base uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_id uuid;
BEGIN
  IF NOT public.est_admin() THEN RAISE EXCEPTION 'Réservé aux administrateurs' USING ERRCODE = '42501'; END IF;
  IF EXISTS (SELECT 1 FROM questionnaires WHERE poste = p_poste AND statut = 'brouillon') THEN
    RAISE EXCEPTION 'Un brouillon existe déjà pour ce poste';
  END IF;
  INSERT INTO questionnaires (poste, numero, origine, base_id, cree_par)
  VALUES (p_poste, (SELECT coalesce(max(numero), 0) + 1 FROM questionnaires WHERE poste = p_poste), p_origine, p_base, auth.uid())
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.nouveau_brouillon(text, text, uuid) FROM PUBLIC, anon, authenticated;

-- Brouillon manuel, copié de la version indiquée (restauration, autre poste) ou de la version publiée
CREATE FUNCTION public.creer_brouillon(p_poste text, p_depuis uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_source questionnaires; v_publie uuid; v_id uuid;
BEGIN
  SELECT id INTO v_publie FROM questionnaires WHERE poste = p_poste AND statut = 'publie';
  SELECT * INTO v_source FROM questionnaires WHERE id = coalesce(p_depuis, v_publie);
  v_id := public.nouveau_brouillon(p_poste, 'manuel', v_publie);
  INSERT INTO questions (questionnaire_id, profil, groupe, question, categorie_ia, coefficient, ordre, actif, reference)
  SELECT v_id, p_poste, groupe, question, categorie_ia, coefficient, ordre, actif,
         CASE WHEN v_source.poste = p_poste THEN reference ELSE gen_random_uuid() END
  FROM questions WHERE questionnaire_id = v_source.id;
  RETURN v_id;
END $$;

-- Brouillon proposé par l'IA
CREATE FUNCTION public.enregistrer_proposition(p_poste text, p_questions jsonb, p_synthese text, p_sources jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_id uuid;
BEGIN
  v_id := public.nouveau_brouillon(p_poste, 'ia', (SELECT id FROM questionnaires WHERE poste = p_poste AND statut = 'publie'));
  UPDATE questionnaires SET synthese = p_synthese, sources = coalesce(p_sources, '[]') WHERE id = v_id;
  INSERT INTO questions (questionnaire_id, profil, groupe, question, categorie_ia, coefficient, ordre, reference, motif)
  SELECT v_id, p_poste, x.groupe, x.question, x.categorie_ia, x.coefficient, x.ordre, coalesce(x.reference, gen_random_uuid()), x.motif
  FROM jsonb_to_recordset(p_questions)
    AS x(groupe text, question text, categorie_ia boolean, coefficient integer, ordre integer, reference uuid, motif text);
  RETURN v_id;
END $$;

CREATE FUNCTION public.publier_questionnaire(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v questionnaires;
BEGIN
  IF NOT public.est_admin() THEN RAISE EXCEPTION 'Réservé aux administrateurs' USING ERRCODE = '42501'; END IF;
  SELECT * INTO v FROM questionnaires WHERE id = p_id AND statut = 'brouillon' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Brouillon introuvable'; END IF;
  IF (SELECT count(DISTINCT groupe) FROM questions WHERE questionnaire_id = p_id AND actif) < 3 THEN
    RAISE EXCEPTION 'Chacune des trois rubriques doit contenir au moins une question active';
  END IF;
  UPDATE questionnaires SET statut = 'archive' WHERE poste = v.poste AND statut = 'publie';
  UPDATE questionnaires SET statut = 'publie', publie_le = now(), publie_par = auth.uid() WHERE id = p_id;
END $$;

CREATE FUNCTION public.supprimer_brouillon(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT public.est_admin() THEN RAISE EXCEPTION 'Réservé aux administrateurs' USING ERRCODE = '42501'; END IF;
  DELETE FROM questionnaires WHERE id = p_id AND statut = 'brouillon';
END $$;

CREATE OR REPLACE FUNCTION public.questions_du_poste(p_poste text)
RETURNS SETOF questions LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT q.* FROM questions q
  JOIN questionnaires v ON v.id = q.questionnaire_id AND v.statut = 'publie'
  WHERE v.poste = p_poste AND q.actif
  ORDER BY array_position(ARRAY['soft_skills','hard_skills','performance_projet'], q.groupe), q.ordre, q.created_at
$$;

REVOKE EXECUTE ON FUNCTION public.creer_brouillon(text, uuid), public.enregistrer_proposition(text, jsonb, text, jsonb),
  public.publier_questionnaire(uuid), public.supprimer_brouillon(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.creer_brouillon(text, uuid), public.enregistrer_proposition(text, jsonb, text, jsonb),
  public.publier_questionnaire(uuid), public.supprimer_brouillon(uuid) TO authenticated;

ALTER TABLE appels_ia DROP CONSTRAINT appels_ia_type_check;
ALTER TABLE appels_ia ADD CONSTRAINT appels_ia_type_check CHECK (type IN ('analyse', 'commentaire', 'test', 'questionnaire'));
