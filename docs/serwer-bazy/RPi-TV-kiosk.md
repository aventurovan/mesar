# Raspberry Pi przy telewizorach w bazie (TV1, TV2)

> **Stan na 22.12.2026: Raspberry jeszcze nie kupione.** Będą **2 telewizory, każdy z własnym Raspberry**. Strona MeSAR jest gotowa i sprawdzona na udawanych telewizorach, na prawdziwym Raspberry jeszcze nie. Część „Aktualne ustalenia” obowiązuje. Dalej jest starsze opracowanie z Gemini (7.12.2026), niesprawdzone; gdy się różnią, ważne są aktualne ustalenia.

## Aktualne ustalenia (22.12.2026)

### Co kupić (na 2 telewizory)
| Sztuk | Co | Uwagi |
|---|---|---|
| 2 | **Raspberry Pi 5, 4 GB** | Propozycja, decyzja przy zakupie. Mapa wektorowa i 3D obciążają grafikę, a Pi 5 jest wyraźnie szybsze od Pi 4. Minimum 2 GB; 8 GB nie jest potrzebne. Ceny w 2026 mocno rosły przez pamięci, więc porównać przed zakupem. |
| 2 | Oficjalny zasilacz 27 W USB-C (5,1 V / 5 A) | Nie zasilać z USB telewizora ani zwykłą ładowarką. |
| 2 | Obudowa z wentylatorem albo Active Cooler z pasującą obudową | Pi 5 bez chłodzenia zwalnia. |
| 2 | Karta microSD 32 GB, klasa A1/A2, markowa | |
| 2 | Przewód **micro HDMI → HDMI** | Zwykły HDMI nie pasuje. |
| 2 | Przewód sieciowy | Kabel pewniejszy niż Wi-Fi. |
| 1 | Klawiatura USB i czytnik kart | Tylko do pierwszego ustawienia. |

Bateria zegara (RTC) nie jest potrzebna: telewizor bierze czas z serwera bazy.

**Najpierw kupić jedną sztukę** i sprawdzić płynność mapy, także 3D, zanim dokupimy drugą. Przy dronach DJI ważny będzie format obrazu: Pi 5 dekoduje sprzętowo tylko H.265 (HEVC), H.264 liczy procesorem. Sprawdzić na pierwszej sztuce przed drugim zakupem.

### Uruchomienie po zakupie
1. Panel serwera bazy → „Ekrany” → „Dodaj telewizor”: `tv1`, potem `tv2`. Zapisać adres, bo pokazuje się tylko raz. Zgubiony: „Odbierz dostęp” i dodać od nowa.
2. Na Raspberry używać adresu **po numerze IP serwera i http**: `http://<IP serwera>/tv/<klucz>`. Panel podaje `https://local.mesar.pl/tv/<klucz>`; ten bez internetu zadziała tylko wtedy, gdy router sam zna `local.mesar.pl`, a do tego wymaga dobrego zegara w Raspberry. Klucz jest ten sam, wystarczy podmienić początek adresu.
3. W routerze zarezerwować stały adres IP dla serwera (plan: 10.10.0.10; 22.12.2026 w testach 192.168.1.13).
4. Raspberry po włączeniu prądu ma samo otwierać ten adres na pełnym ekranie. Otwieranie pełnego adresu z kluczem przy każdym starcie jest celowe: działa też z kartą zabezpieczoną przed zapisem, gdy przeglądarka niczego nie pamięta.
5. Co ekran pokazuje, ustawia się w aplikacji dowódcy (ikona telewizora u góry), nie na Raspberry.
6. Kartę zabezpieczyć przed zapisem (OverlayFS) dopiero na końcu.

Klucza ekranu nie wpisywać do repozytorium, bo jest publiczne.

### Do zrobienia, gdy będzie sprzęt
- [ ] Skrypt instalacyjny kiosku (samoczynny start po włączeniu prądu), sprawdzony na prawdziwym Raspberry.
- [ ] Płynność: mapa 2D, 3D, lotnicza i zmiana widoków przy 1920×1080.
- [ ] Praca bez internetu i powrót obrazu po zaniku prądu oraz po restarcie serwera.
- [ ] Obraz z DJI: format (H.264 / H.265) i opóźnienie.

---

# Starsze opracowanie (Gemini, 7.12.2026, niesprawdzone)

> Źródło: opracowanie z Gemini, przekazane 7.12.2026. **Niezweryfikowane** — do sprawdzenia przy uruchamianiu sprzętu. Uwagi względem dotychczasowych ustaleń MeSAR: (1) dotąd planowane były 3 RPi (TV2, TV3 na ścianie wozu, zapasowe), a TV1 to rozszerzony ekran laptopa dowódcy — tu jest rpi-tv1/rpi-tv2; (2) serwer bazy: Lenovo ThinkCentre M75q G2 (10.10.0.10) — wybór Pawła, potwierdzone 7.12.2026; RPi tylko jako terminale TV; (3) dzisiejsze ekrany MeSAR działają przez mesar.pl/e/ (szyfrowane, przez internet) — lokalne /tv1, /tv2 po HTTP w sieci wozu to wariant offline. Wracamy, gdy będzie sprzęt. **Nieaktualne od 22.12.2026:** adresy `/tv1`, `/tv2` (teraz `/tv/<klucz>`) i sterowanie przez WebSocket z rozdziału 4 (teraz `/ekrany/*`, zob. `docs/INFRASTRUKTURA.md`).

Dokument określa wymagania sprzętowe, konfigurację systemu operacyjnego **Raspberry Pi OS Lite (64-bit)** oraz mechanizmy odporności na utratę zasilania dla dedykowanych jednostek wyświetlających w namiocie sztabowym / wozie dowodzenia w architekturze **1 telewizor = 1 Raspberry Pi**.

---

## 1. Architektura fizyczna i sprzętowa (1 TV = 1 RPi)

* **Platforma:** Raspberry Pi 4 Model B (4 GB RAM) — po jednej niezależnej jednostce na każdy telewizor (`rpi-tv1`, `rpi-tv2`).
* **Montaż:** Płytka w pasywnej, aluminiowej obudowie radiatorowej (bez wentylatora) zamocowana bezpośrednio z tyłu obudowy telewizora (rzep przemysłowy 3M Dual Lock lub uchwyt VESA). Brak kabli sygnałowych pomiędzy telewizorami.
* **Wyjście wideo (`HDMI0`):** Sygnał wyprowadzony wyłącznie z głównego portu **`HDMI0`** (gniazdo położone bezpośrednio obok portu zasilania USB-C) za pomocą krótkiego, elastycznego przewodu `microHDMI → HDMI` (30–50 cm) zabezpieczonego opaską przed wyłamaniem.
* **Zasilanie:** Dedykowany zasilacz **USB-C 5,1 V / 3 A** (lub przetwornica 12 V → USB-C PD 3 A) wpięty bezpośrednio w zasilanie danego stanowiska TV. *Zabrania się zasilania RPi 4 z portu USB w telewizorze (ryzyko under-voltage i restartów).*
* **Łączność:** Wi-Fi 5 GHz (802.11ac) z routerem sztabowym + opcjonalnie skrętka Gigabit Ethernet w trudnych warunkach zakłóceń RF.

---

## 2. Konfiguracja bazowa systemu (Raspberry Pi OS Lite 64-bit)

### 2.1. Wymuszenie rozdzielczości Full HD (`1920x1080@60Hz`)
Nawet w przypadku podłączenia telewizora 4K wyjście wideo musi być na sztywno ograniczone do **1080p**, aby zachować pełną płynność renderowania mapy wektorowej MapLibre GL (60 kl./s) i niskie zużycie pamięci GPU.

W pliku `/boot/firmware/cmdline.txt` (w tej samej linii, oddzielone spacją) należy dopisać:
```text
video=HDMI-A-1:1920x1080M@60D
```

### 2.2. Minimalny stos graficzny (`cage` + `chromium`)
System działa bez pełnego środowiska pulpitowego (brak narzutu LXDE/XFCE/Wayfire). Wykorzystywany jest pojedynczy kompozytor Wayland **`cage`**, uruchamiający wyłącznie jedno okno przeglądarki Chromium na pełnym ekranie oraz blokujący wygaszanie ekranu (DPMS).

Wymagane pakiety:
```bash
sudo apt update && sudo apt install -y --no-install-recommends \
  cage \
  chromium \
  fonts-dejavu \
  zram-tools
```

### 2.3. Automatyczne logowanie i start Kiosku (`systemd`)
1. W `sudo raspi-config` → *System Options → Boot / Auto Login* ustawić **Console Autologin**.
2. W katalogu domowym użytkownika (np. `/home/sar/.bash_profile`) dodać uruchamianie kompozytora przy starcie na lokalnej konsoli (`tty1`):

```bash
if [ -z "$WAYLAND_DISPLAY" ] && [ "$(tty)" = "/dev/tty1" ]; then
  exec cage -s -- chromium \
    --kiosk \
    --noerrdialogs \
    --disable-infobars \
    --disable-session-crashed-bubble \
    --check-for-update-interval=31536000 \
    --disk-cache-size=1 \
    --enable-features=VaapiVideoDecoder \
    --autoplay-policy=no-user-gesture-required \
    "http://<IP serwera>/tv/<klucz>"
fi
```
*(Drugie stanowisko `rpi-tv2` ma własny adres z własnym kluczem).*

---

## 3. Odporność na nagłe odcięcie zasilania (`zram` + `OverlayFS`)

W warunkach polowych po zakończeniu akcji zasilanie stanowisk jest odcinane bezpośrednio na listwie bez procedury `shutdown`. Aby wyeliminować ryzyko uszkodzenia systemu plików na karcie microSD:

1. **Konfiguracja `zram` (kompresja pamięci RAM):**
   W pliku `/etc/default/zramswap` ustawić:
   ```text
   ALGO=lz4
   PERCENT=50
   ```
   Utrzymuje stały zapas pamięci operacyjnej przy włączonym systemie plików Read-Only oraz wyłączonym cache dyskowym Chromium (`--disk-cache-size=1`).

2. **Włączenie trybu Read-Only (`OverlayFS`):**
   Po zakończeniu konfiguracji sieci Wi-Fi, nazwy hosta (`rpi-tv1` / `rpi-tv2`) oraz adresu startowego należy włączyć ochronę karty SD:
   * Uruchomić `sudo raspi-config` → *Performance Options → Overlay File System*.
   * Wybrać **Yes** dla włączenia nakładki OverlayFS oraz **Yes** dla zabezpieczenia partycji rozruchowej (`/boot/firmware`) przed zapisem.
   * Zrestartować urządzenie. Od tego momentu system operacyjny ładuje się do pamięci RAM i jest w 100% odporny na nagłe odcięcie prądu.

---

## 4. Wymagania po stronie serwera (ThinkCentre M75q G2)

* **Protokół HTTP dla widoków TV:** Serwer Caddy musi udostępniać ścieżki `/tv1` i `/tv2` po zwykłym **HTTP** (`http://10.10.0.10/tv1`), bez przekierowania na HTTPS z lokalnym certyfikatem (zapobiega zatrzymaniu Chromium na ekranie ostrzeżenia bezpieczeństwa w trybie Kiosk).
* **Zdalne sterowanie treścią przez WebSocket (`ws://10.10.0.10/ws/tv`):**
  * Widoki `/tv1` i `/tv2` utrzymują stałe połączenie WebSocket z backendem FastAPI i automatycznie wznawiają je po ewentualnym restarcie serwera.
  * Planista z poziomu własnego panelu może w czasie rzeczywistym przełączać układ wybranego stanowiska TV (np. przełączenie z mapy ogólnej na podgląd termowizyjny WebRTC z drona po wykryciu anomalii) bez ingerencji fizycznej w Raspberry Pi.