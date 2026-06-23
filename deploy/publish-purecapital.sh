#!/usr/bin/env bash
# Publish prequalify form + PHP handler to purecapital.us web root
#
# One rsync + one ssh (one password if you use password auth).
# Optional: PURECAPITAL_SKIP_NGINX=1 to skip nginx/php reload.
# Tip: ssh-copy-id btech-server@137.184.138.192  → no password prompts
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REMOTE="${PURECAPITAL_REMOTE:-btech-server@137.184.138.192}"
WEB="${PURECAPITAL_WEB:-/var/www/Pure-Finance}"
STAGE="$(mktemp -d)"
REMOTE_STAGE="/tmp/pc-publish-$$"
SKIP_NGINX="${PURECAPITAL_SKIP_NGINX:-0}"

cleanup() { rm -rf "$STAGE"; }
trap cleanup EXIT

cd "$ROOT"
for f in prequalify.html prequalify.js process_prequalify.php; do
  test -f "$ROOT/$f" || { echo "Missing $f"; exit 1; }
done

cp "$ROOT/prequalify.html" "$ROOT/prequalify.js" "$ROOT/process_prequalify.php" "$STAGE/"
cp "$ROOT/deploy/php-prequalify.user.ini" "$STAGE/user.ini"
if [[ "$SKIP_NGINX" != "1" ]]; then
  cp "$ROOT/deploy/nginx-purecapital.conf" "$STAGE/nginx-purecapital.conf"
fi

echo "==> Upload bundle → $REMOTE:$REMOTE_STAGE (single rsync)"
rsync -avz --delete "$STAGE/" "$REMOTE:$REMOTE_STAGE/"

echo "==> Install on server (single ssh)"
ssh "$REMOTE" bash -s <<REMOTE
set -euo pipefail
WEB="$WEB"
STAGE="$REMOTE_STAGE"
SKIP_NGINX="$SKIP_NGINX"

sudo mkdir -p "\$WEB/submissions/uploads"
sudo cp "\$STAGE/prequalify.html" "\$STAGE/prequalify.js" "\$STAGE/process_prequalify.php" "\$WEB/"
sudo cp "\$STAGE/user.ini" "\$WEB/.user.ini"
sudo chown -R www-data:www-data "\$WEB/submissions" 2>/dev/null || sudo chown -R nginx:nginx "\$WEB/submissions" 2>/dev/null || true
sudo chmod 750 "\$WEB/submissions" "\$WEB/submissions/uploads"

if [[ "\$SKIP_NGINX" != "1" && -f "\$STAGE/nginx-purecapital.conf" ]]; then
  sudo cp "\$STAGE/nginx-purecapital.conf" /etc/nginx/sites-available/pure-capital
  sudo ln -sf /etc/nginx/sites-available/pure-capital /etc/nginx/sites-enabled/pure-capital
  sudo nginx -t
  sudo systemctl reload nginx
  echo "Nginx reloaded (client_max_body_size 128m)"
  sudo systemctl reload php8.3-fpm 2>/dev/null || sudo systemctl reload php-fpm 2>/dev/null || true
fi

rm -rf "\$STAGE"
echo "Published prequalify → \$WEB"
REMOTE

echo "Done."
