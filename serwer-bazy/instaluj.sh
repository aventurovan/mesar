#!/bin/bash
# Pierwsza instalacja serwera bazy MeSAR na czystym Ubuntu Server 24.04.
# Uruchamiane raz, przez Pawła na serwerze:  curl -fsSL https://mesar.pl/baza/start.sh | sudo bash
# Pyta tylko o: hasło panelu, token runnera GitHub, (opcjonalnie) token tunelu Cloudflare i drugi dysk.
# Hasła i tokeny wpisuje się na serwerze — nie trafiają do repo ani do czatu.
#
# Tryb testu (GitHub Actions):  sudo PANEL_HASLO=… bash instaluj.sh --test --runner-user runner --runner-dir /home/runner/work
set -euo pipefail

TEST=0; RUNNER_USER=mesar-runner; RUNNER_DIR=/home/mesar-runner; NAZWA="349S14"; REPO=aventurovan/mesar
while [ $# -gt 0 ]; do
  case "$1" in
    --test) TEST=1 ;;
    --runner-user) RUNNER_USER="$2"; shift ;;
    --runner-dir) RUNNER_DIR="$2"; shift ;;
    --nazwa) NAZWA="$2"; shift ;;
    *) echo "Nieznana opcja: $1"; exit 2 ;;
  esac; shift
done

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"   # katalog z serwer-bazy/ (repo albo rozpakowany pakiet)
B=/opt/mesar
krok() { echo; echo -e "\e[1;33m== $* ==\e[0m"; }
tty_read() { local __v; if [ "$TEST" = 1 ]; then __v=""; else read -r "$@" __v </dev/tty; fi; echo "$__v"; }

[ "$(id -u)" = 0 ] || { echo "Uruchom przez sudo."; exit 1; }
. /etc/os-release
[ "${VERSION_ID:-}" = "24.04" ] || echo "Uwaga: to nie jest Ubuntu 24.04 (${PRETTY_NAME:-?}) — próbuję mimo to."
[ -f "$SRC/serwer-bazy/bin/mesarctl" ] || { echo "Brak plików serwer-bazy obok skryptu ($SRC)."; exit 1; }

krok "1/7 Pakiety systemowe"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
PK="python3 python3-bcrypt gpsd gpsd-clients chrony nut-client usbutils curl jq git rsync ca-certificates"
docker compose version >/dev/null 2>&1 || PK="$PK docker.io docker-compose-v2"
apt-get install -y -q $PK
systemctl enable --now docker

krok "2/7 Użytkownicy i katalogi"
id mesar-panel >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin mesar-panel
if [ "$TEST" = 0 ]; then
  id "$RUNNER_USER" >/dev/null 2>&1 || useradd --system --create-home --home-dir "$RUNNER_DIR" --shell /bin/bash "$RUNNER_USER"
  hostnamectl set-hostname mesar-baza || true
fi
mkdir -p $B/{bin,conf,www,panel,log,kopie,stan/prosby} $B/data/{mosquitto,caddy,tiles,baza} $B/sekrety/caddy /etc/mesar
chmod 700 $B/sekrety $B/sekrety/caddy $B/kopie $B/stan
chown 1883:1883 $B/data/mosquitto
install -m 755 -o root -g root "$SRC/serwer-bazy/bin/mesarctl" $B/bin/mesarctl
ln -sf $B/bin/mesarctl /usr/local/sbin/mesarctl

[ -f /etc/mesar/ustawienia.json ] || cat > /etc/mesar/ustawienia.json <<EOF
{"nazwa": "$NAZWA", "runner_user": "$RUNNER_USER", "runner_dir": "$RUNNER_DIR", "net_url": "wss://api.mesar.pl", "acme_email": "kontakt@mesar.pl"}
EOF

krok "3/7 Hasło panelu serwera (/admin, użytkownik: admin)"
if [ ! -f $B/sekrety/panel.env ]; then
  if [ "$TEST" = 1 ]; then H1="${PANEL_HASLO:?PANEL_HASLO}"; else
    while :; do
      H1=$(tty_read -s -p "Nowe hasło panelu (min. 10 znaków): "); echo
      H2=$(tty_read -s -p "Powtórz hasło: "); echo
      [ "$H1" = "$H2" ] && [ ${#H1} -ge 10 ] && break; echo "Hasła różne albo za krótkie — jeszcze raz."
    done
  fi
  HASH=$(printf '%s' "$H1" | python3 -c 'import bcrypt,sys; print(bcrypt.hashpw(sys.stdin.buffer.read(), bcrypt.gensalt(12)).decode())')
  SEC=$(head -c 32 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 40)
  umask 077
  printf "PANEL_HASH='%s'\nPANEL_SECRET='%s'\n" "$HASH" "$SEC" > $B/sekrety/panel.env
  printf '%s\n' "$SEC" > /etc/mesar/panel-sekret
  chown root:mesar-panel /etc/mesar/panel-sekret; chmod 640 /etc/mesar/panel-sekret
  umask 022
  unset H1 H2
else echo "Hasło już ustawione (zmiana: usuń $B/sekrety/panel.env i uruchom skrypt ponownie)."; fi

krok "4/7 GPS i czas"
cat > /etc/default/gpsd <<'EOF'
DEVICES="/dev/gps"
GPSD_OPTIONS="-n"
USBAUTO="false"
START_DAEMON="true"
EOF
systemctl enable gpsd >/dev/null 2>&1 || true
systemctl restart gpsd >/dev/null 2>&1 || true

krok "5/7 Drugi dysk na dane (mapy, nagrania)"
if [ "$TEST" = 0 ] && ! findmnt -n $B/data >/dev/null; then
  ROOTDISK=$(lsblk -no PKNAME "$(findmnt -no SOURCE /)" | head -1)
  mapfile -t CANDS < <(lsblk -dnpo NAME,TYPE,RM | awk '$2=="disk" && $3=="0"{print $1}' | grep -v "/dev/$ROOTDISK" || true)
  if [ ${#CANDS[@]} -eq 1 ]; then
    D=${CANDS[0]}
    echo "Znaleziony drugi dysk: $D — $(lsblk -dno SIZE,MODEL "$D")"
    lsblk "$D"
    A=$(tty_read -p "Sformatować go (WSZYSTKO na nim zniknie) i użyć na dane MeSAR? Wpisz TAK albo Enter, żeby pominąć: ")
    if [ "$A" = "TAK" ]; then
      wipefs -a "$D"; parted -s "$D" mklabel gpt mkpart dane ext4 0% 100%; sleep 2
      P=$(lsblk -lnpo NAME "$D" | sed -n 2p); mkfs.ext4 -q -L mesar-dane "$P"
      echo "LABEL=mesar-dane $B/data ext4 defaults,noatime,nofail 0 2" >> /etc/fstab
      mv $B/data $B/data.tmp; mkdir $B/data; mount $B/data; cp -a $B/data.tmp/. $B/data/; rm -rf $B/data.tmp
      echo "Dysk zamontowany w $B/data."
    fi
  else echo "Brak jednego wolnego dysku (znaleziono ${#CANDS[@]}) — dane zostają na dysku systemowym. Można to zrobić później."; fi
else echo "Pominięte."; fi

krok "6/7 Usługi (Caddy, MQTT, wideo, panel)"
env -u SUDO_USER mesarctl wdroz "$SRC" pakiet

krok "7/7 Zdalne zarządzanie"
if [ "$TEST" = 0 ]; then
  if ! ls /etc/systemd/system/actions.runner.*.service >/dev/null 2>&1; then
    echo "Token runnera: GitHub → repo $REPO → Settings → Actions → Runners → New self-hosted runner → Linux,"
    echo "skopiuj sam token z linii „./config.sh --url … --token XXXX” (ważny 1 godzinę)."
    OKR=0
    for PROBA in 1 2 3; do
      T=$(tty_read -s -p "Wklej token runnera (nie będzie widoczny, Enter = pominę): "); echo
      [ -n "$T" ] || break
      # wklejona cała linia „./config.sh --url … --token XXXX” albo spacje/cudzysłowy — zostaje sam token
      case "$T" in *--token*) T=${T##*--token}; T=${T#=};; esac
      T=$(printf "%s" "$T" | tr -d " \t\r\n\"'" )
      if ! printf "%s" "$T" | grep -Eq '^[A-Za-z0-9]{20,60}$'; then echo "To nie wygląda na token runnera (same litery i cyfry, ok. 29 znaków). Spróbuj jeszcze raz."; continue; fi
      cd "$RUNNER_DIR"
      if [ ! -x actions-runner/config.sh ]; then
        U=$(curl -fsSL https://api.github.com/repos/actions/runner/releases/latest | jq -r '.assets[].browser_download_url | select(test("actions-runner-linux-x64-[0-9.]+\\.tar\\.gz$"))')
        sudo -u "$RUNNER_USER" mkdir -p actions-runner
        curl -fsSL "$U" | sudo -u "$RUNNER_USER" tar xz -C actions-runner
      fi
      cd actions-runner
      if sudo -u "$RUNNER_USER" ./config.sh --unattended --url "https://github.com/$REPO" --token "$T" --name "baza-$NAZWA" --labels mesar-baza --work _work --replace; then
        ./svc.sh install "$RUNNER_USER"; ./svc.sh start; OKR=1; cd /; break
      fi
      cd /
      echo "GitHub nie przyjął tokenu (wygasł, użyty albo źle skopiowany). Odśwież stronę „New self-hosted runner” — pokaże nowy token — i wklej go jeszcze raz."
    done
    unset T
    if [ "$OKR" = 1 ]; then echo "Runner zarejestrowany."
    else echo "Pominięte — runnera można dodać później, uruchamiając ten skrypt jeszcze raz."; fi
  else echo "Runner już jest."; fi
  if [ ! -f $B/sekrety/tunel.env ]; then
    T=$(tty_read -s -p "Token tunelu Cloudflare (Enter = pominę, ustawię zdalnie): "); echo
    [ -n "$T" ] && printf "%s" "$T" | env -u SUDO_USER mesarctl tunel || true
    unset T
  fi
fi

IP=$(ip -4 -o addr show scope global | awk '{print $4}' | cut -d/ -f1 | head -1)
echo
echo -e "\e[1;32mGotowe.\e[0m Panel serwera: http://$IP/admin  (użytkownik: admin)"
echo "Dalej konfiguruję zdalnie z GitHub. Napisz w czacie, że instalacja się skończyła."
