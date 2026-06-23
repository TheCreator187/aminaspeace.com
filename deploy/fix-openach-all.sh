#!/usr/bin/env bash
set -euo pipefail
cd ~/apps/aminaspeace
LAYOUT=/home/www/openach/themes/mobile/views/layouts/main.php

docker compose exec -T openach tee /home/www/openach/protected/config/local.php >/dev/null <<'PHP'
<?php
return array(
	'components' => array(
		'request' => array(
			'baseUrl' => '/openach',
		),
	),
);
PHP
docker compose exec -T openach chown www-data:www-data /home/www/openach/protected/config/local.php

# index.php + local.php are bind-mounted from deploy/openach/ when docker-compose is updated
docker compose exec -T openach sed -i \
  -e "s|registerCssFile( 'https://code.jquery.com/ui/' . \$jquiVersion . '/themes/base/jquery-ui.css' );|registerCoreScript('jquery.ui');|" \
  -e "s|registerCssFile( 'https://code.jquery.com/mobile/' . \$jqmVersion . '/jquery.mobile-' . \$jqmVersion . '.min.css' );|registerCssFile( Yii::app()->request->baseUrl . '/js/vendor/jquery-mobile-1.4.3/jquery.mobile-1.4.3.min.css' );|" \
  -e "s|registerScriptFile('https://code.jquery.com/ui/' . \$jquiVersion . '/jquery-ui.min.js', CClientScript::POS_HEAD);||" \
  -e "s|registerScriptFile('https://code.jquery.com/mobile/' . \$jqmVersion . '/jquery.mobile-' . \$jqmVersion . '.min.js', CClientScript::POS_HEAD);|registerScriptFile(Yii::app()->request->baseUrl . '/js/vendor/jquery-mobile-1.4.3/jquery.mobile-1.4.3.min.js', CClientScript::POS_HEAD);|" \
  -e '/jui\/js\/jquery-ui.min.js/d' \
  -e '/code\.jquery\.com/d' \
  "$LAYOUT" 2>/dev/null || true

docker compose exec -T openach sed -i '/^\s*\$clientScript->\s*$/d' "$LAYOUT" 2>/dev/null || true

bash deploy/recover-openach-layout.sh

docker compose exec -T openach sed -i "s|url('/images/|url('/openach/images/|g" /home/www/openach/css/main-mobile.css 2>/dev/null || true
docker compose exec -T openach sed -i '/sourceMappingURL/d' /home/www/openach/js/vendor/jquery-mobile-1.4.3/jquery.mobile-1.4.3.min.js 2>/dev/null || true

echo DONE
