#!/usr/bin/env bash
# Create the first OpenACH web login (separate from CRM). Run once on the server.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REMOTE="${DEPLOY_REMOTE:-btech-server@137.184.138.192}"
LOGIN="${OPENACH_USER_LOGIN:-admin55826}"
EMAIL="${OPENACH_USER_EMAIL:-admin55826@aminaspeace.local}"

source "$ROOT/deploy/lib/remote.sh"
trap 'deploy_ssh_close "$REMOTE"' EXIT

# Pipe script explicitly: heredoc on `deploy_ssh` can leave remote bash -s with empty stdin.
REMOTE_SCRIPT=$(cat <<REMOTE
set -euo pipefail
cd ~/apps/aminaspeace
if ! grep -q '^OPENACH_ADMIN_PASSWORD=' .env 2>/dev/null; then
  PASS=\$(openssl rand -base64 18 | tr -d '/+=' | head -c 18)
  echo "OPENACH_ADMIN_PASSWORD=\$PASS" >> .env
  echo "OPENACH_ADMIN_LOGIN=$LOGIN" >> .env
else
  PASS=\$(grep '^OPENACH_ADMIN_PASSWORD=' .env | cut -d= -f2-)
fi
grep -q '^OPENACH_ADMIN_LOGIN=' .env 2>/dev/null || echo "OPENACH_ADMIN_LOGIN=$LOGIN" >> .env
grep -q '^OPENACH_ENABLED=true' .env || echo 'OPENACH_ENABLED=true' >> .env

EXISTS=\$(docker compose exec -T openach sqlite3 /home/www/openach/protected/runtime/db/openach.db \
  "SELECT COUNT(*) FROM user WHERE user_login='$LOGIN';" 2>/dev/null | tr -d '[:space:]' || echo 0)

if [ "\$EXISTS" = "0" ]; then
  echo "==> Creating OpenACH user $LOGIN"
  docker compose exec -T openach /home/www/openach/protected/openach user create \
    --user_login="$LOGIN" \
    --user_password="\$PASS" \
    --user_email_address="$EMAIL" \
    --user_first_name=Pure \
    --user_last_name=Capital
else
  echo "==> User $LOGIN already exists — resetting password to .env value"
  docker compose exec -T openach /home/www/openach/protected/openach user changePassword \
    --user_login="$LOGIN" \
    --user_password="\$PASS"
fi

docker compose up -d --build api
echo ""
echo "OpenACH login (separate from CRM):"
echo "  Username: $LOGIN"
echo "  Password: (in .env as OPENACH_ADMIN_PASSWORD)"
echo "View in CRM: Admin → OpenACH → Show password"
REMOTE
)

printf '%s\n' "$REMOTE_SCRIPT" | deploy_ssh "$REMOTE" bash -s
