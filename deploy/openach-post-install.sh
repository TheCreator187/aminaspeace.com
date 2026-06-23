#!/usr/bin/env bash
# Run ON THE SERVER inside ~/apps/aminaspeace after OpenACH container is up.
set -euo pipefail
cd ~/apps/aminaspeace

docker compose exec -T openach bash -c '
  set -euo pipefail
  mkdir -p /home/www/openach/protected/runtime/db
  chown -R www-data:www-data /home/www/openach/protected/runtime /home/www/openach/protected/config
  DB=/home/www/openach/protected/runtime/db/openach.db
  INIT=/home/www/openach/protected/data/openach.db.init_save
  if [ ! -s "$DB" ] && [ -f "$INIT" ]; then
    rm -f "$DB"
    cp "$INIT" "$DB"
    chown www-data:www-data "$DB"
    php -f /openach-init.php 2>/dev/null || true
  fi
'

# Yii /openach URL prefix (fixes 405 POST to site root and broken asset paths)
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
docker compose exec -T openach grep -q "protected/config/local.php" /home/www/openach/index.php 2>/dev/null || docker compose exec -T openach sed -i \
  "/vendor\/autoload.php/a require_once(dirname(__FILE__).'\/vendor\/yiisoft\/yii\/framework\/yii.php');" \
  /home/www/openach/index.php
docker compose exec -T openach grep -q "CMap::mergeArray" /home/www/openach/index.php 2>/dev/null || docker compose exec -T openach sed -i \
  "s|Yii::createWebApplication(\$config)->run();|\$__cfg=require(\$config);\n\$__local=dirname(__FILE__).'/protected/config/local.php';\nif (is_file(\$__local)) {\n\t\$__cfg=CMap::mergeArray(\$__cfg, require(\$__local));\n}\nYii::createWebApplication(\$__cfg)->run();|" \
  /home/www/openach/index.php
docker compose exec -T openach grep -q "yii/framework/yii.php" /home/www/openach/index.php 2>/dev/null || docker compose exec -T openach sed -i \
  "/vendor\/autoload.php/a require_once(dirname(__FILE__).'\/vendor\/yiisoft\/yii\/framework\/yii.php');" \
  /home/www/openach/index.php

LAYOUT=/home/www/openach/themes/mobile/views/layouts/main.php

# jQuery UI: use Yii core bundle (matches auto-loaded jquery.min.js)
docker compose exec -T openach sed -i \
  "s|registerCssFile( Yii::app()->request->baseUrl . \x27/assets/.*/jui/css/base/jquery-ui.css\x27 );|registerCoreScript(\x27jquery.ui\x27);|" \
  "$LAYOUT"
docker compose exec -T openach sed -i \
  "s|registerCssFile( \x27https://code.jquery.com/ui/\x27 . \$jquiVersion . \x27/themes/base/jquery-ui.css\x27 );|registerCoreScript(\x27jquery.ui\x27);|" \
  "$LAYOUT"
docker compose exec -T openach sed -i /jui\/js\/jquery-ui.min.js/d "$LAYOUT"
docker compose exec -T openach sed -i \
  "s|registerCssFile( \x27https://code.jquery.com/mobile/\x27 . \$jqmVersion . \x27/jquery.mobile-\x27 . \$jqmVersion . \x27.min.css\x27 );|registerCssFile( Yii::app()->request->baseUrl . \x27/js/vendor/jquery-mobile-1.4.3/jquery.mobile-1.4.3.min.css\x27 );|" \
  "$LAYOUT"
docker compose exec -T openach sed -i \
  "s|registerScriptFile(\x27https://code.jquery.com/mobile/\x27 . \$jqmVersion . \x27/jquery.mobile-\x27 . \$jqmVersion . \x27.min.js\x27, CClientScript::POS_HEAD);|registerScriptFile(Yii::app()->request->baseUrl . \x27/js/vendor/jquery-mobile-1.4.3/jquery.mobile-1.4.3.min.js\x27, CClientScript::POS_HEAD);|" \
  "$LAYOUT"

bash deploy/recover-openach-layout.sh
