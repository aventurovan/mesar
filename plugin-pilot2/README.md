# Wtyczka MeSAR do DJI Pilot 2

Osobna aplikacja Android dla aparatury DJI (RC Plus 2 Enterprise), uruchamiana przez DJI Pilot 2 jako wtyczka (MSDK V5, `SDKLinKMode.REMOTE_PILOT`).
Plan i etapy: `docs/WTYCZKA-PILOT2.md`. Kod jest własny (próbki DJI tylko do nauki — licencja DJI).

## Etap 1 (12.12.2026)
- Parowanie: dowódca w MeSAR → mapa → BSP → „Sparuj aparaturę” → kod 16 znaków; pilot wpisuje go we wtyczce (sprawdzenie `GET api.mesar.pl/plug?t=`).
- Usługa w tle (`LinkService`, foreground, typ dataSync) wysyła `POST api.mesar.pl/plug` — co 2 s w locie, co 10 s na ziemi:
  `tel` (pozycja, wysokość nad startem i n.p.m., prędkość, kurs, bateria, gimbal, satelity, punkt startu, model, nr seryjny),
  `laser` (punkt celu z dalmierza — ponawiany, aż serwer przyjmie), `adsb` (DJI AirSense: ICAO, pozycja, wysokość, kurs, poziom ostrzeżenia 0–4, odległość).
- Klucz kanału grupy nie trafia do wtyczki; serwer trzyma dane jawnie 48 h bez nazw (nazwa aparatury jest tylko u dowódcy).

## Budowanie
GitHub Actions `plugin-pilot2.yml`: po zmianie tylko kompilacja; APK do pobrania tylko z ręcznego uruchomienia z `apk = true`.
App Key: sekret `DJI_PLUGIN_KEY` (DJI Developer Center → Apps → Create App, Mobile SDK, Android, pakiet **`pl.mesar.pilot`** — nie zmieniać).
Podpis: `test.keystore` (klucz testowy, tylko do instalacji lokalnej; dzięki stałemu kluczowi nowa wersja instaluje się na starą).

## Instalacja na aparaturze (testy)
Tryb dewelopera na aparaturze → USB → `adb install -r MeSAR-Pilot2-wtyczka.apk`. Pierwsze uruchomienie wymaga internetu (aktywacja SDK DJI).
Wtyczki obsługują Matrice 4T/4TD (Matrice 300 — nie); zgodność z Pilot 2 dla M4T trzeba sprawdzić na sprzęcie.
