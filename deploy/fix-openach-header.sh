#!/usr/bin/env bash
set -euo pipefail
cd ~/apps/aminaspeace
LAYOUT=/home/www/openach/themes/mobile/views/layouts/main.php
docker compose exec -T openach sed -i \
  -e 's|href="/" alt="Home"|href="/openach/" alt="Home"|' \
  -e 's|src="/images/icons/large/home.png"|src="/openach/images/icons/large/home.png"|' \
  -e 's|href="/search/" alt="Administration"|href="/openach/search/" alt="Administration"|' \
  -e 's|src="/images/icons/large/search.png"|src="/openach/images/icons/large/search.png"|' \
  -e 's|class="header-image back-button" href="#"|class="header-image back-button" href="javascript:void(0)" data-rel="back"|' \
  -e 's|src="/images/icons/back.png"|src="/openach/images/icons/back.png"|' \
  -e 's|href="/favicon.png"|href="/openach/favicon.png"|' \
  -e 's|href='\''/favicon.png'\''|href='\''/openach/favicon.png'\''|' \
  "$LAYOUT"
docker compose exec -T openach sed -n '120,135p' "$LAYOUT"

# Extra layout CSS for footer navbar
LAYOUT=/home/www/openach/themes/mobile/views/layouts/main.php
docker compose exec -T openach grep -q openach-proxy-fixes.css "$LAYOUT" 2>/dev/null || \
  docker compose exec -T openach sed -i "/main-mobile.css/a\\
	\$clientScript->registerCssFile( Yii::app()->request->baseUrl . '/css/openach-proxy-fixes.css' );" "$LAYOUT"
docker compose exec -T openach sed -i '/sourceMappingURL/d' /home/www/openach/js/vendor/jquery-mobile-1.4.3/jquery.mobile-1.4.3.min.js 2>/dev/null || true
docker compose restart openach
