#!/usr/bin/env bash
# Fix OpenACH UI: CSS image paths, jQM source map noise, main-mobile icons.
set -euo pipefail
cd ~/apps/aminaspeace

# Relative image paths in jQM CSS (loaded from /openach/js/vendor/.../) — do not rewrite to absolute.
JQM_CSS=/home/www/openach/js/vendor/jquery-mobile-1.4.3/jquery.mobile-1.4.3.min.css
docker compose exec -T openach sed -i 's|url(/openach/js/vendor/jquery-mobile-1.4.3/images/|url(images/|g' "$JQM_CSS" 2>/dev/null || true

# App CSS: absolute /images/ -> /openach/images/
docker compose exec -T openach sed -i \
  -e "s|url(/images/|url(/openach/images/|g" \
  -e "s|url('/images/|url('/openach/images/|g" \
  -e "s|url(\"/images/|url(\"/openach/images/|g" \
  /home/www/openach/css/main-mobile.css

# Remove broken sourceMappingURL (404 in console)
JQM_JS=/home/www/openach/js/vendor/jquery-mobile-1.4.3/jquery.mobile-1.4.3.min.js
docker compose exec -T openach sed -i '/sourceMappingURL/d' "$JQM_JS" 2>/dev/null || true

docker compose restart openach
echo "OpenACH UI paths patched."
