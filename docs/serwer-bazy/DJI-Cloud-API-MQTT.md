# DJI Cloud API — Specyfikacja komunikacji MQTT dla serwera SAR

> Źródło: opracowanie z Gemini, przekazane 7.12.2026. **Niezweryfikowane** — przed implementacją sprawdzić z oficjalną dokumentacją DJI Cloud API (developer.dji.com) dla posiadanego sprzętu (nazwy metod, klucze ładunków np. `81-0-0`, obsługa Pilot 2 jako bramki). Wracamy do tego przy serwerze bazy (RPi), gdy będzie sprzęt.

Dokument opisuje architekturę tematów, strukturę komunikatów JSON oraz główne przepływy operacyjne (telemetria, stożek kamery FOV, transmisja wideo na żywo, misje WPML) dla integracji floty bezzałogowej (**DJI Dock 3 + Matrice 4TD**, **Matrice 300 RTK**, **Mavic 3 Enterprise/Thermal**) z lokalnym serwerem sztabowym.

---

## 1. Model urządzeń: `{gateway_sn}` vs `{device_sn}`

W ekosystemie DJI statek powietrzny **nie łączy się bezpośrednio** z brokerem MQTT — pośredniczy w tym urządzenie brzegowe (**Gateway**), które tłumaczy łączność radiową OcuSync na pakiety MQTT wysyłane do lokalnego brokera (Mosquitto):

* **`{gateway_sn}` (Numer seryjny bramki):**
  * Zestaw autonomiczny: **DJI Dock 3** (lub **DJI O4 Ground Station** pracująca w trybie Gateway).
  * Zestawy ręczne: kontroler **DJI RC Plus / Smart Controller** z aplikacją **DJI Pilot 2** (Matrice 300 RTK, Mavic 3 Enterprise/Thermal).
* **`{device_sn}` (Numer seryjny urządzenia docelowego):**
  * Numer seryjny samego drona (**Matrice 4TD**, **Matrice 300 RTK**, **Mavic 3T**) — dla tematów telemetrii lotu i gimbala.
  * Numer seryjny samego **Docka 3** lub **kontrolera** — dla parametrów stacji bazowej (stacja pogodowa Docka, stan pokrywy, stan zasilania).

> **Wskazówka implementacyjna:** Backend nie powinien zapisywać numerów seryjnych na sztywno. Po pierwszym połączeniu z brokerem bramka zgłasza swoją topologię na temacie `sys/product/{gateway_sn}/status` metodą `update_topo`, przekazując tablicę `sub_devices` z numerem `sn` podpiętego drona.

---

## 2. Wspólna koperta komunikatu JSON

Każda ramka publikowana na dowolnym temacie DJI Cloud API posiada jednolitą strukturę nadrzędną:

```json
{
  "tid": "550e8400-e29b-41d4-a716-446655440000",
  "bid": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "timestamp": 1796589600123,
  "gateway": "DOCK3_SERIAL_NUMBER",
  "method": "nazwa_metody_lub_zdarzenia",
  "data": {}
}
```

* **`tid` (Transaction ID):** Unikalny UUID pojedynczego żądania. Odpowiedź urządzenia na temacie `*_reply` zwraca dokładnie ten sam `tid`, co pozwala dopasować wynik wykonania komendy do konkretnego zapytania RPC.
* **`bid` (Business ID):** UUID procesu biznesowego łączący kilka powiązanych komunikatów w jedną operację (np. przygotowanie misji WPML + uruchomienie lotu + zdarzenia postępu).
* **`timestamp`:** Znacznik czasu Unix w milisekundach (wymaga zsynchronizowanego lokalnego serwera NTP `chrony` + GPS na serwerze).

---

## 3. Hierarchia tematów MQTT (`sys/` oraz `thing/`)

Tematy dzielą się na warstwę zarządzania sesją (`sys/`) oraz model właściwy urządzenia (`thing/`):

| Wzorzec tematu MQTT | Kierunek | Rola i zawartość pakietów |
| :--- | :--- | :--- |
| **`sys/product/{gateway_sn}/status`**<br>**`sys/product/{gateway_sn}/status_reply`** | Urządzenie → Serwer<br>Serwer → Urządzenie | **Rejestracja i topologia (`update_topo`):** Wysyłane po zalogowaniu bramki oraz przy każdym włączeniu/wyłączeniu drona w Docku lub sparowaniu z kontrolerem. Serwer **musi** odpowiedzieć na `status_reply` kodem `result: 0`, inaczej bramka nie uruchomi wysyłki telemetrii. |
| **`thing/product/{device_sn}/osd`** | Urządzenie → Serwer | **Ciągła telemetria (`pushMode = 0`):** Wysyłana cyklicznie (domyślnie co 0,5–2 s). Dla drona zawiera pozycję WGS84 (`latitude`, `longitude`), wysokość elipsoidalną (`height`), prędkości, kurs (`attitude_head`), stan baterii oraz zagnieżdżone dane gimbala i kamery. Dla Docka 3 zawiera pogodę, stan pokrywy (`cover_state`) i etap misji. |
| **`thing/product/{device_sn}/state`** | Urządzenie → Serwer | **Zmiany stanu (`pushMode = 1`):** Wysyłane wyłącznie w chwili zmiany parametru — np. tryb lotu (`mode_code`), zamontowane kamery (`payloads`), wersja firmware, limity strefy lotu. |
| **`thing/product/{gateway_sn}/services`**<br>**`thing/product/{gateway_sn}/services_reply`** | Serwer → Urządzenie<br>Urządzenie → Serwer | **Wykonywanie komend (RPC):** Główny kanał sterowania z mapy — start transmisji wideo (`live_start_push`), wgrywanie i start misji WPML (`flighttask_prepare`, `flighttask_execute`), powrót do bazy (`return_home`), skierowanie kamery na punkt (`camera_aim`). |
| **`thing/product/{gateway_sn}/events`**<br>**`thing/product/{gateway_sn}/events_reply`** | Urządzenie → Serwer<br>Serwer → Urządzenie | **Zdarzenia asynchroniczne:** Raporty postępu lotu autonomicznego (`flighttask_progress`), komunikaty diagnostyczne HMS, ostrzeżenia stref GEO. Gdy pole `need_reply` ma wartość `1`, serwer musi odesłać potwierdzenie na `events_reply`. |
| **`thing/product/{gateway_sn}/requests`**<br>**`thing/product/{gateway_sn}/requests_reply`** | Urządzenie → Serwer<br>Serwer → Urządzenie | **Zapytania od urządzenia:** Dron lub Dock odpytuje serwer np. o lokalne dane konfiguracyjne lub parametry uploadu mediów. |
| **`thing/product/{gateway_sn}/property/set`**<br>**`thing/product/{gateway_sn}/property/set_reply`** | Serwer → Urządzenie<br>Urządzenie → Serwer | **Zdalna zmiana ustawień:** Zmiana parametrów zapisywalnych (`rw`), np. wysokości powrotu `rth_altitude`, limitu dystansu lub włączenia reflektorów Docka. |
| **`thing/product/{gateway_sn}/drc/down`**<br>**`thing/product/{gateway_sn}/drc/up`** | Serwer → Urządzenie<br>Urządzenie → Serwer | **Direct Remote Control (DRC):** Kanał niskiego opóźnienia do ręcznego sterowania wirtualnymi drążkami lub gimbalem bezpośrednio z ekranu sztabowego. |

---

## 4. Kluczowe przepływy operacyjne dla systemu SAR

### 4.1. Odczyt pozycji i kątów gimbala pod stożek kamery (FOV) na NMT

W pakiecie `thing/product/{drone_sn}/osd` parametry kamery i gimbala są zagnieżdżone pod dynamicznym kluczem identyfikującym ładunek w formacie **`{type}-{subtype}-{gimbalindex}`** (np. `"81-0-0"` dla Matrice 4TD lub `"53-0-0"` dla H20T na Matrice 300):

```json
{
  "latitude": 49.822451,
  "longitude": 19.044812,
  "height": 485.4,
  "elevation": 80.0,
  "attitude_head": 135.2,
  "81-0-0": {
    "gimbal_pitch": -45.0,
    "gimbal_yaw": 135.2,
    "gimbal_roll": 0.0,
    "zoom_factor": 2.0,
    "thermal_zoom_factor": 1.0
  }
}
```

* **`height`:** Wysokość względem elipsoidy **WGS84** (przed przecięciem z polskim NMT `EPSG:2180` / PL-EVRF2007-NH wymaga odjęcia undulacji geoidy $N \approx 29\text{–}44\text{ m}$).
* **Parser uniwersalny:** Backend powinien dynamicznie wyszukać w obiekcie `data` podklucz zawierający pole `gimbal_pitch`, dzięki czemu jeden moduł obsłuży wszystkie modele dronów DJI.

---

### 4.2. Uruchomienie podglądu wideo na żywo do MediaMTX (`live_start_push`)

Aby skierować strumień z kamery termowizyjnej lub dziennej na lokalny serwer mediów MediaMTX, backend wysyła żądanie RPC na `thing/product/{gateway_sn}/services`:

```json
{
  "tid": "uuid-v4",
  "bid": "uuid-v4",
  "timestamp": 1796589600500,
  "method": "live_start_push",
  "data": {
    "url_type": 1,
    "url": "rtmp://10.10.0.10:1935/live/matrice4td",
    "video_id": "{drone_sn}/81-0-0/infrared-0",
    "video_quality": 2
  }
}
```

* **`url_type`:** `1` dla protokołu **RTMP** (odbieranego przez MediaMTX i udostępnianego dalej jako WebRTC do przeglądarek w sztabie) lub `4` dla bezpośredniego WebRTC.
* **`video_id`:** Format `{device_sn}/{camera_index}/{video_index}`:
  * `infrared-0` — kanał kamery termowizyjnej,
  * `normal-0` — kanał kamery dziennej (szerokokątnej/zoom).
* **`video_quality`:** `0` (adaptacyjna), `1` (płynna), `2` (SD), `3` (HD). W trudnym terenie o słabszym zasięgu OcuSync zalecane jest wymuszenie `2` lub `0`.

---

### 4.3. Zdalne wgrywanie i uruchamianie misji WPML (`.kmz`)

1. **Przygotowanie pliku:** Backend generuje archiwum `.kmz` (zawierające `wpmz/template.kml` oraz `wpmz/waylines.wpml` z profilowaniem wysokości na bazie NMT), zapisuje je w katalogu udostępnianym lokalnie po HTTP (np. `http://10.10.0.10/missions/sektor_A1.kmz`) i oblicza sumę kontrolną **MD5**.
2. **Wysłanie zlecenia (`flighttask_prepare`):** Publikacja na `thing/product/{gateway_sn}/services`:
   * `file.url`: lokalny adres HTTP pliku `.kmz`,
   * `file.fingerprint`: skrót MD5 pliku `.kmz`,
   * `flight_id`: unikalny UUID zadania lotniczego,
   * `execute_time`: znacznik czasu startu (ms),
   * `wayline_precision_type`: `1` (wysoka precyzja RTK),
   * `exit_wayline_when_rc_lost`: `0` (kontynuacja skanowania sektora po chwilowym zaniku łączności radiowej w dolinie).
3. **Pobranie i gotowość:** Dock 3 pobiera `.kmz` po sieci lokalnej, otwiera pokrywę i zgłasza status gotowości na temacie `events` (`method: "flighttask_progress"`).
4. **Start misji (`flighttask_execute`):** Backend publikuje na `services` metodę `flighttask_execute` z tym samym `flight_id`, inicjując autonomiczny start i realizację lotu w pełni offline.
## ADS-B i Remote ID z dronów DJI — sprawdzone 12.12.2026

- **Dock 3 (Cloud API):** zdarzenie `airsense_warning` na `thing/product/{gateway_sn}/events` — lista samolotów z ADS-B widzianych przez drona:
  `icao`, `warning_level` (0 = brak zagrożenia … 4), `latitude`, `longitude`, `altitude` (+ `altitude_type`), `heading`, `relative_altitude`, `vert_trend`, `distance`.
  Serwer bazy może to pokazywać na mapie dowódcy bez dodatkowego sprzętu — ale tylko gdy dron z Docka jest włączony/w locie i w jego zasięgu.
- **Matrice 4T przez Pilot 2 (Cloud API):** w dokumentacji brak listy samolotów; jest tylko stan drona `mode_code` z wartością „ADS-B” (unik).
- **Wtyczka do Pilot 2 (DJI Pilot Plugin, od 30.11.2026):** aplikacja Android na MSDK V5 w trybie `SDKLinkMode.REMOTE_PILOT`; klucze MSDK jak w zwykłej aplikacji,
  więc `FlightControllerKey.KeyAirSenseSystemInformation` → `AirSenseAirplaneState` (ICAO, pozycja, kurs, odległość, poziom ostrzeżenia) da się czytać i wysyłać do MeSAR.
  Drony: wg DJI Matrice 5T, 4E/4T, 4D/4TD, 400 (tabela zgodności w dokumentacji na start miała tylko M5T). **Matrice 300 — nie.**
  Wymaga App Key z DJI Developer Center i aktywacji przez internet przy pierwszym uruchomieniu; publikacja w App HUB po przeglądzie DJI.
  Wtyczka umie też wkładać trasy do biblioteki tras Pilot 2 i rysować obszary na mapie Pilot 2 — możliwa droga misji MeSAR bez pendrive'a i bez serwera.
- **Remote ID obcych dronów:** ani Cloud API, ani MSDK nie udostępniają odbieranych sygnałów RID — zostaje nasz odbiornik ESP32 (Remote ID).
- Wniosek: odbiornik ADS-B przy bazie (Nooelec + filtr) nadal zalecany — działa bez drona w powietrzu i widzi szerzej; ADS-B z drona jako uzupełnienie.
