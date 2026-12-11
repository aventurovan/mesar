# Pogoda przez serwer bazy (do wdrożenia razem z serwerem)

Stan 11.12.2026: aplikacja jest gotowa, serwera jeszcze nie ma.

## Co robi aplikacja

Warstwa pogody (`app/www/js/wxmap.js`) pobiera prognozę z Open-Meteo (`https://api.open-meteo.com/v1/forecast?...`).
Gdy to się nie uda i aplikacja jest otwarta z serwera bazy (adres inny niż `*.mesar.pl`, protokół http/https),
wysyła **to samo zapytanie** do serwera bazy:

```
GET {adres bazy}/api/wx/v1/forecast?{te same parametry co do Open-Meteo}
```

Funkcja `baseUrl()` w `wxmap.js`, test `app/tests/wxbase.test.mjs`. Odpowiedź musi mieć format Open-Meteo
(dla wielu punktów tablica obiektów, `timeformat=unixtime`).

Zapytania z aplikacji:
- siatka akcji: 63 punkty (9×7), `hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,temperature_2m,cloud_cover,cape`,
  `models=icon_seamless|ecmwf_ifs025|gfs_seamless`, `wind_speed_unit=ms`, `timeformat=unixtime`, `past_hours=6`, `forecast_hours=48`;
- siatka regionu po oddaleniu mapy: 108 punktów (12×9), te same zmienne;
- meteogram i „porównaj modele”: 1 punkt, `models=icon_seamless,ecmwf_ifs025,gfs_seamless`.

## Co ma robić serwer bazy (FastAPI)

1. `GET /api/wx/v1/forecast` — przekazuje zapytanie do `https://api.open-meteo.com/v1/forecast` przez LTE routera.
2. Odpowiedź zapisuje (klucz = parametry zapytania; współrzędne zaokrąglone do 0,01°) na dysku z czasem pobrania.
3. Bez internetu albo przy błędzie Open-Meteo zwraca ostatnią zapisaną odpowiedź dla najbliższego zapytania
   (ten sam model i zmienne, środek siatki w promieniu 15 km) z nagłówkiem `X-MeSAR-Wx-Age: <sekundy>`; gdy nic nie ma — 503.
4. W tle, gdy jest akcja: co godzinę odświeża siatkę akcji dla wszystkich trzech modeli, żeby po utracie LTE
   była najświeższa prognoza.
5. Limit Open-Meteo (bez klucza, użytek niekomercyjny): 10 000 wywołań/dzień, wywołanie z wieloma punktami liczy się
   jako wiele — siatka 63 punktów co godzinę × 3 modele mieści się z zapasem.

Aplikacja serwowana z bazy ma ten sam origin co `/api/wx`, więc nie ma problemu z CORS ani mieszaną treścią (http).
