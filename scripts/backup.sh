#!/bin/sh
# Dump quotidien compressé + rotation (14 jours)
set -e
cd "$(dirname "$0")/.."
D=${BACKUP_DIR:-/home/debian/backups/evalboss}; mkdir -p "$D"; chmod 700 "$D"
F="$D/evalboss-$(date +%Y%m%d-%H%M).sql.gz"
docker compose exec -T db pg_dump -U postgres --clean --if-exists postgres | gzip > "$F"
[ "$(gzip -dc "$F" | wc -c)" -gt 1000 ] || { echo "backup vide" >&2; rm -f "$F"; exit 1; }
find "$D" -name 'evalboss-*.sql.gz' -mtime +14 -delete
echo "$F"
