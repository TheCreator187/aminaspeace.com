#!/usr/bin/env bash
# Install jQuery Mobile 1.4.3 vendor files into OpenACH (fixes dead code.jquery.com CDNs).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VENDOR="$ROOT/deploy/openach/vendor/jquery-mobile-1.4.3"
mkdir -p "$VENDOR/images"
tmpdir=$(mktemp -d)
trap 'rm -rf "$tmpdir"' EXIT
(cd "$tmpdir" && npm pack jquery-mobile-dist@1.4.3 >/dev/null && tar -xzf jquery-mobile-dist-*.tgz)
cp "$tmpdir/package/jquery.mobile-1.4.3.min.css" "$tmpdir/package/jquery.mobile-1.4.3.min.js" "$VENDOR/"
# url(images/...) is relative to /openach/js/vendor/jquery-mobile-1.4.3/*.css
printf 'GIF89a\x01\x00\x01\x00\x80\x00\x00\xff\xff\xff\x00\x00\x00!\xf9\x04\x01\x00\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;' > "$VENDOR/images/ajax-loader.gif"
chmod +x "$0"
echo "Installed $VENDOR"
