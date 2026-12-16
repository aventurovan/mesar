#!/bin/bash
# Start instalacji serwera bazy MeSAR:  curl -fsSL https://mesar.pl/baza/start.sh | sudo bash
# Pobiera pakiet serwer-bazy (bez haseł i bez aplikacji), sprawdza sumę i uruchamia instaluj.sh.
set -euo pipefail
URL=https://mesar.pl/baza
T=$(mktemp -d)
cd "$T"
curl -fsSLO "$URL/serwer-bazy.tgz"
curl -fsSLO "$URL/serwer-bazy.tgz.sha256"
sha256sum -c serwer-bazy.tgz.sha256
tar xzf serwer-bazy.tgz
exec bash "$T/serwer-bazy/instaluj.sh" "$@"
