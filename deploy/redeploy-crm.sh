#!/usr/bin/env bash
# Rebuild API + frontend and publish static (local server or via SSH fallback).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REMOTE="${DEPLOY_REMOTE:-btech-server@137.184.138.192}"
REMOTE_DIR="${DEPLOY_REMOTE_DIR:-/home/btech-server/apps/aminaspeace}"
# shellcheck source=lib/compose.sh
source "$ROOT/deploy/lib/compose.sh"
# shellcheck source=lib/remote.sh
source "$ROOT/deploy/lib/remote.sh"
cd "$ROOT"

cleanup() {
  deploy_ssh_close "$REMOTE"
}
trap cleanup EXIT

echo "==> Build frontend"
npm run build

echo "==> Ensure persisted data directories"
mkdir -p "$ROOT/data/avatars" "$ROOT/data/messages"

echo "==> Rebuild API container"
if compose_available; then
  compose up -d --build api
else
  echo "Local Docker Compose not found — syncing backend and rebuilding on ${REMOTE}"
  deploy_rsync -avz \
    --exclude .venv --exclude __pycache__ --exclude "*.pyc" \
    "$ROOT/backend/" "$REMOTE:$REMOTE_DIR/backend/"
  deploy_rsync -avz "$ROOT/docker-compose.yml" "$REMOTE:$REMOTE_DIR/"
  deploy_ssh "$REMOTE" "cd '$REMOTE_DIR' && mkdir -p data/avatars data/messages && docker compose up -d --build api && docker compose ps api"
fi

echo "==> Publish static site"
if [[ -d /var/www/aminaspeace.com ]] && { [[ -w /var/www/aminaspeace.com ]] || sudo -n true 2>/dev/null; }; then
  if [[ -w /var/www/aminaspeace.com ]]; then
    rsync -av --delete "$ROOT/dist/" /var/www/aminaspeace.com/
  else
    sudo rsync -av --delete "$ROOT/dist/" /var/www/aminaspeace.com/
  fi
else
  echo "Publishing static via ${REMOTE}"
  deploy_rsync -avz --delete "$ROOT/dist/" "$REMOTE:/tmp/aminaspeace-dist/"
  deploy_ssh "$REMOTE" 'rsync -a --delete /tmp/aminaspeace-dist/ /var/www/aminaspeace.com/'
fi

echo "Done. Open Pre-Applications and click Sync prequalification inbox."
