# shellcheck shell=bash
# Shared SSH/rsync options for remote deploy (retries + connection reuse).

: "${DEPLOY_SSH_RETRIES:=6}"
: "${DEPLOY_SSH_RETRY_DELAY:=3}"

DEPLOY_SSH_CONTROL_PATH="${DEPLOY_SSH_CONTROL_PATH:-/tmp/aminaspeace-ssh-%r@%h:%p}"

deploy_ssh_opts() {
  printf '%s\n' \
    -o ConnectTimeout=15 \
    -o ServerAliveInterval=15 \
    -o ServerAliveCountMax=3 \
    -o ControlMaster=auto \
    -o "ControlPath=${DEPLOY_SSH_CONTROL_PATH}" \
    -o ControlPersist=120
}

deploy_ssh() {
  local -a opts
  mapfile -t opts < <(deploy_ssh_opts)
  local attempt=1 delay="$DEPLOY_SSH_RETRY_DELAY"
  while (( attempt <= DEPLOY_SSH_RETRIES )); do
    if ssh "${opts[@]}" "$@" 0<&0; then
      return 0
    fi
    if (( attempt == DEPLOY_SSH_RETRIES )); then
      break
    fi
    echo "SSH failed (attempt ${attempt}/${DEPLOY_SSH_RETRIES}), retrying in ${delay}s..." >&2
    sleep "$delay"
    delay=$((delay * 2))
    if (( delay > 30 )); then
      delay=30
    fi
    attempt=$((attempt + 1))
  done
  echo "ERROR: SSH to remote host failed after ${DEPLOY_SSH_RETRIES} attempts." >&2
  echo "  Server may have sshd down or your IP blocked (fail2ban)." >&2
  echo "  Check: DigitalOcean console -> sudo systemctl restart ssh" >&2
  return 255
}

deploy_rsync() {
  local -a opts ssh_cmd
  mapfile -t opts < <(deploy_ssh_opts)
  ssh_cmd=(ssh "${opts[@]}")
  local attempt=1 delay="$DEPLOY_SSH_RETRY_DELAY"
  while (( attempt <= DEPLOY_SSH_RETRIES )); do
    if rsync -e "$(printf '%q ' "${ssh_cmd[@]}")" "$@"; then
      return 0
    fi
    if (( attempt == DEPLOY_SSH_RETRIES )); then
      break
    fi
    echo "rsync failed (attempt ${attempt}/${DEPLOY_SSH_RETRIES}), retrying in ${delay}s..." >&2
    sleep "$delay"
    delay=$((delay * 2))
    if (( delay > 30 )); then
      delay=30
    fi
    attempt=$((attempt + 1))
  done
  echo "ERROR: rsync to remote host failed after ${DEPLOY_SSH_RETRIES} attempts." >&2
  return 255
}

deploy_ssh_close() {
  local remote="${1:-}"
  if [[ -z "$remote" ]]; then
    return 0
  fi
  local -a opts
  mapfile -t opts < <(deploy_ssh_opts)
  ssh "${opts[@]}" -O exit "$remote" >/dev/null 2>&1 || true
}
