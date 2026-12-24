# Serwer bazy — instalacja i zdalne zarządzanie

Stan: przygotowane 16.12.2026, sprawdzone na wirtualnym Ubuntu 24.04 (workflow „Serwer bazy — test”). Czeka na sprzęt (ThinkCentre M75q, decyzja 7.12.2026).

## Jak to działa

```
 GitHub (repo aventurovan/mesar)                       Serwer bazy w wozie (Ubuntu 24.04)
 ┌───────────────────────────┐   połączenie wychodzące  ┌──────────────────────────────────────┐
 │ workflow „Serwer bazy”    │ ◄─────── runner ──────── │ runner (użytkownik mesar-runner)      │
 │ (zlecam zadanie)          │   (działa przez LTE/NAT) │   └─ sudo mesarctl <polecenie z listy>│
 └───────────────────────────┘                          │ mesarctl (root) → docker compose,     │
                                                        │   systemd, pliki /opt/mesar           │
 baza.mesar.pl ── Cloudflare Access (e-mail Pawła) ──── │ cloudflared → Caddy → panel /admin    │
                                                        │ sieć wozu: http://10.10.0.10/admin    │
                                                        └──────────────────────────────────────┘
```

- **Runner GitHub** na serwerze sam pyta GitHub o zadania. Nie trzeba otwierać portów ani mieć publicznego adresu; zadania czekają, gdy wóz nie ma zasięgu.
- Runner wykonuje wyłącznie `sudo mesarctl …` z listy w `serwer-bazy/system/sudoers-mesar`. Nie należy do grupy `docker`.
- **Zgoda Pawła:** `wdroz`, `cofnij`, `aktualizuj-system`, `restart-serwera` wywołane przez runner tworzą prośbę w panelu serwera i czekają do 30 min na „Zatwierdź”. Zgodę daje tylko panel (za hasłem i, z internetu, za Cloudflare Access). Runner nie zna sekretu panelu, więc nie zatwierdzi sam siebie (sprawdzane w teście).
- **Tryb akcji** (przycisk w nagłówku panelu): zdalne ryzykowne zadania i restarty z GitHub są od razu odrzucane. Panel na miejscu działa normalnie.
- **Nieudane wdrożenie** (brak odpowiedzi `/zdrowie` po 90 s) → automatyczny powrót do poprzedniej wersji.
- Hasła i tokeny są tylko na serwerze w `/opt/mesar/sekrety` (root 700) i `/etc/mesar`. Nie ma ich w repo ani w logach zadań.

## Logowanie do aplikacji w wozie (16.12.2026)

- Aplikacja na serwerze bazy (`https://local.mesar.pl`, w sieci wozu też `http://10.10.0.10`) jest za bramką: bez sesji przekierowanie na `/logowanie`.
- Konta te same co na mesar.pl. Usługa `mesar-auth` (`serwer-bazy/auth/auth.py`, 127.0.0.1:9101) co 5 min pobiera z `api.mesar.pl/auth/sync` kopię kont: skróty haseł PBKDF2, PIN-y dowódców, kanał grupy, numery w sieci. Plik `/opt/mesar/data/auth/konta.json` (tylko użytkownik `mesar-auth`).
- `/auth/sync` wymaga nagłówka `x-baza-token` = sekret Workera `BAZA_SYNC_TOKEN`. Token tworzy serwer bazy (`/etc/mesar/sync-token`) i zadanie „konta” w workflow „Serwer bazy” wpisuje go do Workera przez API Cloudflare — nikt go nie widzi.
- Logowanie: z internetem decyduje serwer w chmurze (token chmury, wszystkie funkcje), bez internetu — kopia kont (sesja lokalna; funkcje wymagające internetu odpowiadają „Ta funkcja wymaga internetu”). Konto wyłączone w panelu admina przestaje działać w wozie po najbliższej synchronizacji.
- Sesja 30 dni od ostatniego użycia: ciasteczko `mesar_l` + ten sam token w aplikacji. PIN dowódcy jak dotąd (sprawdzany w aplikacji, działa bez internetu).
- Aplikacja wie, że działa z serwera bazy, z flagi `BAZA` w `js/config.js` (wpisuje ją `mesarctl wdroz`): logowanie i `/auth/…` przez serwer bazy, pozostałe usługi (`/guest`, `/mapy`…) wprost z `api.mesar.pl`. Worker wpuszcza origin `https://local.mesar.pl` (CORS).
- Ekrany TV (Raspberry Pi): panel → Ekrany → „Dodaj telewizor” daje jednorazowo adres `…/tv/<klucz>`. RPi otwiera go raz, dostaje ciasteczko na 10 lat i widzi wyłącznie `ekran.html` z plikami (bez logowania, bez reszty aplikacji). „Odbierz dostęp” unieważnia klucz. Na serwerze tylko skróty kluczy (`/etc/mesar/ekrany.json`).

## Pliki w repo (`serwer-bazy/`)

| Plik | Co robi |
|---|---|
| `start.sh` | Pobiera pakiet z `https://mesar.pl/baza/` (sprawdza SHA-256) i uruchamia `instaluj.sh` |
| `instaluj.sh` | Pierwsza instalacja: pakiety, użytkownicy, katalogi, hasło panelu, GPS, drugi dysk, usługi, runner, tunel |
| `bin/mesarctl` | Jedyne narzędzie zmian na serwerze (lista poleceń w nagłówku pliku) |
| `compose/docker-compose.yml` | caddy, mosquitto (1883), mediamtx (1935/8554/8888/8889), cloudflared (profil `zdalny`), readsb (profil `adsb`) |
| `compose/caddy/Caddyfile` | `/` aplikacja MeSAR, `/admin` panel (hasło), `/tiles` mapy offline, `/zdrowie`; `baza.mesar.pl` → tylko panel |
| `panel/agent.py`, `panel/www/` | Panel `/admin` (agent na 127.0.0.1:9100, użytkownik `mesar-panel`) |
| `auth/auth.py`, `auth/www/logowanie.html` | Logowanie do aplikacji i bramka (127.0.0.1:9101, użytkownik `mesar-auth`) |
| `system/` | sudoers, reguły udev (`/dev/lora`, `/dev/gps`, `/dev/sdr_adsb`, `/dev/rid`), usługa panelu, chrony z GPS |

Pakiet `https://mesar.pl/baza/serwer-bazy.tgz` buduje workflow „Wdróż na Cloudflare”. Zawiera tylko `serwer-bazy/`, bez aplikacji i bez haseł. Aplikację MeSAR serwer dostaje przy pierwszym `wdroz` z GitHub.

## Na serwerze

| Ścieżka | Zawartość |
|---|---|
| `/opt/mesar/conf` | docker-compose, Caddy, mosquitto, mediamtx + `WERSJA.json` (wdrożony commit) |
| `/opt/mesar/www` | aplikacja MeSAR (`NET_URL wss://api.mesar.pl`, wersja `baza-<sha>`) |
| `/opt/mesar/panel` | panel /admin |
| `/opt/mesar/data` | dane usług; `tiles/` mapy offline (drugi dysk 512 GB, etykieta `mesar-dane`) |
| `/opt/mesar/sekrety` | `panel.env` (hash hasła, sekret panel↔agent), `tunel.env`, `caddy/` (certyfikat, `tls.caddy`), `acme/` |
| `/opt/mesar/poprzednia` | poprzednia wersja do `cofnij` |
| `/opt/mesar/kopie` | 7 ostatnich kopii (`mesarctl kopia`) |
| `/opt/mesar/stan` | `akcja` (tryb akcji), `prosby/*.json` |
| `/opt/mesar/log/mesarctl.log` | dziennik wszystkich poleceń (panel → Dziennik) |
| `/etc/mesar/ustawienia.json` | nazwa, użytkownik runnera, `net_url`, `tls_host`, `acme_email`, `adsb` |

## Zadania (workflow „Serwer bazy”, uruchamia Claude)

| Zadanie | Zgoda | Uwagi |
|---|---|---|
| `stan`, `logi`, `dziennik` | — | raport w podsumowaniu zadania |
| `restart` (jedna usługa), `kopia` | — | restart odrzucony w trybie akcji |
| `wdroz` | ✅ | konfiguracja + panel + aplikacja z bieżącego `main` |
| `cofnij` | ✅ | poprzednia wersja |
| `aktualizuj-system` | ✅ | `apt upgrade`; panel pokaże, czy trzeba restartu |
| `restart-serwera` | ✅ | restart komputera po 1 min |
| `konta` | ✅ | token synchronizacji kont → sekret Workera `BAZA_SYNC_TOKEN`, pierwsza kopia kont |
| `certyfikat` | — | Let's Encrypt dla `local.mesar.pl` przez DNS Cloudflare (sekret `CLOUDFLARE_API_TOKEN` albo węższy `CF_DNS_TOKEN`), certyfikat na 90 dni |
| `tunel` | — | Cloudflare Access dla `baza.mesar.pl` (najpierw), tunel `mesar-baza`, rekord DNS, token zapisany na serwerze |

## Kroki jednorazowe (Paweł)

1. Ubuntu Server 24.04 — `INSTALACJA-UBUNTU.md`.
2. Na serwerze: `curl -fsSL https://mesar.pl/baza/start.sh | sudo bash`. Skrypt pyta o hasło panelu, token runnera (GitHub → Settings → Actions → Runners → New self-hosted runner → Linux, ważny 1 h) i drugi dysk.
3. Router wozu: rezerwacja DHCP 10.10.0.10 dla serwera, w DNS routera wpis `local.mesar.pl → 10.10.0.10`.
4. Reszta zdalnie: `wdroz`, `konta`, `certyfikat`, `tunel` (gdy token Cloudflare ma uprawnienia Access i Tunnel — inaczej tunel ręcznie w Zero Trust i wklejenie tokenu przy ponownym `instaluj.sh`).

## Otwarte sprawy

- Identyfikatory USB w `99-mesar.rules` do sprawdzenia na prawdziwym sprzęcie.
- UPS (NUT) — konfiguracja po wyborze modelu UPS.
- Odnowienie certyfikatu — zadanie cykliczne raz w miesiącu, gdy serwer już działa.
- Kolejne usługi z `ARCHITEKTURA-SERWERA.md` (most radia `/dev/lora`, PostGIS, backend DJI, ADS-B, ekrany TV) dochodzą jako nowe wpisy w `docker-compose.yml` i wdrażają się tym samym `wdroz`.

## Stan 17.12.2026 — serwer zainstalowany
- ThinkCentre M75q, Ubuntu Server 24.04 (z obrazu 24.04.4), nazwa `mesar-baza`, system na NVMe SK Hynix 256 GB (bez LVM), dane na SSDPR 512 GB (`/opt/mesar/data`, etykieta `mesar-dane`).
- Karta sieciowa Realtek `enp1s0f1`: po pierwszym podłączeniu nie było łącza (dioda na switchu nie świeciła) — pomogło odłączenie zasilania na ok. minutę. Jeśli wróci: BIOS → Power → Enhanced Power Saving Mode: Disabled. Karty Wi-Fi brak.
- Na razie w sieci domowej: adres z DHCP 192.168.1.13 (w wozie docelowo 10.10.0.10).
- Runner `baza-…` (etykieta `mesar-baza`) działa; kopia kont z mesar.pl pobrana; certyfikat `local.mesar.pl` wydany (lego przypięte do v4.35.2 — v5 zmieniło flagi).
- Tunel `baza.mesar.pl` działa (17.12.2026): Cloudflare Zero Trust Free (zespół `super-scene-ba63`, logowanie `super-scene-ba63.cloudflareaccess.com`), aplikacja Access „MeSAR serwer bazy” tylko dla kontakt@mesar.pl (kod na e-mail), tunel `mesar-baza`. Klucz Cloudflare „MeSAR GitHub deploy” (sekret CLOUDFLARE_API_TOKEN) dostał uprawnienia Access: Apps and Policies Edit i Cloudflare Tunnel Edit.
- Mapy na dysku od 18.12.2026: cały kosz R2 (14 334 pliki, 13,2 GB, wszystkie warstwy kompletne) + ortofotomapa z Dysku (9015 plików, 29,6 GB) — razem ok. 42,8 GB. Pierwsza kopia: R2 57 min (397 plików odrzucił limit API Cloudflare 429 → poprawione: czekanie i 4 naraz), dociągnięcie 1 min.
- 18.12.2026 po południu: na serwerze NMT całej Polski (10 612 plików, 2,1 GB; 5 województw dobudowanych po przerwach WCS GUGiK i anulowanych zapisach spisu), graf tras Valhalla (2,37 GB, 884 kafle, wersja 10.12) — usługa `valhalla` wczytała go 14:51. Ostrzeżenia „traffic.tar No such file” są bez znaczenia (brak danych o ruchu).
- Logowanie Cloudflare Access na telefonie: błąd „Failed to fetch user/group information…” zniknął po odświeżeniu — kod z maila wpisywać w tej samej przeglądarce.
- Mapy: zadanie „mapy” (opis w MAPY-OFFLINE.md → „Na serwerze bazy”), usługa `kafle` (127.0.0.1:9102).
- Do zrobienia: w wozie rezerwacja 10.10.0.10 i DNS `local.mesar.pl` → serwer w routerze.
