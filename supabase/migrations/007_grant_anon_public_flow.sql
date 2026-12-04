-- Rétablit l'accès des pages publiques (rôle anon), comme sur le projet Supabase d'origine.
-- Les policies RLS restent la limite effective.
GRANT USAGE ON SCHEMA public TO anon;
GRANT SELECT, INSERT, UPDATE ON evaluations TO anon;
-- Lecture seule : RLS ne renvoie aucune ligne à anon sur managers et evaluations_manager
GRANT SELECT ON questions, managers, evaluations_manager TO anon;

-- La table de suivi des migrations ne doit pas être accessible via l'API
REVOKE ALL ON public.schema_migrations FROM anon, authenticated;
