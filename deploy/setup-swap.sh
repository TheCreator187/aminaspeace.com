#!/usr/bin/env bash
# Add a 2 GB swap file (idempotent). Run on the droplet: sudo bash deploy/setup-swap.sh
set -euo pipefail

SWAPFILE="/swapfile"
SIZE="2G"

if swapon --show 2>/dev/null | grep -qF "$SWAPFILE"; then
  echo "Swap already active at $SWAPFILE"
  swapon --show
  free -h
  exit 0
fi

if [[ -f "$SWAPFILE" ]]; then
  echo "==> Swap file exists, formatting if needed and enabling"
  chmod 600 "$SWAPFILE"
  mkswap "$SWAPFILE" >/dev/null 2>&1 || true
else
  echo "==> Creating ${SIZE} swap file at ${SWAPFILE}"
  if fallocate -l "$SIZE" "$SWAPFILE" 2>/dev/null; then
    echo "    (fallocate)"
  else
    echo "    (fallocate unavailable, using dd — may take a minute)"
    dd if=/dev/zero of="$SWAPFILE" bs=1M count=2048 status=none
  fi
  chmod 600 "$SWAPFILE"
  mkswap "$SWAPFILE"
fi

swapon "$SWAPFILE"

if ! grep -qF "$SWAPFILE" /etc/fstab; then
  echo "$SWAPFILE none swap sw 0 0" >> /etc/fstab
  echo "==> Added $SWAPFILE to /etc/fstab"
fi

# Prefer RAM; use swap only under memory pressure
if [[ "$(cat /proc/sys/vm/swappiness 2>/dev/null)" != "10" ]]; then
  sysctl -w vm.swappiness=10 >/dev/null
fi
if [[ -f /etc/sysctl.d/99-swap.conf ]]; then
  grep -q swappiness /etc/sysctl.d/99-swap.conf || echo "vm.swappiness=10" >> /etc/sysctl.d/99-swap.conf
else
  echo "vm.swappiness=10" > /etc/sysctl.d/99-swap.conf
fi

echo ""
echo "==> Swap enabled"
swapon --show
free -h
