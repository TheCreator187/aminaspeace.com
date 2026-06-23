#!/usr/bin/env bash
set -euo pipefail
cd ~/apps/aminaspeace

# Port 8000 is used by btech-labs gunicorn — Peace Capital API uses 8001
sed -i 's/127.0.0.1:8000:8000/127.0.0.1:8001:8000/' docker-compose.yml 2>/dev/null || true
grep -q '8001:8000' docker-compose.yml || echo 'WARN: docker-compose.yml should map 127.0.0.1:8001:8000'

docker rm -f aminaspeace-api-1 2>/dev/null || true
docker compose up -d --build
docker compose ps

if sudo -n true 2>/dev/null; then
  sudo rsync -a --delete /tmp/aminaspeace-dist/ /var/www/aminaspeace.com/
  sudo chown -R btech-server:btech-server /var/www/aminaspeace.com
  sudo cp ~/apps/aminaspeace/deploy/nginx-aminaspeace.conf /etc/nginx/sites-available/aminaspeace.com
  sudo nginx -t && sudo systemctl reload nginx
else
  echo "Run with sudo:"
  echo "  sudo rsync -a --delete /tmp/aminaspeace-dist/ /var/www/aminaspeace.com/"
  echo "  sudo chown -R btech-server:btech-server /var/www/aminaspeace.com"
  echo "  sudo cp ~/apps/aminaspeace/deploy/nginx-aminaspeace.conf /etc/nginx/sites-available/aminaspeace.com"
  echo "  sudo nginx -t && sudo systemctl reload nginx"
fi

curl -sf http://127.0.0.1:8001/health && echo " — API healthy on :8001"
echo "Site: https://aminaspeace.com"

if [[ ! -f .env ]]; then
  echo "Create .env first: AMINA_AUTH_PASSWORD='***' bash deploy/setup-team-auth.sh"
fi
