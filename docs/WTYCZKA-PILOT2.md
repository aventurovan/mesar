# Wtyczka MeSAR do DJI Pilot 2 — plan budowy (12.12.2026)

Makieta zatwierdzona: `docs/makiety/wtyczka-pilot2/`. Decyzje 12.12:
1. Wtyczka wysyła pozycję i telemetrię drona do MeSAR — **tak** (także gdy aparatura nie jest połączona z serwerem bazy).
2. Pilot **tylko potwierdza** zadania i zgłasza znaleziska (bez pisania wiadomości).
3. Obraz na żywo przez wtyczkę — **też** (druga droga obok serwera bazy).
4. Instalacja **tylko lokalnie, do testów** (APK wgrywany na aparaturę), bez publikacji w DJI App HUB.

## Sprzęt
- Matrice 4T z DJI RC Plus 2 Enterprise; Matrice 4TD prowadzony z aparatury. **Matrice 300 — wtyczek nie obsługuje.**
- Tabela zgodności DJI na start zawierała tylko Matrice 5T (Pilot 19.0, MSDK 5.20.1); obsługę M4T trzeba sprawdzić na sprzęcie.

## Technika (z dokumentacji DJI „DJI Pilot Plugin”, MSDK V5 5.20.1+)
- Osobna aplikacja Android (Kotlin, minSdk 24, target 35, tylko `arm64-v8a`), MSDK `com.dji:dji-sdk-v5-aircraft` (+ `-provided` w czasie kompilacji)
  i moduł źródłowy UXSDK (`android-sdk-v5-uxsdk`) dla okien i rysowania; inicjalizacja z `SDKLinKMode.REMOTE_PILOT`.
- Tożsamość wtyczki: `res/xml/dji_open_pilot_plugin.xml` (`dop:name`, `dop:version`, `dop:developer`, `dop:description` — wszystkie wymagane).
- **App Key** z DJI Developer Center (Apps → Create App, typ Mobile SDK, platforma Android).
  Nazwa pakietu musi być identyczna w czterech miejscach — ustalamy **`pl.mesar.pilot`** (nie zmieniać później, Pilot traktuje pakiet jako ID wtyczki).
  Klucz trafia do sekretu GitHub **`DJI_PLUGIN_KEY`** (dodaje użytkownik); pierwsze uruchomienie wtyczki wymaga internetu (aktywacja).
- Możliwości, z których korzystamy: klucze MSDK (pozycja, wysokość, prędkość, kurs, gimbal, bateria, `KeyAirSenseSystemInformation` — ADS-B,
  dalmierz laserowy — pozycja celu), mapa Pilot (warstwy, markery, linie, wielokąty, kliknięcia), AR na obrazie (punkty, linie, wielokąty, okręgi),
  rysowanie na obrazie, okna dialogowe w stylu Pilot (potwierdzenie, wybór), pływające okno wtyczki, przesyłanie plików i biblioteka tras, strumień wideo.

## Łączność z MeSAR
- Etap 1–2: przez serwer MeSAR (api.mesar.pl, przez LTE aparatury albo sieć wozu), na wzór trackerów zewnętrznych (`/ext`, kod parowania od dowódcy):
  dowódca w panelu BSP → „Sparuj aparaturę” → kod; pilot wpisuje kod we wtyczce. Wtyczka wysyła telemetrię, punkt z dalmierza, ADS-B, potwierdzenia,
  znaleziska; dostaje zadanie, sektory, zespoły, LKP, znaleziska i misje (migawka publikowana przez pulpit dowódcy dla tego drona, 48 h jak trackery).
  Klucz kanału grupy **nie** trafia do wtyczki.
- Później: przez serwer bazy w sieci wozu (bez internetu), ten sam protokół.

## Etapy
1. **Szkielet + dane do MeSAR** — ZROBIONE 12.12.2026 (kod się buduje w Actions; test na aparaturze czeka na App Key i sprzęt): projekt, budowanie w GitHub Actions (bez publikacji — APK tylko na prośbę), aktywacja, parowanie kodem,
   telemetria drona, dalmierz, ADS-B → pulpit dowódcy (dron na mapie BSP, samoloty ADS-B na mapie, ostrzeżenie w „Wymaga uwagi”).
2. **Okno wtyczki**: zadanie od dowódcy z „Potwierdź zadanie”, „Znalezisko w celowniku” (okno z rodzajem, miniatura, kolejka bez łącza),
   SOS / pilne.
3. **Mapa i AR**: sektory ze stanem, zespoły, LKP, znaleziska na mapie Pilot i na obrazie z kamery.
4. **Misje**: misje z panelu BSP prosto do biblioteki tras Pilot 2.
5. **Obraz na żywo**: strumień z wtyczki do serwera bazy / MediaMTX (i przez LTE jeden dron w niższej jakości).

Testy na aparaturze: tylko u użytkownika (DJI nie daje symulatora wtyczek bez sprzętu); każdy etap kończy się APK do wgrania przez USB (tryb dewelopera aparatury).

## Etap 1 — jak to działa (12.12.2026)
- Wtyczka: `plugin-pilot2/` (Kotlin; `App` → `Helper.install`, `Drone` — SDK w trybie REMOTE_PILOT i klucze MSDK, `LinkService` — wysyłanie w tle, `MainActivity` — stan i kod).
  Klucze: `KeyAircraftLocation3D`, `KeyTakeoffLocationAltitude`, `KeyAircraftVelocity`, `KeyCompassHeading`, `KeyIsFlying`, `KeyGPSSatelliteCount`, `KeySerialNumber`, `KeyHomeLocation`,
  `BatteryKey.KeyChargeRemainingInPercent`, `GimbalKey.KeyGimbalAttitude`, `CameraKey.KeyLaserMeasureInformation` (cel dalmierza), `FlightControllerKey.KeyAirSenseSystemInformation` (ADS-B).
- Paczka `POST api.mesar.pl/plug`: `{t, tel:{lat,lon,h,agl,alt,spd,dir,vs,bat,gp,gy,sat,plat,plon,fly,model,sn,v}, laser:{lat,lon,alt,dist,at}, adsb:[{icao,lat,lon,alt,hd,lvl,dist,ralt}]}`;
  `agl` = wysokość nad startem (przybliżenie), `plat/plon` = punkt startu. Co 2 s w locie, 10 s na ziemi; punkt dalmierza ponawiany do skutku.
- Pulpit dowódcy: `app/www/js/plugin.js` (opis w docs/APLIKACJA.md, sekcja BSP).
- Do sprawdzenia na sprzęcie: indeks kamery/gimbala M4T (`LEFT_OR_MAIN`), czy Pilot 2 udostępnia AirSense i dalmierz wtyczce, kierunek `yaw` gimbala (względem północy).
