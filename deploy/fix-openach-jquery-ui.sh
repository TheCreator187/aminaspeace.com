#!/usr/bin/env bash
# Fix jQuery UI / jQuery version mismatch (curCSS errors) on OpenACH layout.
set -euo pipefail
cd ~/apps/aminaspeace
LAYOUT=/home/www/openach/themes/mobile/views/layouts/main.php
docker compose exec -T openach sed -i \
  "s|registerCssFile( Yii::app()->request->baseUrl . '/assets/.*/jui/css/base/jquery-ui.css' );|registerCoreScript('jquery.ui');|" \
  "$LAYOUT" 2>/dev/null || true
docker compose exec -T openach sed -i \
  "s|registerCssFile( Yii::app()->request->baseUrl . '/assets/16ea364f/jui/css/base/jquery-ui.css' );|registerCoreScript('jquery.ui');|" \
  "$LAYOUT"
docker compose exec -T openach sed -i '/jui\/js\/jquery-ui.min.js/d' "$LAYOUT"
echo "Layout jQuery UI lines:"
docker compose exec -T openach grep -n "jquery.ui\|jquery-ui\|registerCoreScript" "$LAYOUT" | head -8
