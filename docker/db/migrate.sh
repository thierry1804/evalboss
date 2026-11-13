#!/bin/sh
# Applique supabase/migrations/*.sql une seule fois chacune, après que GoTrue ait créé auth.users
set -e
export PGPASSWORD="$POSTGRES_PASSWORD"
P="psql -v ON_ERROR_STOP=1 -h db -U $POSTGRES_USER -d $POSTGRES_DB -tA"
until [ "$($P -c "select to_regclass('auth.users') is not null")" = "t" ]; do echo "attente gotrue..."; sleep 2; done
# GoTrue réécrit auth.uid()/role() avec les anciens claims; on remet la version request.jwt.claims (PostgREST >= 10)
$P -c "create or replace function auth.jwt() returns jsonb language sql stable as \$\$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb \$\$; create or replace function auth.uid() returns uuid language sql stable as \$\$ select nullif(auth.jwt() ->> 'sub', '')::uuid \$\$; create or replace function auth.role() returns text language sql stable as \$\$ select nullif(auth.jwt() ->> 'role', '')::text \$\$;"
$P -c "create table if not exists public.schema_migrations(name text primary key, applied_at timestamptz default now())"
for f in /migrations/*.sql; do
  n=$(basename "$f")
  if [ "$($P -c "select 1 from public.schema_migrations where name='$n'")" = "1" ]; then continue; fi
  echo "apply $n"
  $P -1 -f "$f"
  $P -c "insert into public.schema_migrations(name) values ('$n')"
done
echo "migrations ok"
$P -c "notify pgrst, 'reload schema'"
