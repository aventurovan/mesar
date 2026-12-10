#!/usr/bin/env bash
# MeSAR — wgranie wielu plików .json.gz do kosza R2 mesar-tiles naraz (wrangler, równolegle), spis na końcu.
#   tools/r2/put_many.sh <katalog> <prefiks w R2, np. osm> <plik spisu wgrywany ostatni, np. manifest.json.gz> [równolegle=12]
# Najpierw wszystkie pliki danych, potem spis — aplikacja nie zobaczy spisu wskazującego na brakujące pliki.
set -euo pipefail
DIR=$1; PRE=$2; LAST=$3; P=${4:-12}
command -v wrangler >/dev/null || npm i -g wrangler@4 >/dev/null 2>&1
put() { for i in 1 2 3 4; do wrangler r2 object put "mesar-tiles/$PRE/$(basename "$1")" --file "$1" --content-type application/json --remote >/dev/null 2>&1 && return 0; sleep $((i * 5)); done; echo "NIEUDANE $1"; return 1; }
export -f put; export PRE
N=$(ls "$DIR"/*.json.gz | { grep -v "/$LAST\$" || true; } | wc -l)
echo "R2: $N plików do $PRE/ (po $P naraz)"
ls "$DIR"/*.json.gz | { grep -v "/$LAST\$" || true; } | xargs -r -P "$P" -I{} bash -c 'put "$@"' _ {} | tee r2-fail.txt || true
if [ -s r2-fail.txt ]; then echo "::error::$(wc -l < r2-fail.txt) plików nie weszło do R2 — spis $LAST zostaje stary"; exit 1; fi
put "$DIR/$LAST"
echo "R2: gotowe, spis $PRE/$LAST"
