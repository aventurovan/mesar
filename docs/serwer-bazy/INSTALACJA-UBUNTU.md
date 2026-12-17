# Instalacja Ubuntu na serwerze bazy (ThinkCentre M75q)

Jednorazowo, ok. 30–40 min. Potrzebne: pendrive min. 4 GB (z 4 GB — obraz 24.04.4, patrz niżej), monitor, klawiatura, kabel LAN do routera wozu (z internetem).

## 1. Pendrive
1. Pobierz **Ubuntu Server 24.04 LTS** (amd64): https://releases.ubuntu.com/24.04/ → plik `ubuntu-24.04.5-live-server-amd64.iso` (ok. 3,8 GB; stan 17.12.2026, nowsza poprawka 24.04.x też dobra). Nie 26.04 — skrypt MeSAR i test serwera bazy są sprawdzane na 24.04.
   **Pendrive 4 GB:** obraz 24.04.5 się nie zmieści — weź `ubuntu-24.04.4-live-server-amd64.iso` (ok. 3,2 GB) z https://releases.ubuntu.com/24.04.4/. Po instalacji `sudo apt update && sudo apt full-upgrade -y` i restart — system jest wtedy taki sam jak z 24.04.5.
2. Nagraj na pendrive programem **balenaEtcher** albo **Rufus** (Windows).

## 2. BIOS (F1 przy starcie)
- **Power → After Power Loss: Power On** — po zaniku zasilania serwer sam się włączy (ważne w wozie).
- **Startup → Boot priority:** USB pierwszy (na czas instalacji).
- Secure Boot może zostać włączony.

## 3. Instalator (wybory)
| Ekran | Wybór |
|---|---|
| Język | English (komunikaty systemu po angielsku; MeSAR i panel są po polsku) |
| Klawiatura | Polish |
| Typ instalacji | Ubuntu Server (nie „minimized”) |
| Sieć | DHCP (adres 10.10.0.10 ustawisz w routerze rezerwacją) |
| Dysk | Use an entire disk → **dysk NVMe 256 GB** (drugi dysk 512 GB zostaw — skrypt MeSAR go przygotuje). LVM może zostać |
| Profil | Your name: dowolne · Server name: `mesar-baza` · Username: np. `pawel` · hasło zapamiętaj |
| Ubuntu Pro | Skip |
| SSH | **Install OpenSSH server** — zaznacz (dostęp z laptopa w sieci wozu) |
| Snaps | nic nie zaznaczaj |

Po instalacji wyjmij pendrive i uruchom ponownie.

## 4. Skrypt MeSAR
Zaloguj się (na monitorze albo `ssh pawel@<adres>` z laptopa) i wpisz:

```
curl -fsSL https://mesar.pl/baza/start.sh | sudo bash
```

Skrypt zapyta o:
1. **Hasło panelu serwera** (min. 10 znaków) — do `http://10.10.0.10/admin`, użytkownik `admin`.
2. **Drugi dysk** — pokaże model i rozmiar; wpisz `TAK`, żeby go sformatować na dane MeSAR (mapy, nagrania).
3. **Token runnera** — GitHub → repo `aventurovan/mesar` → Settings → Actions → Runners → **New self-hosted runner** → Linux. Skopiuj tylko token z linii `./config.sh --url … --token XXXXX`. Wklej na serwerze (nie w czacie). Token jest ważny 1 godzinę.
4. **Token tunelu Cloudflare** — Enter (pominięcie). Tunel ustawię zdalnie.

Na końcu skrypt pokaże adres panelu. Napisz w czacie, że instalacja się skończyła — dalej konfiguruję zdalnie.

## 5. Router wozu
- Rezerwacja DHCP: serwer → **10.10.0.10**.
- DNS routera (Teltonika: Network → DNS → Hostnames): `local.mesar.pl` → `10.10.0.10`.

## Gdy coś pójdzie nie tak
Skrypt można uruchomić ponownie — pomija kroki już zrobione. Zmiana hasła panelu: `sudo rm /opt/mesar/sekrety/panel.env`, potem ponownie skrypt.
