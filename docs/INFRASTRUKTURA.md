# Infrastruktura MeSAR

Stan na 2026-12-01.

## Domena mesar.pl

| Co | Gdzie |
|---|---|
| Rejestrator | AfterMarket.pl (panel: Domeny → mesar.pl → Serwery DNS) |
| Serwery nazw (NS) | `brenda.ns.cloudflare.com`, `david.ns.cloudflare.com` (od 2026-12-01, strefa aktywna; wcześniej `ns1/ns2.kylos.pl`) |
| DNS | Cloudflare, strefa `mesar.pl`, plan Free |
| Konto Cloudflare | `Kontakt@mesar.pl`, Account ID `4c09ead94d98af7de76261450db97616` |
| Poczta i stary hosting | Kylos (DirectAdmin), IP `94.154.117.247` — **poczta zostaje tam** |

## Rekordy DNS w Cloudflare

Wszystkie skopiowane z DirectAdmin, **bez proxy (DNS only, szara chmurka)** — inaczej poczta przestałaby działać.

- A: `mail`, `smtp`, `pop`, `webmail`, `ftp`, `cpanel` → `94.154.117.247` (`mesar.pl` i `www` od 2026-12-01 wskazują na stronę startową w Pages, nie na Kylos)
- MX: `mesar.pl` → `mail.mesar.pl` (priorytet 10)
- TXT: SPF, `_dmarc`, `x._domainkey` (DKIM), `_acme-challenge`

Nie ruszać rekordów pocztowych. Nowe usługi MeSAR dostają własne subdomeny:

| Subdomena | Usługa | Tworzy |
|---|---|---|
| `mesar.pl`, `www.mesar.pl` | Cloudflare Pages, projekt `mesar-www` (strona startowa z katalogu `site/`) | workflow „Wdróż na Cloudflare” (rekordy A na Kylos zastąpione CNAME) |
| `app.mesar.pl` | Cloudflare Pages, projekt `mesar` (aplikacja web/PWA) | workflow „Wdróż na Cloudflare” |
| `api.mesar.pl` | Cloudflare Worker `mesar` (sesje, relay, pośrednik `/saria/*`) | workflow „Wdróż na Cloudflare” |
| `demo.mesar.pl` | Cloudflare Pages, projekt `mesar-demo` (demo z samouczkiem, bramka PIN) | workflow „Wdróż na Cloudflare” (CNAME `demo` → `mesar-demo.pages.dev`), tylko gdy jest sekret `DEMO_PIN` |

## GitHub Actions (repo aventurovan/mesar)

Settings → Secrets and variables → Actions:

| Nazwa | Typ | Stan |
|---|---|---|
| `MESAR_DOMAIN` = `mesar.pl` | zmienna | ustawiona |
| `CLOUDFLARE_ACCOUNT_ID` | sekret | ustawiony |
| `CLOUDFLARE_API_TOKEN` | sekret | ustawiony (token „MeSAR GitHub deploy”, bez wygasania) |
| `SARIA_KEY`, `SARIA_PROXY_TOKEN` | sekrety | później, gdy SARIA udostępni API |
| `SARIA_URL` | zmienna (opcjonalna) | później |
| `DEMO_PIN` | sekret | do ustawienia — wspólny PIN do demo (bez niego demo się nie wdraża) |
| `DJI_PLUGIN_KEY` | sekret | do ustawienia (12.12.2026) — App Key wtyczki Pilot 2 z DJI Developer Center (Apps → Create App, Mobile SDK, Android, pakiet `pl.mesar.pilot`); wstawiany do APK wtyczki przy budowaniu (`plugin-pilot2.yml`). Bez niego APK się buduje, ale SDK DJI na aparaturze się nie aktywuje |
| `DJI_API_KEY` | sekret | do ustawienia (12.12.2026) — klucz „Open API” z konta deweloperskiego DJI (developer.dji.com → Create App → Open API → SDK key / App Key); serwer pobiera nim klucze do zaszyfrowanych logów lotów DJI (wersja 13+). Bez niego loty z logów wchodzą bez trasy |

Uprawnienia tokenu Cloudflare (My Profile → API Tokens → Create Custom Token):
- Account → Workers Scripts: Edit
- Account → Cloudflare Pages: Edit
- Zone → Workers Routes: Edit
- Zone → Zone: Read
- Zone → DNS: Edit
- Zone Resources: Include → Specific zone → `mesar.pl`

## Wdrożenie

Actions → „Wdróż na Cloudflare” → Run workflow. Workflow:
1. wdraża Worker z `server/` i podpina `api.mesar.pl` (custom domain),
2. wdraża `app/www` do Pages `mesar` i dodaje domenę `app.mesar.pl`,
3. ustawia sekrety SARIA w Workerze, jeśli są w repo,
4. wdraża demo (kopia `app/www` bez łącza i bez service workera) do Pages `mesar-demo` z bramką `demo/functions/_middleware.js`, wpisuje sekret `DEMO_PIN` projektu Pages i dodaje domenę `demo.mesar.pl`.

Kontrola po wdrożeniu: `https://api.mesar.pl/health`, `https://app.mesar.pl`, wysłanie i odebranie maila na `@mesar.pl`.

## Stan wdrożenia (2026-12-01)

- `https://app.mesar.pl` — działa (Pages `mesar`, także `https://mesar.pages.dev`).
- `https://api.mesar.pl/health` — zwraca `ok` (Worker `mesar-api`, custom domain).
- Subdomena workers.dev konta: `kontakt-c09.workers.dev` (Cloudflare wymaga jej do wdrażania Workerów, nawet gdy używamy tylko własnej domeny; tworzy się przy pierwszym wejściu w Workers & Pages).
- Pośrednik SARIA wyłączony do czasu dodania sekretów `SARIA_KEY` / `SARIA_PROXY_TOKEN`.

## Znane pułapki

- Token API nie da się utworzyć, dopóki e-mail konta CF nie jest potwierdzony („An unknown error occurred… Please verify your email”).
- „Workers Routes” to uprawnienie **strefy** (Zone policy), nie konta.

## Konta i logowanie (od 2026-12-01)

- Logowanie na `https://mesar.pl` (e-mail + hasło). Konta osobne, role: admin, dowódca, ratownik. Konta zakłada admin w `https://mesar.pl/admin/`; publicznej rejestracji nie ma.
- Serwer: Worker `mesar-api`, ścieżki `/auth/*` (`server/src/auth.js`), dane w Durable Object `Accounts` (SQLite). Hasła PBKDF2-SHA256 100 000 iteracji; sesja 30 dni, ciasteczko `mesar_s` na `Domain=mesar.pl`.
- Bramki Pages Functions: `app/functions/_middleware.js` (cała aplikacja web) i `site/functions/_middleware.js` (`/admin` — admin, `/instrukcja/dowodca` — dowódca, `/instrukcja/*` — zalogowani). Także adresy `*.pages.dev` przekierowują na logowanie.
- Pierwszy admin: adres ze zmiennej repozytorium `MESAR_ADMIN_EMAIL` (domyślnie `kontakt@mesar.pl`). Na stronie logowania „Nie pamiętam hasła” z tym adresem zakłada konto admina i wysyła link do ustawienia hasła.
- Linki (zaproszenie, nowe hasło) idą SMTP z `kontakt@mesar.pl` przez pocztę na Kylos (`mail.mesar.pl:465`). Wymaga sekretu repozytorium `SMTP_PASS` (hasło skrzynki). Opcjonalne zmienne: `SMTP_USER`, `SMTP_HOST`, `SMTP_PORT` (587 = STARTTLS). Bez poczty admin widzi link w panelu i przekazuje go sam.
- **Aplikacja natywna (Android/iOS) wymaga logowania**: „Moje konto” (e-mail + hasło, sesja odnawiana przy każdym użyciu) albo „Telefon z bazy” (Ratownik 1–6, 6-cyfrowy kod parowania od admina w panelu kont, ważny 15 min; telefon pamięta logowanie, dopóki admin go nie odłączy). Token w nagłówku `Authorization: Bearer`. Po zalogowaniu aplikacja działa bez internetu.
- **Numery w sieci z konta**: telefony z wozu 1–6, osoby 7–199 (przydziela serwer przy zakładaniu konta), 200–250 wolne. Numer telefonu obowiązkowy (konto osobowe: przy zakładaniu; telefon z wozu: przy pierwszym uruchomieniu). Dowódca pobiera książkę grupy `GET /auth/roster` (numer → imię, telefon) i trzyma ją w telefonie na akcje bez internetu.
- **Goście akcji** (`server/src/guests.js`, Durable Object `Guests` na każdą akcję): dowódca otwiera dostęp (`POST /guest/new`), pokazuje/drukuje/wysyła QR z linkiem `https://mesar.pl/g/?k=<kod>` (strona `site/public/g/`, bez logowania). Gość podaje imię, telefon, jednostkę → dowódca zatwierdza, przydziela zespół, sektor, zadanie. Gość wysyła pozycję (co 30 s), meldunki, znaleziska ze zdjęciem, SOS (SOS przechodzi także przed zatwierdzeniem). Goście nie dostają klucza kanału grupy. Dostęp i dane gości kasowane przy „Zakończ dostęp gości” / zakończeniu akcji, najpóźniej po 24 h (alarm Durable Object).
- **PIN dowódcy** jest przypisany do konta: dowódca ustala 4 cyfry przy pierwszym przejściu na rolę dowódcy (`POST /auth/pin`), aplikacja sprawdza go potem także bez internetu. Zapomniany PIN kasuje admin w panelu kont.
- **Kanał MeshCore grupy „mesar” jest zawsze prywatny**: stały losowy klucz 16 B trzymany na serwerze (`GET /auth/channel`), dostają go tylko zalogowani; kanały #hashtag są wyłączone. Dowódca może pokazać klucz do ręcznego wpisania w radiach bez aplikacji. Wymiana klucza tylko awaryjnie przez admina (`POST /auth/channel {rotate:true}`). Aplikacja przy połączeniu z radiem usuwa stare kanały MeSAR (`#mesar…`, `MeSAR-GPR`, duplikaty).
- Ratownik łączy się z radiem tylko przez Bluetooth; USB zostaje dla dowódcy (laptop w wozie).

## Własne podkłady (od 2026-12-01)

- Ortofotomapa (do przybliżenia 18, ok. 0,4 m) i mapa topograficzna GUGiK (do 17) dla powiatu bielskiego z Bielskiem-Białą (prostokąt 18.82,49.66 – 19.27,49.96) leżą w Cloudflare R2, kosz `mesar-tiles`, klucze `tiles/<orto|topo>/…`.
- Paczki PMTiles: `base.pmtiles` (z8–z11) i `12-<x>-<y>.pmtiles` (jeden kafelek z12 → z12–z18), spis w `manifest.json`. Tworzy je `tools/tiles/harvest.py` w workflow **„Podkłady na serwer”** (ręcznie: Actions → Run workflow; warstwa, obszar, przybliżenie). Pobiera z WMS GUGiK bloki 1024 px w EPSG:3857, najwyżej 3 zadania naraz, jedno zapytanie naraz w zadaniu.
- Serwuje Worker: `https://api.mesar.pl/tiles/<orto|topo>/<z>/<x>/<y>.jpg` (publiczne, cache 30 dni), `…/manifest.json`. Poza obszarem 404 — aplikacja bierze wtedy kafelek prosto z GUGiK.
- W aplikacji podkłady „Ortofotomapa MeSAR (szybka)” i „Topograficzna MeSAR (szybka)”; „Pobierz obszar” zapisuje je na urządzeniu.
- Dane GUGiK: ortofotomapa „dostępna bezpłatnie do pobrania i możliwa do dowolnego wykorzystania” (geoportal.gov.pl). Aktualizacja: uruchomić workflow ponownie (GUGiK odnawia zdjęcia co ok. 2 lata).

## R2 (podkłady i obiekty OSM) — stan 1.12.2026
- R2 włączone w panelu Cloudflare (konto kontakt@mesar.pl), kosz **`mesar-tiles`** założony przez workflow „Wdróż na Cloudflare”, podpięty do Workera jako `TILES`.
- Darmowy limit R2: 10 GB/mies., 1 mln zapisów, 10 mln odczytów, ruch wychodzący bez opłat. Mapy powiatu (orto z18 + topo z17) ≈ 5 GB.
- **Stan 11.12.2026:** 13,15 GB (bdot 10,2 GB, cop 1,3 GB, topo 0,66, mapa 0,33, osm 0,47, nmt 0,17, doly 0,05, teren 0,01) — ok. 3 GB ponad darmowy limit (ok. 0,05 USD/mies.). Ortofoto Polski (29,7 GB) usunięte z R2 11.12, kopia na Dysku Google. Operacje w grudniu: klasa A ok. 37 tys., B ok. 50 tys. Sprawdzanie: workflow „Zużycie R2” (GraphQL) i „R2 po folderach” (REST, rozkład po folderach). Usuwanie przez REST API ma limit ok. 1200 zapytań / 5 min (HTTP 429) — „Usuń podkład z serwera” usuwa po 4 naraz z przerwami.
- `tiles/<orto|topo>/…pmtiles` — workflow „Podkłady na serwer”. Stan 2.12.2026: orto z18 i topo z17 kompletne (42 paczki każda, `missing` puste w `manifest.json`).
- `osm/<kategoria>.json.gz` + `osm/manifest.json.gz` — workflow „Obiekty OSM na serwer” (`tools/osm/export.py`, dane z wyciągów Geofabrik śląskie + małopolskie, bo publiczny Overpass nie wyrabia z całym powiatem; ręcznie i co tydzień w poniedziałek 2:17 UTC). Worker podaje je jako `api.mesar.pl/tiles/osm/<kategoria>.json` (gzip). Aplikacja dowódcy czyta je zamiast Overpass, gdy widok mieści się w obszarze z manifestu, i trzyma kopię w pamięci podręcznej (`mesar-osm-v1`) do pracy bez internetu.

## Zrzuty ekranu do instrukcji

- Instrukcje: `site/public/instrukcja/{ratownik,dowodca}.html`, obrazy w `site/public/instrukcja/img/*.webp`.
- Obrazy robi workflow **„Zrzuty do instrukcji”** (Actions → Run workflow, „zapisz” = tak): `tools/instrukcja/shots.py` uruchamia aplikację w trybie „Demo akcji” przeniesionym nad zaporę w Wapienicy (`store 'demoBase'` = lat, lon, sy, name) i fotografuje ekrany dowódcy i ratownika z prawdziwą ortofotomapą; `pack.py` zamienia PNG na WebP i zapisuje w repozytorium, strona wdraża się sama. Po zmianie wyglądu aplikacji wystarczy uruchomić workflow ponownie.
- Akcja, osoby i kody na zrzutach są wymyślone (demo). Lokalnie bez dostępu do serwerów map zrzuty mają puste mapy — pełne powstają w Actions.

## Mapa OSM na własnym serwerze

- `tiles/mapa/…pmtiles` w R2 (z8–z17, PNG): standardowy styl OpenStreetMap (OSM Carto) dla obszaru grupy. Workflow **„Mapa OSM na serwer”** (`osm-mapa.yml`, ręcznie i 3. dnia miesiąca): wyciągi Geofabrik przycięte do obszaru → kontener `overv/openstreetmap-tile-server` (PostGIS + Mapnik) → `tools/tiles/osm_render.py` → R2. Całość ok. godziny, ok. 0,6 GB.
- Worker: `https://api.mesar.pl/tiles/mapa/<z>/<x>/<y>.png`, `…/manifest.json`. Poza obszarem aplikacja bierze kafelek z publicznego serwera OSM.

## Zagłębienia terenu na własnym serwerze

- `tiles/doly/…pmtiles` w R2 (z12–z16, przezroczyste PNG): doły, rowy, wyrobiska i wąskie jary wykryte w modelu terenu GUGiK 1 m. Workflow **„Zagłębienia terenu na serwer”** (`doly.yml`, ręcznie): `tools/tiles/depressions.py` pobiera model przez WCS `…/PZGIK/NMT/GRID1/WCS/DigitalTerrainModelFormatTIFF` (pokrycie `DTM_PL-KRON86-NH_TIFF`, GDAL, blokami 1024 px, czas odpowiedzi 600 s — domyślne 30 s nie wystarcza), liczy głębokość względem otoczenia (domknięcie morfologiczne oknem ok. 30 m) i klasy 0,6 / 1 / 2 / 3 m.
- Stan 3.12.2026: cały obszar policzony i wgrany (6 grup, ok. 2 h, bez błędów).
- Worker: `https://api.mesar.pl/tiles/doly/<z>/<x>/<y>.png`. Zrzuty kontrolne nakładek: `tools/instrukcja/kontrola/` (robi je workflow „Zrzuty do instrukcji”, plik `wynik.txt` wymienia usługi, które odpowiedziały błędem).

## Sieć dróg do tras („Cele i trasy”)

- `osm/drogi.json.gz` (spis) i `osm/drogi_<x>_<y>.json.gz` (kafle z12) w R2 — drogi i ścieżki z OSM bez autostrad. Robi je `tools/osm/roads.py` w workflow „Obiekty OSM na serwer” (ten sam wyciąg Geofabrik, raz w tygodniu). Worker: `https://api.mesar.pl/tiles/osm/drogi_<x>_<y>.json`.

## Ekrany sztabowe (od 2026-12-03)

- Strona ekranu: `app/www/ekran.html` + `js/ekran.js` (w aplikacji: `app.mesar.pl/ekran.html`, za bramką logowania) i jej kopia **bez logowania** na `https://mesar.pl/e/` — workflow „Wdrożenie” kopiuje ją do `site/public/e/` przed wdrożeniem strony (katalog nie jest w repo, jest w `.gitignore`).
- Link ekranu: `https://mesar.pl/e/#k=<klucz>` — klucz (16 B) tylko we fragmencie adresu, serwer go nie zna. Pokój = SHA-256(„mesar-scr-room:”+klucz), szyfr AES-GCM (`app/www/js/scrwire.js`), migawka skompresowana (deflate-raw).
- Serwer (`server/src/index.js`, `server/src/screens.js`): `/ws?room=…&kind=s` → Durable Object `Room` o nazwie `s:<pokój>`; trzyma tylko **ostatnią** migawkę (do 60 kB, 12 h). Zapis tylko z tokenem dowódcy (pierwszy zapis zapisuje jego skrót w tabeli `meta`, inne → `{"t":"err","e":"read_only"}`). Widzowie tylko czytają.
- Parowanie: `POST /scr/pair {pub}` → 6-cyfrowy kod (10 min, Durable Object `Room` „pair”); dowódca (sesja konta, rola dowódca) `GET /scr/pair/<kod>` → klucz publiczny ekranu, `POST /scr/pair/<kod> {box, epub}` → link zaszyfrowany ECDH P-256 dla tego ekranu; ekran odbiera go raz.
- Bez nowej migracji Durable Objects (używa istniejącej klasy `Room`).

## Model terenu „Teren” (od 2026-12-04)

- Workflow **„Teren na serwer”** (`.github/workflows/teren.yml`, uruchamiany ręcznie) → `tools/tiles/teren.py`. Wejście: bbox (domyślnie 18.82,49.66,19.27,49.96), powiaty BDOT10k (2402, 2461, 2403, 2417, 1218), pokrycie NMT `DTM_PL-KRON86-NH_TIFF`.
- Źródła: **BDOT10k** `https://opendata.geoportal.gov.pl/bdot10k/schemat2021/GPKG/{woj}/{pow}_GPKG.zip` (zapas: SHP), **NMT GUGiK** przez WCS `mapy.geoportal.gov.pl/wss/service/PZGIK/NMT/GRID1/WCS/DigitalTerrainModelFormatTIFF` (gdalwarp, średnia do ~12 m).
- Wynik w R2 `mesar-tiles`: `teren/<x>_<y>.bin` (kafelek z12, siatka 512×512 z13 ≈ 12 m: nagłówek `MST1`, int16 wysokość w dm, uint8 pokrycie 0 otwarty · 1 las · 2 młodnik/krzewy · 3 woda · 4 bagno · 5 zabudowa · 6 droga · 7 droga gruntowa/ścieżka · 8 nieużytek/skały · 9 ciek · 255 nieznane), `teren/manifest.json` (lista kafelków), `osm/bariery_<x>_<y>.json.gz` (drogi `d` i cieki `c` do podziału obszaru). Worker: trasa `/tiles/teren/…` w `server/src/tiles.js`.
- Klasy BDOT10k: OT_PTxx_A (pokrycie) + OT_SKDR_L/SKJZ_L/SKTR_L (drogi) + OT_SWRS_L/SWKN_L/SWRM_L (cieki). Bagna, młodniki i drogi gruntowe rozpoznawane po słowach w polach tekstowych (np. RODZAJ, KATEGORIA).
- Pułapki (4.12.2026): `ogr2ogr -spat_srs` nie działa z `-sql` → przycinanie `-clipdst` w EPSG:3857; `ogrinfo -q` nie wypisuje pól (pola czytamy bez `-q`); tło rastra = 255 (nieznane), żeby miejsca poza powiatami nie udawały otwartego terenu. Pierwszy przebieg (run 47350959897) wgrał wysokość poprawnie (0–1127 m, 85 plików), ale pokrycie było puste — po poprawce trzeba uruchomić workflow jeszcze raz.
- Poza obszarem paczki aplikacja liczy z kafelków Terrarium (EU-DEM ~30 m) bez pokrycia terenu i pisze to w panelu.

## Mapa wektorowa BDOT10k (od 2026-12-04)

- Workflow **„Mapa BDOT10k na serwer”** (`.github/workflows/bdot.yml`, wejście: kod województwa TERYT) → `tools/tiles/bdot.py`: wszystkie powiaty województwa (paczki GPKG z opendata.geoportal.gov.pl), klasy OT_PT**_A, OT_BUBD_A, OT_SK**_L, OT_SW**_L, OT_ADMS_P → jeden GPKG → `ogr2ogr -f PMTiles` (GDAL 3.8, z8–z15). Plik > 280 MB dzielony `pmtiles extract` (go-pmtiles) na części n×n — limit wgrywania wranglera.
- R2: `tiles/bdot/<woj>.pmtiles` albo `<woj>-<n>.pmtiles`, `tiles/bdot/manifest.json` (`woj.<kod>.parts[{file,bounds}]`, `built`, `bytes`), `tiles/bdot/raport-<woj>.json` (pola i liczność klas k/rodzaj).
- Worker `server/src/bdot.js`: `/tiles/bdot/{z}/{x}/{y}.pbf` — kafelek z części, która go ma; na granicy województw kafelki z kilku plików są sklejane (warstwy o tej samej nazwie łączone). 204 = brak danych. Cache brzegowy 1 dzień.
- Warstwy w kafelkach: `pokrycie`, `budynki`, `komunikacja`, `wody`, `nazwy`; pole `k` = dwuliterowy kod klasy BDOT10k, atrybuty `rodzaj`, `kat`, `klasa`, `naw`, `nazwa`, `kond`, `fun`.
- Ortofotomapa MeSAR (`tiles/orto/*`, ok. 5 GB) usunięta 4.12.2026 workflow „Usuń podkład z serwera” (`r2-usun.yml`); aplikacja przenosi zapisane ustawienia `ortom` na ortofotomapę Geoportalu.
- Sterowanie z aplikacji: Ustawienia → Mapy → „Mapy na serwerze (BDOT10k)”. Worker `server/src/mapy.js`: `GET /mapy/woj` (dowódca+: manifest i ostatnie przebiegi workflow), `POST /mapy/woj/<kod>` (admin: uruchamia workflow przez GitHub API), `POST /mapy/woj/<kod>/usun` (admin: usuwa pliki z R2 i wpis z manifestu). Wymaga sekretu repozytorium **GH_ACTIONS_TOKEN** (token GitHub z prawem Actions: odczyt i zapis do repozytorium) — workflow wdrożenia przekazuje go Workerowi razem z `GH_REPO`. Bez sekretu karta pokazuje tylko stan.
- Szybszy pierwszy kafelek (4.12.2026): `server/src/r2src.js` — nagłówek (10 min) i katalogi paczek PMTiles (7 dni, klucz z etagiem pliku) w pamięci podręcznej Cloudflare; nowy proces Workera nie czyta ich z R2. Używają go `tiles.js` (orto/topo/mapa/doly) i `bdot.js`.
- Mokradła (bagno, teren podmokły) są w BDOT10k w klasie OT_OIMK_A (Vademecum BDOT10k) — dodane do mapy (k=MK) i do modelu „Teren” (klasa 4). Kategoria drogi: pole kategoriaZarzadzania.
- **Dziury w paczce „Teren” (8.12.2026):** kontrola (workflow „Teren — kontrola”, `tools/tiles/teren_check.py`, tylko odczyt) pokazała, że z przebiegu 4.12 wysokość jest tylko w kolumnach kafelków x 2263–2264, reszta to 0 m — usługa WCS GUGiK przy jednym dużym `gdalwarp` oddała zera zamiast bloków. Skutki w aplikacji: widoczność urwana prostą linią, fałszywe „strome stoki” na krawędziach dziur. Poprawki: `teren.py` pobiera NMT kafelek po kafelku z `-srcnodata 0` i powtarza przy brakach (lista dziur w logu „UWAGA: dziury w NMT”); aplikacja traktuje 0 m jak brak i łata EU-DEM (`teren.js` `shard`, styk NMT/łata nie liczy się jako stok).
- Model „Teren” (4.12.2026): OT_SKTR_L to w BDOT10k **tory kolejowe** — tylko bariera do podziału obszaru, nie ścieżka; ścieżki piesze i rowerowe to OT_SKRP_L (klasa 7). Dodana klasa OT_PTNZ_A (tereny techniczne, przemysłowo-składowe) → zabudowa. Do zastosowania potrzebny ponowny przebieg „Teren na serwer”.

## Wysokość NMT do cieniowania i 3D (od 2026-12-04)

- Workflow **„Wysokość NMT na serwer”** (`.github/workflows/nmt.yml`, wejście: województwo, zmax 13 domyślnie) → `tools/tiles/nmt.py`: dla każdej paczki z12 z prostokąta województwa (`WOJ_BBOX`, ta sama tabela w `server/src/mapy.js`) gdalwarp z WCS NMT GUGiK (1 m) do siatki z13 (ok. 12 m), kodowanie Terrarium PNG (0,1 m), paczka `tiles/nmt/12-x-y.pmtiles` (z12–13) w R2. Wznawialne (pomija paczki już na serwerze), równoległe zadania.
- `tiles/nmt/manifest.json` — `woj.<kod> = { built, zmax, complete }`. Worker: warstwa `nmt` w `server/src/tiles.js` (`/tiles/nmt/{z}/{x}/{y}.png`, 404 poza paczkami i poniżej z12).
- Aplikacja (mapa wektorowa i nowa mapa): źródło wysokości `mesar://…/tiles/nmt/{z}/{x}/{y}.png#fb=<Terrarium AWS>` — poza zbudowanymi województwami i na niskich przybliżeniach bierze Terrarium z AWS. Ustawienia → „Mapy na serwerze”: „Zbuduj” uruchamia razem BDOT10k i NMT; „Usuń” kasuje paczki wysokości województwa poza wspólnymi z innym zbudowanym województwem.


## Wysokość Copernicus GLO-30 do zasięgu radiowego (od 8.12.2026)

- Workflow **„Wysokość Copernicus na serwer”** (`.github/workflows/cop.yml`, ręcznie; pole „shards” = tylko wybrane paczki) → `tools/tiles/cop.py`: dla każdej paczki z8 nad Polską (56 paczek, prostokąt 14,07–24,15° E, 48,99–54,84° N) `gdalwarp` z plików COG na AWS (`https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N49_00_E019_00_DEM/…tif`, otwarte, bez klucza) do siatki z12 (≈ 24 m), kodowanie Terrarium PNG (0,1 m), paczka `tiles/cop/8-x-y.pmtiles` (z8–z12, ok. 30 MB, ok. 1 min) w R2 `mesar-tiles`. Wznawialne (pomija paczki, które serwer już ma).
- Worker: warstwa `cop` w `server/src/tiles.js` (`/tiles/cop/{z}/{x}/{y}.png`, paczki z8 — inaczej niż reszta warstw, które mają paczki z12).
- Copernicus GLO-30 to model **powierzchni** (DSM: korony drzew, budynki) — do zasięgu radiowego lepszy niż NMT GUGiK (goły grunt). Licencja Copernicus: dowolne użycie z podaniem źródła (© DLR e.V. 2010–2014, © Airbus Defence and Space GmbH 2014–2018, Copernicus).
- Pierwsza paczka testowa 8.12.2026: `8-141-87` (Bielsko i Beskidy), 341 kafelków, 31 MB.

## Pełne zdjęcia znalezisk (od 4.12.2026)
- Worker `mesar-api`: `POST/GET /ph?room=<64 hex>&id=<nr:seq>` — zaszyfrowane w telefonie (AES-GCM, klucz z klucza kanału), przechowywane w Durable Object pokoju akcji (`Room`, tabela SQLite `ph`), 48 h, maks. 300 na akcję, maks. 420 kB na zdjęcie. Bez R2. Klucz kanału nigdy nie trafia na serwer.

## Trackery zewnętrzne (od 5.12.2026)
- Worker `mesar-api`: `GET/POST https://api.mesar.pl/osmand?id=<kod>&lat=&lon=&timestamp=&speed=&batt=&altitude=` (protokół OsmAnd / Traccar Client, także JSON Traccar), `POST /ext/reg?room=` i `/ext/del?room=` (body text/plain JSON: t, kind osmand|inreach, ms, pw), `GET /ext?room=`. Kod urządzenia → pokój: Durable Object `tok:<kod>` (storage `room`); urządzenia i pozycje: tabela `ext` w DO pokoju (48 h, maks. 40). inReach: fetch `https://share.garmin.com/Feed/Share/<MapShareID>` (Basic auth z hasłem MapShare) co ≥ 60 s przy odczycie listy.

## Serwer lokalny w sztabie (plan, 5.12.2026 — jeszcze nie zbudowany)
Komputer w sztabie z własnym serwerem, gdy będzie sprzęt:
- radio (USB) i Remote ID podłączone do serwera, nie do przeglądarki — odświeżenie strony nie rozłącza radia;
- lokalna kopia map (BDOT, NMT, rastry) i danych akcji, synchronizowana z api.mesar.pl, gdy jest internet;
- lokalny WWW z SSL (aplikacja z tego serwera w sieci sztabu), strumień wideo z drona, odbiornik GPS.

## Serwer w bazie i terminale TV — plan (sprzęt jeszcze nie kupiony)
- Mapy offline (budowa na GitHubie, kopia na prywatny Dysk Google 2 TB): `docs/serwer-bazy/MAPY-OFFLINE.md`.
- Materiały na później w `docs/serwer-bazy/`: `ARCHITEKTURA-SERWERA.md` (ThinkCentre M75q G2, Ubuntu 24.04, Docker: Caddy, PostGIS, Mosquitto, MediaMTX, readsb/ADS-B, FastAPI; sieć 10.10.0.0/24), `RPi-TV-kiosk.md` (Raspberry Pi 4 jako terminal TV w trybie kiosk), `DJI-Cloud-API-MQTT.md` (drony DJI przez MQTT). Oba z Gemini, niezweryfikowane.
- Serwer bazy: **Lenovo ThinkCentre M75q G2** (decyzja 7.12.2026; RPi tylko przy telewizorach), obsługuje aplikację MeSAR lokalnie, zasilanie 230 V przez UPS. Planowany adres w sieci wozu: 10.10.0.10 (Caddy, FastAPI, Mosquitto, MediaMTX) — do ustalenia przy zakupie sprzętu.
- Serwer bazy — instalacja i zdalne zarządzanie: `docs/serwer-bazy/ZDALNE-ZARZADZANIE.md` i `INSTALACJA-UBUNTU.md`. Konfiguracja w `serwer-bazy/`, pakiet instalacyjny `https://mesar.pl/baza/start.sh` (bez haseł). Zadania: workflow „Serwer bazy” przez runner GitHub na serwerze (etykieta `mesar-baza`), test: „Serwer bazy — test” na wirtualnym Ubuntu. Panel: `http://10.10.0.10/admin`, zdalnie `baza.mesar.pl` (Cloudflare Access).

## Demo z samouczkiem — demo.mesar.pl (od 9.12.2026)

- Link „Zobacz demo” na stronie logowania mesar.pl → `https://demo.mesar.pl` → strona z polem PIN (bramka `demo/functions/_middleware.js`, Pages Functions projektu `mesar-demo`).
- PIN: sekret repozytorium `DEMO_PIN` (ustawia właściciel repo, nie trafia do kodu). Workflow przekazuje go jako sekret projektu Pages (`wrangler pages secret put DEMO_PIN`). Zmiana PIN-u = nowy sekret w repo + uruchomienie workflow; stare wejścia przestają działać (podpis ciasteczka liczony z PIN-u).
- Po poprawnym PIN-ie ciasteczko `mesar_demo` (ważność 8 h, HttpOnly, Secure, podpis HMAC-SHA256). Błędny PIN: odpowiedź po 0,4 s (spowalnia zgadywanie).
- Osobny adres = osobne dane przeglądarki: demo czyści swoje localStorage i IndexedDB przy każdym starcie i nie rusza danych z `app.mesar.pl`. Demo nie łączy się z serwerem MeSAR (pusty `NET_URL`), nie ma kont ani SARIA; pobiera tylko kafelki map (`api.mesar.pl/tiles`, CORS `*`) i pliki aplikacji.
- Bez sekretu `DEMO_PIN` krok demo w workflow jest pomijany; bez sekretu w projekcie Pages bramka odpowiada „Demo jest chwilowo wyłączone”.

- 9.12.2026: wdrożenie padało na `wrangler secret put SMTP_PASS` (API Cloudflare: „unknown error”, code 1001, dwa razy pod rząd). Odświeżenie sekretu SMTP_PASS nie zatrzymuje już wdrożenia (ostrzeżenie w logu, w Workerze zostaje poprzednia wartość).

## Moduł BSP — drony grupy (od 12.12.2026)

- Dane (flota, baterie, książka lotów, rejestr, misje): w laptopie dowódcy w IndexedDB `mesar-bsp` + kopia wspólna na serwerze:
  obiekt `Accounts` (Durable Object), tabela `bsp` (`id`, `kind`, `upd`, `srv`, `data`). `GET /auth/bsp?since=<srv>`, `POST /auth/bsp {items}` —
  tylko dowódca i admin, ostatni zapis wygrywa po `upd`.
- Wtyczka Pilot 2 (12.12.2026, `plugin-pilot2/`): `GET /plug?t=<kod>` (czy sparowany: 200 / 404), `POST /plug` (JSON do 8 KB: `t`, `tel`, `laser`, `adsb`; serwer zostawia tylko znane pola w granicach — `plugClean`).
  Kod = kod trackera zewnętrznego rodzaju `dji` (`/ext/reg` z `kind: 'dji'`, obiekt `tok:<kod>`); w DO pokoju tabela `ext` ma kolumnę `j` (ostatnia paczka JSON), `GET /ext?room=` oddaje ją dla aparatur. 48 h, bez nazw.
  Workflow `plugin-pilot2.yml`: kompilacja po każdej zmianie; APK tylko z ręcznego uruchomienia (`apk = true`). Podpis: `plugin-pilot2/test.keystore` (testowy).
- `POST /auth/bsp/keys` — pośrednik do `https://dev.dji.com/openapi/v1/flight-records/keychains` (nagłówek `Api-Key` z sekretu `DJI_API_KEY`).
  Parser logów: `app/www/vendor/dji-log-parser.js` (dji-log-parser-js 0.7.0, MIT), ładowany dopiero przy wgrywaniu logów.
- Misje: plik KMZ (DJI WPML 1.0.2, `wpmz/template.kml` + `wpmz/waylines.wpml`, wysokość `relativeToStartPoint` z NMT) — do wgrania w Pilot 2.
  Wysyłanie prosto do Docka 3 / Pilot 2 przez DJI Cloud API — z serwerem bazy (docs/serwer-bazy/DJI-Cloud-API-MQTT.md), do zrobienia.


## Klucz dowództwa (17.12.2026)

- Para kluczy Ed25519 do podpisów ramek AKCJA i ZATWIERDZENIE (`docs/PROTOKOL-SAR.md` rozdz. 5). Workflow „Klucz dowództwa” (`klucz-dowodztwa.yml`, ręcznie) generuje ją w runnerze: ziarno prywatne → sekrety Workera `mesar-api` `CMD_SIGN_KEY` i `CMD_SIGN_PUB` (przez API Cloudflare, bez logu), klucz publiczny → commit `app/www/js/cmdkey.js` + `firmware/companion_sar/CmdKey.h`, potem wdrożenie aplikacji i budowa firmware.
- Aplikacja dowódcy pobiera ziarno z `GET /auth/cmdkey` (dowódca/admin), serwer bazy dostaje je w `/auth/sync` i podaje offline.
- Wymiana: uruchomić workflow z polem „nowy” = WYMIEŃ i przeflashować radia.

## Goście przez QR — śledzenie pozycji w przeglądarce (19.12.2026)

Strona `site/public/g/index.html` (mesar.pl/g/?k=KOD). Przeglądarka — także zainstalowana PWA, na Androidzie i iOS — daje pozycję tylko, gdy strona jest na ekranie i ekran jest włączony; śledzenia w tle w sieci WWW nie ma (jest tylko w aplikacji natywnej MeSAR: usługa pierwszoplanowa na Androidzie, tryb „location” na iOS). Zabezpieczenia na stronie gościa:
- blokada wygaszania ekranu (Wake Lock) ponawiana przy dotyku, co 15 s i po powrocie na stronę; gdy się nie uda — podpowiedź (iOS: Autoblokada → Nigdy),
- pilnowanie GPS: brak pozycji przez 25 s → nowe `watchPosition`,
- wysyłka co 30 s albo po 25 m ruchu (nie częściej niż co 8 s), pierwsza od razu po zatwierdzeniu, ponowienie po błędzie sieci i po zdarzeniu `online`,
- przy zejściu strony z ekranu ostatnia pozycja idzie jeszcze z `keepalive`; po powrocie komunikat, ile minut pozycja nie szła,
- tryb kieszeniowy: czarny ekran z blokadą dotyku (odblokowanie przytrzymaniem 2 s) — ekran zostaje włączony, dotyk w kieszeni nic nie zrobi,
- pasek stanu: dokładność, godzina ostatniej wysyłki, ostrzeżenia (brak zgody z instrukcją dla iOS/Androida, słaba dokładność, brak internetu, bateria ≤ 20%),
- pytanie przeglądarki przed zamknięciem karty.

### Goście przez QR — wersja rozbudowana, etap 1 (19.12.2026)

Decyzje: gość widzi swój sektor na żółto i wszystkie inne na szaro (same nazwy i obrysy, bez osób); SOS = 3 dotknięcia; etap 3 (ten sam QR w aplikacji natywnej, praca w tle) — do zrobienia; bez ustawień dla gościa.
- **Strona** (`site/public/g/index.html`): nagłówek z SOS (lewy górny róg), zespół · sektor, GPS, współrzędne i azymut; zakładki **Mapa** (podkłady Topograficzna/Lotnicza z `api.<domena>/tiles`, Miasto z OSM; skala; przyciski MAPA/JA/SEKTOR/DO…; strzałka kierunku telefonu z azymutem przy własnej pozycji — `deviceorientationabsolute` / `webkitCompassHeading`, na iOS zgoda z dotknięcia, bez kompasu kierunek marszu z GPS), **Wiadomości** (rozmowa z dowódcą, komunikat do wszystkich z „Potwierdzam odbiór”, gotowe odpowiedzi, FOTO = znalezisko; dźwięk i wibracja przy nowej wiadomości), **Stan** (lista kontrolna zamiast ustawień, tryb kieszeniowy, instrukcja, „Kończę udział”).
- **Serwer** (`server/src/guests.js`): tabela `gmsg`, kolumna `g.sos_ack`, meta `sectors`; `POST /guest/<kod>/say {gid|0, text}`, `POST /guest/<kod>/sosack {gid}`, `POST /points {points, sectors}`; `/me` zwraca `others`, `msgs`, `sos`, `sosAck`; zdarzenia gościa `ack` (text = id komunikatu) i `koniec` (status → revoked).
- **Dowódca** (Zespoły → Goście QR): „Napisz” przy gościu, „Komunikat do wszystkich”, „Potwierdź SOS” (także przy potwierdzeniu alarmu), obrysy wszystkich sektorów idą na telefony gości przy każdej zmianie i co minutę; potwierdzenia odbioru i „zakończył udział” w dzienniku.
- Testy: `app/tests/gosc_strona_test.py` (strona z udawanym serwerem), `app/tests/guests_api_test.py` (API na `wrangler dev`). `guests_e2e.py` jest nieaktualny (stary układ aplikacji dowódcy i strony).
- Etap 2 (20.12.2026, zrobione), wszystko w `site/public/g/index.html` + `sw.js`:
  - zakładka „Trasa”: ślad zapisywany w telefonie (`localStorage`, klucz `mesar.guest.<KOD>.trk`, punkt co ≥ 8 m przy dokładności ≤ 40 m, najwyżej 6000 punktów), droga, czas, czas w ruchu, średnia, wysokość, suma podejść, profil wysokości, kompas z azymutem do sztabu (punkt `kind: baza`), „Pokaż ślad na mapie”, pobranie GPX. Ślad NIE idzie na serwer — serwer trzyma tylko ostatnią pozycję gościa;
  - osoby z własnego zespołu: `/me` zwraca `mates` (goście z tą samą nazwą zespołu, pozycja ≤ 10 min, samo imię, bez telefonu). Ratownicy z radiem nie są tu widoczni — ich pozycje idą kanałem akcji i nie trafiają na serwer gości;
  - mapa bez zasięgu: kafle idą przez Cache API telefonu (`mesar-g-kafle`); po przydziale sektora strona sama pobiera kafle topo sektora z marginesem ok. 300 m (przybliżenia 12–17, najwyżej 700 kafli). Pamięć czyści się przy wejściu do innej akcji. `sw.js` (zakres `/g/`) trzyma stronę, Leaflet, czcionki i ikonę — strona otwiera się bez sieci i pokazuje ostatni znany sektor i wiadomości (`…<KOD>.st`);
  - kolejka bez zasięgu: meldunki, potwierdzenia i znaleziska czekają w telefonie (`…<KOD>.q`, najwyżej 30) i wychodzą po powrocie internetu z dopiskiem o godzinie napisania. SOS ma własne ponawianie.
- Etap 3 (20.12.2026, kod gotowy; wymaga nowego buildu APK/IPA): gość w aplikacji MeSAR bez konta.
  - ekran logowania → „Gość — kod QR akcji” (`app/www/js/gosc.js`): aparat czyta kod (BarcodeDetector, a gdzie go nie ma — `vendor/jsQR.js`), można też wpisać 8-znakowy kod spod QR;
  - aplikacja otwiera stronę gościa z paczki (`www/g/` — kopia `site/public/g/` robiona w `build-apk.yml` i `build-ipa.yml` przed `cap sync`; w repo jej nie ma). Strona wykrywa aplikację i bierze pozycję z wtyczki pracy w tle (`BackgroundGeolocation`) — pozycje idą przy wygaszonym ekranie, bez trybu kieszeniowego;
  - domena serwera pochodzi z konfiguracji buildu (`NET_URL`), nigdy z kodu QR; kod z innej domeny jest odrzucany. Gość nie dostaje klucza kanału ani konta;
  - `localStorage mesar.guestMode` = kod akcji: aplikacja otwarta ponownie wraca na stronę gościa; po „Kończę udział w akcji” (albo zamknięciu akcji) przycisk wraca do logowania i zatrzymuje wtyczkę;
  - uprawnienia: Android `CAMERA` w manifeście, iOS `NSCameraUsageDescription`. Ekran logowania podniesiony nad paski mapy (z-index 2200).
- Testy: `app/tests/gosc_strona_test.py` (strona, etap 1–2), `app/tests/gosc_aplikacja_test.py` (etap 3, udawany aparat i wtyczka), `app/tests/guests_api_test.py` (serwer; `wrangler dev --port 8788 --var DEBUG_LINKS:1 --var ADMIN_EMAIL:boss@mesar.pl`).

### Goście przez QR — kod otwiera aplikację (24.12.2026)

Kod QR się nie zmienił (`https://mesar.pl/g/?k=KOD`). Test: `app/tests/gosc_link_test.py`.
- **Wybór na stronie:** aplikacja albo przeglądarka, osobno dla Androida (APK) i iPhone'a (TestFlight). Pojawia się dopiero po wpisaniu linków w stałej `APKA` w `site/public/g/index.html`; pusty link = strona działa jak dotąd. Android włączony 24.12.2026 (`https://mesar.pl/apk`), iPhone czeka na TestFlight. Wpisywać po wydaniu wersji zbudowanej po 24.12.2026, starsze nie reagują na link.
- **Przycisk „Otwórz w aplikacji”** (`mesar://g?k=KOD`, na Androidzie `intent://` z powrotem na stronę, gdy aplikacji nie ma) działa w każdej nowej wersji, bez względu na podpis.
- **Prosto z aparatu, bez przeglądarki:** pliki `/.well-known/` robi wdrożenie strony (`tools/linki_aplikacji.py`): Android z odcisku `app/android/podpis-sha256.txt`, iPhone ze zmiennej repo `MESAR_APPLE_TEAM_ID` (jawna; Settings → Secrets and variables → Actions → Variables). Build na TestFlight: `docs/TESTFLIGHT.md`.
- **APK:** `build-apk.yml` (ręcznie) buduje wersję release podpisaną stałym kluczem i wystawia ją w wydaniu `apk-latest`; stały adres dla ludzi: `https://mesar.pl/apk`. Klucz zrobił raz workflow `klucz-apk.yml`; leży w prywatnym zasobniku R2 `mesar-klucze` (`apk/podpis.p12`, `apk/haslo`), **nie kasować** — utrata klucza = wszyscy instalują aplikację od nowa. Kto ma wersję sprzed 24.12.2026 (debug), musi ją raz odinstalować.
- **W aplikacji** (`app/www/js/gosc.js`, `guestLinks`, wtyczka `@capacitor/app`): bez konta od razu zgłoszenie do akcji; z kontem najpierw pytanie „Dołączyć do akcji jako gość?”; gość w trakcie innej akcji jest pytany o przejście. Kod z innej domeny jest ignorowany.

## Gdzie leży stan akcji dowódcy (stan na 20.12.2026)
- Stan dowódcy (akcja, sektory, zespoły, dziennik, wywiad, zadania, ustawienia, motyw) leży w przeglądarce: `localStorage` (klucze `mesar.*`) i IndexedDB (ślady, archiwum akcji `mesar-archive`, kolejka wysyłki). Żaden serwer go nie trzyma — chmura (`api.mesar.pl`) i serwer bazy tylko przekazują ramki i trzymają gości QR, zdjęcia, trackery, ekrany.
- Przeglądarka dzieli dane według adresu: `https://local.mesar.pl` i `https://app.mesar.pl` to dwa osobne zestawy danych, także na tym samym komputerze. Akcja założona pod jednym adresem nie jest widoczna pod drugim.
- Ratownicy i goście dołączają do akcji przez radio i pokój akcji na serwerze — dla nich nie ma znaczenia, pod którym adresem pracuje dowódca.
- Przeniesienie akcji na inny komputer albo adres: „Przekaż akcję” → plik zaszyfrowany hasłem (`handover.js`) → „Przejmij akcję z pliku”.
- Zasada: jedną akcję prowadzimy z jednego adresu (w bazie i w wozie `local.mesar.pl`; `app.mesar.pl` jako zapas).
- Do decyzji: wspólny stan akcji na serwerze bazy z kopią w chmurze (dane osobowe z wywiadu i klucz kanału — tylko zaszyfrowane).

## Zakładka Zespoły — lista i szczegóły (20.12.2026)
- `scrZespoly()` w `app.js`: po lewej lista (`zesRow`, sortowanie `zesSorted`: problem → w terenie → baza, filtry), po prawej szczegóły wybranego zespołu (`zesDetail`: kontakt, czas pracy, powrót, pokrycie, skład z „Wywołaj”, goście QR zespołu, zadanie, historia z dziennika, szkic sektorów `zesSketch`).
- „Narzędzia ▾” (`#zTools`, `zesToolsMenu`): zgłoszenia, goście QR, lokalizator SMS, trackery, paczka misji, ekrany, zastępca — panel otwiera się w prawej części; „← Wróć do zespołu”. Czekające zgłoszenia z radia otwierają panel same (raz, do zamknięcia).
- „Progi alarmów” (`zesLimitsSheet`): brak kontaktu i czas pracy. „Do przydziału”: zgłoszenia z radia, goście QR i osoby w sieci bez zespołu (`zesAssignSheet`), oraz sektory bez zespołu.
- Karty „Status sektorów” i „Sektory nieprzypisane” usunięte z tej zakładki (są w zakładce Sektory). Test: `app/tests/zespoly_b_test.py`.
- 20.12.2026: goście QR — znacznik ostatniego odebranego zdarzenia zapisany w przeglądarce (`mesar.guestLast` = kod akcji + numer). Wcześniej po odświeżeniu strony serwer oddawał wszystkie zdarzenia od początku i stare SOS wracały jako nowe alarmy. Alarm SOS gościa powstaje tylko dla osoby zatwierdzonej z trwającym SOS.
- 20.12.2026: „Lotnicza” na app.mesar.pl to `ortom` — nasza ortofotomapa GUGiK z `api.mesar.pl/tiles/orto` (R2), a kafle spoza wgranego obszaru (404) idą pojedynczo z Esri (`fallback: esri`). Zapisany wybór Esri przełączany raz (`mesar.ortoMig`); Esri zostaje do wyboru w panelu warstw. Na serwerze bazy bez zmian (zapas: GUGiK).
- 20.12.2026: mini-mapa na Pulpicie to zwykła mapa rastrowa z najszybszym podkładem (`applyLayers(…, { fast: true })`: serwer bazy — „Miasto” z dysku, internet — OSM), bez silnika wektorowego i nakładek.
- 20.12.2026: **ortofotomapy nie ma w chmurze** — `tiles/orto` usunięto z R2 11.12.2026 (29,7 GB; kopia na Dysku Google i na serwerze bazy). `api.mesar.pl/tiles/orto/...` odpowiada 404, więc „Lotnicza → MeSAR” na app.mesar.pl i na stronie gościa bierze kafle z zapasu (Esri). Szybka własna ortofotomapa online wymaga przywrócenia paczek do R2 (np. tylko powiat bielski z18 — kilka GB).
- 20.12.2026: pobieranie kafla ma limit 12 s (`fetchTile`), potem źródło zapasowe. Mapa w Wywiadzie jest zwykłą mapą rastrową z najszybszym podkładem (jak mini-mapa Pulpitu, `fastMap()`). „Kiedy widziany” tylko z kalendarza. Zakładka Akcje na końcu menu.
- 20.12.2026 (później): „Lotnicza” na app.mesar.pl = Esri (decyzja); `ortom` znów tylko na serwerze bazy. Zapisany wybór GUGiK / ortom przełączany raz na Esri (`mesar.ortoMig3`), także w `mesar.baseBy` (podkład pamiętany osobno dla dnia i nocy — stąd po odświeżeniu wracał GUGiK).
- 20.12.2026: Zespoły — narzędzia w stałej kolumnie po prawej (`zesToolsBar`, makieta Z2 — po krótkim teście Z1); w szczegółach zespołu prawdziwa mała mapa rastrowa (`zMapMount`, jeden element przepinany po odświeżeniu) zamiast szkicu.
- 20.12.2026: Dziennik — skrzynka „Wymaga reakcji” (alarmy z `attnHtml` + meldunki do potwierdzenia) i oś czasu w blokach 10-minutowych (`dzTimeline`): filtry typu (`dzType`), szukanie, te same statusy w bloku w jednym wierszu, wpisy systemowe zwinięte. Test: `app/tests/dziennik_d1_test.py`.
- RAK11300 / RAK11310 (RP2040 + SX1262, kupione 12.2026): **nie mają Bluetooth** — companion tylko przez USB (laptop dowódcy / serwer bazy), nie dla telefonu. MeshCore ma wariant `rak11310` (repeater, room server, companion USB). Plan: companion USB w wozie albo repeater na stałym zasilaniu; build SAR dla tej płytki jeszcze nie dodany.
- 20.12.2026: firmware SAR dla **RAK11300 / RAK11310 (RP2040)** buduje się w „Firmware MeSAR” (osobny krok, nie blokuje pozostałych): `MeSAR-Companion-RAK11310-USB-<wersja>.uf2` (companion tylko USB — płytka nie ma Bluetooth) i `MeSAR-Repeater-RAK11310-<wersja>.uf2`. Env `RAK_11310_companion_sar_usb` w `firmware/platformio-sar.ini`; repeater to `RAK_11310_repeater` z MeshCore po `apply_sar.py`. Wgrywanie: przytrzymać BOOT przy podłączaniu USB → dysk `RPI-RP2` → skopiować plik .uf2. Nie testowane na sprzęcie.
- 20.12.2026: **stan akcji na koncie** (synchronizacja urządzeń dowódcy, etap 1) — opis, decyzje i dalsze etapy w `docs/SYNCHRONIZACJA.md`. Serwer: `/auth/state` w Workerze `mesar-api` (tabele `ustate`, `ukey` w obiekcie kont). „Przekaż zmianę” działa też przed startem akcji („Przenieś plan na inne urządzenie”).
- 20.12.2026, synchronizacja urządzeń dowódcy (szczegóły: `docs/SYNCHRONIZACJA.md`): chmura — Durable Object kont, tabele `urec` / `udev` / `ulead` / `ukey`, `POST /auth/rec` (urządzenia) i `POST /auth/rec/mirror` (serwer bazy, `x-baza-token` = sekret `BAZA_SYNC_TOKEN`); szturchanie przez pokój `/ws`. Serwer bazy — usługa `mesar-auth` (`/opt/mesar/auth/auth.py` + `rekordy.py`), baza `/opt/mesar/data/auth/rekordy.db`, token `/etc/mesar/sync-token`; `local.mesar.pl/auth/rec` obsługiwane lokalnie, lustro z chmurą co 2–15 s. Limit treści żądań w `auth.py`: 64 kB, dla `/auth/rec` i `/auth/state` 4 MB.
- 20.12.2026: Wywiad w układzie W2 (`scrWywiad` w `app.js`, style `.wy2` w `app.css`): pola w grupach po lewej (Zgłoszenie, Osoba, Okoliczności, Kategoria, Pytania — ważne ★ na górze, Zespoły i start), po prawej mapa, która zostaje na ekranie przy przewijaniu, pod nią „Miejsca z wywiadu” i „Kręgi”, na dole stały pasek (pilność, kategoria, czas od zaginięcia, braki, start akcji). Jedno pole szukania `#lkpQ` z podpowiedziami w trakcie pisania (od 3 liter): od razu adresy PRG i nazwy z pamięci urządzenia (`offlineSearch`), po 0,8 s także Nominatim, gdy jest internet; trafienia z rodzajem i odległością od miejsca zaginięcia, ↑↓/Enter. Wybrane trafienie to podgląd („?” na mapie); „Ostatnie znane miejsce” (`#lkpGo`) albo rodzaj + „+ Dodaj” (`#wpTyp`, `#wpGo`) decydują, czym jest. Osobne pole adresu przy miejscach z wywiadu (`#wpQ`) zniknęło.
- Znany kłopot (sprzed tej zmiany): `maptools_ui_test.py` nie przechodzi — w pokazie okno podglądu kamery drona (`#drCam`) zasłania przyciski na mapie.
- 20.12.2026, radia LoRa na USB serwera bazy (`serwer-bazy/bin/mesarctl`, sekcja „radia LoRa na USB”): `mesarctl radia [--json]` czyta każde radio wpięte w USB (także przez hub — rozpoznanie po numerze seryjnym z `/dev/serial/by-id`, VID 2e8a RP2040 / 239a nRF52 / 2886 Seeed). Przekaźnik: polecenia tekstowe `ver`, `get name`, `get radio`, `get tx`, `board`, `clock`, `neighbors`, `stats-core/-radio/-packets` (tylko odczyt, bez kluczy i haseł). Companion: ramki binarne DEVICE_QUERY (22), APP_START (1), bateria (20). Wynik w `/opt/mesar/data/radia.json`, w `mesarctl stan` i w panelu (Urządzenia → „Radia LoRa na USB”); odczyt starszy niż 5 min odświeża się w tle; blokada `/run/mesar-radia.lock`.
- `mesarctl radio-wgraj rpt|companion [końcówka numeru seryjnego]` — firmware MeSAR na RAK 11300 / 11310 po USB bez dotykania płytki: pobiera `.uf2` z wydania `fw-latest` (repo publiczne), otwiera port na 1200 bodów (RP2040 przechodzi w tryb dysku `RPI-RP2`), montuje dysk, kopiuje plik, czeka na powrót radia i czyta je ponownie. Z panelu (przyciski przy radiu) bez pytania; z GitHub (zadania `rak-przekaznik`, `rak-companion`, pole „radio”) po „Zatwierdź”, w trybie akcji odrzucane. Zadanie `radia` = sam odczyt. Stan na 20.12.2026: sprawdzone na udawanych urządzeniach (`app/tests/radia_usb_test.py`), na prawdziwym RAK 11300 jeszcze nie — w szczególności to, czy firmware MeshCore reaguje na 1200 bodów.
- Dziennik wgrywania firmware (20.12.2026): każdy krok `mesarctl radio-wgraj` (start ze starą wersją, pobranie pliku, przełączenie w tryb wgrywania z czasem pojawienia się dysku, kopiowanie i opis bootloadera, powrót radia, sprawdzenie nowej wersji / SF, koniec) trafia do `/opt/mesar/data/radia-wgrywanie.jsonl` (ostatnie 500 wpisów; pola: czas, próba, numer radia, rola, krok, opis, wynik, kto — panel / runner) i do dziennika `mesarctl`. Podgląd: panel → Urządzenia → „Dziennik wgrywania firmware”, `mesarctl radio-dziennik [linie] [--json]`, zadanie GitHub `radia-dziennik`; po wgraniu z GitHub kroki tej próby są w podsumowaniu zadania.
- Wersja firmware MeSAR w odczycie radiów (20.12.2026): przekaźnik — polecenie `sar` („MeSAR 0.5.0: akcja …, kanał, tryb, budżet”), companion od 0.15.1 — pole wersji w DEVICE_INFO („v1.19.0-sar0.15.1”); starsze companiony i fabryczne MeshCore pokazują „MeSAR: brak albo starsze”. Wgrywanie pilnuje roli: na przekaźnik idzie tylko firmware przekaźnika, na companiona tylko companiona (panel pokazuje jeden przycisk, `mesarctl radio-wgraj` odmawia z kodem 6); radio nierozpoznane (czyste) może dostać dowolną rolę. Sprawdzone 20.12.2026 na prawdziwym RAK 11300: przełączenie w tryb wgrywania po USB wymaga 1200 bodów ORAZ opuszczenia linii DTR (`rp2040_bootsel`) — dysk RPI-RP2 po ok. 4 s, całe wgranie 18 s.
- Firmware na serwerze bazy (20.12.2026): `mesarctl fw-sprawdz` (samo w tle co 30 min przy odczycie stanu, przycisk „Sprawdź teraz” w panelu, także w zadaniu `radia`) pyta GitHub o wydanie `fw-latest` i pobiera pliki `.uf2` dla RAK 11300 do `/opt/mesar/data/firmware/` (stan: `fw.json` — pliki z wersją i czasem wydania, ostatnie wgranie na każde radio). Nowy plik (nowa wersja albo nowsza kompilacja tej samej) = wpis „nowe firmware” w dzienniku wgrywania; panel przy radiu pokazuje „Aktualizacja” i żółty przycisk. Wgrywanie bierze plik z tej kopii, więc działa także bez internetu.

## GPS w przekaźniku wozu — RAK 11300 + RAK12501 (20.12.2026)

- Sprzęt: moduł GPS **RAK12501** (Quectel L76K, NMEA 9600 bodów) w **gnieździe A** podstawki WisBlock przekaźnika RAK 11300 (RP2040), który jest podłączony po USB do serwera bazy.
- Piny (z definicji producenta, `RAK-RP-Arduino/variants/WisBlock_RAK11300_Board/pins_arduino.h`): zasilanie modułu `WB_IO2` = GPIO22 (stan wysoki włącza szynę 3V3_S), dane UART1 = `Serial1` (GP0 TX, GP1 RX).
- Oficjalny MeshCore (1.19.0) nie ma GPS dla wariantu `rak11310` (ma go tylko `rak4631`), dlatego firmware przekaźnika MeSAR **0.5.1** ma własny odczyt NMEA: `firmware/repeater_sar/SarGps.h` (zdania GGA i RMC, suma kontrolna). `apply_sar.py` kopiuje plik i dokleja wywołanie w `MyMesh::loop()`.
- Działanie: pozycja co 10 s trafia do `sensors.node_lat/lon` i `_prefs.node_lat/lon` (rozgłoszenia przekaźnika, `get lat` / `get lon`; nie jest zapisywana do pamięci flash), czas z GPS ustawia zegar radia (gdy różni się o więcej niż 2 s do przodu / 30 s do tyłu). Po 15 s bez pozycji `fix` gaśnie.
- Polecenie po USB / zdalnie: `sar gps` → `GPS: fix TAK, <lat>,<lon>, wys <m> m, sat <n>, wiek <s> s, zdania <n>, bledy <n>, czas <epoch>` albo `GPS: brak danych z modulu (RAK12501 w gniezdzie A?)`.
- Serwer bazy: `mesarctl radia` czyta `sar gps` i dodaje do radia pole `gps` (`fix, lat, lon, wys, sat, wiek, czas`); panel pokazuje wiersz **„GPS bazy”** na karcie przekaźnika.
- Test parsera na komputerze (bez radia): sztuczny `Arduino.h` + przykładowe zdania — pozycja, czas, suma kontrolna, utrata pozycji.
- Jeszcze nie zrobione: przekazanie pozycji wozu do aplikacji dowódcy (znacznik wozu na mapie).

## Most radiowy serwera bazy — companion i przekaźnik wpięte w serwer (20.12.2026)

Companion (RAK 11300, USB) i przekaźnik (RAK 11300 + GPS RAK12501) są wpięte po USB w serwer bazy, nie w laptop dowódcy.

- **Usługa `mesar-radio`** (`serwer-bazy/radio/radio.py`, użytkownik `mesar-radio` w grupie `dialout`, `127.0.0.1:9103`, jednostka `serwer-bazy/system/mesar-radio.service`):
  - trzyma port companiona (szuka go po numerze seryjnym z `radia.json` — rolę radia rozpoznaje `mesarctl radia`),
  - `GET /radio/strumien?c=<id>` — ramki z radia (Server-Sent Events, base64), `POST /radio/tx?c=<id>` — ramki do radia, `GET /radio/stan` — stan obu radiów,
  - odpowiedź na polecenie trafia do urządzenia, które wysłało ostatnie polecenie; wiadomości (kody 7, 8, 16, 17) i powiadomienia radia (kody ≥ 0x80) do wszystkich urządzeń,
  - co 30 s pyta przekaźnik po USB: `sar heard`, `sar gps`, `neighbors` (port przekaźnika nie jest trzymany; wspólna blokada z mesarctl: `/opt/mesar/data/radia.lock`),
  - tylko z samego serwera: `POST /wewn/ramka` (polecenie do companiona od mesarctl), `/wewn/zwolnij` (oddanie portu na czas wgrywania firmware / restartu), `/wewn/odswiez`, `GET /wewn/stan`.
- **Caddy**: `/radio/*` → `127.0.0.1:9103` z `forward_auth /auth/gate`; bramka wpuszcza na `/radio/*` tylko dowódcę (nie ratownika, nie telefon z bazy). `/wewn/*` nie jest wystawione.
- **Aplikacja dowódcy** otwarta z serwera bazy (local.mesar.pl / adres w sieci wozu): co 10 s pyta `/radio/stan`, sama łączy się z companionem przez most (`ble.js`: `connectBaza`, urządzenie `{ baza: true }`), po przerwie (wgrywanie, restart radia) sama wraca. Kilka urządzeń dowódcy używa jednego companiona jednocześnie. Na app.mesar.pl (brak `/radio/stan`) nic się nie zmienia — radio przez USB / Bluetooth jak dotąd.
- **Łączność u dowódcy na serwerze bazy**: same informacje — „Companion bazy · na serwerze”, „Przekaźnik bazy · na serwerze” (nazwa, firmware, GPS bazy, zegar, szum, liczniki), „Przekaźnik słyszy bezpośrednio” (radia kanału akcji z SNR i RSSI zmierzonym przez przekaźnik + sąsiednie przekaźniki), „Ratownicy w sieci”. W Ustawieniach nie ma przycisków łączenia ani kart ustawień radia / przekaźnika — odsyłacz do panelu serwera.
- **Panel serwera → zakładka „LoRa”** (nowa): most radiowy, radia na USB, zarządzanie (`mesarctl radio-ust <numer> nazwa|advert|discovery|restart|zegar [wartość]`, w panelu `POST /admin/api/radio-ust`), „Kogo słyszy przekaźnik”, firmware na serwerze i dziennik wgrywania. Zakładka „Urządzenia” pokazuje już tylko GPS, SDR i odbiornik Remote ID; pozycja `/dev/lora` (XIAO companion) usunięta, reguły udev nie tworzą już `/dev/lora`.
  - przekaźnik: `set name`, `advert`, `discover.neighbors` (+ lista `neighbors` po 8 s), `reboot`, `time <epoch>`,
  - companion: ramki `SET_ADVERT_NAME` (8), `SEND_SELF_ADVERT` flood (7), `SET_DEVICE_TIME` (6), `REBOOT` (19) — przez most, gdy on trzyma port.
- **Firmware przekaźnika 0.5.2**: polecenie `sar heard [strona]` → `H <razem>|nazwa;nr;snr*4;rssi;wiek_s;ile|…` — radia, których pakiet z kanału akcji doszedł bez pośredników (16 wpisów w pamięci, zerują się po restarcie). Wymaga klucza kanału akcji w przekaźniku (jest wgrany z buildu).
- Wgrywanie firmware companiona: `mesarctl radio-wgraj companion` najpierw prosi most o oddanie portu na 2,5 min.
- Testy: `app/tests/most_radiowy_test.py` (most + mesarctl na udawanych radiach), `app/tests/radio_bazy_e2e.py` (aplikacja w przeglądarce przez most).
- Ograniczenie: dwa urządzenia dowódcy wysyłające polecenia do radia w tej samej chwili — odpowiedź może trafić do tego, które wysłało później (aplikacja ponawia). Do sprawdzenia na prawdziwym sprzęcie.
- **Podgląd radiów bazy na app.mesar.pl (20.12.2026)**: `mesar-auth` na serwerze bazy co 20 s wysyła stan z `/radio/stan` do chmury (`POST api.mesar.pl/auth/radio`, nagłówek `x-baza-token`; tabela `ubaza`), aplikacja dowódcy poza serwerem bazy czyta go (`GET /auth/radio`) i pokazuje te same karty w Łączności z dopiskiem „podgląd przez internet”. Przez internet aplikacja **nie nadaje** radiem bazy — do nadawania potrzebne jest własne radio albo praca z local.mesar.pl.
- Radia LoRa są też na liście „Urządzenia USB” w panelu (port, rola, nazwa, numer).
- Pierwsze wdrożenie nowej usługi systemowej wymaga dwóch wdrożeń z rzędu: pierwsze wykonuje jeszcze stara wersja `mesarctl`, która nie kopiuje nowego katalogu ani nie uruchamia nowej usługi.
- Poprawka synchronizacji: `celeOwn` (lista własnych celów) była błędnie traktowana jak obiekt pól i zamieniana w `{}` → „store.get(…).filter is not a function” przy „Zakończ akcję”. Usunięta z `OBJS` w `zmiany.js`, odczyt przez `celeOwn()` odporny na stary zapis.
- **Pozycja wozu z GPS przekaźnika**: gdy urządzenie dowódcy nie ma własnej pozycji (laptop / tablet), aplikacja co 10 s bierze pozycję z `rpt.gps` (most radiowy albo podgląd z chmury) i ustawia ją jako pozycję dowódcy (`setMyPos`, źródło `woz`).
- **Ping radiów LoRa bez akcji** (Łączność → „Ping radiów LoRa”): ramka PING do wszystkich; odpowiada samo radio (firmware 0.8.0+), bez akcji i bez potwierdzania. Wynik pod przyciskiem: numer, SNR w obie strony, skoki, bateria (`sar.js`: `pingRadios`, `PINGR`).
- **Companion SAR 0.15.2**: podpisana AKCJA z czasem późniejszym niż zegar radia jest przyjmowana i ustawia zegar radia (wcześniej radio z opóźnionym zegarem odrzucało każdą AKCJĘ z mylącym wpisem „bez podpisu”); odrzucona ramka nie jest sprawdzana ponownie przez 5 min (liczenie podpisu blokowało przyciski); ramka bez podpisu obok ważnej podpisanej (tryb zgodności) nie tworzy wpisu.
- **Companion SAR 0.15.7 + przekaźnik SAR 0.5.7 (21.12.2026)**: jeden wiersz na radio na liście „Kogo słyszy przekaźnik”. Do tej pory to samo radio było dwa razy: „nr 1” (ramki kanału akcji — mają tylko numer) i „MeSAR R1” (advert — ma tylko nazwę). Companion wpisuje teraz swój numer MeSAR do advertu w polu FEAT2 (`0x5A00 | numer`, `MyMesh::sarAdvert`; inne aplikacje MeshCore to pole pomijają), a przekaźnik łączy wpisy po numerze (nazwa z advertu ma pierwszeństwo). Aplikacja pokazuje nazwę z listy ratowników, a nazwę radia szarym obok. Radia ze starszym firmware dalej mają dwa wiersze.
- **Przekaźnik SAR 0.5.6 + aplikacja (21.12.2026)**: telefon ratownika co minutę sprawdza łączność z przekaźnikiem wozu przez discovery (CMD 55). MeshCore odpowiada na discovery najwyżej 4 razy na 2 min (`discover_limiter`) — wspólnie dla wszystkich pytających, także obcych aplikacji z publicznej sieci SF6. Test z bazy 21.12: pierwsze discovery — odpowiedź po 1,3 s (SNR +10), drugie 10 s później — brak (limit). Poprawka: limit 16 na 2 min (`apply_sar.py`), aplikacja czeka do 8 s, a pojedynczy brak odpowiedzi w ciągu 10 min od ostatniej udanej nie jest już ostrzeżeniem.
- **Companion SAR 0.15.6 (21.12.2026 wieczór)**: (1) advert, zgłoszenie po włączeniu i odpowiedź na PING były w `SarCore::loop()` ZA bramką `if (!_action …) return;` — radio bez akcji nie nadawało nic (od 0.8.0 ping działał tylko w trakcie akcji; zgłoszenie z 0.15.3 i advert z 0.15.4 nigdy nie zadziałały). Przeniesione przed bramkę. (2) Błąd 0.15.5: `actionVerifyLoop()` wołane po odczycie `now`, więc przyjęta akcja od razu wygasała (R1: „Nowa akcja — dołączono”, a ekran „Brak akcji”). Teraz przed odczytem czasu, porównanie TTL ze znakiem.
- **Aplikacja (21.12.2026)**: dowódca na serwerze bazy nadawał POS co sekundę (przekaźnik: 96 ramek od nr 0 w kilka minut) — `maybeSendPos` zapisywał czas wysyłki dopiero po jej zakończeniu, a pozycja przychodziła co sekundę. Czas próby zapisywany teraz przed wysłaniem.
- **Companion SAR 0.15.5 (21.12.2026 wieczór)**: sprawdzenie podpisu Ed25519 ramki AKCJA przeniesione z odbioru pakietu (`onFrame`, głęboko w stosie wywołań) do pętli głównej (`actionVerifyLoop`). Objaw na R1 (ThinkNode M1, nRF52) z 0.15.0–0.15.4: po podpisanej AKCJI z bazy radio się zawieszało — ekran stał (nie dało się wyjść z dziennika), dziennik pusty, brak advertu i odpowiedzi na ping; 20.12 to samo wyglądało jak „zawieszenie na ekranie Odrzucono AKCJA”. Przyczyna przyjęta roboczo: za mało stosu na Ed25519 w tym miejscu (hipoteza do potwierdzenia testem na R1). Dowody z 21.12: baza nadała 3 podpisane AKCJE (przekaźnik odszyfrował wszystkie), R1 nie zapisał nic i przestał odpowiadać.
- **Przekaźnik SAR 0.5.5 (21.12.2026)**: lista „sar heard” zapisuje też radia (companiony), których advert doszedł bezpośrednio (`noteAdvert` wpięte w `onAdvertRecv`; oficjalny kod zapisuje tylko sąsiednie przekaźniki). Do 0.5.4 lista pokazywała wyłącznie nadawców ramek z kanału akcji, więc advert companiona bazy ani ratownika nie był na niej widoczny, choć radio go odebrało.
- **Companion SAR 0.15.4 (21.12.2026)**: radio MeSAR samo się rozgłasza — advert (0 skoków) 12 s po włączeniu, po pingu dowódcy i co 15 min, także bez numeru i bez akcji. Powód: R1 odbierał bazę (SNR na ekranie), ale nie było go w „Przekaźnik słyszy bezpośrednio”, bo firmware MeSAR nie wysyłał advertu wcale, a PONG i zgłoszenie po włączeniu idą tylko z radia z numerem 1–N (`_id`). Radio bez numeru było w eterze niewidoczne.
- **Companion SAR 0.15.3**: 20 s po włączeniu radio samo wysyła zgłoszenie (PONG z numerem `0xFFFF`) — dowódca widzi w Łączności „Zgłosiły się po włączeniu” (numer, godzina, SNR, bateria) bez akcji; przekaźnik wozu łapie je też na listę „słyszy bezpośrednio”. Sprawdzenie w drugą stronę: przycisk „Ping radiów LoRa”.

## Radio bazy przez internet — nadawanie z app.mesar.pl (20.12.2026)

Dowódca z tabletem poza siecią wozu (app.mesar.pl, internet komórkowy) nadaje i odbiera companionem wpiętym w serwer bazy.

- Droga ramki: aplikacja → `POST api.mesar.pl/auth/radio/tx { c, f }` → kolejka w pamięci chmury → serwer bazy (`mesar-auth`, wątek `radio_petla`) odbiera ją w `POST /auth/radio/most` (nagłówek `x-baza-token`) → `POST 127.0.0.1:9103/wewn/zdalny` (mesar-radio) → companion. Z powrotem tak samo: `/wewn/zdalny` → `/auth/radio/most { rx }` → aplikacja `GET /auth/radio/rx?c=`.
- `mesar-auth` łączy się z chmurą sam (wychodzące HTTPS) — nie trzeba otwierać portów ani tunelu. Gdy nikt nie korzysta z radia przez internet: jedno zapytanie na 5 s (stan co 20 s). Gdy korzysta: ok. 1 zapytanie na sekundę.
- Aplikacja odpytuje co 0,8 s przez 30 s po ostatniej ramce, potem co 2 s. Zmierzone w teście (lokalna chmura, udawany companion): polecenie → odpowiedź ok. 1 s, ramka z eteru → aplikacja ok. 0,3 s.
- Aplikacja na app.mesar.pl łączy się sama, gdy serwer bazy zgłasza companiona (`ble.js`: `connectBaza(true)`, urządzenie `{ baza: true, zdalna: true }`). „Rozłącz” w Ustawieniach wyłącza to do „Połącz ponownie” (np. żeby połączyć własne radio przez Bluetooth). Aplikacja natywna (telefon) nie łączy się sama.
- Dostęp: tylko sesja dowódcy; serwer bazy tylko z tokenem synchronizacji. Ramki są w chmurze najwyżej 20 s, tylko w pamięci.
- Wymaga internetu na serwerze bazy (router wozu). Bez niego z app.mesar.pl nie da się nadawać radiem bazy.
- Test: `app/tests/radio_internet_test.py` (potrzebuje lokalnego `wrangler dev :8788`).
- Radio bazy przez internet, poprawka (20.12.2026 wieczór): pierwsza wersja odpytywała co ok. 1 s i odpowiedź radia wracała po 1–2,5 s — odczyt kanałów (limit 2,5 s) nie mieścił się w czasie i aplikacja pokazywała „kanał nieustawiony w radiu”. Teraz chmura trzyma zapytania (`/radio/most` do 0,9 s, `/radio/rx?czekaj=2500`) i oddaje je w chwili przyjścia ramki; limity czasu poleceń na tej drodze są dłuższe (`session.js` `ask`: 2× + 2 s); aplikacja co 10 s ponawia ustawienie kanału, gdy się nie udało.
- **Błąd mostu radiowego znaleziony 20.12.2026 wieczorem**: wszystkie połączenia strumienia jednego urządzenia dzieliły jedną kolejkę. Po przeładowaniu strony (ten sam identyfikator z `sessionStorage`) stary wątek jeszcze żył i zabierał część ramek — aplikacja nie dostawała odpowiedzi radia: „kanał nieustawiony w radiu”, brak szumu, brak odebranych ramek, nic nie dało się nadać. Poprawka w `radio.py`: każde połączenie ma własną kolejkę i zastępuje poprzednie. Test: `most_radiowy_test.py` (część „przeładowanie strony”).
- **Most radiowy — kolejka poleceń (20.12.2026, noc)**: polecenia do companiona idą pojedynczo (`petla_nadawania` w `radio.py`): następne po odpowiedzi na poprzednie i 50 ms ciszy albo po 1,2 s bez odpowiedzi. Wcześniej odpowiedź szła do urządzenia, które pisało ostatnie; przy kilku kartach / urządzeniach (zmierzone na serwerze: ok. 1,6 polecenia na sekundę) odpowiedzi trafiały do złego odbiorcy.
- Ustawianie kanału przez internet: po znalezieniu kanału akcji aplikacja nie czyta pozostałych miejsc (40 miejsc × ok. 0,7 s trwało ponad 40 s i nigdy się nie kończyło przed kolejną próbą).
- Aktualizacja aplikacji: połączenie z radiem bazy przez serwer nie blokuje już automatycznej aktualizacji poza akcją; nową wersję przyjętą w jednej karcie przeładowują wszystkie karty (`index.html`, `controllerchange`).
- **Service worker a strumień radia (20.12.2026, noc)**: `/radio/strumien` (zapytanie bez końca) szło przez service workera, więc stara wersja nigdy nie była bezczynna i nowa nie mogła się włączyć — karty na local.mesar.pl zostawały ze starym kodem mimo wdrożeń. `sw.js` nie obsługuje już zapytań do `/radio/`, `/auth/`, `/admin/`, `/net/`, `/tiles/`, `/api/`. Doraźnie pomógł restart usługi `mesar-radio` z panelu (zrywa strumienie → nowa wersja wchodzi).

### Service worker i bramka logowania app.mesar.pl (21.12.2026, noc)

- **Awaria:** po wydaniu `mesar-web-343` aplikacja na app.mesar.pl w przeglądarce dowódcy nie startowała (czarny ekran). W pamięci service workera pod `/js/handover.js`, `/js/account.js`, `/js/maptools.js` i jedną czcionką leżała strona logowania mesar.pl.
- **Przyczyna:** bramka `app/functions/_middleware.js` przy każdym pliku pyta `api.mesar.pl/auth/check`. Instalacja nowej wersji pobierała 118 plików naraz; dla 4 z nich sprawdzenie sesji nie zwróciło 204 (chwilowy błąd / limit), więc bramka odesłała przekierowanie na stronę logowania, a service worker zapisał ją jako plik aplikacji (`cache.add` idzie za przekierowaniem).
- **Poprawka w `app/www/sw.js`:** zapisywany jest tylko prawdziwy plik (`dobry()`: status 200, bez przekierowania pod inny adres — przekierowanie w obrębie app.mesar.pl jest dozwolone, bo Cloudflare Pages odsyła `/index.html` na `/`; pierwsza wersja poprawki (ab3ef09) tego nie przewidziała i nowa wersja nie mogła się zainstalować, poprawione w następnej — nie HTML w miejscu skryptu / stylu / czcionki / obrazka). Pobieranie po 6 plików naraz, do 3 prób; nieużyta odpowiedź jest zamykana (`body.cancel()` — bez tego kolejna próba tego samego adresu wisi w przeglądarce). Gdy nie da się pobrać skryptu, stylu albo strony, instalacja się nie udaje i zostaje poprzednia wersja. Zła kopia już leżąca w pamięci nie jest używana (plik idzie z sieci i jest podmieniany).
- **Poprawka w bramce:** brak sesji to tylko 401 / 403; inne odpowiedzi → druga próba, potem 503. Przekierowanie na logowanie dostaje tylko strona (`Sec-Fetch-Dest: document`), plik aplikacji dostaje 401.
- **Naprawa urządzenia, które ma złą wersję:** zamknąć wszystkie karty app.mesar.pl i otworzyć ponownie (nowa wersja włącza się sama, gdy aplikacja nie wystartowała — `index.html`, po 4 s). W razie potrzeby: wyczyścić dane witryny.
- Test: `app/tests/sw_bramka_test.py` (na starym `sw.js` pada).

### Limit zapytań Cloudflare (21.12.2026)

- Konto Cloudflare (kontakt@mesar.pl) jest w planie darmowym: **100 000 zapytań dziennie** łącznie dla Workera `api.mesar.pl` i funkcji Pages (bramka app.mesar.pl). Licznik zeruje się o 00:00 UTC (01:00 czasu polskiego). Po przekroczeniu API i logowanie przestają odpowiadać do wyzerowania. 21.12 przyszło ostrzeżenie o 75%.
- **Przyczyna:** radio bazy przez internet z 20.12 — serwer bazy pytał chmurę ok. raz na sekundę, gdy jakakolwiek karta app.mesar.pl była otwarta (ponad 86 tys. zapytań na dobę), karta pytała o ramki co 2,5 s (34 tys.), o stan radiów co 10 s (8,6 tys.) i uzgadniała rekordy co 5–10 s (do 17 tys.).
- **Po poprawce:** serwer bazy bez urządzeń pyta co 12 s (ok. 7 tys. na dobę); z urządzeniem serwer i aplikacja czekają w zapytaniu do 15 s na ramkę (pomiar: 4 zapytania na 30 s bez ruchu zamiast ok. 42). Ramki z eteru idą do chmury osobnym wątkiem tylko wtedy, gdy są. Pierwsze połączenie z radiem bazy przez internet trwa przez to do kilkunastu sekund.
- **Karta nieużywana** (bez akcji, ukryta albo bez dotknięcia od 10 minut) zwalnia radio bazy przez internet, pyta o stan radiów co 5 min i uzgadnia rekordy co 2 min; pierwsze dotknięcie przywraca wszystko. W trakcie akcji nic nie jest ograniczane. Z kanałem na żywo okresowe uzgodnienie rekordów jest co 30 s (zmiany i tak przychodzą od razu).
- local.mesar.pl (serwer bazy) nie zużywa limitu na radio — tam radio idzie bezpośrednio przez `mesar-radio`.
- Zużycie: panel Cloudflare → Workers & Pages → konto → Usage. Jeśli limit okaże się za ciasny przy kilku dowódcach naraz, zostaje plan Workers Paid (decyzja właściciela konta).

### Radio bazy z app.mesar.pl przez tunel — bez Workera (21.12.2026 wieczór)

- **Powód:** 21.12 ok. 16:30 skończył się dzienny limit 100 tys. zapytań Workera; radio bazy „przez internet” pompowało ramki przez `api.mesar.pl`. Oszczędniejsze odpytywanie (wyżej) nie usuwało przyczyny.
- **Teraz:** aplikacja na app.mesar.pl łączy się z mostem radiowym serwera bazy bezpośrednio przez tunel Cloudflare `mesar-baza`, pod adresem **`https://radio.mesar.pl/radio/*`** (strumień `/radio/strumien`, `/radio/tx`, `/radio/stan` — te same co w sieci wozu). Ruch przez tunel nie liczy się do limitu Workera.
- **Wstęp:** `radio.mesar.pl` nie jest za Cloudflare Access. Aplikacja bierze z `GET api.mesar.pl/auth/radio/bilet` (tylko dowódca) bilet `<ważny do>.<id>.<HMAC-SHA256>` podpisany tokenem serwera bazy (`BAZA_SYNC_TOKEN` = `/etc/mesar/sync-token`), ważny 12 h, trzymany w przeglądarce (`bazaBilet`, nie synchronizowany). Bilet idzie w adresie (`?b=`). Caddy (blok `@radio host radio.mesar.pl`) pyta `mesar-auth` `/auth/bilet`; zły / przeterminowany bilet = 403. Poza `/radio/*` ten adres zwraca 404. CORS tylko dla `https://app.mesar.pl`.
- **Zużycie Workera na radio:** jedno zapytanie o bilet na 12 h na przeglądarkę + znak „serwer bazy jest” co 10 min z serwera (144 na dobę). Kolejka ramek w chmurze (`/auth/radio/most|tx|rx`) została w kodzie Workera, ale nikt jej już nie używa.
- **Tunel i DNS:** zadanie `tunel` workflow „Serwer bazy” wystawia oba adresy (`baza.mesar.pl` → panel za Access, `radio.mesar.pl` → most radiowy) i zakłada rekord CNAME `radio`. Adres można zmienić zmienną Workera `BAZA_RADIO_URL`.
- Starsze wydania aplikacji (IPA 0.1.38 i wcześniejsze) nie znają tunelu — na telefonie i tak używają radia przez Bluetooth.
- Test: `app/tests/radio_tunel_test.py` (bilet, bramka, aplikacja przez „tunel”; w 40 s pracy 2 zapytania do chmury).

### 21.12.2026 — przekaźnik SAR 0.5.8: 2 bajty klucza w liście „słyszy bezpośrednio”
- Każdy wpis z advertu ma 2 pierwsze bajty klucza publicznego radia (`sar heard` → 7. pole, np. `AB12`). Panel serwera i Łączność dowódcy pokazują je szarym po nazwie.
- Wpis z samych ramek akcji (bez advertu) nie ma klucza. Scalanie wpisów po numerze MeSAR (0.5.7) działa tylko, gdy radio ratownika ma companion ≥ 0.15.7 (numer w advercie).

### 21.12.2026 — Ustawienia dowódcy z radiem w serwerze
- Gdy radio bazy jest w serwerze: bez klucza publicznego radia, bez karty „Przekaźnik bazy” (wybór z kontaktów) i bez osobnych kart ustawień companiona/przekaźnika — jedna notka z odsyłaczem do panelu serwera (LoRa). Telefon ratownika z companionem po BT ma te karty jak dotąd.
- Usunięte ustawienie regionu (scope) MeshCore.
- Ślad zespołu na mapce w Zespołach: żółty (#ffd400), gruby, z ciemną obwódką.

### 21.12.2026 — spójna informacja o pingu (Łączność dowódcy)
- Gdy radio nie odpowiada PONG, a przekaźnik wozu słyszy jego advert (lista „słyszy bezpośrednio”), aplikacja pisze „brak PONG · radio nadaje …, ramki akcji nie dochodzą” zamiast samego „brak odpowiedzi”. To samo w „Ping radiów” i w kolumnie „Ostatnio słyszany”.
- Taki stan oznacza zwykle radio bez kanału/akcji (np. po wgraniu firmware): połączyć z telefonem i dołączyć do akcji.

### 21.12.2026 — zgłoszenie nawigatora (makieta P4)
- Do akcji dołącza tylko nawigator zespołu. Na telefonie obowiązkowo: imię i nazwisko, telefon; do tego liczba osób w zespole (1–60; powyżej 15 w dodatkowym, 5. polu) i jednostka (opcjonalnie, tylko podpowiedź). W demo bez obowiązku.
- Ramka HELLO (0x11): flagi bity 0–3 jak dotąd, bity 4–7 = liczba osób. Pole nazwy: `kryptonim␟imię i nazwisko␟telefon␟jednostka` (␟ = 0x1F; 32/12/20 bajtów). Dane osobowe idą tylko, dopóki ratownik nie jest zatwierdzony.
- Dowódca (Zespoły → Zgłoszenia): wiersz na nawigatora — liczba osób −/+, wolne sektory jednym kliknięciem, „Zatwierdź → STP-nn” = nowy zespół (nav, navName, phone, unit, extra = osoby − 1) z sektorem; albo „do zespołu…”. Dane w `approved[nr].nav` i w zespole; raport: „nawigator: Imię Nazwisko”, telefon zespołu.
- Test: app/tests/nawigatorzy_test.py (25 nawigatorów, 3 kliknięcia na zespół).

### 21.12.2026 — odbiornik Remote ID dronów na serwerze bazy
- ESP32 z firmware MeSAR-RID wpięty w dowolny port USB serwera (także przez hub). Czyta go usługa **mesar-radio** (`radio.py`, wątek `petla_rid`), nic do niego nie wysyła. Port rozpoznaje po liniach MeSAR-RID w ciągu 20 s; układ, który ich nie przyśle (inny CP210x / CH340), jest pomijany do przepięcia albo „Szukaj ponownie”.
- Panel serwera → **Odbiornik Remote ID** (`panel/www/rid.js`, mapa Leaflet, kafle przez agenta `api/kafel/z/x/y.png` z usługi kafle): drony na mapie, pilot, odległość od wozu (GPS przekaźnika), nazwa i oznaczenie nasz / obcy, ostrzeżenie powyżej 120 m, ruch Wi-Fi na kanałach 1–13, przeloty i CSV, symulacja (tylko w przeglądarce).
- Zapis: `/var/lib/mesar-rid/RRRR-MM-DD.jsonl` (co 5 s na drona, 30 dni) i `znane.json` (nazwy). Katalog zakłada systemd (`StateDirectory`). Pozycja pilota i ID operatora to dane nadawane publicznie przez drona, ale trzymamy je tylko na serwerze.
- Aplikacja dowódcy: `GET /radio/rid` (za /auth/gate albo biletem przez radio.mesar.pl), co 2 s gdy coś leci, inaczej co 10 s. Bez odbiornika na laptopie.
- Firmware **0.2.0**: ruch na kanałach (`w`), liczniki ramek (`fr`), drony bez pozycji co 3 s, nasłuch wszystkich kanałów 1–13.
- Test: `app/tests/rid_serwer_test.py` (udawany ESP32 na pty → usługa → panel → aplikacja).
- **GPS bazy:** odbiornik VK-162 na USB (`/dev/gps`, gpsd) wycofany; wdrożenie samo wyłącza gpsd. Pozycję podaje GPS przekaźnika LoRa (RAK12501), jego stan jest w pasku panelu („GPS bazy 9 sat.”) i na kaflu w Przeglądzie. Czas serwera: chrony z internetu, bez internetu zegar serwera.

## Panel serwera bazy — schemat (K4, 22.12.2026)
- Nazwa **„Wóz” zmieniona na „Baza”** w panelu, aplikacji i na stronie logowania. Zostają wewnętrzne nazwy: domena kont `@woz.`, pole `woz` w API Remote ID.
- Menu z lewej usunięte. Panel to **schemat bazy** (radia w zasięgu → przekaźnik i odbiornik dronów na dachu → companion i serwer w bazie → internet, aktualizacje, dowódca; na dole mapy, ekrany TV, kopia zapasowa), a z prawej szczegóły klikniętego elementu. Kolor i linia pokazują stan. Kliknięcie w logo wraca do podsumowania.
- Pliki: `panel/www/widok.js` (elementy schematu, szczegóły, rysowanie), `panel.js` (dane, czynności, przyciski), `rid.js` (drony). Dane techniczne są w rozwijanych częściach; odświeżanie co 5 s nie zwija ich i nie przewija.
- Stare adresy działają: `#LoRa` → Przekaźnik, `#Mapy offline` → Mapy, `#Urządzenia` → Serwer, `#Sieć i łącza` → Internet, `#Kopie i aktualizacje` → Kopia zapasowa, `#Zdalne zarządzanie` → Aktualizacje (`ALIAS` w `widok.js`).
- Do 1100 px szerokości (tablet pionowo, telefon) schemat zamienia się w listę, a szczegóły otwierają się na całym ekranie.
- Test: `app/tests/panel_schemat_test.py`.
- **Firmware radiów: o aktualizacji decyduje tylko numer wersji** (22.12.2026). Budowa na GitHubie wysyła na nowo wszystkie pliki, także niezmienione, dlatego data pliku nic nie mówi. Każda zmiana w firmware musi podnieść `SAR_FW_VERSION` (companion) albo `SAR_RPT_VERSION` (przekaźnik), inaczej panel jej nie pokaże.
- **Zegary radiów i czas w panelu** (22.12.2026): w radiu zawsze jest UTC (tego wymaga MeshCore, znaczniki czasu idą w ramkach), a panel pokazuje czas polski, zimowy i letni. `mesarctl radia` czyta zegar przekaźnika (`clock`) i companiona (CMD 5), zapisuje `zegar_roznica` (sekundy, radio minus serwer) i sam ustawia spóźniony zegar. MeshCore nie pozwala cofnąć zegara: gdy radio się spieszy, trzeba je zrestartować. Po restarcie z panelu serwer od razu ustawia czas. Wdrożenie ustawia strefę serwera na Europe/Warsaw. Zegar w pasku pokazuje czas serwera.
- **Wykresy obciążenia (48 h)**: agent panelu co minutę zapisuje procesor (średnia minuty), pamięć i temperaturę do `/var/lib/mesar-panel/pomiary.jsonl` (`StateDirectory`), starsze niż 48 h usuwa. `GET /admin/api/pomiary` oddaje średnie z 5 minut; rysuje `panel/www/wykres.js` (podsumowanie i „Serwer”).

## Małe ekrany 3,5" w bazie (24.12.2026)
- Szczegóły i instrukcja: `docs/serwer-bazy/MALE-EKRANY.md`. Program `firmware/ekran35` (Guition JC3248W535), build `firmware-ekran.yml`, wydanie `ekran-latest`.
- Dostęp i podgląd połączenia: panel → „Ekrany” (kod 8 cyfr). Co pokazuje każdy ekran: aplikacja dowódcy → ikona telewizora → „Małe ekrany w bazie”.
- Trasy mesar-auth: `GET /ekrany/maly` (klucz w `X-Mesar-Ekran`), `POST /ekrany/maly/paruj`, `POST /ekrany/maly/ok`, `GET /ekrany/maly/jest`. Tylko sieć bazy, przez tunel `radio.mesar.pl` zwracają 404.

## Ekrany TV i linki do ekranów (22.12.2026)
- **Gdzie co się ustawia:** panel serwera bazy → „Ekrany”: dodanie telewizora i jego adres `/tv/<klucz>` (raz na Raspberry). Co telewizor pokazuje: aplikacja dowódcy, ikona telewizora u góry (telefon: Menu → Ekrany TV).
- **Telewizory w bazie bez internetu:** aplikacja wysyła migawkę (bez danych osobowych) na `POST /ekrany/migawka`, telewizor co 1,5 s pyta `GET /ekrany/moj` (ciasteczko `mesar_tv`). Obsługuje to mesar-auth (`serwer-bazy/auth/ekrany.py`). Migawka jest tylko w pamięci; ustawienia i stałe linki w `/opt/mesar/data/auth/ekrany-ust.json`. Z app.mesar.pl te same trasy idą przez tunel `radio.mesar.pl/ekrany/*` z biletem.
- Zegar telewizora bierze czas z serwera bazy (Raspberry nie ma zegara z podtrzymaniem).
- Kilka urządzeń dowódcy: obraz nadaje jedno; drugie przejmuje po 20 s ciszy albo gdy ma prawdziwą akcję, a pierwsze nie.
- Widoki: mapa, zespoły, mapa i zespoły, drony, pogoda i zmrok, na zmianę. Nieprzyjęty SOS przełącza każdy ekran na mapę (można wyłączyć dla ekranu). Miejsce na DJI: nowy widok w `ROLES`/`rola()` (`ekran.js`), `SCR_WID` (`screens.js`) i `WIDOKI` (`ekrany.py`).
- **Linki przez internet bez logowania:** `https://mesar.pl/e/#k=…`, na stałe (przeżywają koniec akcji, wspólne dla urządzeń dowódcy przez serwer bazy) albo do końca akcji (dla innych służb). Klucz jest w części adresu po `#`, więc nie trafia na serwer.
- Testy: `ekrany_baza_test.py`, `ekrany_okno_test.py`, `ekrany_net_e2e.py` (wymaga `wrangler dev`).
- **Raspberry Pi do telewizorów: jeszcze niekupione** (22.12.2026; 2 telewizory, każdy z własnym Raspberry). Lista zakupów, uruchomienie i lista sprawdzeń: `docs/serwer-bazy/RPi-TV-kiosk.md`.
