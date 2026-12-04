#!/bin/sh
# Usage: scripts/create-user.sh email motdepasse [admin|manager]
# Dépannage uniquement : les comptes se gèrent normalement dans Administration > Utilisateurs.
set -e
cd "$(dirname "$0")/.."; . ./.env
ROLE=${3:-manager}
docker compose exec -T web wget -qO- --header "Authorization: Bearer $SERVICE_ROLE_KEY" --header "Content-Type: application/json" \
  --post-data "{\"email\":\"$1\",\"password\":\"$2\",\"email_confirm\":true}" http://gotrue:9999/admin/users >/dev/null
echo "insert into managers (id, email, nom, role) select id, email, split_part(email, '@', 1), :'role' from auth.users where email = lower(:'email');" |
  docker compose exec -T db psql -U postgres -v ON_ERROR_STOP=1 -v email="$1" -v role="$ROLE" postgres
