#!/usr/bin/env bash
# Run ON btech-server (NYC-Lab) to bring https://aminaspeace.com/queenadvance/ fully online.
set -euo pipefail

QUEEN_SRC="${QUEEN_SRC:-$HOME/apps/queenadvance-crm}"
WEB_ROOT="/var/www/aminaspeace.com/queenadvance"
NGINX_SITE="$HOME/apps/aminaspeace/deploy/nginx-aminaspeace.conf"

echo "==> Static (from /tmp/queenadvance-dist if present)"
mkdir -p "$WEB_ROOT"
if [ -d /tmp/queenadvance-dist ]; then
  rsync -a --delete /tmp/queenadvance-dist/ "$WEB_ROOT/"
fi
test -f "$WEB_ROOT/index.html" || { echo "Missing $WEB_ROOT/index.html — run publish from dev machine first"; exit 1; }

echo "==> API stack (port 8002)"
cd "$QUEEN_SRC"
test -f .env.queenadvance || cp .env.queenadvance.example .env.queenadvance
docker compose -f docker-compose.queenadvance.yml up -d --build
sleep 6
curl -sf http://127.0.0.1:8002/health || { echo "API health failed"; docker compose -f docker-compose.queenadvance.yml logs --tail 40 queenadvance-api; exit 1; }

echo "==> Nginx"
if grep -q queenadvance "$NGINX_SITE"; then
  sudo cp "$NGINX_SITE" /etc/nginx/sites-available/aminaspeace.com
  sudo ln -sf /etc/nginx/sites-available/aminaspeace.com /etc/nginx/sites-enabled/aminaspeace.com
  sudo nginx -t && sudo systemctl reload nginx
else
  echo "WARN: no queenadvance block in $NGINX_SITE"
fi

echo ""
echo "Live: https://aminaspeace.com/queenadvance/"
echo "Login: admin / changeme"
