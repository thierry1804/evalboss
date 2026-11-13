#!/bin/sh
# Usage: scripts/create-user.sh email motdepasse   (crée un utilisateur confirmé; l'API admin n'est jamais exposée publiquement)
set -e
cd "$(dirname "$0")/.."; . ./.env
docker compose exec -T web wget -qO- --header "Authorization: Bearer $SERVICE_ROLE_KEY" --header "Content-Type: application/json" \
  --post-data "{\"email\":\"$1\",\"password\":\"$2\",\"email_confirm\":true}" http://gotrue:9999/admin/users | head -c 300; echo
