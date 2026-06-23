#!/usr/bin/env bash
# Temporarily show maintenance pages for Pure Capital + Queen Advance CRMs.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REMOTE="${DEPLOY_REMOTE:-btech-server@137.184.138.192}"

echo "==> Upload maintenance pages"
ssh "$REMOTE" "mkdir -p /tmp/crm-maintenance"
rsync -avz "$ROOT/deploy/maintenance/" "$REMOTE:/tmp/crm-maintenance/"

echo "==> Enable maintenance on server"
ssh "$REMOTE" "bash -s" <<'REMOTE'
set -euo pipefail
PURE_WEB="/var/www/aminaspeace.com"
QUEEN_WEB="/var/www/aminaspeace.com/queenadvance"
MAINT="/tmp/crm-maintenance"

enable_site() {
  local web_root="$1"
  local page="$2"
  local label="$3"

  mkdir -p "$web_root"

  if [[ -f "$web_root/.maintenance" ]]; then
    echo "  $label: already in maintenance mode"
    return 0
  fi

  if [[ -f "$web_root/index.html" ]]; then
    cp "$web_root/index.html" "$web_root/index.html.live"
  fi

  cp "$MAINT/$page" "$web_root/index.html"
  touch "$web_root/.maintenance"
  echo "  $label: maintenance enabled"
}

enable_site "$PURE_WEB" "pure-capital.html" "Pure Capital"
enable_site "$QUEEN_WEB" "queen-advance.html" "Queen Advance"

if [[ -f "$MAINT/queen-advance-logo.png" ]]; then
  cp "$MAINT/queen-advance-logo.png" "$QUEEN_WEB/queen-advance-logo.png"
fi
REMOTE

echo ""
echo "Maintenance mode ON:"
echo "  https://aminaspeace.com/"
echo "  https://aminaspeace.com/queenadvance/"
echo ""
echo "Restore with: ./deploy/disable-crm-maintenance.sh"
