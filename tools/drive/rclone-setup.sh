#!/usr/bin/env bash
# Dysk Google dla workflow MeSAR (mapy na później dla serwera bazy) — rclone, zdalny „gdrive:”, folder główny MeSAR-mapy.
# Sekrety GitHuba (dodaje Paweł, nigdy w kodzie ani w czacie) — jeden z dwóch wariantów:
#   A) GDRIVE_SA_JSON   — klucz konta serwisowego Google (JSON) + zmienna GDRIVE_SHARED_DRIVE_ID (dysk współdzielony Workspace,
#                          konto serwisowe dodane do niego jako „Menedżer treści”). Konto serwisowe nie ma własnego miejsca na „Moim dysku”.
#   B) GDRIVE_RCLONE_CONF — cały plik rclone.conf z sekcją [gdrive] (OAuth własnego konta).
#   C) prywatny Dysk Google (Google One 2 TB — wariant MeSAR od 7.12.2026): GDRIVE_CLIENT_ID, GDRIVE_CLIENT_SECRET, GDRIVE_REFRESH_TOKEN
#      (własny klient OAuth w Google Cloud, zakres drive.file — rclone widzi tylko pliki, które sam utworzył). Instrukcja: docs/serwer-bazy/MAPY-OFFLINE.md
set -euo pipefail
command -v rclone >/dev/null || curl -sfL https://rclone.org/install.sh | sudo bash >/dev/null
mkdir -p ~/.config/rclone
if [ -n "${GDRIVE_RCLONE_CONF:-}" ]; then
  printf '%s\n' "$GDRIVE_RCLONE_CONF" > ~/.config/rclone/rclone.conf
elif [ -n "${GDRIVE_REFRESH_TOKEN:-}" ]; then
  # sekrety wklejone z przeglądarki potrafią mieć spację lub nową linię na końcu — psuło to JSON tokena (7.12.2026)
  GDRIVE_REFRESH_TOKEN=$(printf '%s' "$GDRIVE_REFRESH_TOKEN" | tr -d '[:space:]"')
  GDRIVE_CLIENT_ID=$(printf '%s' "$GDRIVE_CLIENT_ID" | tr -d '[:space:]"')
  GDRIVE_CLIENT_SECRET=$(printf '%s' "$GDRIVE_CLIENT_SECRET" | tr -d '[:space:]"')
  chk() { [[ $1 == $2 ]] && echo tak || echo NIE; }
  echo "sprawdzenie sekretów (bez wartości): client_id kończy się .apps.googleusercontent.com: $(chk "$GDRIVE_CLIENT_ID" '*.apps.googleusercontent.com'), secret zaczyna się od GOCSPX-: $(chk "$GDRIVE_CLIENT_SECRET" 'GOCSPX-*'), refresh token zaczyna się od 1//: $(chk "$GDRIVE_REFRESH_TOKEN" '1//*'); w refresh tokenie jest token dostępu (ya29.): $(chk "$GDRIVE_REFRESH_TOKEN" 'ya29.*'); w sekrecie jest refresh token: $(chk "$GDRIVE_CLIENT_SECRET" '1//*'); długości ${#GDRIVE_CLIENT_ID}/${#GDRIVE_CLIENT_SECRET}/${#GDRIVE_REFRESH_TOKEN}"
  if [[ $GDRIVE_REFRESH_TOKEN == ya29.* ]]; then
    # 7.12.2026: wklejony był „Access token” (ważny 1 h) — kopia o 13:39 przeszła, późniejsze kończyły się invalid_grant
    echo "::error::GDRIVE_REFRESH_TOKEN to token dostępu (ya29…, ważny tylko godzinę), a nie refresh token. W OAuth Playground, Step 2, skopiuj pole „Refresh token” (zaczyna się od 1//) i wklej je do sekretu GDRIVE_REFRESH_TOKEN."; exit 1
  fi
  {
    echo '[gdrive]'; echo 'type = drive'; echo 'scope = drive.file'
    echo "client_id = $GDRIVE_CLIENT_ID"; echo "client_secret = $GDRIVE_CLIENT_SECRET"
    echo "token = {\"access_token\":\"x\",\"token_type\":\"Bearer\",\"refresh_token\":\"$GDRIVE_REFRESH_TOKEN\",\"expiry\":\"2000-01-01T00:00:00Z\"}"
  } > ~/.config/rclone/rclone.conf
elif [ -n "${GDRIVE_SA_JSON:-}" ]; then
  printf '%s' "$GDRIVE_SA_JSON" > "$RUNNER_TEMP/sa.json"
  {
    echo '[gdrive]'; echo 'type = drive'; echo 'scope = drive'; echo "service_account_file = $RUNNER_TEMP/sa.json"
    [ -n "${GDRIVE_SHARED_DRIVE_ID:-}" ] && echo "team_drive = $GDRIVE_SHARED_DRIVE_ID"
    [ -n "${GDRIVE_FOLDER_ID:-}" ] && echo "root_folder_id = $GDRIVE_FOLDER_ID"
  } > ~/.config/rclone/rclone.conf
else
  echo "::error::Brak sekretów Dysku Google (GDRIVE_REFRESH_TOKEN + GDRIVE_CLIENT_ID + GDRIVE_CLIENT_SECRET) — zobacz docs/serwer-bazy/MAPY-OFFLINE.md"; exit 1
fi
rclone mkdir gdrive:MeSAR-mapy
rclone about gdrive: 2>/dev/null | head -4 || true
