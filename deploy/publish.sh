#!/usr/bin/env bash
# Build and publish static site to NYC-Lab
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REMOTE="btech-server@137.184.138.192"
DEST="/var/www/aminaspeace.com"

cd "$ROOT"
npm run build

echo "==> Upload dist/ to $REMOTE:$DEST"
rsync -avz --delete "$ROOT/dist/" "$REMOTE:/tmp/aminaspeace-dist/"
ssh "$REMOTE" 'sudo rsync -a --delete /tmp/aminaspeace-dist/ /var/www/aminaspeace.com/ && sudo chown -R www-data:www-data /var/www/aminaspeace.com'

echo "==> Done: https://aminaspeace.com"
