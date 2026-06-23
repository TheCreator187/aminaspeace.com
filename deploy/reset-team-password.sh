#!/usr/bin/env bash
# Regenerate bcrypt hash in .env and restart API (run on NYC-Lab in ~/apps/aminaspeace).
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -z "${AMINA_AUTH_PASSWORD:-}" ]]; then
  echo "Usage: export AMINA_AUTH_PASSWORD='your-new-password'" >&2
  echo "       ./deploy/reset-team-password.sh" >&2
  exit 1
fi
./deploy/setup-team-auth.sh
docker compose up -d --build api
echo "Password updated for user: ${AMINA_AUTH_USER:-admin55826}"
echo "Sign in at https://aminaspeace.com/login"
