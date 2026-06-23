#!/usr/bin/env bash
# Wipe all team profile photos from disk and clear avatar_url in the database.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REMOTE="${DEPLOY_REMOTE:-btech-server@137.184.138.192}"
REMOTE_DIR="${DEPLOY_REMOTE_DIR:-/home/btech-server/apps/aminaspeace}"
# shellcheck source=lib/compose.sh
source "$ROOT/deploy/lib/compose.sh"

echo "==> Clear local avatar files"
find "$ROOT/backend/data/avatars" -type f ! -name .gitkeep -delete 2>/dev/null || true

if compose_available; then
  echo "==> Reset avatars in local Docker (DB + volume)"
  compose exec -T db psql -U leads -d leads_crm -c "UPDATE team_users SET avatar_url = NULL;"
  compose exec -T api sh -c 'find /app/data/avatars -type f ! -name .gitkeep -delete 2>/dev/null || true'
else
  echo "==> Reset avatars on ${REMOTE}"
  ssh "$REMOTE" "cd '$REMOTE_DIR' && docker compose exec -T db psql -U leads -d leads_crm -c \"UPDATE team_users SET avatar_url = NULL;\" && docker compose exec -T api sh -c 'find /app/data/avatars -type f ! -name .gitkeep -delete 2>/dev/null || true'"
fi

echo "Done. All team avatars cleared."
