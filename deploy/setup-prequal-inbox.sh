#!/bin/bash
# Run on Pure Capital server: sudo bash deploy/setup-prequal-inbox.sh
set -euo pipefail
ROOT="${1:-/var/www/Pure-Finance}"
INBOX="$ROOT/submissions/prequalification"
mkdir -p "$INBOX/leads"
touch "$INBOX/index.jsonl" "$INBOX/_ingest.log"
chown -R www-data:www-data "$ROOT/submissions" 2>/dev/null || chown -R nginx:nginx "$ROOT/submissions" 2>/dev/null || true
chmod -R 750 "$ROOT/submissions"
chmod 640 "$INBOX/index.jsonl" 2>/dev/null || true
echo "CRM inbox ready: $INBOX"
echo "Feed: $INBOX/index.jsonl"
echo "Detail: $INBOX/leads/{submission_id}/crm.json"
