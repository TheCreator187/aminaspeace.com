#!/usr/bin/env bash
# Patch OpenACH mobile theme to use bundled assets (no dead code.jquery.com CDNs).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REMOTE="${DEPLOY_REMOTE:-btech-server@137.184.138.192}"
REMOTE_DIR="${DEPLOY_REMOTE_DIR:-/home/btech-server/apps/aminaspeace}"

source "$ROOT/deploy/lib/remote.sh"
trap 'deploy_ssh_close "$REMOTE"' EXIT

REMOTE_SCRIPT=$(cat <<'REMOTE'
set -euo pipefail
cd ~/apps/aminaspeace
LAYOUT=/home/www/openach/themes/mobile/views/layouts/main.php
if [ ! -f "$LAYOUT" ]; then
  echo "missing $LAYOUT" >&2
  exit 1
fi
docker compose exec -T openach bash -s <<'INNER'
set -euo pipefail
LAYOUT=/home/www/openach/themes/mobile/views/layouts/main.php
ASSET_HASH=$(ls -1 /home/www/openach/assets 2>/dev/null | head -1 || true)
if [ -z "$ASSET_HASH" ]; then
  ASSET_HASH=967da8ca
fi
sed -i \
  -e "s|https://code.jquery.com/ui/[^']*/themes/base/jquery-ui.css|/assets/${ASSET_HASH}/jui/css/base/jquery-ui.css|g" \
  -e "s|https://code.jquery.com/ui/[^']*/jquery-ui.min.js|/assets/${ASSET_HASH}/jui/js/jquery-ui.min.js|g" \
  -e "s|https://code.jquery.com/mobile/[^']*/jquery.mobile-[^']*\\.min.css|/js/vendor/jquery-mobile-1.4.3/jquery.mobile-1.4.3.min.css|g" \
  -e "s|https://code.jquery.com/mobile/[^']*/jquery.mobile-[^']*\\.min.js|/js/vendor/jquery-mobile-1.4.3/jquery.mobile-1.4.3.min.js|g" \
  "$LAYOUT"
grep -E "registerCssFile|registerScriptFile" "$LAYOUT" | head -6
INNER
REMOTE
)

printf '%s\n' "$REMOTE_SCRIPT" | deploy_ssh "$REMOTE" bash -s
