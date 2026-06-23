#!/usr/bin/env bash
# Write AMINA_TEAM_USERS_JSON into .env (run from repo root on server).
# Usage: bash deploy/setup-team-users.sh
#    or: bash deploy/setup-team-users.sh myuser 'MyP@ss' other 'OtherP@ss'
set -euo pipefail
cd "$(dirname "$0")/.."

hash_one() {
  local pass="$1"
  if python3 -c "import bcrypt" 2>/dev/null; then
    PASS="$pass" python3 -c 'import bcrypt, os; print(bcrypt.hashpw(os.environ["PASS"].encode(), bcrypt.gensalt()).decode())'
  else
    docker run --rm -e PASS="$pass" python:3.12-slim-bookworm bash -c \
      'pip install -q bcrypt && python -c "import bcrypt, os; print(bcrypt.hashpw(os.environ[\"PASS\"].encode(), bcrypt.gensalt()).decode())"'
  fi
}

ARGS=("$@")
if [[ ${#ARGS[@]} -eq 0 ]]; then
  ARGS=(danield2856 'eha56D1#' Edward1315 'Tb18$15' Gary2914 'sH8TB1n' Ally9911 '4h2$52T')
fi

if (( ${#ARGS[@]} % 2 != 0 )); then
  echo "Usage: $0 [username password ...]" >&2
  exit 1
fi

JSON="{"
first=1
for (( i=0; i<${#ARGS[@]}; i+=2 )); do
  user="${ARGS[i]}"
  pass="${ARGS[i+1]}"
  h=$(hash_one "$pass")
  if [[ $first -eq 1 ]]; then first=0; else JSON+=","; fi
  JSON+="\"${user}\":\"${h}\""
done
JSON+="}"

SECRET=$(grep -E '^AMINA_SESSION_SECRET=' .env 2>/dev/null | cut -d= -f2- || true)
[[ -z "$SECRET" ]] && SECRET=$(openssl rand -hex 32)

cat > .env << ENVEOF
AMINA_TEAM_USERS_JSON='${JSON}'
AMINA_SESSION_SECRET=${SECRET}
DATABASE_URL=postgresql+asyncpg://leads:leads@db:5432/leads_crm
CORS_ORIGINS=https://aminaspeace.com,https://www.aminaspeace.com
PURE_FINANCE_SUBMISSIONS_DIR=/data/pure-finance-submissions
ENVEOF
chmod 600 .env
echo "Created .env with $(( ${#ARGS[@]} / 2 )) team user(s)"
echo "Next: docker compose up -d --build"
