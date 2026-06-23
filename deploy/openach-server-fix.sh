#!/usr/bin/env bash
# Run on btech-server when OpenACH assets 404 or container won't start.
set -euo pipefail
cd ~/apps/aminaspeace

# Host path must be a file (rsync mistake can create a directory and break compose).
if [ -d deploy/openach/config/local.php ]; then
  sudo rm -rf deploy/openach/config/local.php
fi

docker compose up -d openach
bash deploy/openach-post-install.sh
bash deploy/recover-openach-layout.sh
curl -sS http://127.0.0.1:8082/openach/ | grep -oE 'src="[^"]+' | head -8
