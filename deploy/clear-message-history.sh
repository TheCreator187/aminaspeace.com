#!/usr/bin/env bash
# Remove team messages (and optionally all conversations) from the server.
# Run on NYC-Lab: cd ~/apps/aminaspeace && bash deploy/clear-message-history.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REMOTE="${DEPLOY_REMOTE:-btech-server@137.184.138.192}"
REMOTE_DIR="${DEPLOY_REMOTE_DIR:-/home/btech-server/apps/aminaspeace}"
WIPE_CONVERSATIONS=0

usage() {
  echo "Usage: bash deploy/clear-message-history.sh [--conversations]"
  echo "  --conversations  Also delete all chats (direct + group conversations)"
  exit 1
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --conversations) WIPE_CONVERSATIONS=1; shift ;;
    -h|--help) usage ;;
    *) echo "Unknown option: $1"; usage ;;
  esac
done

run_clear() {
  local dir="$1"
  cd "$dir"

  echo "==> Current counts"
  docker compose exec -T db psql -U leads -d leads_crm -c \
    "SELECT (SELECT COUNT(*) FROM team_messages) AS messages, \
            (SELECT COUNT(*) FROM team_message_attachments) AS attachments, \
            (SELECT COUNT(*) FROM message_conversations) AS conversations;"

  echo
  echo "==> Clear all team message history in ${dir}"
  if [[ "$WIPE_CONVERSATIONS" -eq 1 ]]; then
    echo "    (will also remove ALL conversations)"
  fi
  read -r -p "Type CLEAR to confirm: " confirm
  if [[ "$confirm" != "CLEAR" ]]; then
    echo "Aborted."
    exit 1
  fi

  if [[ "$WIPE_CONVERSATIONS" -eq 1 ]]; then
    docker compose exec -T db psql -U leads -d leads_crm -c \
      "TRUNCATE team_message_attachments, team_messages, message_conversation_members, message_conversations RESTART IDENTITY CASCADE;"
  else
    docker compose exec -T db psql -U leads -d leads_crm -c \
      "DELETE FROM team_message_attachments; DELETE FROM team_messages; UPDATE message_conversation_members SET last_read_message_id = NULL;"
  fi

  docker compose exec -T api sh -c \
    'find /app/data/messages -mindepth 1 ! -name .gitkeep -exec rm -rf {} + 2>/dev/null || true'

  echo
  echo "==> After clear"
  docker compose exec -T db psql -U leads -d leads_crm -c \
    "SELECT (SELECT COUNT(*) FROM team_messages) AS messages, \
            (SELECT COUNT(*) FROM team_message_attachments) AS attachments, \
            (SELECT COUNT(*) FROM message_conversations) AS conversations;"

  echo
  echo "Done. Hard-refresh Messages in the browser (Ctrl+Shift+R)."
}

if docker compose version >/dev/null 2>&1 && [[ -f "$ROOT/docker-compose.yml" ]]; then
  run_clear "$ROOT"
else
  # shellcheck source=lib/remote.sh
  source "$ROOT/deploy/lib/remote.sh"
  deploy_ssh "$REMOTE" "WIPE_CONVERSATIONS=$WIPE_CONVERSATIONS bash -s" <<'REMOTE'
set -euo pipefail
cd '/home/btech-server/apps/aminaspeace'
exec bash deploy/clear-message-history.sh ${WIPE_CONVERSATIONS:+--conversations}
REMOTE
fi
