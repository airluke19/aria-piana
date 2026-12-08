#!/bin/sh
# Esporta il sito fisso in web/out. Va eseguito su una copia usa e getta: toglie le API.
set -eu
cd "$(dirname "$0")/../web"
rm -rf app/api
sed -i '/export const dynamic = "force-dynamic";/d' app/metodo/page.tsx
npm ci --no-audit --no-fund
STATIC=1 NEXT_TELEMETRY_DISABLED=1 npm run build
