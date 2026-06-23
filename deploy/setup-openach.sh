#!/usr/bin/env bash
# Install / start OpenACH (Docker) and enable nginx admin gate on aminaspeace.com.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REMOTE="${DEPLOY_REMOTE:-btech-server@137.184.138.192}"
REMOTE_DIR="${DEPLOY_REMOTE_DIR:-/home/btech-server/apps/aminaspeace}"
NGINX_SITE="${NGINX_SITE:-/etc/nginx/sites-available/aminaspeace.com}"

source "$ROOT/deploy/lib/remote.sh"
trap 'deploy_ssh_close "$REMOTE"' EXIT

echo "==> Prepare OpenACH volumes (certs + runtime/db)"
mkdir -p "$ROOT/deploy/openach"/{config,runtime/db,ssl/openach}
if [[ ! -s "$ROOT/deploy/openach/ssl/openach/openach.crt" ]]; then
  openssl req -x509 -nodes -days 3650 -newkey rsa:2048 \
    -keyout "$ROOT/deploy/openach/ssl/openach/openach.key" \
    -out "$ROOT/deploy/openach/ssl/openach/openach.crt" \
    -subj "/CN=localhost"
fi

echo "==> Sync to server"
deploy_rsync -avz "$ROOT/docker-compose.yml" "$REMOTE:$REMOTE_DIR/"
deploy_rsync -avz --no-owner --no-group "$ROOT/deploy/openach/ssl/" "$REMOTE:$REMOTE_DIR/deploy/openach/ssl/"
deploy_rsync -avz "$ROOT/backend/" "$REMOTE:$REMOTE_DIR/backend/" --exclude .venv --exclude __pycache__
deploy_rsync -avz "$ROOT/deploy/nginx-aminaspeace.conf" "$REMOTE:/tmp/aminaspeace-nginx.conf"

deploy_ssh "$REMOTE" bash -s <<'REMOTE_SCRIPT'
set -euo pipefail
cd "$HOME/apps/aminaspeace"
grep -q '^OPENACH_ENABLED=true' .env 2>/dev/null || echo 'OPENACH_ENABLED=true' >> .env
grep -q '^OPENACH_INTERNAL_URL=' .env 2>/dev/null || echo 'OPENACH_INTERNAL_URL=http://openach:80' >> .env

echo "==> Fix volume permissions for www-data (uid 33)"
docker compose run --rm --user root --entrypoint bash openach -c \
  'mkdir -p /home/www/openach/protected/runtime/db && chown -R www-data:www-data /home/www/openach/protected/runtime /home/www/openach/protected/config' \
  2>/dev/null || sudo mkdir -p deploy/openach/runtime/db && sudo chown -R 33:33 deploy/openach/runtime deploy/openach/config

echo "==> Pull and start OpenACH"
docker compose pull openach
docker compose up -d openach
docker compose up -d --build api
sleep 6
docker compose ps openach
curl -s -o /dev/null -w "openach_http:%{http_code}\n" http://127.0.0.1:8082/ || true

if [ -f /etc/nginx/sites-available/aminaspeace.com ] && ! grep -q 'location \^~ /openach/' /etc/nginx/sites-available/aminaspeace.com; then
  echo "==> Merge nginx OpenACH block (requires sudo password on server)"
  awk '/location \/health \{/ && !done {
    while ((getline line < "/tmp/aminaspeace-nginx.conf") > 0) {
      if (line ~ /^location = \/api\/v1\/admin\/openach/) { printit=1 }
      if (printit) print line
      if (printit && line ~ /^location @openach_denied/) { printit=0; done=1 }
    }
  } { print }' /etc/nginx/sites-available/aminaspeace.com | sudo tee /etc/nginx/sites-available/aminaspeace.com.new >/dev/null
  sudo mv /etc/nginx/sites-available/aminaspeace.com.new /etc/nginx/sites-available/aminaspeace.com
  sudo nginx -t && sudo systemctl reload nginx
else
  echo "nginx: skip merge (missing site or already configured)"
fi
REMOTE_SCRIPT

echo "==> Publish frontend"
deploy_rsync -avz --delete "$ROOT/dist/" "$REMOTE:/tmp/aminaspeace-dist/" 2>/dev/null || true
deploy_ssh "$REMOTE" 'rsync -a --delete /tmp/aminaspeace-dist/ /var/www/aminaspeace.com/ 2>/dev/null || true'

echo "Done. Admins: CRM → OpenACH → Launch in workspace."
