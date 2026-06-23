#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REMOTE="btech-server@137.184.138.192"
REMOTE_DIR="/home/btech-server/apps/aminaspeace"

cd "$ROOT"
echo "==> Build frontend"
npm run build

echo "==> Sync app to server (exclude node_modules, venv, dist)"
ssh "$REMOTE" "mkdir -p $REMOTE_DIR"
rsync -avz --delete \
  --exclude node_modules --exclude backend/.venv --exclude dist --exclude .git \
  --exclude "__pycache__" --exclude "*.pyc" --exclude .env \
  "$ROOT/" "$REMOTE:$REMOTE_DIR/"

echo "==> Sync static build"
rsync -avz --delete "$ROOT/dist/" "$REMOTE:/tmp/aminaspeace-dist/"

echo "==> Remote: Docker + publish static + nginx (single SSH)"
remote_ok=0
for attempt in 1 2 3; do
  if ssh -o ConnectTimeout=15 "$REMOTE" bash -s <<'REMOTE_SCRIPT'
set -euo pipefail
test -f ~/apps/aminaspeace/.env || echo "WARN: .env missing — run deploy/setup-team-auth.sh"
cd ~/apps/aminaspeace
docker compose up -d --build
docker compose ps
WEB=/var/www/aminaspeace.com
if rsync -a --delete /tmp/aminaspeace-dist/ "$WEB/" 2>/dev/null; then
  echo "Static published → $WEB"
elif sudo -n rsync -a --delete /tmp/aminaspeace-dist/ "$WEB/"; then
  sudo -n chown -R btech-server:btech-server "$WEB"
  echo "Static published (sudo) → $WEB"
else
  echo "ERROR: publish failed — run: rsync -a --delete /tmp/aminaspeace-dist/ $WEB/"
  exit 1
fi
if sudo -n true 2>/dev/null; then
  sudo cp ~/apps/aminaspeace/deploy/nginx-rate-limit.conf /etc/nginx/conf.d/aminaspeace-rate-limit.conf 2>/dev/null || true
  sudo cp ~/apps/aminaspeace/deploy/nginx-aminaspeace.conf /etc/nginx/sites-available/aminaspeace.com 2>/dev/null || true
  sudo nginx -t && sudo systemctl reload nginx && echo "Nginx reloaded"
fi
grep -qE "Pure Capital CRM|/assets/index-" "$WEB/index.html" || { echo "ERROR: stale index.html"; exit 1; }
echo "Verified: static bundle live"
curl -sf http://127.0.0.1:8001/health && echo " — API healthy"
REMOTE_SCRIPT
  then
    remote_ok=1
    break
  else
    echo "WARN: SSH attempt $attempt failed, retrying in 3s…"
    sleep 3
  fi
done
if [[ "$remote_ok" != "1" ]]; then
  echo "WARN: Remote step failed. On NYC-Lab run:"
  echo "  cd ~/apps/aminaspeace && ./deploy/finish-on-server.sh"
  echo "  rsync -a --delete /tmp/aminaspeace-dist/ /var/www/aminaspeace.com/"
fi

echo "==> Health check"
curl -sf "https://aminaspeace.com/health" 2>/dev/null || ssh "$REMOTE" 'curl -sf http://127.0.0.1:8001/health' 2>/dev/null || true

echo "Done. Site: https://aminaspeace.com  API: https://aminaspeace.com/api/v1/"
