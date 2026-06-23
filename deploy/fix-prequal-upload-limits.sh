#!/usr/bin/env bash
# Fix HTTP 413 on purecapital.us prequalify form (nginx + PHP upload limits)
set -euo pipefail

WEB="/var/www/Pure-Finance"
NGINX_SITE="/etc/nginx/sites-available/pure-capital"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

if [[ "$(id -u)" -ne 0 ]]; then
  echo "Run with sudo: sudo bash $0"
  exit 1
fi

echo "==> PHP .user.ini in web root"
cat > "$WEB/.user.ini" << 'INI'
upload_max_filesize = 12M
post_max_size = 128M
max_file_uploads = 20
max_execution_time = 300
memory_limit = 256M
INI
chown root:root "$WEB/.user.ini"
chmod 644 "$WEB/.user.ini"

echo "==> Nginx pure-capital vhost (client_max_body_size 128m)"
if [[ -f "$SCRIPT_DIR/nginx-purecapital.conf" ]]; then
  cp "$SCRIPT_DIR/nginx-purecapital.conf" "$NGINX_SITE"
else
  # Patch existing vhost in place
  if ! grep -q 'client_max_body_size' "$NGINX_SITE"; then
    sed -i '/server_name purecapital.us/a\    client_max_body_size 128m;' "$NGINX_SITE"
  fi
  if ! grep -q 'fastcgi_read_timeout' "$NGINX_SITE"; then
    sed -i '/fastcgi_pass/a\        fastcgi_read_timeout 300s;\n        client_max_body_size 128m;' "$NGINX_SITE"
  fi
fi

ln -sf "$NGINX_SITE" /etc/nginx/sites-enabled/pure-capital

echo "==> Reload services"
nginx -t
systemctl reload nginx
systemctl reload php8.3-fpm 2>/dev/null || systemctl reload php-fpm 2>/dev/null || true

echo "Done. Nginx allows 128 MB uploads; PHP allows 12 MB per file, 128 MB total POST."
echo "Test: submit prequalify form with bank statement PDFs under 10 MB each."
