#!/usr/bin/env bash
# Restore live CRM frontends after maintenance.
set -euo pipefail

REMOTE="${DEPLOY_REMOTE:-btech-server@137.184.138.192}"

echo "==> Disable maintenance on server"
ssh "$REMOTE" "bash -s" <<'REMOTE'
set -euo pipefail

disable_site() {
  local web_root="$1"
  local label="$2"

  if [[ ! -f "$web_root/.maintenance" ]]; then
    echo "  $label: not in maintenance mode"
    return 0
  fi

  if [[ -f "$web_root/index.html.live" ]]; then
    mv "$web_root/index.html.live" "$web_root/index.html"
    rm -f "$web_root/.maintenance"
    echo "  $label: restored"
    return 0
  fi

  rm -f "$web_root/.maintenance"
  echo "  $label: maintenance flag cleared (no backup — redeploy the app to restore the live UI)"
}

disable_site "/var/www/aminaspeace.com" "Pure Capital"
disable_site "/var/www/aminaspeace.com/queenadvance" "Queen Advance"
REMOTE

echo ""
echo "Maintenance mode OFF."
echo "If Queen Advance still shows the maintenance page, run:"
echo "  field-crm/deploy/publish-queenadvance.sh"
