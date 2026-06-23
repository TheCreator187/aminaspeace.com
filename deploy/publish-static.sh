#!/usr/bin/env bash
# Frontend-only: build and publish to /var/www/aminaspeace.com
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REMOTE="btech-server@137.184.138.192"
cd "$ROOT"
npm run build
rsync -avz --delete dist/ "$REMOTE:/tmp/aminaspeace-dist/"
ssh "$REMOTE" 'rsync -a --delete /tmp/aminaspeace-dist/ /var/www/aminaspeace.com/ && grep -q Syne /var/www/aminaspeace.com/index.html && echo OK: static live'
