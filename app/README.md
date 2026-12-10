# MeSAR — aplikacja (MVP)

Jedna aplikacja dla ratownika (telefon) i dowódcy (tablet). Rola wybierana w Menu: **Dowódca (wóz)** = ID 0, **Ratownik R1–R6** = ID 1–6.
Capacitor (Android + iOS) i wersja przeglądarkowa (Chrome z Web Bluetooth).

## Co działa w MVP
- Połączenie z radiem MeshCore **companion (Bluetooth)** — rdzeń z MeshSpeed (`ble.js`, `protocol.js`, `util.js`).
- Kanał akcji: dodawany do radia automatycznie (domyślnie `#mesar-test`; prywatny — nazwa + klucz 32 hex).
- Ramki SAR z `docs/PROTOKOL-SAR.md` (`sarproto.js`). Od 10.12.2026 przez radio jako GRP_DATA kanału akcji (typ danych FF50–FF5F, wymaga firmware MeSAR 0.13.0+); wewnątrz aplikacji i przez internet jako tekst `§` + base64url.
- **Dowódca:** utworzenie akcji (baza = pozycja GPS), mapa z obsadą i listą (status, kiedy słyszany, bateria, hopy), apel z raportem braków, rysowanie sektora (3–5 narożników) i przydział Z1/Z2, statusy sektorów, dziennik, przyjmowanie SOS, automatyczne potwierdzanie meldunków.
- **Ratownik:** dołączenie do akcji, pozycja z GPS telefonu (co 30–120 s i po ruchu > 20 m), statusy zespołu, meldunki z opisem i stanem potwierdzenia (3 próby co 20 s), prowadzenie do punktu (kompas), SOS przytrzymaniem 2 s (co 30 s do potwierdzenia, potem co 2 min), odwołanie przytrzymaniem 3 s, automatyczna odpowiedź na apel w slocie ID × 3 s.
- Motyw **noc (A)** i **dzień (B)**, automatycznie wg wschodu/zachodu słońca dla pozycji GPS albo ręcznie. Ekran SOS zawsze ciemny.
- **Tryb demo** (Menu → Tryb demo): symulowana obsada bez radia — do pokazów i testów.

## Jeszcze nie ma (kolejne etapy)
- Mapy offline (teraz kafelki OpenStreetMap z internetu), pokrycie terenu i luki, raport PDF/GPX.
- Śledzenie w tle (wtyczka background-geolocation), powiadomienia systemowe.
- Ramki sterujące z podpisem dowódcy, tryb akcji i region SAR w firmware.
- Konfiguracja kanału i roli z kodu QR.

## Testy
- `node tests/sarproto.test.mjs` — kodek ramek (12 testów).
- `python3 tests/smoke_demo.py` — test dymny w Chromium (ratownik i dowódca, noc i dzień, meldunek z ACK, SOS z ACK, apel); zrzuty w `tests/out/`.

## Budowanie
- **APK (testowe):** GitHub → Actions → „Zbuduj APK MeSAR” → Run workflow → APK w Artifacts.
- **Przeglądarka:** wystarczy wgrać folder `www/` na serwer (HTTPS) i otworzyć w Chrome.

## Pozycja i śledzenie w tle

Menu → **Pozycja**: `Auto` (GPS Wio, gdy ma fix, inaczej telefon), `GPS Wio`, `Telefon`.

- **Telefon w tle** — wtyczka `@capgo/background-geolocation`. Android pokazuje stałe powiadomienie „MeSAR — akcja”, iOS wymaga zgody na lokalizację **„Zawsze”** (Ustawienia → MeSAR → Lokalizacja). Ślad zapisuje się też natywnie (pod raport po akcji).
- **GPS Wio** — aplikacja co 10 s prosi radio o własną telemetrię (CMD 39 → PUSH 0x8B, LPP typ 136, ok. 11 m rozdzielczości). Jeśli GPS w radiu jest wyłączony, w Menu pojawia się przycisk „Włącz GPS w radiu” (zmienna `gps:1`). Ramki POS z GPS radia mają flagę `RADIO_GPS`.
- Wio musi mieć widok nieba: szelka plecaka albo ramię kurtki, antena w górę. W kieszeni lub plecaku lepszy jest GPS telefonu.
- Nawet w trybie „GPS Wio” telefon śledzi się w tle, bo tylko to utrzymuje aplikację aktywną przy wygaszonym ekranie.
