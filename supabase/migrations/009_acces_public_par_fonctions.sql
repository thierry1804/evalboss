-- Les pages publiques ne lisent et n'écrivent plus directement les tables :
-- elles passent par des fonctions qui n'exposent qu'une évaluation (ou un matricule) à la fois.

ALTER FUNCTION public.prefill_collaborateur(text) SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.trouver_brouillon(p_matricule text)
RETURNS TABLE (id uuid, matricule text, statut text, created_at timestamptz, updated_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT e.id, e.matricule, e.statut, e.created_at, e.updated_at
  FROM evaluations e
  WHERE e.matricule = p_matricule AND e.statut = 'brouillon'
  ORDER BY e.created_at DESC
  LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.date_evaluation_recente(p_matricule text)
RETURNS timestamptz
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT max(e.created_at)
  FROM evaluations e
  WHERE e.matricule = p_matricule AND e.statut <> 'brouillon'
    AND e.created_at >= now() - interval '10 months'
$$;

-- L'identifiant (UUID aléatoire) fait office de clé d'accès
CREATE OR REPLACE FUNCTION public.lire_evaluation(p_id uuid)
RETURNS SETOF evaluations
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT * FROM evaluations WHERE id = p_id
$$;

CREATE OR REPLACE FUNCTION public.creer_evaluation(p_evaluation jsonb)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  INSERT INTO evaluations (id, matricule, nom, prenom, poste, niveau_seniorite,
    date_integration, date_derniere_eval, reponses, scores, commentaires, statut, timestamps)
  SELECT r.id, r.matricule, r.nom, r.prenom, r.poste, r.niveau_seniorite,
    r.date_integration, r.date_derniere_eval, r.reponses, r.scores,
    coalesce(r.commentaires, '{}'::jsonb), 'brouillon', r.timestamps
  FROM jsonb_populate_record(NULL::evaluations, p_evaluation) r
$$;

CREATE OR REPLACE FUNCTION public.enregistrer_brouillon(
  p_id uuid, p_reponses jsonb, p_scores jsonb, p_commentaires jsonb, p_statut text, p_timestamps jsonb
) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH maj AS (
    UPDATE evaluations
    SET reponses = p_reponses, scores = p_scores, commentaires = p_commentaires,
        statut = p_statut, timestamps = p_timestamps, updated_at = now()
    WHERE id = p_id AND statut = 'brouillon' AND p_statut IN ('brouillon', 'soumise')
    RETURNING 1
  )
  SELECT EXISTS (SELECT 1 FROM maj)
$$;

CREATE OR REPLACE FUNCTION public.enregistrer_analyse_ia(p_id uuid, p_analyse jsonb)
RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH maj AS (
    UPDATE evaluations
    SET analyse_ia = p_analyse, updated_at = now()
    WHERE id = p_id
      AND (statut = 'brouillon' OR EXISTS (SELECT 1 FROM managers m WHERE m.id = auth.uid()))
    RETURNING 1
  )
  SELECT EXISTS (SELECT 1 FROM maj)
$$;

REVOKE EXECUTE ON FUNCTION
  public.prefill_collaborateur(text),
  public.trouver_brouillon(text),
  public.date_evaluation_recente(text),
  public.lire_evaluation(uuid),
  public.creer_evaluation(jsonb),
  public.enregistrer_brouillon(uuid, jsonb, jsonb, jsonb, text, jsonb),
  public.enregistrer_analyse_ia(uuid, jsonb)
FROM PUBLIC;

GRANT EXECUTE ON FUNCTION
  public.prefill_collaborateur(text),
  public.trouver_brouillon(text),
  public.date_evaluation_recente(text),
  public.lire_evaluation(uuid),
  public.creer_evaluation(jsonb),
  public.enregistrer_brouillon(uuid, jsonb, jsonb, jsonb, text, jsonb),
  public.enregistrer_analyse_ia(uuid, jsonb)
TO anon, authenticated;

-- Plus aucun accès direct aux tables pour le rôle public
REVOKE ALL ON evaluations, questions, managers, evaluations_manager FROM anon;
