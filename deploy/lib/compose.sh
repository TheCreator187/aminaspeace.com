# shellcheck shell=bash
# Resolve docker compose (plugin or standalone binary).

compose_available() {
  docker compose version >/dev/null 2>&1 || command -v docker-compose >/dev/null 2>&1
}

compose() {
  if docker compose version >/dev/null 2>&1; then
    docker compose "$@"
  elif command -v docker-compose >/dev/null 2>&1; then
    docker-compose "$@"
  else
    echo "ERROR: Docker Compose not installed." >&2
    echo "  Arch: sudo pacman -S docker-compose" >&2
    echo "  Or run deploy from the server / use deploy/full-deploy.sh" >&2
    return 127
  fi
}
