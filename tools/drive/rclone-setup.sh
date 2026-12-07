#!/usr/bin/env bash
# Dysk Google dla workflow MeSAR (mapy na później dla serwera bazy) — rclone, zdalny „gdrive:”, folder główny MeSAR-mapy.
# Sekrety GitHuba (dodaje Paweł, nigdy w kodzie ani w czacie) — jeden z dwóch wariantów:
#   A) GDRIVE_SA_JSON   — klucz konta serwisowego Google (JSON) + zmienna GDRIVE_SHARED_DRIVE_ID (dysk współdzielony Workspace,
#                          konto serwisowe dodane do niego jako „Menedżer treści”). Konto serwisowe nie ma własnego miejsca na „Moim dysku”.
#   B) GDRIVE_RCLONE_CONF — cały plik rclone.conf z sekcją [gdrive] (OAuth własnego konta, np. Google One 2 TB).
set -euo pipefail
command -v rclone >/dev/null || curl -sfL https://rclone.org/install.sh | sudo bash >/dev/null
mkdir -p ~/.config/rclone
if [ -n "${GDRIVE_RCLONE_CONF:-}" ]; then
  printf '%s\n' "$GDRIVE_RCLONE_CONF" > ~/.config/rclone/rclone.conf
elif [ -n "${GDRIVE_SA_JSON:-}" ]; then
  printf '%s' "$GDRIVE_SA_JSON" > "$RUNNER_TEMP/sa.json"
  {
    echo '[gdrive]'; echo 'type = drive'; echo 'scope = drive'; echo "service_account_file = $RUNNER_TEMP/sa.json"
    [ -n "${GDRIVE_SHARED_DRIVE_ID:-}" ] && echo "team_drive = $GDRIVE_SHARED_DRIVE_ID"
    [ -n "${GDRIVE_FOLDER_ID:-}" ] && echo "root_folder_id = $GDRIVE_FOLDER_ID"
  } > ~/.config/rclone/rclone.conf
else
  echo "::error::Brak sekretu GDRIVE_SA_JSON ani GDRIVE_RCLONE_CONF — zobacz docs/serwer-bazy/MAPY-OFFLINE.md"; exit 1
fi
rclone mkdir gdrive:MeSAR-mapy
rclone about gdrive: 2>/dev/null | head -4 || true
