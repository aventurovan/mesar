# CLAUDE.md — Specyfikacja Architektoniczna Serwera Sztabowego SAR (`MeSAR`)

> Źródło: opracowanie z Gemini (pisane jako CLAUDE.md dla serwera), przekazane 7.12.2026. **Plan na później, niezweryfikowany.** Sprzęt serwera (Lenovo ThinkCentre M75q G2) to wybór Pawła — potwierdzone 7.12.2026. Ustalone 7.12.2026: serwer **obsługuje obecną aplikację MeSAR** (ta sama PWA, lokalnie, bez internetu — nie nowa aplikacja w React) i jest **zasilany z 230 V przez UPS** (nie z przetwornicy wprost). Różnice względem obecnego MeSAR do rozstrzygnięcia przy budowie: (1) obecna aplikacja to PWA w czystym JS + MapLibre/Leaflet — tu React/TypeScript/Vite i backend FastAPI; zakładamy, że serwer obsłuży **tę samą** aplikację MeSAR, nie nową; (2) MeSAR nie pokazuje POD, a POA/strefy liczy tylko SARIA (decyzja) — zostaje; (3) dochodzą nowe rzeczy: ADS-B 1090 MHz (Nooelec + filtr SAW), GPS VK-162 + NTP (chrony), PostGIS/TimescaleDB, rzutowanie stożka kamery drona na NMT, misje WPML z NMT; (4) radio USB bazy przez serwer (`/dev/lora`) — zgodne z planem z 5.12.2026 (odświeżenie strony nie zrywa radia). Powiązane: RPi-TV-kiosk.md, DJI-Cloud-API-MQTT.md.

## 1. Cel systemu i architektura nadrzędna (Offline-First)

Lokalny system dowodzenia, telemetrii i planowania poszukiwań (**MeSAR**) pracujący w pojeździe sztabowym (ICP — *Incident Command Post*) w trybie **100% offline**, bez zależności od zewnętrznej chmury i dostępu do internetu.

### Podział odpowiedzialności
* **Platforma SARIA (zewnętrzna / warstwa strategiczna):** Planowanie strategiczne akcji, podział terenu na sektory, analiza prawdopodobieństwa (POA/POD), zarządzanie incydentem. Synchronizacja dwukierunkowa przez REST API wyłącznie wtedy, gdy wóz ma łączność WAN (Starlink / GSM); w trybie offline zmiany są kolejkowane lokalnie.
* **Serwer ThinkCentre M75q G2 (lokalny / warstwa taktyczna):**
  * Akwizycja telemetrii w czasie rzeczywistym: zespoły naziemne (**MeshCore LoRa 868 MHz**), flota dronowa (**DJI Cloud API**), ruch lotniczy (**ADS-B 1090 MHz** oraz **Remote ID**).
  * Obliczenia przestrzenne 3D: rzutowanie stożka kamery drona (FOV) na numeryczny model terenu (**GUGiK NMT**) w czasie rzeczywistym.
  * Generowanie misji autonomicznych **WPML (`.kmz`)** z profilowaniem wysokości nad terenem (*Terrain Follow*) na podstawie lokalnego NMT.
  * Routing wideo niskiego opóźnienia (**RTMP → WebRTC** przez MediaMTX).
  * Dystrybucja widoku taktycznego na stanowisko planisty oraz dwa niezależne telewizory sztabowe (`/tv1`, `/tv2`).

---

## 2. Warstwa sprzętowa i system operacyjny serwera

* **Jednostka centralna:** Lenovo ThinkCentre M75q Gen 2 (AMD Ryzen 3 5300GE, 16 GB RAM, 256 GB NVMe SSD), zasilanie z przetwornicy 230 V w pojeździe, stały adres IP **`10.10.0.10`** (Gigabit Ethernet do routera sztabowego).
* **System operacyjny:** Ubuntu Server 24.04 LTS.
* **Stałe dowiązania urządzeń USB (`udev` — `/etc/udev/rules.d/99-sar-devices.rules`):**
  * (wycofany 21.12.2026 — pozycję wozu podaje GPS przekaźnika LoRa) `/dev/gps` — odbiornik GNSS **VK-162** (u-blox 7, `idVendor=="1546"`, `idProduct=="01a7"`) na podszybiu. Zasila `gpsd` (`GPSD_OPTIONS="-n"`) oraz `chrony` jako lokalny serwer czasu NTP (Stratum 1/2) dla sieci sztabowej, kontrolerów DJI i logów Remote ID, a także wyznacza pozycję bazy ICP.
  * `/dev/lora` — lokalny węzeł bramkowy USB (**MeshCore Companion / Bridge**, nRF52840 / ESP32) wpięty w tylny port serwera. Odbiera pakiety z autonomicznego przemiennika dachowego (**RPT MeshCore 868 MHz** ze wzmacniaczem dwukierunkowym 1 W / 30 dBm, zasilanego z 12 V przez dwie filtrowane przetwornice Step-Down i aktualizowanego bezprzewodowo po BLE OTA bez kabla USB).
  * `/dev/sdr_adsb` — odbiornik **Nooelec NESDR SMArt v5** (`100701`, tuner R820T2, TCXO 0,5 ppm) + **pasywny filtr pasmowy SAW 1090 MHz** (ochrona przed przesterowaniem od dachowego wzmacniacza LoRa 1 W) + zewnętrzna antena ADS-B 1090 MHz.
  * `/dev/rid` — opcjonalny odbiornik **Drone Remote ID** (Wi-Fi / BLE 2,4 GHz) do wykrywania obcych bezzałogowców w strefie działań.

---

## 3. Topologia sieciowa (`10.10.0.0/24`)

| Adres IP | Urządzenie / Rola | Uwagi konfiguracyjne |
| :--- | :--- | :--- |
| `10.10.0.1` | Router sztabowy (LAN + Wi-Fi 5 GHz) | Lokalny DNS, DHCP z rezerwacjami statycznymi |
| `10.10.0.10` | **ThinkCentre M75q G2 (Serwer główny)** | HTTP (`80`), MQTT (`1883`), RTMP (`1935`), WebRTC (`8889`) |
| `10.10.0.21` | **RPi 4 (`rpi-tv1`)** — Telewizor sztabowy 1 | Kiosk `http://10.10.0.10/tv1` (domyślnie mapa sektorów) |
| `10.10.0.22` | **RPi 4 (`rpi-tv2`)** — Telewizor sztabowy 2 | Kiosk `http://10.10.0.10/tv2` (domyślnie podgląd termowizji) |
| `10.10.0.30+` | Bramki DJI (**Dock 3**, **Stacja O4**, **RC Plus / Pilot 2**) | Łączą się lokalnie do `mqtt://10.10.0.10:1883` oraz `rtmp://10.10.0.10:1935` |
| `10.10.0.50+` | Laptopy i tablety planistów / operatorów | Panel dowodzenia `http://10.10.0.10/` |

---

## 4. Architektura usług (Docker Compose)

Wszystkie usługi serwera uruchamiane są w kontenerach Docker (`restart: unless-stopped`) ze wspólną siecią wewnętrzną i wolumenami na dysku NVMe (`/opt/mesar/data/`):

1. **`caddy` (Reverse Proxy & Static Server — port `80`):**
   * Serwuje ruch po **czystym HTTP (`http://10.10.0.10`)** bez wymuszania TLS z samopodpisanym certyfikatem (zapobiega blokowaniu trybu Kiosk na ekranach RPi 4).
   * Routing:
     * `/` → aplikacja frontendowa SPA (React + MapLibre GL).
     * `/tv1`, `/tv2` → dedykowane widoki pełnoekranowe dla telewizorów sztabowych.
     * `/api/*` oraz `/ws/*` → kontener `backend` (FastAPI).
     * `/webrtc/*` oraz `/hls/*` → kontener `mediamtx`.
     * `/tiles/*` → lokalne pliki kafelków mapowych (`.pmtiles` / `.mbtiles`).
     * `/missions/*` → katalog z wygenerowanymi pakietami misji `.kmz` pobieranymi lokalnie przez DJI Dock 3 / Pilot 2.
2. **`postgres` (PostgreSQL 16 + PostGIS + TimescaleDB):**
   * Przechowuje incydenty, sektory poszukiwawcze, ślady GPS ratowników (MeshCore), telemetrię dronów, ślady statków powietrznych (ADS-B / Remote ID), punkty POI/ślady terenowe oraz kolejkę synchronizacji z SARIA.
3. **`mosquitto` (Eclipse Mosquitto MQTT Broker — port `1883`):**
   * Obsługuje komunikację **DJI Cloud API** (`sys/product/{gateway_sn}/status`, `thing/product/{device_sn}/osd`, `services`, `events` — szczegóły w `dji_cloud_api_mqtt.md`).
4. **`mediamtx` (Serwer strumieniowania wideo — porty `1935` RTMP, `8554` RTSP, `8889` WebRTC):**
   * Przyjmuje strumienie RTMP wypychane z DJI Dock 3 / Stacji O4 / DJI Pilot 2 (`live_start_push`) i udostępnia je przez **WebRTC** z minimalnym opóźnieniem bezpośrednio w przeglądarkach na `/tv1`, `/tv2` i laptopie planisty.
5. **`readsb` (Dekoder ADS-B 1090 MHz):**
   * Korzysta z `/dev/sdr_adsb` (Nooelec NESDR SMArt v5) i udostępnia aktualny stan statków powietrznych (`aircraft.json` / strumień Beast TCP) dla backendu.
6. **`backend` (Python 3.12 + FastAPI + AsyncIO):**
   * Szczegółowy zakres modułów opisany w sekcji 5.

---

## 5. Moduły backendu (`FastAPI` + zadania w tle)

### A. Mostek DJI Cloud API (`services/dji_mqtt.py`)
* Subskrybuje `sys/product/+/status` oraz `thing/product/+/+`.
* Automatycznie odpowiada na `update_topo` (`status_reply` z `result: 0`) i rejestruje powiązanie `{gateway_sn}` ↔ `{drone_sn}` w pamięci i bazie.
* Dynamicznie parsuje zagnieżdżone klucze ładunków w `osd` (format `{type}-{subtype}-{gimbalindex}`, np. `81-0-0` dla Matrice 4TD, `53-0-0` dla H20T na M300), wyciągając `gimbal_pitch`, `gimbal_yaw`, `gimbal_roll` oraz współczynnik przybliżenia (`zoom_factor` / `thermal_zoom_factor`).
* Wystawia endpointy REST do sterowania flotą: start/stop strumienia wideo (`live_start_push` / `live_stop_push`), wysyłka i uruchomienie misji (`flighttask_prepare` + `flighttask_execute`), powrót do bazy (`return_home`), wskazanie punktu kamerą (`camera_aim`).

### B. Silnik GIS i rzutowanie stożka kamery na NMT (`services/gis_engine.py`)
* Korzysta z lokalnych danych **GUGiK** zapisanych na NVMe:
  * **NMT** (Numeryczny Model Terenu w formacie GeoTIFF, rozdzielczość 1 m / 5 m) obsługiwany przez `rasterio` / `GDAL`.
  * **BDOT10k** (drogi, ścieżki leśne, cieki wodne, zabudowa, granice lasów) skompilowany do formatu wektorowego `.pmtiles` + warstwy cieniowania terenu (*hillshade*) i poziomic.
* **Rzutowanie FOV 3D (*Raycasting* na NMT):** Na podstawie pozycji WGS84 drona, wysokości elipsoidalnej (`height`), kątów gimbala (`pitch`, `yaw`, `roll`) oraz kąta widzenia obiektywu (DFOV/HFOV/VFOV z uwzględnieniem aktualnego zoomu) wyznacza przecięcie 4 promieni narożnych kadru z powierzchnią NMT. Zwraca wielokąt GeoJSON rzeczywistego obszaru widzianego przez kamerę na zboczu góry.
* **Generator misji WPML (`.kmz`):** Dla wskazanego sektora (wielokąta) generuje siatkę przelotów (*lawnmower*), próbkuje wysokość terenu z NMT dla każdego punktu trasy (*Terrain Follow*), pakuje strukturę `wpmz/template.kml` + `wpmz/waylines.wpml` do archiwum `.kmz` w katalogu `/missions/` i oblicza skrót MD5 (`fingerprint`).

### C. Akwizycja MeshCore LoRa (`services/meshcore_worker.py`)
* Odczytuje ramki z `/dev/lora` (lokalny węzeł USB współpracujący z dachowym przekaźnikiem RPT 1 W).
* Dekoduje identyfikatory zespołów/ratowników, pozycje GPS, poziom baterii węzłów oraz sygnały alarmowe (SOS), zapisuje ślady w PostGIS i rozgłasza zmiany na żywo przez WebSocket.

### D. Monitor przestrzeni powietrznej ADS-B & Remote ID (`services/airspace_worker.py`)
* Odpytuje dane z kontenera `readsb` (1090 MHz) oraz opcjonalnego odbiornika Remote ID.
* Wykrywa statki powietrzne (w tym śmigłowce LPR, Policji, GOPR/TOPR, wojskowe) w promieniu zdefiniowanym wokół strefy działań (np. 15 km) i emituje ostrzeżenie kolizyjne dla operatorów dronów w sztabie.

### E. Kontroler ekranów sztabowych (`/ws/tv`) oraz synchronizacja SARIA
* Utrzymuje połączenia WebSocket z przeglądarkami Kiosk na `rpi-tv1` i `rpi-tv2`. Umożliwia planiście zdalne przełączanie układu na wybranym telewizorze (np. `MAP_ONLY`, `THERMAL_FULLSCREEN`, `SPLIT_MAP_VIDEO`, `AIRSPACE_ALERT`).
* Worker `saria_sync.py` buforuje lokalne zdarzenia i wypycha je do API SARIA po odzyskaniu łączności WAN, pobierając zaktualizowane sektory poszukiwań.

---

## 6. Struktura katalogów projektu na serwerze (`/opt/mesar`)

```text
/opt/mesar/
├── CLAUDE.md                 # Niniejsza specyfikacja architektury serwera
├── dji_cloud_api_mqtt.md     # Specyfikacja tematów i ramek MQTT DJI Cloud API
├── rpi_kiosk.md              # Instrukcja konfiguracji terminali TV na RPi 4
├── docker-compose.yml        # Definicja usług: caddy, postgres, mosquitto, mediamtx, readsb, backend
├── caddy/
│   └── Caddyfile             # Routing HTTP na porcie 80 (SPA, /tv1, /tv2, /api, /ws, /webrtc, /tiles, /missions)
├── mosquitto/
│   └── config/mosquitto.conf # Konfiguracja brokera MQTT (port 1883, brak wymuszania TLS w sieci LAN)
├── mediamtx/
│   └── mediamtx.yml          # Konfiguracja wejścia RTMP (1935) i wyjścia WebRTC (8889)
├── backend/
│   ├── Dockerfile
│   ├── pyproject.toml
│   └── app/
│       ├── main.py           # Punkt wejścia FastAPI + uruchamianie workerów AsyncIO
│       ├── api/              # Endpointy REST (drony, misje, sektory, telewizory, eksport GPX)
│       ├── ws/               # Huby WebSocket (/ws/telemetry, /ws/tv)
│       ├── services/
│       │   ├── dji_mqtt.py
│       │   ├── gis_engine.py
│       │   ├── wpml_builder.py
│       │   ├── meshcore_worker.py
│       │   ├── airspace_worker.py
│       │   └── saria_sync.py
│       └── models/           # Modele SQLAlchemy / GeoAlchemy2 (PostGIS)
├── frontend/                 # Aplikacja React + TypeScript + Vite + Tailwind + MapLibre GL
│   └── src/
│       ├── pages/
│       │   ├── PlannerDashboard.tsx  # Widok główny dla planisty (mapa + sterowanie dronami i TV)
│       │   └── TvKioskView.tsx       # Widok dla /tv1 oraz /tv2 (ograniczony maxTileCacheSize)
│       └── components/map/           # Warstwy MapLibre: BDOT10k, NMT, FOV 3D, LoRa, ADS-B, WPML
└── data/                     # Wolumeny trwałe na NVMe (wyłączone z repozytorium Git)
    ├── postgres/             # Baza PostGIS
    ├── tiles/                # Pliki .pmtiles / .mbtiles (BDOT10k, NMT hillshade, ortofotomapa)
    ├── nmt/                  # Rastry wysokościowe GeoTIFF (GUGiK NMT) do raycastingu FOV i WPML
    └── missions/             # Wygenerowane pliki misji .kmz serwowane dla DJI Dock 3 / Pilot 2
```

---

## 7. Zasady implementacyjne dla Claude

1. **Zero zewnętrznych CDN-ów w kodzie frontendu:** Wszystkie biblioteki JS, czcionki, ikony SVG, style MapLibre GL oraz glify/sprite'y muszą być spakowane lokalnie w buildzie Vite (`frontend/dist`) — przeglądarki w sztabie pracują bez dostępu do internetu.
2. **Odporność na brak urządzeń USB przy starcie:** Workery `meshcore_worker.py` oraz `airspace_worker.py` muszą obsługiwać sytuację, w której dany odbiornik USB nie jest chwilowo wpięty (pętla ponownego łączenia z logowaniem ostrzeżenia zamiast przerywania pracy całego kontenera `backend`).
3. **Wydajność na stanowiskach Kiosk (`/tv1`, `/tv2`):** Komponent mapy w trybie TV musi ustawiać ograniczony bufor kafelków (`maxTileCacheSize: 80`) oraz wyłączać zbędne animacje interfejsu, aby utrzymać płynne 60 kl./s na Raspberry Pi 4.
4. **Spójność układów współrzędnych:** Wszystkie dane wymieniane w API, MQTT i WebSocket zapisywać w **WGS84 (`EPSG:4326`)**, natomiast obliczenia geometryczne (odległości w metrach, powierzchnie sektorów, rzutowanie stożka kamery na NMT) wykonywać w układzie metrycznym **PL-1992 (`EPSG:2180`)** lub lokalnym **UTM**.