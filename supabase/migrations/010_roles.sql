-- Rôles applicatifs : seuls les comptes présents dans managers et actifs ont accès aux données
ALTER TABLE managers ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'manager' CHECK (role IN ('admin', 'manager'));
ALTER TABLE managers ADD COLUMN IF NOT EXISTS actif boolean NOT NULL DEFAULT true;

-- Les comptes existants deviennent managers ; l'administrateur désigné devient admin
INSERT INTO managers (id, email, nom)
SELECT u.id, u.email, initcap(replace(split_part(u.email, '@', 1), '.', ' '))
FROM auth.users u
WHERE u.email IS NOT NULL
ON CONFLICT DO NOTHING;

UPDATE managers SET role = 'admin' WHERE email = 'b.randriantiana@etechconsulting-mg.com';

CREATE OR REPLACE FUNCTION public.mon_role()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT role FROM managers WHERE id = auth.uid() AND actif
$$;
CREATE OR REPLACE FUNCTION public.est_membre()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT public.mon_role() IS NOT NULL
$$;
CREATE OR REPLACE FUNCTION public.est_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce(public.mon_role() = 'admin', false)
$$;
REVOKE EXECUTE ON FUNCTION public.mon_role(), public.est_membre(), public.est_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mon_role(), public.est_membre(), public.est_admin() TO authenticated, service_role;

-- Remplacer toutes les anciennes policies des tables de données
DO $$
DECLARE p record;
BEGIN
  FOR p IN SELECT policyname, tablename FROM pg_policies
           WHERE schemaname = 'public' AND tablename IN ('evaluations', 'evaluations_manager', 'managers') LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, p.tablename);
  END LOOP;
END $$;

ALTER TABLE evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE evaluations_manager ENABLE ROW LEVEL SECURITY;
ALTER TABLE managers ENABLE ROW LEVEL SECURITY;

CREATE POLICY evaluations_lecture ON evaluations FOR SELECT TO authenticated USING (public.est_membre());
CREATE POLICY evaluations_modification ON evaluations FOR UPDATE TO authenticated
  USING (public.est_membre()) WITH CHECK (public.est_membre());
CREATE POLICY evaluations_manager_membres ON evaluations_manager FOR ALL TO authenticated
  USING (public.est_membre()) WITH CHECK (public.est_membre());
-- Les comptes sont gérés uniquement par le service api
CREATE POLICY managers_lecture ON managers FOR SELECT TO authenticated
  USING (public.est_membre() OR id = auth.uid());
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON managers FROM authenticated;

CREATE OR REPLACE FUNCTION public.enregistrer_analyse_ia(p_id uuid, p_analyse jsonb)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH maj AS (
    UPDATE evaluations SET analyse_ia = p_analyse, updated_at = now()
    WHERE id = p_id AND (statut = 'brouillon' OR public.est_membre())
    RETURNING 1
  )
  SELECT EXISTS (SELECT 1 FROM maj)
$$;
