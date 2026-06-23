#!/usr/bin/env bash
# Create ~/apps/aminaspeace/.env for Docker (run from repo root on NYC-Lab).
set -euo pipefail
cd "$(dirname "$0")/.."
USER="${AMINA_AUTH_USER:-admin55826}"
PASS="${AMINA_AUTH_PASSWORD:?Set your team password first: export AMINA_AUTH_PASSWORD='your-password'}"

hash_password() {
  if python3 -c "import bcrypt" 2>/dev/null; then
    PASS="$PASS" python3 -c 'import bcrypt, os; print(bcrypt.hashpw(os.environ["PASS"].encode(), bcrypt.gensalt()).decode())'
    return
  fi
  echo "Installing bcrypt via Docker (one-time)…" >&2
  docker run --rm -e PASS="$PASS" python:3.12-slim-bookworm bash -c \
    'pip install -q bcrypt && python -c "import bcrypt, os; print(bcrypt.hashpw(os.environ[\"PASS\"].encode(), bcrypt.gensalt()).decode())"'
}

HASH=$(hash_password)
SECRET=$(openssl rand -hex 32)

# Single-quote hash so docker compose does not expand $ in bcrypt strings
cat > .env << ENVEOF
AMINA_AUTH_USER=${USER}
AMINA_AUTH_PASSWORD_HASH='${HASH}'
AMINA_SESSION_SECRET=${SECRET}
DATABASE_URL=postgresql+asyncpg://leads:leads@db:5432/leads_crm
CORS_ORIGINS=https://aminaspeace.com,https://www.aminaspeace.com
ENVEOF
chmod 600 .env
echo "Created .env for user: ${USER}"
echo "Next: docker compose up -d --build"
