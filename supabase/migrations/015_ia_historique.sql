-- Journal des appels à l'IA, avec jetons consommés et coût estimé. Accessible au seul service api.
CREATE TABLE appels_ia (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  cree_le timestamptz NOT NULL DEFAULT now(),
  type text NOT NULL CHECK (type IN ('analyse', 'commentaire', 'test')),
  modele text NOT NULL,
  statut integer,
  erreur text,
  jetons_entree integer NOT NULL DEFAULT 0,
  jetons_sortie integer NOT NULL DEFAULT 0,
  cout_usd numeric(14, 8),
  duree_ms integer,
  evaluation_id uuid REFERENCES evaluations(id) ON DELETE SET NULL,
  utilisateur_id uuid REFERENCES managers(id) ON DELETE SET NULL
);
CREATE INDEX appels_ia_date ON appels_ia (cree_le DESC);
ALTER TABLE appels_ia ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON appels_ia FROM anon, authenticated;

-- Crédit prépayé déclaré par l'administrateur : Google ne fournit pas le solde à partir d'une clé d'API
ALTER TABLE parametres_ia ADD COLUMN credit_usd numeric(12, 2);
ALTER TABLE parametres_ia ADD COLUMN credit_depuis timestamptz;

CREATE OR REPLACE FUNCTION public.resume_ia()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT jsonb_build_object(
    'total', (SELECT jsonb_build_object('appels', count(*), 'echecs', count(*) FILTER (WHERE erreur IS NOT NULL),
                'cout', coalesce(sum(cout_usd), 0), 'sansTarif', count(*) FILTER (WHERE erreur IS NULL AND cout_usd IS NULL))
              FROM appels_ia),
    'mois', (SELECT coalesce(sum(cout_usd), 0) FROM appels_ia WHERE cree_le >= date_trunc('month', now())),
    'depuisCredit', (SELECT coalesce(sum(a.cout_usd), 0) FROM appels_ia a, parametres_ia p WHERE a.cree_le >= p.credit_depuis),
    'moyenneAnalyse', (SELECT CASE WHEN count(*) >= 3 THEN jsonb_build_object('entree', round(avg(jetons_entree)), 'sortie', round(avg(jetons_sortie))) END
                       FROM appels_ia WHERE type = 'analyse' AND erreur IS NULL AND jetons_sortie > 0),
    'appels', (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.cree_le DESC), '[]') FROM (
                 SELECT a.id, a.cree_le, a.type, a.modele, a.statut, a.erreur, a.jetons_entree, a.jetons_sortie, a.cout_usd,
                        a.duree_ms, e.matricule, m.nom AS utilisateur
                 FROM appels_ia a
                 LEFT JOIN evaluations e ON e.id = a.evaluation_id
                 LEFT JOIN managers m ON m.id = a.utilisateur_id
                 ORDER BY a.cree_le DESC LIMIT 200) x)
  )
$$;
REVOKE EXECUTE ON FUNCTION public.resume_ia() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resume_ia() TO service_role;
