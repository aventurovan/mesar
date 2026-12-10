#!/usr/bin/env bash
# Wyciąg OSM Polski: Geofabrik, a gdy nie odpowiada (10.12.2026 — „Could not connect” z GitHuba) — lustro openstreetmap.fr.
#   tools/osm/pobierz_polske.sh <plik docelowy>
set -uo pipefail
OUT=${1:-poland.osm.pbf}
for u in https://download.geofabrik.de/europe/poland-latest.osm.pbf https://download.openstreetmap.fr/extracts/europe/poland-latest.osm.pbf https://download.geofabrik.de/europe/poland-latest.osm.pbf; do
  echo "pobieram $u"
  rm -f "$OUT"
  if curl -fsSL --connect-timeout 20 --retry 3 --retry-all-errors --retry-delay 20 -o "$OUT" "$u" && [ "$(stat -c %s "$OUT")" -gt 500000000 ]; then
    ls -la "$OUT"; echo "źródło: $u" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"; exit 0
  fi
  echo "::warning::nie udało się z $u"; sleep 30
done
echo "::error::brak wyciągu OSM Polski"; exit 1
