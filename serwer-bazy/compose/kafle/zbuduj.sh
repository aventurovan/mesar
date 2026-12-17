#!/usr/bin/env bash
# Pakuje kod kafelków z Workera (server/src/tiles.js + bdot.js + pmtiles) w jeden plik dla serwera bazy.
# Ten sam kod co na api.mesar.pl — serwer bazy czyta paczki z dysku zamiast z R2. Uruchamiać po zmianie server/src/tiles.js, bdot.js, r2src.js.
# Test „Serwer bazy — test” sprawdza, że plik jest aktualny.
set -euo pipefail
cd "$(dirname "$0")/../../.."
[ -d server/node_modules/pmtiles ] || (cd server && npm ci --silent)
server/node_modules/.bin/esbuild server/src/tiles.js --bundle --format=esm --platform=neutral --main-fields=module,main \
  --legal-comments=none --log-level=warning --outfile=serwer-bazy/compose/kafle/worker-tiles.mjs
