# Mapy offline dla serwera bazy — budowa na GitHubie, przechowanie na Dysku Google

Stan: 7.12.2026. Mapy buduje GitHub Actions i wgrywa do kosza R2 (`mesar-tiles`), a workflow **„Mapy na Dysk Google”** kopiuje je na prywatny Dysk Google Pawła (Google One 2 TB) do folderu `MeSAR-mapy/<warstwa>/`. Serwer bazy (Lenovo ThinkCentre M75q G2) pobierze je stamtąd, gdy będzie gotowy.

## Co i ile (szacunek)

| Warstwa | Zakres | Rozmiar | Workflow |
|---|---|---|---|
| `bdot` — mapa wektorowa BDOT10k + lasy z BDL | 16 województw | 8–12 GB | „Mapa BDOT10k → PMTiles” (po jednym województwie) |
| `orto` — ortofoto GUGiK | cała Polska do z16 + powiat bielski z Bielskiem-Białą do z18 | 50–70 GB + kilka GB | „Kafelki mapy”: obszar Polski, zmax 16, **„Tylko paczki w granicach Polski”**, podział 120, równolegle 3 |
| `nmt` — teren (cieniowanie) | województwa | kilka GB | „NMT” |
| `osm` — OSM wektorowa (Protomaps basemap, z0–15) | cała Polska | 1,5–2,5 GB | „OSM wektorowa — Polska” (prosto na Dysk) |
| `osm-dane/obiekty.tar` — obiekty OSM (ławki, ruiny, bunkry, maszty, przejazdy PLK…) w kaflach z9 | cała Polska | kilkaset MB | „Obiekty OSM na serwer” (co tydzień; też R2 `osm/`) |
| `osm-dane/drogi.tar` — sieć dróg i ścieżek do tras pieszych w aplikacji (kafle z12) | cała Polska | 1–2 GB | „Obiekty OSM na serwer” (co tydzień; też R2 `osm/`) |
| `osm-dane/nazwy.tar` — nazwy: miejscowości, przysiółki, szczyty, przełęcze, potoki, lasy | cała Polska | kilka MB | „Obiekty OSM na serwer” (co tydzień; też R2 `osm/nazwy`) |
| `osm-dane/adresy.tar` — punkty adresowe PRG (GUGiK), kafle z10 | cała Polska (ok. 8 mln adresów) | kilkaset MB | „Adresy PRG na serwer” (co miesiąc; też R2 `osm/adr_*`) |
| `trasy/valhalla_tiles.tar` — graf Valhalla (samochód, pieszo, rower, izochrony) | cała Polska | 1,5–3 GB | „Trasy na serwer bazy (Valhalla)” (co miesiąc; tylko Dysk) |
| `nmt5` — NMT co 5 m, GeoTIFF COG EPSG:2180 (stożek kamery drona, misje WPML) | województwami | 30–40 GB cała Polska | „NMT 5 m dla serwera” — przygotowane, uruchamiać ręcznie |

Ortofoto: prostokąt Polski `14.07,48.99,24.16,54.84`; poza obrysem kraju (Natural Earth) paczki są pomijane. Manifest zachowuje strefy o różnej szczegółowości (`zones`), więc z18 dla powiatu bielskiego zostaje.

## Dysk Google — jednorazowe podłączenie (prywatne konto, bez wiersza poleceń)

Konto serwisowe Google nie ma miejsca na prywatnym Dysku, dlatego GitHub loguje się jako Paweł przez własnego klienta OAuth. Zakres `drive.file`: rclone widzi i zmienia **tylko pliki, które sam utworzył** (folder `MeSAR-mapy`), nic więcej z Dysku.

1. https://console.cloud.google.com — zaloguj się **prywatnym kontem z 2 TB** → nowy projekt „MeSAR mapy”.
2. *APIs & Services → Library* → **Google Drive API** → *Enable*.
3. *Google Auth Platform* (ekran zgody OAuth): typ **External**, nazwa „MeSAR mapy”, swój e-mail. W *Data access* dodaj zakres `https://www.googleapis.com/auth/drive.file`. W *Audience* kliknij **Publish app** (stan *In production*) — w trybie testowym token wygasa po 7 dniach.
4. *Clients → Create client* → **Web application**, w *Authorized redirect URIs* wpisz `https://developers.google.com/oauthplayground` → zapisz **Client ID** i **Client secret**.
5. https://developers.google.com/oauthplayground → koło zębate → **Use your own OAuth credentials** → wklej Client ID i secret. W *Step 1* wpisz zakres `https://www.googleapis.com/auth/drive.file` → *Authorize APIs* → zaloguj się prywatnym kontem (ostrzeżenie „aplikacja niezweryfikowana” → *Zaawansowane* → *Przejdź do MeSAR mapy*). *Step 2* → **Exchange authorization code for tokens** → skopiuj **Refresh token** (zaczyna się od `1//`, ok. 100 znaków). Nie **Access token** (`ya29.…`) — ten działa tylko godzinę i potem kopia kończy się błędem `invalid_grant`.
6. GitHub → repo `aventurovan/mesar` → *Settings → Secrets and variables → Actions* → trzy sekrety: `GDRIVE_CLIENT_ID`, `GDRIVE_CLIENT_SECRET`, `GDRIVE_REFRESH_TOKEN`. **Nigdy w czacie ani w kodzie.**
7. Próba: Actions → „Mapy na Dysk Google” → pole warstw puste → *Run*. Na Dysku pojawi się folder `MeSAR-mapy`, w logu wolne miejsce.

Cofnięcie dostępu: https://myaccount.google.com/permissions → „MeSAR mapy” → usuń dostęp.

## Uruchomione 7.12.2026
- BDOT10k + lasy BDL: wszystkie 16 województw naraz (każde ok. 1,5 h).
  - Serwer lasów BDL (wfs.bdl.lasy.gov.pl) przy kilkunastu województwach naraz oddaje puste odpowiedzi. Porcje, które się nie udały, są pobierane jeszcze raz na końcu (czekanie 3, 7 i 15 min). Jeśli i to nie pomoże, budowa kończy się, ale w spisie `tiles/bdot/manifest.json` województwo ma pole `lasy_braki` (RDLP → ile wydzieleń brakuje), a w podsumowaniu runu jest „BRAKI LASÓW”. Takie województwo trzeba zbudować jeszcze raz, najlepiej gdy nic innego nie pobiera z BDL (7.12.2026).
  - **Od 8.12.2026 lasy idą osobno:** workflow **„Lasy BDL → R2”** (`lasy.yml`, ręcznie, „wszystkie” = 17 RDLP po 2 naraz, najpierw południe) pobiera każde RDLP z WFS raz, w całości, do R2: `tiles/bdot/lasy/<RDLP>-<n>.geojsonl.gz` (po 40 tys. wydzieleń) i `<RDLP>.json` (liczba, braki, zasięg, części). `bdot.yml` bierze lasy z tej kopii i przycina do zasięgu województwa; z WFS BDL tylko wtedy, gdy kopii danego RDLP nie ma. Powód: przy 16 województwach naraz każde ściągało te same RDLP (Katowice — 4 województwa), serwer odmawiał, lasy miały dziury, a 02, 08, 14, 28, 30, 32 przekroczyły limit 340 min.
  - Kolejność po zmianie danych BDL: najpierw „Lasy BDL → R2”, potem województwa.
  - Pobieranie RDLP zakresami numerów `a_i_num` (nie `startIndex` — przy dalszych stronach serwer BDL urywał odpowiedź; 8.12.2026). Całe 17 RDLP: ok. 2,6 mln wydzieleń, każde bez braków, łącznie ok. 2 h po 2 naraz.
  - **Stan 8.12.2026:** wszystkie 16 województw zbudowane na nowo z lasami z kopii RDLP w R2, bez `lasy_braki`. Wydzieleń w województwach (z przycięciem do granic, z nakładkami na styku): śląskie 182 533, małopolskie 71 005, opolskie 113 815, świętokrzyskie 133 389, kujawsko-pomorskie 202 616, podlaskie 232 420, podkarpackie 174 457, łódzkie 189 715, pomorskie 325 279, lubelskie 203 875, dolnośląskie 300 524, zachodniopomorskie 440 157, lubuskie 406 352, wielkopolskie 575 868, warmińsko-mazurskie 321 717, mazowieckie 387 307. Budowa województwa 22–139 min.
- Ortofoto: powiat bielski z18 (dokończenie), potem cała Polska z16 (120 zadań po 3 naraz — kilka dni; przy przerwaniu uruchomić ponownie, gotowe paczki są pomijane).
- OSM wektorowa Polski → Dysk.

## Kopia na Dysk

**11.12.2026: ortofoto (`tiles/orto/`, 29,7 GB, 9015 plików) usunięte z R2** — jest tylko na Dysku Google (`MeSAR-mapy`, kopia kompletna z 10.12: 9014 plików + spis). Aplikacja z niego nie korzystała (podkład „Lotnicza” idzie na żywo z GUGiK / Esri); serwer bazy weźmie je z Dysku. R2 po usunięciu: 13,15 GB. Ponowne zbudowanie na R2: „Kafelki mapy” jak w tabeli wyżej. Usuwanie całej warstwy z R2: Actions → **„Usuń podkład z serwera”** (wpisać USUN). Stan R2: workflow **„Zużycie R2”** i **„R2 po folderach”**.

Kopia uruchamia się sama codziennie o 4:17 (czasu polskiego zimą), domyślnie `bdot,nmt` (bez orto — nie ma go już na R2). Ręcznie: Actions → **„Mapy na Dysk Google”** → warstwy np. `bdot,nmt`. Pliki, które już są na Dysku, są pomijane; jedno uruchomienie trwa do ok. 5,5 h — przy ortofoto całej Polski uruchom kilka razy, aż podsumowanie pokaże „nie zdążyłem 0”.
Skrypty: `tools/drive/rclone-setup.sh` (logowanie rclone), `tools/drive/r2_to_drive.py` (R2 → Dysk).

## Adresy, nazwy, obiekty i trasy bez internetu (10.12.2026)
- **Wyszukiwarka adresów bez internetu** (Wywiad → „Ostatnie znane miejsce”, Mapa → „Szukaj na mapie”): najpierw szuka w pobranych adresach PRG i nazwach OSM, potem — gdy jest internet i wyników jest mało — w Nominatim. Dowódca zapisuje z wyprzedzeniem adresy wokół remizy i bieżącej akcji (3 × 3 kafle z10, ok. 75 × 75 km) oraz nazwy całej Polski (`app/www/js/geosearch.js`, `prefetchGeo`); dzieje się to po starcie aplikacji i przy ustawieniu ostatniego znanego miejsca.
- Pliki w R2 leżą pod `osm/` i idą tą samą trasą serwera co obiekty OSM (`api.<domena>/tiles/osm/<nazwa>.json`): `adr.json` (spis), `adr_<x>_<y>.json` (adresy), `nazwy.json`, `manifest.json` (obiekty, `grid: 9`), `<kategoria>_<x>_<y>.json`, `drogi.json` (spis), `drogi_<x>_<y>.json`. Wgrywanie: `tools/r2/put_many.sh` (równolegle, spis na końcu).
- Źródła: PRG — paczka zbiorcza `https://opendata.geoportal.gov.pl/prg/adresy/PunktyAdresowe/POLSKA.zip` (SHP, PUWG 1992, pliki spakowane Deflate64 — rozpakowuje 7-Zip); OSM — `https://download.geofabrik.de/europe/poland-latest.osm.pbf`. Pola adresu rozpoznaje `tools/geo/adresy.py` po nazwach (wypisuje je do logu).
- Nazwy geograficzne pochodzą z OSM (PRNG z GUGiK nie ma stałego adresu pliku do pobrania przez automat).
- **Trasy**: w aplikacji trasy piesze do celów liczy przeglądarka z sieci dróg (`drogi_*`) — teraz dla całej Polski, także bez zasięgu. Dla serwera bazy graf Valhalla (`trasy/valhalla_tiles.tar` + `valhalla.json`): na serwerze kontener `ghcr.io/valhalla/valhalla` z tym plikiem w `/custom_files` (ścieżki w `valhalla.json` już na `/custom_files/`); da dojazd samochodem z remizy i izochrony bez internetu.

## Na serwerze bazy (17.12.2026)
- **Kopia, nie przeniesienie:** R2 (`mesar-tiles`) i Dysk Google zostają bez zmian — aplikacja przez internet (app.mesar.pl, telefony) dalej bierze mapy z `api.mesar.pl/tiles`, także gdy serwer bazy nie działa.
- **Pobieranie:** workflow „Serwer bazy”, zadanie **`mapy`** (ręcznie) i co niedzielę ok. 2:41 (`schedule`). Na runnerze serwera:
  1. `serwer-bazy/narzedzia/mapy.py` — cały kosz R2 przez REST API Cloudflare (lista + pobieranie obiektów, 8 naraz) do `/opt/mesar/data/tiles/<klucz R2>`; tylko nowe i zmienione (spis etagów `/opt/mesar/data/tiles/.stan/r2.json`, wynik `.stan/ostatnia-kopia.json`). Plików usuniętych z R2 nie kasuje.
  2. rclone (pobierany do katalogu tymczasowego, gdy go nie ma): `gdrive:MeSAR-mapy/orto` → `/opt/mesar/data/tiles/tiles/orto` (ok. 30 GB).
  - Klucze Cloudflare i Dysku są tylko w czasie zadania (zmienne + plik w `$RUNNER_TEMP`, kasowany). W trybie akcji kopia jest odkładana.
  - Runner robi jedno zadanie naraz — w czasie kopii inne zadania serwera czekają.
- **Serwowanie:** kontener `kafle` (node:22-alpine, 127.0.0.1:9102, `serwer-bazy/compose/kafle/serwer.mjs`) z tym samym kodem co Worker (`worker-tiles.mjs` = `server/src/tiles.js` + `bdot.js` + pmtiles, budowany przez `serwer-bazy/compose/kafle/zbuduj.sh` — test sprawdza, że plik jest aktualny). Czyta paczki z dysku zamiast z R2; warstwy, której nie ma na dysku, albo kafelka poza paczkami szuka w `api.mesar.pl` (gdy jest internet; po nieudanej próbie 60 s przerwy). Caddy: `/tiles/*` za logowaniem → `kafle`.
- **Aplikacja z serwera bazy** (`BAZA`): `MESAR_TILES = <adres serwera>/tiles`; dodatkowy podkład „Ortofotomapa (serwer bazy)” (`orto`, z16 Polska, z18 powiat bielski; poza paczkami — GUGiK online).
- **Panel → Mapy offline:** razem na dysku, ostatnia kopia, licznik usługi kafli (z dysku / z internetu / brak), tabela warstw (źródło, pliki, rozmiar, wersja = data zbudowania ze spisu warstwy albo najnowszego pliku, stan względem R2: kompletna / brakuje N plików / nie pobrane) i województwa BDOT/NMT (zbudowane, rozmiar, czy na dysku). Spis robi `mapy.py --spis` na końcu zadania „mapy” (`.stan/spis.json`; spis R2 z kopii: `.stan/r2-spis.json`).
- **Trasy dojazdu na serwerze bazy (18.12.2026):** zadanie „mapy” kopiuje też `gdrive:MeSAR-mapy/trasy` (`valhalla_tiles.tar` + `valhalla.json`) do `/opt/mesar/data/tiles/trasy`; nowy graf → `mesarctl restart valhalla`. Kontener `valhalla` (ghcr.io/valhalla/valhalla:latest, 127.0.0.1:8002) czeka na pliki, potem `valhalla_service`. Caddy: `/trasy/*` za logowaniem → Valhalla (`/trasy/route?json=…`). Aplikacja z serwera bazy: „Z remizy” liczy z Valhalli, gdy nie odpowie — OSRM w internecie, bez internetu — szacunek. Graf buduje co miesiąc „Trasy na serwer bazy (Valhalla)”.
- **Wysokość NMT dla całej Polski (18.12.2026):** „Wysokość NMT na serwer” uruchomione dla pozostałych 15 województw (z13). Spis `tiles/nmt/manifest.json` zapisuje jedno zadanie naraz (`concurrency: nmt-spis`), czytany prosto z R2. Na serwer bazy trafia przez zadanie „mapy”.
- **OSM wektorowa i NMT 5 m (18.12.2026):** zadanie „mapy” kopiuje `gdrive:MeSAR-mapy/osm/polska.pmtiles` → `/opt/mesar/data/tiles/osmv/` i gotowe pliki województw `gdrive:MeSAR-mapy/nmt5/<woj>.tif` → `/opt/mesar/data/tiles/nmt5/` (bez `tmp-*`). OSM wektorowa jest od 19.12.2026 podkładem testowym „OSM wektorowa (Protomaps, test)” (tylko wersja z serwera bazy, Warstwy → Podkład → Inne źródła; kafle: `/tiles/osmv/polska.pmtiles` zapytaniami Range, styl Protomaps jasny/ciemny, ikony z internetu), NMT 5 m dla stożka kamery drona / misji na laptopie dowódcy.
- **NMT 1 m — powiat bielski z górami (19.12.2026):** workflow „NMT 1 m — powiat bielski” (`nmt1.yml`, `nmt5.py --res 1 --chunk 5000 --folder nmt1`), zasięg 18.78,49.62,19.33,49.98 (Bielsko-Biała, Czechowice, Szczyrk–Skrzyczne, Klimczok, Magurka, Porąbka), ok. 1600 km², 2–4 GB → `gdrive:MeSAR-mapy/nmt1/bielski.tif` → serwer `/opt/mesar/data/tiles/nmt1/`. NMT 5 m: 19.12.2026 poprawka `gdalwarp -of GTiff` (wcześniej każdy kawałek „Cannot guess driver for …part”).
- **Teren pobiera sam serwer bazy (23.12.2026):** usługa `mesar-teren` (`serwer-bazy/narzedzia/teren.py`, zainstalowana w `/opt/mesar/teren/`, użytkownik runnera, najniższy priorytet, `gdal-bin` doinstalowuje wdrożenie). Powód: usługa WCS NMT Geoportalu bywa niedostępna godzinami (22.12 przez cały dzień zero kawałków z GitHuba; 23.12 z GitHuba nadal nie dało się nawet nawiązać połączenia, a serwer w Polsce łączył się w 0,02 s, choć o 21:15 usługa terenu przez kilka minut nie odpowiadała), a zadanie GitHub ma limit 5 godzin. Kolejność: powiat bielski co 1 m, potem 12, 18, 10, 02, 06, 14, 30, 08, 04, 20, 28, 32 co 5 m. Gdy Geoportal nie odpowiada: czeka 10 min i sprawdza znowu. Po wyłączeniu serwera rusza od następnego kawałka. W trybie akcji stoi. Postęp: panel → Mapy („Teren dla drona z Geoportalu”) albo zadanie `nmt` (sprawdza też usługi Geoportalu, `narzedzia/geoportal.sh`); logi: zadanie `logi`, usługa `teren`. Kawałki zrobione wcześniej na GitHubie dociąga z Dysku zadanie `mapy` (`nmt5/tmp-<woj>`, `nmt1/tmp-bielski`, do czasu powstania `.stan/teren/<zbiór>.gotowe`). Przebiegów `nmt5.yml` i `nmt1.yml` nie trzeba już uruchamiać. Zapas, gdyby WCS zniknął: arkusze z `opendata.geoportal.gov.pl` ze spisu WFS `NumerycznyModelTerenuEVRF2007/WFS/Skorowidze` (ASC 1 m, ok. 36 MB na arkusz ok. 5 km², wysokości EVRF2007 zamiast KRON86, więc nie mieszać w jednym pliku).
- Do zrobienia: podanie OSM wektorowej i NMT 5 m przez usługę `kafle`, jeśli zdecydujemy, że się przydadzą.

## Kafle spoza paczek i diagnostyka (19.12.2026)

- Kolejność w usłudze `kafle`: **dysk** (kopia R2) → **pamięć** (`/opt/mesar/data/kafle-cache`, w kontenerze `/cache`) → **api.mesar.pl** (tylko gdy warstwy nie ma na dysku) → **źródło** (orto/topo: GUGiK WMS, mapa: tile.openstreetmap.org z nagłówkiem `User-Agent: MeSAR-serwer-bazy/1.0`, najwyżej 4 pobrania naraz) → 404.
- Każdy kafel pobrany z api albo ze źródła zapisuje się w pamięci na dysku — przy następnym razie jest też bez internetu.
- Przeglądarka z `local.mesar.pl` / adresu IP dostaje od OSM 403 „Access blocked” — dlatego w wersji z serwera bazy podkłady OSM online (osm, hot, cyclosm) są ukryte, a „Miasto” bierze brakujące kafle przez serwer.
- Aplikacja pobiera `/tiles/*` z ciasteczkiem sesji (`credentials: same-origin`) — wcześniej `omit` dawał 401, dwie próby po 2 s i wolne wczytywanie bez zapisu offline. 404 z własnego serwera nie jest ponawiany.
- Nagłówek odpowiedzi `x-mesar-zrodlo`: `dysk` | `pamiec` | `api` | `zrodlo` | `brak`; `Server-Timing` z czasem.
- Stan usługi: `GET /tiles/_stan` (za logowaniem) i `http://127.0.0.1:9102/kafle-stan` — liczniki per warstwa, błędy źródeł, ostatnie braki.
- W aplikacji: **Warstwy → Diagnostyka map** — kafle w tej przeglądarce (skąd, ile ms, błędy) i stan usługi kafli; „Kopiuj do schowka” daje JSON do wklejenia.
- **Pamięć RAM usługi kafli (19.12.2026):** `caches.default` z kodu Workera jest na serwerze bazy pamięcią LRU w RAM (`KAFLE_MEM_MB`, domyślnie 256 MB) — gotowe kafelki BDOT i katalogi paczek. Po starcie usługa „rozgrzewa” wszystkie części BDOT (`stan.rozgrzane`). Wcześniej każdy kafelek BDOT był składany od nowa (diagnostyka: średnio 1,6 s, do 7 s w przeglądarce).
- **Wysokość poza paczkami NMT** (np. z ≤ 10, za granicą): serwer bierze Terrarium z AWS (`s3.amazonaws.com/elevation-tiles-prod`) i zapisuje w `/cache/nmt` — potem bez internetu.
