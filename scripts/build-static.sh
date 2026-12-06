#!/usr/bin/env bash

set -euo pipefail

mv src/proxy.ts src/proxy.ts.disabled

restore_proxy() {
  mv src/proxy.ts.disabled src/proxy.ts
}

trap restore_proxy EXIT

STATIC_EXPORT=true \
NEXT_PUBLIC_BASE_PATH=/test \
yarn build

cat > out/.htaccess <<‘EOF’
RewriteEngine On

RewriteRule ^$ https://coopcvm.com/test/fr/ [R=302,L]
EOF

echo “Generated out/.htaccess”
