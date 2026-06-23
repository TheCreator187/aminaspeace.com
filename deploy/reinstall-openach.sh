#!/usr/bin/env bash
# Wipe OpenACH Docker volumes and reinstall from scratch (fixes broken DB/sessions/assets).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REMOTE="${DEPLOY_REMOTE:-btech-server@137.184.138.192}"
REMOTE_DIR="${DEPLOY_REMOTE_DIR:-/home/btech-server/apps/aminaspeace}"

source "$ROOT/deploy/lib/remote.sh"
trap 'deploy_ssh_close "$REMOTE"' EXIT

echo "==> Local jQuery Mobile vendor pack"
"$ROOT/deploy/install-openach-jquery-vendor.sh"

echo "==> Sync compose, vendor, nginx, backend"
mkdir -p "$ROOT/deploy/openach"/{config,runtime/db,ssl/openach}
if [[ ! -s "$ROOT/deploy/openach/ssl/openach/openach.crt" ]]; then
  openssl req -x509 -nodes -days 3650 -newkey rsa:2048 \
    -keyout "$ROOT/deploy/openach/ssl/openach/openach.key" \
    -out "$ROOT/deploy/openach/ssl/openach/openach.crt" \
    -subj "/CN=localhost"
fi
deploy_rsync -avz "$ROOT/docker-compose.yml" "$REMOTE:$REMOTE_DIR/"
deploy_rsync -avz --no-owner --no-group "$ROOT/deploy/openach/ssl/" "$REMOTE:$REMOTE_DIR/deploy/openach/ssl/"
deploy_rsync -avz "$ROOT/deploy/openach/vendor/" "$REMOTE:$REMOTE_DIR/deploy/openach/vendor/"
deploy_rsync -avz "$ROOT/backend/" "$REMOTE:$REMOTE_DIR/backend/" --exclude .venv --exclude __pycache__
deploy_rsync -avz "$ROOT/deploy/nginx-aminaspeace.conf" "$REMOTE:/tmp/aminaspeace-nginx.conf"
deploy_rsync -avz "$ROOT/deploy/openach-post-install.sh" "$ROOT/deploy/patch-openach-theme.sh" "$REMOTE:$REMOTE_DIR/deploy/"
deploy_rsync -avz "$ROOT/deploy/provision-openach-user.sh" "$REMOTE:$REMOTE_DIR/deploy/"

REMOTE_SCRIPT=$(cat <<'REMOTE'
set -euo pipefail
cd ~/apps/aminaspeace
grep -q '^OPENACH_ENABLED=true' .env 2>/dev/null || echo 'OPENACH_ENABLED=true' >> .env
grep -q '^OPENACH_INTERNAL_URL=' .env 2>/dev/null || echo 'OPENACH_INTERNAL_URL=http://openach:80' >> .env

echo "==> Stop OpenACH and remove volumes"
docker compose stop openach 2>/dev/null || true
docker compose rm -f openach 2>/dev/null || true
for vol in $(docker volume ls -q | grep -E 'openach_runtime|openach_config'); do
  docker volume rm "$vol" 2>/dev/null || true
done
sudo rm -rf deploy/openach/runtime/db/* 2>/dev/null || true

echo "==> Start fresh OpenACH"
docker compose pull openach
docker compose up -d openach
sleep 8
docker compose run --rm --user root --entrypoint bash openach -c \
  'mkdir -p /home/www/openach/protected/runtime/db && chown -R www-data:www-data /home/www/openach/protected/runtime /home/www/openach/protected/config'

echo "==> Post-install (migrate, theme, user)"
bash deploy/openach-post-install.sh
sleep 2


echo "==> Nginx (full site config)"
if [ -f /tmp/aminaspeace-nginx.conf ]; then
  sudo cp /tmp/aminaspeace-nginx.conf /etc/nginx/sites-available/aminaspeace.com
  sudo nginx -t && sudo systemctl reload nginx
fi

echo "==> Health"
curl -s -o /dev/null -w "openach_8082:%{http_code}\n" http://127.0.0.1:8082/ || true
docker compose exec -T api python -c "
import asyncio, httpx, re, os
from app.core.config import settings
async def t():
    b=settings.openach_internal_url.rstrip('/')
    async with httpx.AsyncClient(timeout=20, follow_redirects=False) as c:
        r=await c.get(f'{b}/index.php?r=site/login', headers={'Host':'aminaspeace.com'})
        csrf=re.search(r'name=\"YII_CSRF_TOKEN\"\s+value=\"([^\"]+)\"', r.text)
        d={'LoginForm[username]':settings.openach_admin_login,'LoginForm[password]':settings.openach_admin_password,'yt0':'Login'}
        if csrf: d['YII_CSRF_TOKEN']=csrf.group(1)
        r2=await c.post(f'{b}/index.php?r=site/login', headers={'Host':'aminaspeace.com'}, data=d)
        print('bootstrap', r2.status_code, 'sess', bool(c.cookies.get('PHPSESSID')))
asyncio.run(t())
"
REMOTE
)

printf '%s\n' "$REMOTE_SCRIPT" | deploy_ssh "$REMOTE" bash -s

"$ROOT/deploy/provision-openach-user.sh"

echo "==> Frontend (if dist exists)"
if [ -d "$ROOT/dist" ]; then
  deploy_rsync -avz --delete "$ROOT/dist/" "$REMOTE:/tmp/aminaspeace-dist/" 2>/dev/null || true
  deploy_ssh "$REMOTE" 'rsync -a --delete /tmp/aminaspeace-dist/ /var/www/aminaspeace.com/ 2>/dev/null || true'
fi
echo "Done. CRM → Admin → OpenACH → Launch OpenACH workspace."
