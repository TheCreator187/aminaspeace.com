#!/usr/bin/env bash
set -euo pipefail
cd ~/apps/aminaspeace
LAYOUT=/home/www/openach/themes/mobile/views/layouts/main.php
PATCH_SRC=deploy/openach/patches/layout-assets.php
PATCH_CONTAINER=/tmp/openach-layout-assets.php

docker compose cp "$PATCH_SRC" "openach:$PATCH_CONTAINER"
docker compose exec -T openach php -r '
$layout = "/home/www/openach/themes/mobile/views/layouts/main.php";
$patch = "/tmp/openach-layout-assets.php";
$f = file_get_contents($layout);
$p = file_get_contents($patch);
$s = strpos($f, "// Use Yii CClientScript to load the CSS files");
$e = strpos($f, "?>\n\t<title>");
if ($s === false || $e === false) {
  fwrite(STDERR, "layout markers missing\n");
  exit(1);
}
file_put_contents($layout, substr($f, 0, $s) . $p . substr($f, $e));
echo "layout assets patched\n";
'
docker compose exec -T openach sed -i \
  "s|registerLinkTag( 'shortcut icon', 'image/png', '/favicon.png' );|registerLinkTag( 'shortcut icon', 'image/png', Yii::app()->request->baseUrl . '/favicon.png' );|" \
  "$LAYOUT"
docker compose exec -T openach php -l "$LAYOUT"
bash deploy/fix-openach-header.sh
docker compose restart openach
sleep 3
curl -sS http://127.0.0.1:8082/openach/ | grep -oE 'src="[^"]+' | head -15
echo "recover-openach-layout: done"
