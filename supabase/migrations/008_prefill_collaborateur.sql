-- Pré-remplissage du formulaire d'accueil à partir de l'historique des évaluations
CREATE OR REPLACE FUNCTION public.prefill_collaborateur(p_matricule text)
RETURNS TABLE (
  nom text,
  prenom text,
  poste text,
  niveau_seniorite text,
  date_integration date,
  date_derniere_eval date
)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT e.nom, e.prenom, e.poste, e.niveau_seniorite, e.date_integration,
         COALESCE(
           (SELECT max(s.created_at)::date FROM evaluations s
             WHERE s.matricule = e.matricule AND s.statut <> 'brouillon'),
           e.date_derniere_eval
         )
  FROM evaluations e
  WHERE e.matricule = trim(p_matricule)
  ORDER BY e.created_at DESC
  LIMIT 1
$$;
GRANT EXECUTE ON FUNCTION public.prefill_collaborateur(text) TO anon, authenticated;
