#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/backend"
if [[ ! -d .venv ]]; then python3 -m venv .venv && .venv/bin/pip install -q -r requirements.txt; fi
source .venv/bin/activate
export DATABASE_URL="${DATABASE_URL:-postgresql+asyncpg://leads:leads@127.0.0.1:5433/leads_crm}"
export CORS_ORIGINS="http://localhost:5173,http://127.0.0.1:5173"
echo "API http://127.0.0.1:8000 | DB $DATABASE_URL"
echo "Other terminal: cd $ROOT && npm run dev"
echo "DB tunnel: ./scripts/db-tunnel.sh (after server stack is up)"
exec uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
