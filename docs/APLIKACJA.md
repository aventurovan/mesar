# Aplikacja MeSAR: ekrany i przepływ pracy

Makieta: artefakt „MeSAR – makieta” w Claude.

## Ratownik (telefon)

1. **Start i dołączenie:** stan radia (L1 Pro, bateria, sieć, GPS, przekaźnik, czy słychać wóz), karta „Nowa akcja od dowódcy” → Dołącz. Kafle AKCJA / MOJE ŚLADY / USTAWIENIA. Na Androidzie ostrzeżenie o optymalizacji baterii.
2. **Mapa w terenie:** własna pozycja i ślad, pozostali ratownicy, wóz, sektor z pokryciem, szybkie przyciski (Ślad, Wsparcie, Meldunek…) i **SOS**.
3. **Status i meldunek:** status zespołu (W gotowości / Sprawdzanie sektora / Powrót / Praca zakończona), duży przycisk **ODNALEZIONO**, kafle meldunków, krótki opis, lista ostatnich meldunków ze stanem ACK.
4. **Prowadzenie do punktu:** strzałka kierunku, odległość, azymut; punkty akcji (wóz, znaleziska, miejsca niedostępne); „Oznacz punkt w moim miejscu”.
5. **Znalezisko:** przycisk „Ślad” na mapie albo „Znalezisko…” w Meldunkach → rodzaj (odzież, przedmiot, ślady stóp, świadek, wskazanie psa, ślady pobytu, inne), opis do 12 znaków, opcjonalnie zdjęcie (zmniejszone do ok. 30 kB, idzie tylko internetem; bez zasięgu czeka w kolejce).
6. **Zadanie i raport z sektora:** karta od dowódcy (rodzaj, priorytet, cel, godzina powrotu) w Meldunkach i jednej linii na mapie; po zakończeniu „Raport z sektora…”: przeszukane %, warunki, liczba znalezisk, uwagi, opcjonalnie status „Powrót”.
7. **Czuwak:** podczas „Sprawdzania sektora” brak ruchu i dotyku przez 10–30 min → pytanie „Wszystko w porządku?”, bez odpowiedzi w 60 s → SOS (brak ruchu). Włączany w Ustawieniach.
8. **SOS:** alarm aktywny, licznik kolejnego nadania, pozycja, przyczyna; odwołanie przez przytrzymanie 3 s.

### Jak działa ratownik
1. Przed wyjazdem: L1 Pro naładowany i sparowany, optymalizacja baterii wyłączona.
2. Dowódca ogłasza akcję: **Dołącz do akcji**.
3. Dojście na sektor: status **Sprawdzanie sektora**.
4. Nawigator trójki trzyma kierunek i odstęp od poprzedniej linii, boczni idą obok.
5. Znalezisko: przycisk **Znalezisko** na mapie albo **Meldunek → Znalezisko**. Pozycja dołącza się sama, czekaj na potwierdzenie dowódcy.
6. Koniec sektora: **Sektor zakończony**, czekaj na przydział.
7. Zagrożenie: **SOS** (przytrzymaj 2 s albo przycisk na L1 Pro). Odwołanie: przytrzymaj 3 s.
8. Apel: telefon odpowiada sam.
9. Powrót: status **Powrót**, przy wozie **Praca zakończona**.

## Dowódca (tablet / laptop)

Zakładki: Wywiad · Mapa · Zespoły · Sektory · Zadania · Znaleziska · Pokrycie · Warunki.

1. **Wywiad:** osoba zaginiona (kryptonim, wiek, ubiór, zdrowie, telefon do przekazania Policji), profil ISRID (13 grup: demencja, dzieci wg wieku, grzybiarz, turysta, myśliwy, osoba w kryzysie, autyzm…), teren górzysty/płaski, **pierścienie 25/50/75/95%** wokół ostatniego znanego miejsca (albo własne promienie), wskazówki „gdzie szukać”, zgłaszający, nr zdarzenia, obsada. „Utwórz akcję i wyślij do zespołów”. Kręgi widać też na mapie akcji (przycisk „Kręgi ISRID”).
   - Wartości ISRID (Koester, *Lost Person Behavior*, 2008, strefa umiarkowana) są w `app/www/js/isrid.js` i są **orientacyjne** — do sprawdzenia przez grupę z podręcznikiem.
2. **Mapa akcji:** obsada z alarmami (SOS, brak sygnału, bateria, hopy), mapa z sektorami i pozycjami, dziennik, wiadomość do wszystkich, **Apel**, przełącznik **Tryb awaryjny SF9**.
3. **Zespoły (dowolna liczba):** kryptonim, rodzaj (pieszy, pies, dron, quad, konny, łódź), jednostka (OSP/PSP/policja), telefon, komentarz.
   - Ratownicy z radiem są wybierani z listy słyszanych w sieci (numer + kryptonim z ramki PRZEDSTAWIENIE). Osoby bez radia wpisuje się jako liczbę.
   - Do zespołu można przypisać kilka sektorów. Status zespołu z radiem przychodzi z telefonów, a zespołu bez radia ustawia się strzałkami.
   - Ratownik nie wybiera zespołu sam: ma numer w sieci (losowy, do zmiany w Ustawieniach) i kryptonim, a zespół przydziela dowódca.
   Pod tabelą: sektory nieprzypisane i tablica statusów sektorów.
4. **Nowy sektor:** rysowanie wielokąta, podział obszaru, import GPX, nazwa, powierzchnia w ha, podpowiedź rozmiaru (~5 ha na trójkę w trudnym lesie, do 20 ha dla drona), 6 statusów, przydział zespołu, wysyłka (maks. 5 narożników przez radio).
5. **Zadania:** karta zadania dla każdego sektora: rodzaj przeszukania, priorytet, cel (do 18 bajtów przez radio), godzina powrotu, uwagi na odprawę (tylko wydruk). „Wyślij zadanie” → potwierdzenia od ratowników ✓. Raport po powrocie z POD ≈ %×skuteczność; status sektora ustawia się sam. „Drukuj kartę” → A4 z narożnikami sektora, opisem zaginionego i polami na raport.
6. **Znaleziska:** rejestr numerowany jak na mapie: rodzaj, kto, kiedy, sektor, odległość od ostatniego znanego miejsca, zdjęcie (gdy doszło internetem), ocena: do sprawdzenia / ważne / odrzucone. Wszystko trafia do raportu końcowego.
7. **Punkty akcji (Mapa → „+ Punkt”, dotknij mapy):** sztab, dom zaginionego, pustostan/budynek, punkt koncentracji, lądowisko LPR, zagrożenie, punkt wywiadu. Każdy ma nazwę i promień (okrąg na mapie) i idzie radiem do zespołów (ramka PUNKT). U ratowników punkty są na mapie i w „Prowadź do punktu”. Lista punktów jest w lewej kolumnie mapy, a punkty trafiają do raportu.
8. **Warstwy mapy (przycisk warstw):**
   - **Nachylenie terenu:** 15–25° żółte, 25–35° pomarańczowe, 35–45° czerwone, > 45° fioletowe.
   - **Poziomice:** co 10/20/50/100 m zależnie od zbliżenia.
   - Obie liczone w telefonie z modelu wysokości AWS Terrain (EU-DEM ok. 25–30 m) i zapamiętywane offline. Skarpy i urwiska mogą być bardziej strome niż na mapie.
   - **Szlaki** piesze, rowerowe i narciarskie (Waymarked Trails, OSM).
   - **Przestrzeń powietrzna openAIP** (CTR, ATZ, strefy R/D/P; wymaga darmowego klucza openAIP w Ustawieniach).
   - **Własne warstwy** z plików KML/GPX/GeoJSON (Ustawienia → Mapy), np. strefy dla dronów, plan z SARIA, granice.
   - **Strefy dla dronów PAŻP:** od 8.12.2026 kliknięcie w mapę przy włączonej nakładce PANSA pokazuje kartę strefy (nazwa, rodzaj, wysokości, ważność, czy aktywna teraz) — z usługi WMS PANSA, opis niżej w „Wydzielenia leśne i strefy PANSA”. Wcześniej: PAŻP nie udostępnia otwartych danych stref (DroneMap działa na wewnętrznym API). W aplikacji jest link do DroneMap (karta BSP i ustawienia odbiornika dronów) i warstwa openAIP. Docelowo zapytamy PAŻP (drony@pansa.pl) o dostęp do danych dla OSP.
9. **Hipotermia (Warunki):** szacunek, kiedy temperatura głęboka może spaść do 35 / 32 / 28 °C. Bierze pod uwagę wiek, masę, wzrost, płeć, ubranie (clo), przemoczenie, alkohol/leki, teren, godziny w ruchu i od zaginięcia oraz pogodę godzinową z Open-Meteo (48 h wstecz i 72 h naprzód). Pokazuje wykres. **Bez „procentu przeżycia”**: wynik mówi o pilności i sprzęcie, nie jest podstawą do zakończenia poszukiwań. Model: `app/www/js/hypo.js`.
10. **Kontrola czasu:** pasek alarmów pod zakładkami: **brak kontaktu** z ratownikiem po ustalonym progu (Zespoły → 5/10/15/20/30 min) i **spóźniony powrót** zespołu bez raportu. Sygnał dźwiękowy co 30 s do przyjęcia; „Wywołaj” wysyła „<kryptonim> odezwij”.
8. **Pokrycie i raport:** promień wykrywania 2–100 m, zakres czasu, pokrycie per sektor, **luki na czerwono**, „Luki jako nowy sektor do ponownego”, „Zakończ akcję · raport PDF + GPX”.

### Jak działa dowódca
1. Wywiad: dane zaginionego, ostatnie znane miejsce i czas, profil. Utwórz akcję.
2. Podziel teren na sektory: ok. 5 ha na trójkę w trudnym lesie, do 20 ha dla drona.
3. Zespoły: przypisz sektor każdej trójce.
4. Mapa: pozycje, ostatnio słyszany, alarmy SOS i brak sygnału.
5. Apel co 30–60 min.
6. Pokrycie: czerwone luki oznacz Do ponownego przeszukania.
7. Udostępnij służbom link tylko do podglądu.
8. Koniec: Zakończ akcję, raport PDF i GPX.

## Wydzielenia leśne i strefy PANSA na mapie (8.12.2026, makieta `docs/makiety/wydzielenia-pansa.png`)

Dane wydzieleń: kafelki BDOT, warstwa `lasy` (Bank Danych o Lasach). Moduł `js/forest.js` czyta kafelek wprost — z pamięci offline albo serwera MeSAR (`bdotTileBuf` w `maps.js`), a nie to, co akurat narysowała mapa, więc działa dla dowolnej pozycji i bez internetu, jeśli kafelek był pobrany. Wszystko zależy od przełącznika „Wydzielenia leśne (BDL)” w stylu mapy.

1. **Szukanie po adresie leśnym** — w polu „Szukaj na mapie” dowódcy: „197d”, „197 d”, „Bielsko 197d”, „197”. Szuka w promieniu ok. 15 km od bazy (bez akcji — od środka mapy), najbliższe najpierw, z nadleśnictwem, rodzajem, powierzchnią i odległością. Kliknięcie: mapa na wydzielenie + karta. Bez internetu działa, jeśli kafelki okolicy są w pamięci. (U ratownika na razie bez pola szukania — ratownik ma pasek „Jesteś w”.)
2. **Adres leśny przy pozycji** — u ratownika na mapie pasek „JESTEŚ W 197d · Nadl. Bielsko / młodnik, buk 14 lat” (sprawdzany co 15 s, po ruchu o 15 m). U dowódcy adres dopisuje się sam do wpisów dziennika z pozycją (meldunki, znaleziska, SOS) jako `e.las`. Radiem nie idzie nic więcej — dowódca liczy adres u siebie.
3. **Karta po dotknięciu** pustej mapy (od przybliżenia 13): numer, nadleśnictwo, nr leśnictwa, młodnik/drzewostan, gatunek i wiek, powierzchnia, adres BDL, żółty obrys wydzielenia na 15 s. Dowódca: „Wyślij jako punkt”, „Nowy sektor z wydzielenia” (obrys uproszczony do 10 narożników — limit radia; przy granicy kafelka obrys może być ucięty). Nazwy leśnictwa w danych BDL nie ma — jest numer.
4. **Teren w sektorze** — na liście sektorów i w karcie sektora: młodniki (ha i %; od 15% wyróżnione), przeważające gatunki i wiek (10–90 percentyl), „poza lasem N%”, numery wydzieleń. Próbkowanie siatką 20×20 w telefonie dowódcy. Tylko opis terenu — bez POD.
5. **Strefy PANSA po kliknięciu** — gdy włączona jest nakładka „Strefy dla dronów”, „DSS/CAA” albo „Drone Tower”: zapytanie `GetFeatureInfo` (JSON) do serwera PANSA (`maps.uav.pansa.pl/utm/wms`, `maps-mp.uav.pansa.pl/utm/wms`). Pola z serwera: `designator`, `type` (ATZ, TRA, …), `geozone` (DRA-R, DRA-P, DRA-I, DRA-U), `lower_limit`/`upper_limit` (metry; 0 = GND), `start_time`/`end_time` (ważność), `is_h24`, `parent`, `layer` (`active-airspace` = aktywna teraz). FIR/FIS i ostrzeżenia dla całego kraju są pomijane. Wymaga internetu; bez niego karta odsyła do DroneMap. W aplikacji natywnej przez CapacitorHttp (bez CORS).

Kolejność kliknięć: znacznik → sektor (karta sektora) → dopiero pusta mapa. W karcie sektora jest linia „W tym miejscu: 197d · młodnik… ›” i „Strefa PANSA: … ›”, bo sektor zasłania las. W trybach rysowania, punktu, pomiaru, tropu i celu karta się nie otwiera.

Kafelki od 8.12.2026 mają dodatkowe pola `pow` (ha), `les` (nr leśnictwa), `adr` (adres BDL) — `tools/tiles/bdot.py`. Starsze kafelki działają, tylko bez powierzchni, leśnictwa i adresu na karcie. Test: `app/tests/wydzielenia_test.py`.

## Obiekty OpenStreetMap (dowódca)

Przycisk **Obiekty OSM** na mapie dowódcy (zakładki Mapa i Sektory). Kategorie: ławki/wiaty/schrony, punkty widokowe i szczyty,
cmentarze, kościoły i kapliczki, przystanki; zagrożenia — ruiny i pustostany, bunkry, jaskinie/sztolnie/szyby, urwiska
i kamieniołomy, maszty/wieże/kominy/słupy WN, zbiorniki/jazy/mosty, przejazdy kolejowe; logistyka — stacje paliw i sklepy, parkingi.
Szybki wybór: „pod profil” (profil ISRID z wywiadu, np. osoba w kryzysie → widoki, mosty, tory, urwiska, maszty),
„zagrożenia dla ratowników”, „logistyka”. **Pobierz dla widoku** pyta Overpass o widoczny fragment (zoom ≥ 12, do ok. 15 × 15 km).

Po dotknięciu znacznika: wszystkie znaczniki OSM (numer przejazdu PLK z naklejki, telefon stacji, wysokość i materiał masztu…),
dla przejazdu przypomnienie „112 + numer z żółtej naklejki”, linki *Pokaż / Edytuj w OSM*. **Wyślij do zespołów** otwiera arkusz
punktu z podpowiedzianą nazwą, rodzajem (zagrożenie / inny) i notatką — po zapisaniu punkt idzie radiem i internetem
(i do gości), a znacznik OSM dostaje grubszą obwódkę. Obiekty OSM widzi tylko dowódca; ratownicy dostają wyłącznie wybrane punkty.

## Lokalizator osoby zaginionej (dowódca)

- Zespoły → „Lokalizator osoby zaginionej” → „+ Nowy link”. Link `https://mesar.pl/l/#<kod>/<token>` dowódca wysyła SMS-em ze swojego telefonu (MeSAR nie ma bramki SMS). Uruchomienie lokalizatora samo otwiera dostęp gości (ten sam serwer i ten sam czas życia danych).
- Osoba naciska „Wyślij moją lokalizację”; strona śle pozycję, dokładność, baterię i stan (czeka / nie mogę iść / ranny / słyszę ratowników) co kilkanaście sekund, pokazuje polecenia dowódcy.
- U dowódcy: alarm, różowy znacznik z okręgiem dokładności, „Punkt dla zespołów (radio)”, „Ustaw jako ostatnie znane miejsce”, „Zatrzymaj”. Nic z tego nie idzie do SARIA ani na telefony ratowników poza punktem wysłanym ręcznie.
- **SMS awaryjny (14.12.2026):** przy „+ Nowy link” dowódca podaje numer sztabu (kolumna `loc.tel`, kasowana z akcją). Gdy strona osoby dwa razy nie wyśle pozycji, pokazuje „Nie ma internetu?” z gotowym SMS-em `MESAR lat lon +-acc m HH:MM bat N% STAN` (link `sms:` z numerem). Dowódca: „Nanieś SMS z pozycją” — parser przyjmuje ten format, zwykłe współrzędne i linki map; pozycja z SMS jest trzymana w tym urządzeniu (`mesar.locSms:<kod>`) i zastępuje serwerową, gdy jest nowsza; wpis w dzienniku. Bez lokalizatora — sam punkt.
- Serwer: `server/src/guests.js` (tabele `loc`, `lmsg`), strona `site/public/l/index.html`. Testy: `app/tests/locator_e2e.py` (wymaga `wrangler dev` na :8788), `app/tests/lok_sms_test.py` (serwer podstawiony).

## Tropy (dowódca)

- Zakładka „Tropy” (dawniej Znaleziska): jedna oś czasu — znaleziska ratowników, zgłoszenia gości i tropy wpisane przez dowódcę („+ Trop”: osoba widziana z kierunkiem, świadek, kamera, pies; godzina zdarzenia osobno od godziny wpisu).
- Każdy trop ma status (nowy / sprawdzany / potwierdzony / wykluczony) i wiarygodność; trafiają do raportu. Miejsca, gdzie osobę widziano, łączy na mapie różowa linia w kolejności czasu.
- Tropy dowódcy zostają na jego urządzeniu; do zespołów idzie tylko punkt wysłany ręcznie. Test: `app/tests/tropy_test.py`.

## Podkłady mapy

- **Ratownik** ma jedną mapę: **wektorową BDOT10k** (MapLibre, płaska, bez 3D; ciemna w motywie nocnym, jasna w dziennym — przełącza się sama). Gdy punkt akcji leży poza zbudowanym województwem albo telefon nie ma WebGL — zapasowo **OSM MeSAR** (ciemna). Źródło: nasz serwer (`api.<domena>/tiles`, Cloudflare R2; BDOT10k + lasy BDL + wysokości z NMT budowane przez GitHub Actions). Na telefon mapa zapisuje się z wyprzedzeniem: przy „Dołącz” albo z paczki misji (kod QR) — rejon akcji, BDOT z8–15 i wysokości z8–13 — oraz ręcznie przez „Pobierz obszar”. Bez zasięgu mapa czyta się z pamięci telefonu; niepobrany kafelek jest pusty i dociąga się po powrocie zasięgu. Później dodatkowo z serwera bazy w wozie przez Wi-Fi (etap „Wi-Fi sztabowe”).
- **Dowódca** wybiera: ortofotomapa i topo MeSAR/GUGiK, OSM (nasz i publiczny), OpenTopoMap, CyclOSM, OSM Humanitarian, Esri (zdjęcia, topo; nakładki „nazwy” i „drogi” na zdjęcie), Mapy.com turystyczna i zimowa (klucz). Esri i publiczne serwery OSM działają tylko z internetem i nie są zapisywane „Pobierz obszar”. Map Google nie dodajemy — ich licencja nie pozwala na kafelki poza własnym API Google.
- Przełączenie dzień/noc nie zmienia położenia mapy.

## Wywiad: ostatnie znane miejsce

- Na mapie pole „współrzędne albo adres”: współrzędne dziesiętne, z N/E, w stopniach-minutach(-sekundach) — działają bez internetu; adres szuka Nominatim (OSM), wymaga internetu, wynik wybiera się z listy.
- „Cały ekran” powiększa mapę do wskazania punktu; „Gotowe” wraca do wywiadu. Pod mapą widać współrzędne punktu. Test: `app/tests/lkp_test.py`.

## Plan (dowódca, panel „Plan” na mapie) — planowanie P1, 13.12.2026
Źródło planu (MeSAR / SARIA / SARIA z zapasem, w akcji zmiana z PIN-em i wpisem w dzienniku), profil zaginionego z pilnością (7 czynników 1–3, korekta ręczna), podpowiedź kategorii z wywiadu, obszar z pierścieniami i źródłem. Na mapie zawsze jeden plan. Szczegóły: docs/PLANOWANIE.md, „Etap P1”.

## Wywiad: pytania, miejsca, ostrzeżenia (14.12.2026)
- Pod Wywiadem karta **„Pytania do wywiadu · kategoria”**: pytania zależne od kategorii zachowania (`wywiad.js questions`; grupy: demencja, kryzys/depresja, dziecko, autyzm i choroba psychiczna, teren — grzybiarz, turysta, myśliwy — plus pytania wspólne). ★ = pytać najpierw; licznik odpowiedzi i ★ bez odpowiedzi. Odpowiedzi w `wywiad.odp` (usuwane z danymi osobowymi po akcji). Pytania pisane dla MeSAR — porównano z wywiadem SIRON (baza wiedzy Grampian + pytania WGPR, bez zapisu odpowiedzi) i SAR TRACK (formularz sekcjami, miejsca z wywiadu).
- **Ostrzeżenia** (`warnings`): demencja i wiek ≥ 65 (albo nieznany) → „Oceń ryzyko samobójstwa”; depresja → to samo z podpowiedzią zmiany kategorii; odpowiedź o śmierci / liście przy depresji i kryzysie → „Sygnały zamiaru samobójczego” (czerwone); brak środka transportu → „Ustal środek transportu”.
- **Miejsca z wywiadu → Cele**: rodzaj (dom, dawny adres, praca, działka, kościół, cmentarz, sklep, ulubione, poprzednie odnalezienie, cel wyjścia, inne) + adres (PRG/OSM/Nominatim jak przy ostatnim miejscu) albo współrzędne. Każde miejsce z położeniem jest od razu własnym Celem (`celeOwn`, id `wyw:…`, w Celach oznaczone „wywiad”); usunięcie w Wywiadzie albo w Celach zdejmuje oba (z pytaniem o punkt u zespołów).
- W modelu POA (`poaModel`, `targets`) miejsca dostają razem **20%** masy w kołach 200 m (dom, cel wyjścia i poprzednie odnalezienie ×2), pierścienie resztę — założenie do sprawdzenia (PLANOWANIE.md, P6).
- Kategoria **Depresja** (osobno od „Osoba w kryzysie”); „depres” w zdrowiu podpowiada Depresję, list / myśli samobójcze — Kryzys.
- **Pierścienie** (`isrid.js ringInfo`): dla demencji i depresji, gdy znana płeć i środek transportu (pieszo, samochód, komunikacja) — dane Grampian (2007) z płcią i transportem; płeć nieznana → szersze z dwóch; reszta kategorii — ISRID (Koester) z terenem. Źródło i uwagi pod pierścieniami w Wywiadzie i w planie (`rings_source`). Transport domyślnie „nie wiadomo” (liczone pieszo, z ostrzeżeniem).
- Test: `app/tests/wywiad_test.py`, `plan.test.mjs`.

## Nazwy sektorów z rodzajem (14.12.2026)
- Sektor ma rodzaj w nazwie: **A** obszarowy (tyraliera), **Q** szybki (drogi, ścieżki, cieki), **DRON**, **P** pies, **W** woda; numer osobno w każdym rodzaju (A-01, A-02, Q-01, DRON-01). Stare sektory bez rodzaju zostają „S-nn”.
- Skąd rodzaj: nowy sektor narysowany — wybór w oknie „Nowy sektor” (domyślnie A; rodzaj przeszukania „Szybkie” albo „Wzdłuż linii” podpowiada Q); pas wzdłuż linii → Q; podział obszaru → z powodu sektora (rdzeń, teren → A; drogi, cel → Q; woda → W). Zmiana: okno sektora na mapie → „Rodzaj ▾” (nowy numer w nowym rodzaju).
- Rodzaj i numer idą w ramce SEKTOR (2 B na końcu), więc ratownicy widzą tę samą nazwę; radia M1/Wio — w następnym wydaniu firmware.
- Demo akcji: A-01, Q-01 (pokaz: A-01, Q-01, P-01, DRON-01); demo.mesar.pl: A-01 ALFA, A-02 BRAVO, P-01 K9, DRON-01.

## Dane z terenu (dowódca, panel Plan, 14.12.2026)
- Namiar BTS (od 14.12.2026 wieczorem): operator (260-01/02/03/06), godzina logowania, UMTS (bez TA), ID komórki rozkładane wg 3GPP (`bts.js decodeCell`: ECI → eNB + komórka, NCI → gNB o długości 22–32 bit + komórka, UC-Id → RNC + CI), współrzędne masztu także w zapisie UKE `494859N 0190214E`; przy ≥ 2 namiarach warstwa „zgodność namiarów” (`btsAgreement`: iloczyn wiarygodności bez terenu, siatka 140×140).
- Karta „Dane z terenu”: **Szerokość przeszukania** (Rd z pomiaru na odprawie + widoczność → W = 1,8/1,6/1,1 × Rd dla wszystkich zespołów pieszych; „Tabela” wraca do tabeli wg terenu), **Poszlaki** (sektor, pewność, opis → Bayes na POA, wpis do dziennika i historii planu; to inna rzecz niż „Znalezisko” ratownika), **Namiar BTS** (maszt, azymut, wiązka, technologia, TA, wysokość, zasięg; opcjonalnie zmiana POA; na mapie wiązka i pasmo TA; dane tylko w stanie planu laptopa).
- POD po raporcie „bez wyniku” liczony z siatki śladów (`podraster.js`), zespół „Dron” — ze śladu drona. Wywiad: „Znany kierunek odejścia”. Model wędrówki: tryb odjazdu (parkingi, przystanki).
- `app/www/narzedzia/walidacja.html` — walidacja MapScore modelu wędrówki; przypadki w adresie po #.

## Model wędrówki (dowódca, panel Plan, 14.12.2026)
- Karta „Model wędrówki” pod Źródłem planu: „Policz model wędrówki” → 5000 wirtualnych osób po terenie MeSAR (szczegóły i sprawdzenie: PLANOWANIE.md). Wynik: zachowania i ich udziały („Zmień udziały” — zapis na kategorię, „Domyślne dla kategorii”), 3 grupy miejsc, gdzie kończy najwięcej osób, zgodność z pierścieniami, POA sektorów; „Użyj jako POA” albo „Średnia z modelem” (zatwierdza jak model/konsensus, wpis do dziennika). W Sektory · POA zakładka „Wędrówka”.
- Mapa (tylko na panelu Plan): mapa cieplna (żółty → ciemnoczerwony, skala do 97. percentyla), przykładowe trasy (fioletowe przerywane), etykiety 3 miejsc, legenda w lewym dolnym rogu z przełącznikami Mapa cieplna / Przykładowe trasy / Pierścienie.
- Wynik ważny dla bieżącego PLS; po zmianie PLS — przeliczyć. Test: `app/tests/wedrowka_test.py`, `plan.test.mjs`.
- Mapa cieplna i obszar teoretyczny są na mapie stałymi warstwami (`keepOverlay`) — w MapLibre obraz wczytuje się asynchronicznie, a zdejmowanie i dodawanie go przy każdym odświeżeniu mapy (co sekundę w akcji) powodowało, że nie pojawiał się wcale.
- **demo.mesar.pl:** rozdział „Plan” (2:30–3:15): Plan → Policz model wędrówki → mapa cieplna, miejsca → „Użyj jako POA” → Dane z terenu (Rd 25 m, poszlaka, namiar BTS z fikcyjnym masztem). Demo trwa 8:41 (`tour.js`: `PLAN_S`, `LEN`); godzina ostatniego widzenia w demo = 3 h przed startem. Instrukcja dowódcy: rozdział 3 „Plan poszukiwań” (zrzuty `d-wywiad-pytania`, `d-wedrowka`, `d-dane-terenu` z workflow „Zrzuty do instrukcji”).

## Cele i trasy (dowódca, zakładka „Cele”)

- **Start** = miejsce ostatniego widzenia: PLS z planu SARIA, a bez planu — z Wywiadu.
- **Cele SARIA** (`cel{nr}`) w kolejności `priority`, z wagą `poa` i stałym zastrzeżeniem, że to założenie projektowe SARIA, niezwalidowane na polskich danych.
- **Punkty blokad SARIA** (`kind: post`, umowa 0.4) wg `rank`: gardło, korytarz, w klinie, zalecenie, godzina wyliczenia pierścienia. MeSAR nie liczy własnej listy blokad. Na mapie romby z numerem (czerwona ramka = gardło).
- **Miejsca z mapy (OSM)** pod profil osoby — osobna sekcja, ułożona wg odległości od startu, bez liczbowego priorytetu. **Własne cele** dodaje się dotknięciem mapy (`store 'celeOwn'`).
- **Cel → punkt dla zespołów (13.12.2026):** lista „Cele” jest robocza (tylko u dowódcy). „Zadanie: sprawdź cel” robi z celu punkt akcji rodzaju **8 „Cel do sprawdzenia”** (fioletowe kółko z celownikiem; radia punktów nie rysują, więc bez zmian w firmware) wysyłany zespołom.
  Cel pamięta swój punkt (`store 'celePts'`: id celu → numer punktu): w karcie „✓ Wysłany zespołom” + „Punkt u zespołów — zmień / usuń”, na liście dopisek „u zespołów”. Usunięcie celu pyta „Usunąć też punkt u zespołów?” (Usuń też punkt / Zostaw punkt); usunięcie punktu (Zespoły → Punkty) zdejmuje dopisek, cel zostaje do analizy. Test: `app/tests/cele_test.py`.
- Ekrany dotykowe (`pointer: coarse`, np. iPad): przyciski narzędzi mapy min. 48 × 76 px, odstęp 8 px.
- **Trasa** do wybranego celu: najkrótsza droga po drogach i ścieżkach OSM (`app/www/js/routes.js`, A*; ruchliwe szosy mają wyższy koszt, autostrad nie ma). Sieć dróg z serwera MeSAR (`osm/drogi_<x>_<y>.json.gz`, `tools/osm/roads.py`, odświeżana z obiektami OSM co tydzień; po pierwszym użyciu działa z pamięci telefonu), poza naszym obszarem z Overpass. To czysta geometria — bez prawdopodobieństw.
- **Zadania:** „sprawdź cel” = punkt dla zespołów radiem; „przejdź trasę od celu” = pas wzdłuż trasy (od celu w stronę startu) w zakładce Sektory → zwykłe sektory. Tych sektorów nie wiążemy z zadaniem SARIA, bo trasa nie przenosi POD na strefy.
- **Meldunki do SARIA** (ręcznie, do skrzynki „do zatwierdzenia”): dla celu „w toku”, „cel sprawdzony”, „trasa cel→PLS przebyta” jako status zadania `cel{nr}` z notatką, bez POD; dla posta „blokada obsadzona” jako obserwacja typu `inne` z opisem „post P1 obsadzony” (tymczasowo — pytanie o docelowy sposób jest w issue #1).
- Testy: `app/tests/routes.test.mjs` (graf i trasy), `app/tests/cele_test.py` (ekran na atrapie SARIA 0.4).

## Wybór warstw mapy (dowódca)

- **Panel „Mapa”** (9.12.2026, makieta `docs/makiety/mapy/A.png`, katalog `0-katalog.png`): przycisk warstw otwiera panel z trzema kartami:
  - **Podkład** — 6 zestawów „do czego” (Las, Góry, Woda, Miasto, Dron, Noc), **4 podstawowe podkłady z podglądem** (`MAIN_BASES` w `app.js`, miniatury `app/www/img/mapy/*.jpg` — prawdziwe kafelki okolic Wapienicy z14 (Esri, OSM MeSAR, topo MeSAR, OpenTopoMap; wektorowa ze zrzutu aplikacji)) ze znaczkiem offline / internet i gwiazdką „na mapie”:
    Mapa wektorowa (z BDOT10k, sama noc/dzień wg motywu), Lotnicza (zdjęcia: Esri domyślnie / GUGiK / GUGiK HR — przyciski pod kafelkami), Miasto (z OpenStreetMap, serwer MeSAR), Topograficzna (z GUGiK). W opisie kafelka — z czego jest mapa. Turystyczna (Mapy.com / OpenTopoMap) i Bez podkładu od 9.12.2026 tylko w „Inne źródła”.
    „Inne źródła” (zwinięte): OSM online, Topo GUGiK online, Mapy.com zimowa, Esri Topo, CyclOSM, HOT. Pod spodem włączone nakładki (suwak, kolejność, wyłącz) i „Styl Mapy MeSAR…”.
  - **Nakładki** — szukanie, włączone nakładki, 6 grup z ikonami: Teren, Las, Drogi/adresy/szlaki (z koleją), Woda i ogień, Dron i lotnictwo, Pogoda i łączność.
  - **Akcja** — co widać z akcji (ratownicy, ślady, sektory…, tylko na Mapie, w Sektorach i Celach); licznik ukrytych w nazwie karty.
- **Szybki przełącznik na mapie**: „Zestaw: nazwa” (albo „Zestawy”) + trzy ulubione podkłady jako przyciski z samym tekstem — domyślnie **Mapa** (BDOT), **Lotnicza** (Esri), **Miasto** (OSM); podgląd tylko w panelu (`mapcfg.fav`). Podświetlenie obejmuje całą kartę (np. GUGiK = Lotnicza). „Ukryte: n · pokaż” stoi w tym samym wierszu.
- **Zestawy** (`MAP_PRESETS` + `themePreset`): „Zapisz obecny układ” dodaje własny zestaw (`store 'mapPresets'`, do 8). Od 9.12.2026:
  - **Las** — Mapa wektorowa (BDOT, ma granice wydzieleń i młodniki) + szlaki piesze (od 9.12.2026; na zdjęciu Esri granic wydzieleń nie było widać);
  - **Góry** — topo MeSAR + szlaki piesze + szlaki MTB;
  - **Woda** — Mapa wektorowa + zagłębienia/koryta potoków (nasz serwer) + obszary powodzi ISOK + hydranty;
  - **Miasto** — OSM MeSAR + numery domów (Geoportal) + hydranty + przejazdy i stacje PLK;
  - **Dron** — Mapa wektorowa + strefy PANSA, DSS/CAA, Drone Tower, przeszkody lotnicze;
  - **Dzień / Noc** (zależnie od motywu, `themePreset`): w motywie ciemnym „Dzień” = OSM MeSAR na stałe jasna (`osmmL`); w motywie jasnym „Noc” = OSM MeSAR na stałe ciemna (`osmmD`). Te dwa podkłady są ukryte na listach (`hidden`), w panelu podświetlają kartę „Miasto i adresy”.
  W motywie dziennym zestawy z Mapą wektorową biorą jej jasną odmianę. Zestaw „Topo + rzeźba terenu” usunięty (zostaje domyślnym układem nowego dowódcy).
  Offline działają Mapa MeSAR, topo MeSAR i OSM MeSAR oraz nakładki zagłębień i wydzieleń; reszta wymaga internetu, a obejrzane kafelki zostają w pamięci.
- **Nakładka „Wydzielenia leśne, młodniki — offline”** (`OVERLAYS.lasy`, 8.12.2026): warstwy `lasy-*` z naszych kafelków BDOT nad dowolnym podkładem (np. zdjęciem). Definicja z polem `only: 'lasy'` — `bdotStyleFor` w `mapstyle.js` zostawia tylko te warstwy, bez tła i rzeźby. Nad podkładem BDOT jest pomijana (podkład już je ma).
- **Wiatr i Temperatura z Open-Meteo** (siatka strzałek i etykiet °C) — dodane i usunięte 9.12.2026, źle wyglądały. Do zrobienia później w ładniejszej formie (jak Windy): temperatura przy gruncie, na 2 m, odczuwalna, wiatr. Zapisane ustawienia z tymi nakładkami czyści `mapCfg`.
- **Remiza zawsze na mapie** (9.12.2026, 🚒, `drawUnit` w `app.js`, punkt z Ustawienia → Remiza) u dowódcy i ratowników. Nie liczy się do „Dopasuj do całej akcji” (`fitAll` bierze tylko sektory i ludzi), więc nie oddala widoku.
- **Nakładka „Repeatery SF6” usunięta** (9.12.2026) — zapisane ustawienia z nią są czyszczone przy odczycie (`mapCfg`).
- **Hydranty i punkty czerpania wody** (Overpass/OSM, od zbliżenia 12): od 9.12.2026 jedno zapytanie o wszystkie brakujące pola siatki 0,05°, punkty zostają na mapie aż nowe są gotowe, spóźnione odpowiedzi są pomijane (wcześniej znikały przy przybliżaniu). Pola zapamiętane w urządzeniu (`water:<pole>`). Test: `app/tests/hydranty_test.py`.
- **Paski włączonych nakładek** na dole mapy, z krzyżykiem do wyłączenia.
- Panel otwiera się z prawej (ekran ≥ 900 px; mapa zwęża się), na telefonie dowódcy jako arkusz od dołu. Ratownik ma krótką listę nakładek bez wyboru podkładu.
- W trybie dziennym kolor wiodący aplikacji jest czerwony (`--acc` w `app.css`), w nocnym żółty — tak jest ustawione w stylach.

## Narzędzia mapy dowódcy (2.12.2026)

- **Pas wzdłuż linii** (Sektory → „Pas wzdłuż linii”): linia po drodze, potoku albo szlaku, szerokość pasa 20–400 m, odcinki do 150–1000 m. Pas dzieli się w wierzchołkach linii i co zadaną długość na czworokąty o wspólnych bokach — każdy to zwykły sektor (ramka radiowa mieści 5 narożników). Geometria: `corridorSectors()` w `app/www/js/maptools.js`.
- **Pomiar** (Mapa → „Pomiar”): przełącznik **Linia / Powierzchnia**. Linia: długość, azymut ostatniego odcinka, profil wysokości z podejściami i zejściami. Powierzchnia (3.12.2026): obrys zamyka się sam, pole w m² / ha / km² i obwód. Lista sektorów pokazuje powierzchnię każdego i sumę (razem / przeszukane). Wysokości z tego samego modelu co nachylenie (ok. 30 m, kafelki zapamiętane offline), więc profil jest orientacyjny.
- **Nakładki** są pogrupowane (Teren, Las, Adresy i drogi, Szlaki, Woda i pożar, Kolej, Lotnictwo, Pogoda i sieć). Włączone mają suwak przezroczystości i strzałki kolejności (`mapcfg.op`, kolejność w `mapcfg.over`). Ratownik widzi tylko krótką listę (bez `cmd: true`).
- Nowe nakładki dowódcy: ekspozycja stoków, zagłębienia terenu (nasz serwer, `tiles/doly`), szczyty, obwody łowieckie, adresy (KINA), obszary zagrożenia powodzią (ISOK), dojazdy pożarowe i zagrożenie pożarowe (BDL), linie, przejazdy i stacje PLK, strefy i przeszkody PANSA. Poza zagłębieniami wszystkie są cudzymi usługami WMS i wymagają internetu.
- **Obiekty OSM**: doszły ambony, ogródki działkowe, pomniki, bagna, przepusty, stacje energetyczne i wiatraki (20 kategorii). Rzek i linii energetycznych jako linii nie pokazujemy — obiekty to punkty.
- **Format współrzędnych** (Ustawienia): DD, DMS, UTM, MGRS — do wyświetlania; wpisywać można w każdym. Przeliczenia sprawdzone względem pyproj i biblioteki mgrs (`app/tests/maptools.test.mjs`). Test ekranów: `app/tests/maptools_ui_test.py`.

## Na mapie — ukrywanie warstw akcji (dowódca, 3.12.2026)

Panel „Warstwy” na Mapie, w Sektorach i Celach ma na górze sekcję **Na mapie · akcja**: Ratownicy, Ślady, Sektory, Podpisy przy znacznikach, Tropy i trasa obserwacji, Punkty akcji, Kręgi ISRID, Plan SARIA, Goście i lokalizator, Drony, Dokładność GPS (domyślnie wyłączona — okręgi dokładności z pozycji). Ślady z ostatnich 15 min / 1 h / 3 h / całe. Wyłączone podpisy pokazują się po najechaniu, ale SOS i brak kontaktu zawsze mają podpis. Gdy coś jest ukryte, przy przełączniku podkładów świeci „Ukryte: N · pokaż” (jedno kliknięcie przywraca wszystko) — żeby nikt nie przeoczył ukrytych zespołów. Ustawienie zostaje w urządzeniu (`mapVis`, `trackMin`, `ringsOn`). Test: `app/tests/widocznosc_test.py`.

## Układ pod laptop FHD (3.12.2026)

Zakładki dowódcy mieszczą się bez przewijania strony na laptopie 1920×1080 (obszar ok. 1920×945 w Chrome). W Zespołach zamiast kart Lokalizatora, Gości i Ekranów jest jeden wąski pasek: „Zgłoszenia” (z licznikiem, „auto”), „Lokalizator SMS”, „Goście QR”, „Ekrany” — panel otwiera się po kliknięciu, a karta zgłoszeń pokazuje się sama tylko, gdy ktoś czeka (w dwóch kolumnach). Długie listy (obsada, dziennik) przewijają się w swoich kolumnach. Sprawdzenie: skrypt w teście mierzy `scrollHeight` każdej zakładki w demo.

## Lekki układ dowódcy — wariant A (≥ 1440 px, 8.12.2026, makieta `docs/makiety/lekki/A.png`)
- Na ekranach od 1440 px szerokości nagłówek to jeden pasek 48 px: nazwa akcji (lub wybór pulpitu na Pulpicie) · zakładki z podkreśleniem · ikony (czat z licznikiem, motyw, skróty, ekran sztabu) · „Edytuj układ” · zębatka · SF9/SF6 · Apel.
- Zakładki stoją zawsze na środku ekranu (siatka 1fr · auto · 1fr), więc nie przesuwają się przy zmianie zakładki ani długości nazwy akcji; długa nazwa skraca się wielokropkiem.
- Kafelki stanu (czas akcji, zachód, pogoda, w terenie) są w pasku tylko poza Pulpitem i tylko te, które się mieszczą — chowane od lewej (`lkFit()`). Poniżej 1700 px zakładki są ciaśniejsze, a „Edytuj układ” ma napis „Układ”.
- Lewa listwa mapy węższa (64 px), cieńsze ramki, przyciski narzędzi 32 px; pasek stanu mapy ukryty poniżej 1760 px.
- Poniżej 1440 px zostaje dotychczasowy układ dwuwierszowy, poniżej 900 px — dowódca na telefonie. Klasa `body.lekki`, nagłówek `.dhead.lk`; nazwy klas i `data-` bez zmian, więc testy i skróty działają jak wcześniej. Zmiana szerokości okna przełącza układ od razu (bez przeładowania).

## Nakładki terenu na mapie MapLibre — poprawka czarnego kwadratu (8.12.2026)
- Zasięg RPT, czas dojścia i widoczność rysują się jako obraz na mapie. MapLibre rysuje obraz o bokach 2ⁿ (np. 512×512) filtrem z mipmapami, których dla obrazu nie tworzy — tekstura jest „niekompletna” i wychodzi czarny prostokąt zasłaniający podkład. `glmap.js` `_image` poszerza taki obraz o 1 px przed dodaniem. Test: `app/tests/nakladka_gl_test.py`.

## Czas dojścia — legenda (8.12.2026)
- Pod przyciskami: trzy kwadraty z powierzchnią pasm (do 15 / 30 / 60 min, km²) i krótkie objaśnienie. Pasma mają jaśniejsze krawędzie (granica 15/30/60 min), wypełnienie mocniejsze niż wcześniej (ten sam kolor cyjan).

## Meldunek głosem (ratownik, 3.12.2026)

Meldunek → **🎤 MELDUNEK GŁOSEM**: dotknij i mów, tekst pojawia się na żywo i można go poprawić. Rodzaj rozpoznawany po słowach (ślad/przedmiot, wsparcie, niedostępne, sektor zakończony, wezwij, bateria, wiadomość; „odnaleźliśmy…” → ODNALEZIONO z mocnym potwierdzeniem), można go zmienić ręcznie. Wysyłka: radiem zwykły MELDUNEK z rodzajem, pozycją i pierwszymi 12 znakami (tyle mieści ramka), a pełny tekst z pozycją internetem do dowódcy w czacie (bez sieci — kolejka). Rozpoznawanie: w aplikacji Android/iOS wtyczka `@capacitor-community/speech-recognition` (działa bez internetu, gdy telefon ma polski pakiet mowy offline — Android: Ustawienia → Google → Mowa → pakiety offline; iOS: dyktowanie na urządzeniu), w przeglądarce Web Speech API (Chrome zwykle potrzebuje internetu). Uprawnienia: `RECORD_AUDIO` + `<queries>` usługi rozpoznawania (Android), `NSSpeechRecognitionUsageDescription` i `NSMicrophoneUsageDescription` (iOS) — **wymaga nowej wersji APK/IPA**. Kod: `app/www/js/voice.js`. Test: `app/tests/glos_e2e.py` (atrapa rozpoznawania).

## Remiza — punkt wyjazdu (dowódca, 3.12.2026)

Domyślnie OSP Stare Bielsko, ul. Jana III Sobieskiego 307a, Bielsko-Biała — 49.820372, 18.995509 (te same współrzędne co „Remiza” w danych jednostki SAR TRACK). Dowódca zmienia w Ustawieniach → „Remiza — punkt wyjazdu” (`store 'unitBase'`, stała `UNIT_DEF` w `app.js`). Do czego: start mapy, gdy nie ma akcji ani GPS; w Wywiadzie pod mapą „🚒 Z remizy: km · min” do ostatniego znanego miejsca (trasa drogowa z publicznego serwera OSRM `router.project-osrm.org`, bez korków; bez internetu szacunek 1,35 × linia prosta przy 45 km/h) i link „trasa” do nawigacji; znacznik remizy i przerywana linia na mapie Wywiadu; u ratownika cel „Remiza · powrót do bazy” w „Prowadź do punktu”. Test: `app/tests/remiza_test.py`.

## Odtwarzanie akcji i przekazanie zmiany (dowódca, 3.12.2026)

**Odtwarzanie** (Mapa → „Odtwarzanie”): pasek na dole mapy — ▶/❚❚, suwak od startu akcji do teraz, prędkość ×60/×300/×900, „Na żywo ✕”. Na mapie pozycje i ślady ratowników do wybranej chwili (szary = ostatnia pozycja starsza niż 5 min), tropy do tej chwili, ✕ = **miejsca utraty łączności** (ostatnia pozycja przed ciszą ≥ 3 min — podpowiedź, gdzie postawić przekaźnik), pod spodem trzy ostatnie wpisy dziennika. Sektory w obecnym stanie. Warstwa „Miejsca utraty łączności” jest też w Warstwy → Na mapie. Ślady i przerwy zapisywane w IndexedDB co minutę (`app/www/js/replay.js`) — po przeładowaniu aplikacji wracają.

**Przekazanie zmiany** (Mapa → „Przekaż zmianę”, Ustawienia → Przekazanie zmiany): raport zmiany (zespoły z czasem pracy i ostatnim kontaktem, sektory, otwarte alarmy, zadania w toku, ostatnie tropy, łączność, uwagi) — kopiuj albo drukuj/PDF. **Plik akcji** `.mesar`: cały stan dowódcy zaszyfrowany hasłem (PBKDF2 250 tys. + AES-GCM, `app/www/js/handover.js`); nowy dowódca: Ustawienia → **Przejmij akcję z pliku**. Bez sesji konta, PIN-u, kluczy serwisów i ustawień urządzenia; licznik ramek +1000 (ratownicy nie odrzucą ramek nowego dowódcy jako duplikatów). Plik zawiera dane z wywiadu i klucz kanału — tylko na urządzenia jednostki, hasło ustnie; po przejęciu stare urządzenie odłączyć. Testy: `app/tests/odtwarzanie_test.py`, `app/tests/zmiana_test.py`.

## Wydruk mapy A4 / A3 (dowódca, 3.12.2026)

Mapa → **Drukuj** (albo przypisany skrót): format A4/A3, poziomo/pionowo, obszar (cała akcja, jak na ekranie, wybrany sektor), opcje: siatka UTM z opisami w km (krok 500 m / 1 km / 2 km zależnie od obszaru), ratownicy, punkty akcji, punkty istotne (dom, praca — domyślnie wyłączone, z ostrzeżeniem), ślady, tabela sektorów (zespół, ha, stan). Podgląd strony z nagłówkiem (akcja, data, godzina, skala liczbowa ok. 1:N), podziałką, północą i legendą; „Drukuj / PDF” otwiera okno drukowania (też „Zapisz jako PDF”). Podkład jak w Warstwach. Test: `app/tests/wydruk_test.py` (sprawdza też, że PDF ma jedną stronę).

## Czas pracy zespołów (dowódca, 3.12.2026)

Zespoły → kolumna **Czas pracy**: ⏱ ciągła praca w terenie (status Przeszukuje / Powrót) albo „przerwa H:MM”, pod spodem łącznie w terenie w akcji. Krótka przerwa (domyślnie < 20 min) nie zeruje licznika. Progi pod tabelą: ostrzeżenie po 2/3/4 h, alarm po 3/4/5 h ciągłej pracy, „do zmiany” po 8/10/12 h łącznie. Przekroczenie → wiersz w pasku alarmów (żółty — ostrzeżenie, czerwony — alarm i „czas na zmianę”) z „Odnotuj”, a na Tablicy zespołów (ekran sztabowy) notka na kaflu. Historia statusów zapisywana w urządzeniu dowódcy (`app/www/js/worktime.js`, `wt:<akcja>`), działa też dla zespołów bez radia. Test: `app/tests/czas_pracy_test.py`.

## Czat akcji — tylko internet (3.12.2026)

Przycisk **Czat** (dowódca: w nagłówku, skrót C; ratownik: na mapie i w menu) otwiera panel z rozmowami: **Wszyscy** (pisze dowódca), każdy **zespół**, rozmowy dowódcy z pojedynczymi ratownikami („+ do ratownika…”); ratownik ma „Dowódca”, „Mój zespół” i „Wszyscy” (tylko do czytania). Wiadomości do 500 znaków idą **wyłącznie internetem** (ten sam szyfrowany pokój co ramki SAR, `app/www/js/chat.js`), nie zajmują eteru LoRa; pilne sprawy (SOS, apel, krótka wiadomość do wszystkich) zostają w radiu. Bez internetu wiadomość czeka w kolejce („czeka na internet”) i idzie sama — wysyłka liczy się dopiero po potwierdzeniu serwera (`ok`), martwe połączenie jest zrywane po 8 s. Status: wysłane / przeczytane / przeczytało N (z N w zespole). Nowa wiadomość: powiadomienie u góry i wibracja, liczniki nieprzeczytanych. Serwer trzyma 12 h, więc urządzenie po powrocie do sieci dostaje zaległe. Czat nie trafia na ekrany sztabowe; po końcu akcji jest kasowany z urządzenia. Test: `app/tests/czat_e2e.py`.

- **Zdjęcie w czacie** (8.12.2026, tylko dowódca i zastępca): przycisk aparatu obok pola wiadomości → podgląd z opisem → „Wyślij” do bieżącej rozmowy (np. „Wszyscy”). Zdjęcie zmniejszone do 1024 px (≈ 70 kB), idzie tylko internetem w kawałkach szyfrowanych kluczem akcji (jak zdjęcia znalezisk, `photos.js`, klucz `ch:<id wiadomości>`). Ratownik widzi miniaturę, dotknięcie = pełny ekran. Goście (bez klucza kanału) i ekrany sztabowe zdjęcia nie dostają. Ratownik nie wysyła zdjęć w czacie (znaleziska mają własne zdjęcia). Test: `app/tests/czat_e2e.py`.

## Skróty klawiszowe dowódcy (laptop, 3.12.2026)

Lista pod „?” (przycisk w nagłówku na szerokim ekranie i klawisz „?”), wyłącznik w liście i w Ustawieniach (`keysOn`). Tylko widok i narzędzia: G + litera — zakładka (W wywiad, M mapa, Z zespoły, S sektory, C cele, D zadania, T tropy, P pokrycie, Ł/L łączność, R warunki, U ustawienia); Shift+S — aktywny SOS na mapie; A — najnowszy alarm; F — cała akcja; 1–9 — zespół z listy; W — warstwy; L — następny podkład; H — podpisy; T — ślady 15 min/1 h/3 h/całe; P — pomiar; N — nowy sektor; Esc — przerwij narzędzie / zamknij okienko. Nie działają w polach tekstowych. Celowo bez skrótów: Apel, SF9, wysyłanie sektorów i zadań, zatwierdzanie, koniec akcji.

Edycja (w liście „?”): każdą akcję można przypisać innemu klawiszowi (jeden klawisz, z Shift albo bez, albo dwa po kolei w ciągu sekundy) albo skasować; są też akcje bez domyślnego klawisza do przypisania: pokaż wóz, kręgi ISRID, obiekty OSM, nowy punkt, pokaż/ukryj ratowników, ślady, sektory, plan SARIA, pokaż wszystkie warstwy, dzień/noc, pełny ekran, okna ekranów sztabowych. Kolizje sprawdzane przy zapisie: ten sam skrót, pojedynczy klawisz będący początkiem sekwencji (np. „G” przy „G Z”) i odwrotnie, cyfry 1–9 (zespoły), klawisze zarezerwowane (Esc, Tab, Enter, strzałki, F5/F11/F12), Ctrl/Alt/Cmd. Zapis w `keyMap` (tylko zmiany względem domyślnych), „Przywróć domyślne”. Test: `app/tests/skroty_test.py`.

## Łączność (zakładka dowódcy, 3.12.2026)

LoRa / MeshCore tylko dla dowódcy (nie idzie na ekrany sztabowe): radio dowódcy (połączenie, bateria, częstotliwość, SF/pasmo/CR, moc, szum, kanał akcji, ostatnia ramka), przekaźnik wozu (SNR ↓↑, skoki) i internet akcji, eter (słyszani do 3 min / 3–10 / ponad 10, nadawanie dowódcy w ostatniej godzinie z limitem pasma), tabela ratowników w sieci — najdłużej niesłyszani na górze, skoki, SNR, bateria, sektor.

## Ekrany sztabowe (dowódca, Zespoły → „Ekrany”, 3.12.2026)

Dwa widoki do wyświetlania na telewizorach i laptopach w wozie albo u innej służby — **tylko podgląd**:
**Tablica zespołów** (kafle: status, sektor, czas w terenie do powrotu, kontakt i skoki, bateria, skład; SOS, brak kontaktu, po czasie na górze; liczniki; alarmy i tropy),
**Mapa sztabowa** (sektory wg stanu, ratownicy, punkty, tropy; samo dopasowuje się do całej akcji; przy SOS okienko ze zbliżeniem i najbliższym zespołem). Klawisze 1/2 — widok, F — pełny ekran; ekran nie gaśnie (Wake Lock).

Źródła danych:
- **Okno** (przyciski „Okno: Tablica/Mapa”) — drugie okno tej samej przeglądarki (`ekran.html?okno=1`, BroadcastChannel), działa bez internetu; okno przeciąga się na telewizor podłączony do laptopa.
- **Sparuj ekran kodem** — na innym komputerze / telewizorze z przeglądarką otwiera się `https://mesar.pl/e/`, ekran pokazuje 6 cyfr, dowódca wpisuje je w aplikacji. Wszystkie sparowane ekrany używają linku „Ekrany w wozie”.
- **+ Link dla służby** — osobny link (QR, kopiuj, wyślij) dla każdej służby; „Zamknij link” wyłącza tylko ten jeden. Koniec akcji zamyka wszystkie linki, ekrany pokazują „Akcja zakończona”.

Prywatność: migawka (`snapshot()` w `app/www/js/screens.js`) nie ma danych z wywiadu, imion ratowników (tylko „R12” i kryptonim zespołu), treści meldunków i znalezisk (tylko rodzaj, zespół, sektor, miejsce), punktów „Dom zaginionego” ani punktów istotnych SARIA. Nazwa akcji jest widoczna. Szyfrowanie i serwer: `docs/INFRASTRUKTURA.md` → „Ekrany sztabowe”. Testy: `app/tests/ekrany_okno_test.py`, `app/tests/ekrany_net_e2e.py`.

## PIN dowódcy

Przełączenie roli na **Dowódca (wóz)** wymaga PIN-u (Ustawienia → Kim jestem → Rola). Domyślny PIN testowy: **7896**. Dowódca zmienia go w Ustawieniach przyciskiem „Zmień PIN dowódcy”. Po trzech błędnych próbach rola zostaje bez zmian.

PIN chroni przed przypadkowym przełączeniem telefonu ratownika na dowódcę. Jest zapisany w telefonie (jako skrót SHA-256), więc nie zastępuje podpisu ramek sterujących Ed25519, który dojdzie w firmware MeSAR RPT.

## Demo z samouczkiem — demo.mesar.pl (9.12.2026, plan `docs/makiety/demo/PLAN.md`)

Akcja w 7,5 minuty w prawdziwej aplikacji dowódcy, bez sterowania: kursor klika sam, okienko samouczka na dole (14 rozdziałów: Start, Akcja, SARIA, Wywiad, Pogoda, Mapa, Łączność, Zespoły, Zadania, Ekran, Szukanie, Alarmy, Odnaleziony, Koniec), obok podgląd telefonu ratownika. Klik, kółko myszy i klawiatura widza są zablokowane. Dane zmyślone (Jan Testowy, 78 lat; zdjęcie rysowane „zdjęcie poglądowe”), miejsce: zapora w Wapienicy. Demo udaje łączność przez radio i internet (bez prawdziwego serwera).
- Wejście: „Zobacz demo” na stronie logowania → PIN → demo. Lokalnie: `index.html?tour` (`&x=6` — sześć razy szybciej, do testów).
- Przebieg: Pulpit → Akcje → zgłoszenie z SARIA wpisuje się do Wywiadu, plan SARIA (miejsce ostatniego widzenia i 3 cele) → „Ustaw jako ostatnie znane miejsce” → kręgi ISRID → utworzenie akcji → Warunki → Mapa: Mapa wektorowa, Lotnicza, Topograficzna, zestaw Woda, przelot 3D, zestaw Las i odczyt wydzielenia leśnego (klik w las), Teren, rysowanie 4 sektorów wielokątami 6–8 narożników wokół jeziora → Łączność → Zespoły (zatwierdzenia, ALFA/BRAVO/K9, gość QR) → Zadania → Ekran sztabu (QR, telewizor) → Szukanie ×10: status ratownika, czapka ze zdjęciem, 10 s stylu jasnego, Pokrycie, Cele z SARIA (klik w cel), wiadomość do wszystkich radiem, czat przez internet (do ALFA, odpowiedź, wiadomość od Wilka) → Alarmy: apel, brak kontaktu, SOS, raport z sektora S-02, S-01 przekazany BRAVO jako „do ponownego” z nowym zadaniem → „Odnaleziony” (przy celu SARIA „dawna działka”), Żbik idzie na pomoc, Pulpit → Dziennik → zakończenie → Akcje: końcówka odtwarzania i podgląd raportu → „Obejrzyj jeszcze raz”.
- Ratownicy nie chodzą po jeziorze: obrys Wielkiej Łąki w `tour.js` (`LAKE`), pasy przeszukania przycięte do wielokątów sektorów (`lawnPoly`), dojście na północ od zapory i drogą wschodnim brzegiem; test sprawdza każdą pozycję.
- Demo wyłącza reguły alarmów zagrożenia terenu, bezruchu i czasu pracy (alarmy pokazuje scenariusz).
- Ekran węższy niż 1100 px albo dotykowy telefon: tylko napis „Obejrzyj na komputerze”.
- Pliki: `app/www/js/tour.js`, `index.html` (czyszczenie danych przy starcie), `app.js` (`window.MESAR_TOUR` → `window.__mesar`: info, secPop, report), `export.js` (`exportReport({ html: true })` zwraca HTML zamiast zapisu), `demo.js`, `img/demo/senior.svg`. Test: `app/tests/demo_tour_test.py`.

## Adresy i nazwy bez internetu, obiekty OSM i trasy dla całej Polski (10.12.2026)
- „Szukaj na mapie” i pole „Ostatnie znane miejsce” w Wywiadzie szukają najpierw w pamięci: punkty adresowe PRG (GUGiK) i nazwy (miejscowości, przysiółki, szczyty, przełęcze, potoki, lasy) z OSM — działa bez internetu; potem Nominatim, gdy jest internet. Wyniki z odległością od środka mapy; „ulica 12 miejscowość”, „miejscowość 123”, sama nazwa.
- Dowódca zapisuje z wyprzedzeniem adresy okolicy remizy i akcji (ok. 75 × 75 km) i nazwy całej Polski: po starcie aplikacji i przy ustawieniu ostatniego znanego miejsca (`geosearch.js`).
- Obiekty OSM („Obiekty OSM” na mapie) i sieć dróg do tras pieszych („Cele i trasy”) są teraz z serwera MeSAR dla całej Polski (wcześniej tylko powiat bielski; poza nim Overpass).
- Workflow: „Obiekty OSM na serwer” (obiekty, drogi, nazwy — co tydzień), „Adresy PRG na serwer” (co miesiąc), „Trasy na serwer bazy (Valhalla)” (co miesiąc, tylko Dysk). Opis: `docs/serwer-bazy/MAPY-OFFLINE.md`. Test: `adresy_offline_test.py`.

## Nowa mapa (MapLibre) — okienko „co tu jest” (9.12.2026)

W nowej mapie kliknięcie w pustą mapę (wydzielenie leśne, strefy PANSA) kończyło się błędem: okienko otwierało się z napisem „Sprawdzam…”, a podmiana treści po odczycie sięgała do nieistniejącego elementu Leaflet. `glmap.js` podmienia teraz treść okienka MapLibre (`setContent`).

## Alarmy — poprawka opisu (9.12.2026)

Alarmy „Zagrożenie terenu”, „Bez ruchu” i „Czas pracy przekroczony” pokazywały się na pasku alarmów z błędnym tekstem „Sektor S-<nr ratownika>: po czasie powrotu <godzina>”. Teraz pasek i powiadomienie pokazują właściwy opis alarmu (zapisywany przy zgłoszeniu alarmu).

## Wywiad po pokazie i demo (10.12.2026)
Zakończenie pokazu („Zakończ” na pasku pokazu) i demo akcji czyści Wywiad tak samo jak zwykłe zakończenie akcji: dane osoby („Pan Jan (POKAZ)” / „(DEMO)”), rysopis i nazwa akcji znikają, profil zostaje. Pozostałość po pokazie sprzed poprawki czyści się przy starcie aplikacji. Test: `wywiad_po_pokazie_test.py`.

## Demo akcji (ćwiczenie w jednym urządzeniu)

Ustawienia → **Akcja i alarmy** → karta „Demo i pokaz” → **Demo akcji — ćwiczenie ze wszystkim** (od 10.12.2026 tylko tam u dowódcy — przyciski demo i pokazu zniknęły z Wywiadu; u ratownika także na ekranie startowym). Tam też „Tryb demo (bez radia)” i „POKAZ 10 min”. Nic nie idzie radiem ani internetem; łącze internetowe jest wyłączone na czas demo. „Zakończ demo akcji” czyści stan demo w urządzeniu.

- **Dowódca:** akcja „DEMO — ćwiczenie Beskidy” z wywiadem (demencja, kręgi ISRID), punkty Sztab/Dom/Szałas, 6 ratowników w dwóch zespołach i sektorach, dron. Po ok. 7 s trzech ratowników jest zatwierdzonych, reszta czeka w Zespołach; po ok. 20 s zgłaszają się dwaj nowi bez zespołu. Dalej: znaleziska (ok. 10–55 s), dwóch gości (jeden czeka na zatwierdzenie, drugi wysyła znalezisko ok. 50 s), SOS od Jeża (ok. 75 s, odwołanie ok. 140 s), raport z sektora S-01 (ok. 95 s), brak kontaktu z Wilkiem (po 2 min).
- **Ratownik:** dowódca ogłasza akcję → „Dołącz” → zatwierdzenie z kodem 4821 (ok. 12 s), zespół, sektor, karta zadania, punkty, wiadomość do wszystkich (ok. 35 s), apel (ok. 60 s).

## Meldunki z radia ThinkNode M1 (3.12.2026)

Firmware 0.2.0 radia ThinkNode M1 wysyła dwa nowe kody, które aplikacja rozumie od tej wersji:
- **Status „Przerwa” (0x24)** — w obsadzie i dzienniku jako status; nie liczy się do czasu pracy w terenie.
- **„Idę na pomoc” (0x09)** — po SOS innego ratownika; w dzienniku „Idę na pomoc → R5” (numer ratownika z SOS).
- „Przyjąłem” po wiadomości dowódcy przychodzi jako istniejący meldunek „Wszystko OK” (0x08), a alarm baterii jako „Niska bateria” (0x07).
- **W aplikacji ratownika (7.12.2026, makieta wariant B, kolor niebieski):** na ekranie Meldunek obok nagłówka STATUS jest przycisk **Przerwa**. Po potwierdzeniu wysyła status 0x24 i pokazuje niebieski pasek „Przerwa od HH:MM · N min” z przyciskiem **Koniec przerwy**, który przywraca poprzedni status (domyślnie „Sprawdzanie sektora”). Kafelki statusu są wtedy przygaszone.
- Gdy inny ratownik nada SOS, na górze ekranu Meldunek pojawia się czerwona karta „SOS · imię (Rn)” z powodem, odległością i kierunkiem oraz przyciskiem **IDĘ NA POMOC**. Po potwierdzeniu idzie meldunek 0x09 z numerem tego ratownika; karta zmienia się na „Idziesz do: …” z przyciskiem **NA MAPIE**. Test: `app/tests/przerwa_ide_test.py`.

## Przekaźnik wozu: pozycja z advertu (3.12.2026)

- Po wybraniu „Przekaźnik wozu” (Ustawienia) aplikacja wpisuje do radia początek jego klucza (`sar_car`). Radio z firmware 0.3.0 bierze pozycję wozu z advertu tego przekaźnika.
- Na mapie znacznik „Wóz (przekaźnik)” pojawia się, gdy przekaźnik rozgłasza pozycję (GPS + `set advert.loc share`, MeshCore 1.19) i nie ma pozycji dowódcy — pozycja dowódcy ma pierwszeństwo.
- Kontakty radia (a z nimi pozycję) aplikacja odświeża przy sprawdzaniu łącza z wozem, najwyżej co 15 min.
- Kanał akcji pozostaje prywatny, z kluczem z aplikacji; firmware 0.3.0 nie przyjmuje kanałów `#nazwa`.

## Zmiany 3.12.2026 (wieczór)

- **Łączność → Radio dowódcy:** dodatkowo rodzaj połączenia (USB/Bluetooth), urządzenie, firmware, nazwa w sieci, klucz publiczny, napięcie baterii, czas pracy, kolejka nadawania, błędy, RSSI i SNR ostatniego pakietu, łączny czas nadawania i odbioru, liczniki pakietów, limity kontaktów i kanałów, pozycja radia. Dane z ramek STATS (co 30 s).
- **Wywiad → mapa:** przycisk „Usuń punkt” kasuje ostatnie znane miejsce. Po wyjściu z całego ekranu mapa centruje się na wybranym punkcie; bez punktu — na wozie (pozycja dowódcy albo przekaźnika wozu), a bez niej na remizie.
- **Przekaźnik wozu:** lista pokazuje tylko przekaźniki z „MeSAR” w nazwie.
- **Bluetooth:** aplikacja wyszukuje radia o nazwach `MeSAR-…` i `MeshCore-…`.

## Edycja sektorów (dowódca → Sektory, 3.12.2026)

Po wybraniu sektora na mapie:
- **Przesuwanie narożników:** przeciągnij białe kółko narożnika; zmiana idzie do zespołów po „Zapisz sektor” / „Zapisz i wyślij do zespołu”.
- **Podziel:** linią przez środek sektora — „zachód | wschód” albo „północ | południe”. Pierwsza część zachowuje numer i przydział, druga dostaje kolejny wolny numer bez przydziału.
- **Połącz z:** wybrany sektor przejmuje obrys obu (obrys wypukły, do 10 narożników — może objąć trochę więcej niż suma), drugi sektor znika. Sektorów z różnych zadań SARIA nie łączy.
- **Usuń sektor:** kasuje sektor u dowódcy i u zespołów (ramka SEKTOR bez narożników).
- Każdy kształt ma najwyżej 10 narożników (limit ramki radiowej, od 5.12.2026; wcześniej 5); nadmiarowe są usuwane tak, by kształt zmienił się najmniej.

## Poprawki 3.12.2026 (noc)

- **Mapa nie skacze przy zmianie zakładek:** widok (środek i przybliżenie) jest pamiętany między zakładkami z mapą; ponowne dopasowanie tylko wtedy, gdy pojawi się coś nowego (sektor, ratownik). Wywiad ma osobno pamiętany widok.
- **Czat na iPhonie:** panel czatu uwzględnia górny margines ekranu (wycięcie, pasek stanu) — przycisk zamknięcia jest dostępny.
- **Ustawienia → Pozycja:** współrzędne, dokładność i źródło, gdy GPS działa. Nazwa „Wio” zmieniona na „LoRa” (GPS LoRa, pozycja z LoRa).

## Powiadomienia, praca w tle, ekran

Moduł `app/www/js/notify.js`.

- **Powiadomienia systemowe** (Android, iOS, przeglądarka) pokazują się tylko wtedy, gdy aplikacji nie widać
  (telefon w kieszeni, inna aplikacja na wierzchu). Gdy MeSAR jest na ekranie, wystarcza komunikat w aplikacji.
  - zwykłe: wiadomość od dowódcy, czat, przydział sektora / zespołu / zadania, zatwierdzenie do akcji;
  - alarmowe (osobny kanał Androida `mesar-alarm`, na iOS „time sensitive”): SOS, czuwak, alarmy dowódcy
    (brak kontaktu, lokalizator, SOS gościa).
  - dotknięcie powiadomienia z czatu otwiera tę rozmowę.
  - na zablokowanym ekranie Androida treść zwykłych powiadomień jest ukryta (alarmy są widoczne).
- **Zgoda**: aplikacja pyta przy pierwszym wejściu do akcji; przycisk jest też w Ustawieniach → „Powiadomienia i ekran”.
- **Ekran nie gaśnie** w czasie akcji (wtyczka KeepAwake, w przeglądarce Screen Wake Lock) — telefon sam się nie
  wygasza ani nie blokuje. Wyłącznik w Ustawieniach. Ręczne wygaszenie przyciskiem dalej działa.
- **Praca w tle**: po wygaszeniu ekranu aplikacja żyje dzięki śledzeniu pozycji (`@capgo/background-geolocation`,
  na Androidzie stałe powiadomienie „MeSAR — akcja”) i połączeniu Bluetooth z radiem (iOS: `UIBackgroundModes`
  `location` + `bluetooth-central`). Wymaga zgody na lokalizację „Zawsze”.
- Wtyczki: `@capacitor/local-notifications`, `@capacitor-community/keep-awake`. Android: uprawnienie
  `POST_NOTIFICATIONS`.
- Live Activity / Dynamic Island: od 5.12.2026; widżety ekranu głównego i blokady: od 7.12.2026 (niżej).
- Test: `app/tests/powiadomienia_test.py`.

## Jedna mapa dowódcy (listwa narzędzi)

Zakładki Mapa, Sektory, Tropy i Pokrycie są jedną stroną „Mapa” z **jedną, tą samą mapą**. Z lewej jest pionowa
listwa: **Ludzie · Sektory · Tropy · Pokrycie** — otwiera tylko panel narzędzi obok. Mapa nie jest przebudowywana
ani przesuwana przy zmianie panelu (ten sam obiekt Leaflet, panel ma stałą szerokość 360 px) i w każdym panelu
rysuje wszystko naraz: ludzi, ślady, sektory, tropy, pokrycie śladem, punkty, kręgi.

- **Ptaszek „na mapie”** w nagłówku panelu (Ludzie, Sektory, Tropy, Pokrycie) chowa lub pokazuje daną grupę;
  to te same przełączniki co w arkuszu Warstwy (`mapVis`).
- **Warstwy** — przycisk w prawym górnym rogu mapy.
- **Okienko sektora** — kliknięcie sektora pokazuje status, powierzchnię, zespół i pokrycie oraz przyciski:
  Przydziel / edytuj, Pokrycie, Tropy, Podziel ↔, Podziel ↕, Usuń.
- **Komunikat** (toast) u dowódcy pokazuje się pod menu, na mapie; kolejne w czasie wyświetlania liczy „+N”.
- Górna zakładka „Mapa” wraca do ostatnio używanego panelu. Na telefonie listwa jest poziomym paskiem.
- W kodzie panele to wartości `dtab` z listy `MAPTABS` (`mapa`, `sektory`, `znaleziska`, `pokrycie`);
  `render()` zachowuje element `#map` między nimi. Test: `app/tests/jedna_mapa_test.py`.

## Dziennik (osobna strona w górnym menu)

Trzy kolumny: **Do potwierdzenia** (meldunki, raporty z sektorów i SOS od zespołów — każdy trzeba kliknąć
„Potwierdź”; jest też „Potwierdź wszystkie”), **Oś czasu** (filtry: Wszystko, Zespoły, Dowódca, System oraz filtr
po nadawcy) i **Nadawcy** z wiadomością do wszystkich i wejściem do czatu. Licznik niepotwierdzonych jest przy
zakładce „Dziennik”. Kolory: dowódca w kolorze akcentu, każdy ratownik swój kolor, SOS czerwony, system szary.
Potwierdzenie jest lokalne (nie idzie radiem). Statusy („Przyjąłem”, „Przerwa”) nie wymagają potwierdzenia.

## Karta zespołu do druku

Zespoły → okno zespołu → „Drukuj kartę zadania”. Plik HTML (A4, przycisk „Drukuj / zapisz PDF”): zespół i akcja,
sektory, powierzchnia, powrót, zadania z kart sektorów, wektorowy szkic sektorów (bez podkładu — działa bez
internetu) z narożnikami, skład z numerami radia, miejsce na zagrożenia, sprzęt i meldunek po powrocie.
Karta nie zawiera danych osobowych z wywiadu. Kod: `exportTeamCard` w `export.js`, test `karta_zespolu_test.py`.

## Mapa dowódcy — układ „styl 1” (3.12.2026)

Zatwierdzona makieta: plansza „Styl 1 · kolory MeSAR”. Wdrożone:

- **Pasek stanu** w górnym menu (od 1100 px szerokości): czas akcji, zachód słońca z odliczaniem, wiatr i temperatura
  (z ostatniego odczytu IMGW), liczba słyszanych ratowników i zespołów.
- **Listwa skrótów z lewej:** Zespoły, Sektory, Tropy, Pokrycie, **Cele** (zakładka „Cele” zniknęła z górnego menu).
  Strzałka na dole chowa panel (`panelHid`), ikona otwiera go z powrotem; mapa zostaje ta sama.
- **Pasek narzędzi nad mapą** (`#mtools`, wspólny dla wszystkich paneli): Nowy sektor, Pas wzdłuż linii, Punkt, Trop,
  Cel, Pomiar, Obiekty OSM, Kręgi, Drukuj, Odtwarzanie. Narzędzie z innego panelu samo go otwiera. Stare przyciski
  w panelach są ukryte w CSS i nadal obsługują kliknięcia (pasek wywołuje je przez `data-mt="panel:id"`).
- **Etykiety sektorów:** nazwa · zespół, powierzchnia · % z raportu, ramka w kolorze statusu.
- **Panel Zespoły** ma na dole wiadomość do wszystkich, Raport + GPX, Przekaż zmianę i Zakończ akcję (prawa kolumna
  z dziennikiem została usunięta — Dziennik ma własną stronę).
- Jeszcze nie ma: stałej osi czasu na dole (jest przycisk „Odtwarzanie”), przełącznika Dowódca / Ekran sztabu,
  ikon wyszukiwania i druku w prawym pasku, baterii i czasu pakietu per zespół (są per ratownik).

### Uzupełnienie stylu 1 (4.12.2026)

- **Prawy pionowy pasek ikon** (`.mside`): szukaj (adres przez Nominatim albo współrzędne — te bez internetu),
  „co widać” (przełączniki grup, w tym Cele i trasy), dopasuj do akcji, drukuj, przybliż / oddal. Warstwy i szybki
  wybór podkładu zostają nad nim.
- **Oś czasu akcji** na dole mapy (`.tlbar`): start → teraz ze znacznikami SOS; ▶ włącza istniejące odtwarzanie.
- **Ekran sztabu** — przycisk w nagłówku otwiera drugi ekran (`ekran.html`) w osobnym oknie.
- **Lista Zespoły** pogrupowana zespołami: nagłówek z sektorami, najsłabszą baterią i czasem ostatniego pakietu.
- **Bateria radia i telefonu osobno**: ramka POZYCJA ma dodatkowy bajt (patrz `PROTOKOL-SAR.md`). Telefon: Android
  i przeglądarka przez `navigator.getBattery`, iPhone przez wtyczkę `@capacitor/device` (działa po zbudowaniu nowej
  aplikacji). Starsza aplikacja albo samo radio pokazuje jedną wartość bez podpisu.
- Skróty klawiszowe na pasku narzędzi (N — nowy sektor, P — pomiar); cele i trasy rysują się w każdym panelu.

### Symbole mapy dowódcy (4.12.2026)

Zatwierdzone plansze „Symbole na mapie” i „Legenda symboli”. Wdrożone na mapie dowódcy (telefony ratowników bez zmian):

- **Znaczniki ratowników** (`teamIcon`): kształt według rodzaju zespołu (pieszy — romb z numerem, pies — koło „K9”,
  dron — cztery wirniki, quad — „4x4”), pierścień łączności (ciągły < 3 min, przerywany bursztynowy 3–10 min,
  pulsujący czerwony > 10 min / SOS / brak kontaktu / bateria < 15%), stożek kursu z ostatnich pozycji GPS (min. 10 m
  ruchu), etykieta „kryptonim · bateria”. Znaczniki zmniejszają się przy oddaleniu mapy.
- **Sektory** (`secStyle`): do przeszukania — przerywana w kolorze tekstu, w trakcie — bursztynowa, przeszukany —
  zielona, do ponownego — czerwona przerywana; pod każdą linią ciemna obwódka.
- **Ślady** z ciemną obwódką w kolorze rodzaju zespołu; **bufor pokrycia** = pas 2 × promień wykrywania.
- **Ostatnie znane miejsce**: magentowy celownik z falą co 4 s, kręgi magentowe przerywane.
- **Tropy**: kropla z numerem (biała kropka = jest zdjęcie); **odnalezienie**: magentowa gwiazda.
- **Legenda** w prawym pasku ikon. **Oś czasu** otwiera przycisk „Oś czasu” na dole mapy. **Uchwyt chowania panelu**
  jest na jego prawej krawędzi.
- Jeszcze nie ma (do zrobienia później): rodzaj zespołu „szybka trójka / tyraliera” i pies T/R, stan odnalezionej
  osoby P/N/Z, przyciąganie rysowania do dróg i wydzieleń, strzałki kierunku na śladach, kreskowanie sektora
  „do ponownego”, ciemny podkład topograficzny z cieniowaniem jako domyślny, wektor wiatru, symbole punktów infrastruktury.

### Braki z makiety i punkty 1–4 (4.12.2026, noc)

Uzupełnione na mapie dowódcy:
- strzałki kierunku na żywych śladach (co ok. 80 px), kreskowanie sektora „do ponownego”, przycisk
  „Połącz S-x + S-y” na wspólnej krawędzi wybranego sektora (panel Sektory), symbole punktów (sztab, zagrożenie,
  PZ / H / B), wskaźnik wiatru „dokąd niesie zapach” (z ostatniego odczytu IMGW), zestaw warstw
  „Topo + rzeźba terenu” (cieniowanie 35%) — domyślny dla dowódcy, który nie ma jeszcze własnych ustawień mapy.
- **Rodzaj zespołu** (pkt 1): nowe rodzaje „Szybka trójka”, „Tyraliera”, „Pies tropiący”, „Pies rewirowy”
  (`TEAM_TYPE` 7–10) — wybierane w oknie zespołu; znacznik: romb / prostokąt z kreskami / koło T / koło R.
- **Stan osoby odnalezionej** (pkt 2): po „ODNALEZIONO” ratownik wybiera: przytomna / nieprzytomna albo pilna pomoc /
  brak funkcji życiowych / nie wiem. Litera P / N / Z jest na gwieździe tylko na mapie dowódcy i w panelu Tropy;
  nie trafia na ekran sztabu ani do SARIA.
- **Przyciąganie rysowania** (pkt 3): przy „Nowy sektor” i „Pas wzdłuż linii” punkt łapie narożnik istniejącego
  sektora (pierwszeństwo, 14 px) albo najbliższą drogę / ścieżkę z OSM (te same dane co „Cele i trasy”; z serwera
  MeSAR albo Overpass). Przełącznik „Przyciąganie: wł./wył.” na pasku narzędzi; drogi są wtedy podświetlone kropkami.
  Wydzieleń leśnych BDOT10k / BDL nie mamy jako wektorów — do zrobienia, gdy będzie źródło.
- **Kierunek ruchu** (pkt 4): stożek z ostatnich pozycji GPS (już wcześniej).
- Poprawiony błąd z poprzedniej wersji: rodzaj zespołu nie był odczytywany (wszyscy mieli romb).
- Test: `app/tests/symbole_test.py`.

### Znaczniki, ustawienia dowódcy, instrukcja (4.12.2026, rano)

- **Znaczniki:** ratownicy jednego zespołu stojący razem (do ok. 34 px na ekranie) rysują się jako jeden znacznik
  zespołu „×N” z etykietą „zespół · N os. · najsłabsza bateria”; po przybliżeniu rozdzielają się. SOS, brak kontaktu
  i niezatwierdzeni są zawsze osobno. Etykieta sektora węższego niż 120 px na ekranie pokazuje samą nazwę.
- **Ustawienia dowódcy** (od 900 px): te same karty ułożone w grupach — Radio i łączność, Jednostka i konto,
  Akcja i alarmy, Mapy, SARIA i integracje, Aplikacja i wygląd — w dwóch kolumnach, z menu po lewej, które przewija
  do grupy (`arrangeSettings`, lista `SET_CATS`). Na telefonie bez zmian. Układ wzorowany na zakładkach konfiguracji
  SAR TRACK (dane jednostki, reguły akcji, GPS i zespoły, pokrycie, mapy, aplikacja…).
- **Instrukcja** (`site/public/instrukcja/`): przepisane rozdziały Sektory, Cele i trasy, Mapa akcji, Tropy, Pokrycie,
  Odtwarzanie; nowe: Symbole na mapie, Dziennik, Ustawienia; u ratownika — stan osoby przy ODNALEZIONO, powiadomienia
  i ekran. Nowe zrzuty z demo: `d-mapa`, `d-legenda`, `d-dziennik`, `d-ustawienia` (bez podkładu mapy — środowisko
  budujące nie ma dostępu do kafli); `d-sektory`, `d-tropy`, `d-pokrycie` pokazują starszy wygląd.

### Reguły akcji i alarmy (4.12.2026)

Ustawienia dowódcy → grupa „Akcja i alarmy” → karta **Reguły akcji i alarmy** (`rulesCard`, dane w `mesar.rules`,
domyślne w `RULES_DEF` w `sar.js`). Dotyczą stanowiska dowódcy, nie idą radiem.

| Reguła | Domyślnie | Gdzie działa |
|---|---|---|
| Brak kontaktu — alarm po | 10 min | alarm „kontakt”, czerwony pierścień (to dotychczasowe `watchMin`) |
| Łączność opóźniona po | 3 min | bursztynowy przerywany pierścień |
| Próg niskiej baterii | 15% | czerwony pierścień, nagłówek zespołu, alarm „bat” (radio albo telefon) |
| Alarm słabej baterii | włączony | alarm znika, gdy bateria wróci 5 pkt powyżej progu |
| Geofencing | wyłączony | alarm „geo”, gdy ratownik jest poza wszystkimi sektorami swojego zespołu |
| Tolerancja granicy / kolejne pozycje | 30 m / 3 | ile metrów za granicą i ile kolejnych pozycji, zanim będzie alarm |
| Sektor „pokryty” od | 90% | kolor i dopisek w panelu Pokrycie |
| Kontrola „czy wszystko OK?” | 0 (ręcznie) | automatyczny apel co N minut |

Nie ma (inaczej niż w SAR TRACK): pomijania małych luk w pokryciu (pokrycie liczymy siatką, bez wielokątów luk),
osobnego progu „GPS nieaktualny” i wymuszania dźwięków na telefonach ratowników. Test: `app/tests/reguly_test.py`.

### Ustawienia radia (companion) i przekaźnika wozu (4.12.2026)

Dwie karty w Ustawieniach dowódcy, grupa „Radio i łączność” (ratownik ich nie widzi). Kod: `app/www/js/radiocfg.js`,
ramki w `protocol.js` (`cmd.setName`, `setLatLon`, `setTxPower`, `setOther`, `setVar`, `getTime`, `reboot`, `login`, `cli`, `resetPath`).

**Preset radia (częstotliwość, pasmo, SF, CR) jest tylko do odczytu** — w obu kartach. Aplikacja nie ma ramki
`CMD_SET_RADIO_PARAMS` (11) ani `CMD_SET_TUNING_PARAMS` (21), a w CLI przekaźnika odrzuca `set radio`, `set freq`,
`set extra.sf`, `tempradio` (oraz `get/set prv.key`). Preset jest wspólny dla sieci i siedzi w firmware.

**Ustawienia radia (companion)** — radio podłączone do aplikacji:

| Co | Ramka | Uwagi |
|---|---|---|
| Nazwa | CMD 8 | do 31 bajtów |
| Pozycja | CMD 14 (lat/lon ×1e6) | ręcznie albo „wstaw pozycję tego urządzenia” |
| Advert lokalny / flood | CMD 7 (0/1) | |
| Pozycja w advercie, telemetria (bateria/pozycja/czujniki), kontakty tylko ręcznie, multi ACK | CMD 38 | wysyłamy komplet: bieżące wartości z SELF_INFO + zmienione pole |
| GPS radia, `gps_interval`, inne zmienne firmware | CMD 40 / 41 | `sar_*` są zastrzeżone dla aplikacji (`pushSarVars`) — tylko podgląd |
| Zegar: odczyt i ustawienie | CMD 5 / 6 | MeshCore nie cofa czasu — wtedy komunikat, żeby zrestartować radio |
| Moc nadawania | CMD 12 | od −9 do `txMax` z SELF_INFO |
| Restart | CMD 19 + „reboot” | |

Pozycja w advercie domyślnie „Nie wysyłaj”: advert jest jawny, a pozycje ratowników idą tylko kanałem akcji.

**Przekaźnik wozu — ustawienia**: logowanie hasłem administratora (CMD 26 → push 0x85/0x86; najpierw zapamiętaną trasą 12 s,
potem `CMD_RESET_PATH` 13 i flood 30 s), dalej polecenia CLI jako wiadomość typu 1 do kontaktu (`[2][1][0][czas][prefiks 6][tekst]`).
Odpowiedzi przychodzą kolejką wiadomości radia: `session.syncMessages()` emituje teraz zdarzenie `cli` dla `CONTACT_MSG_V3` typu 1
(wcześniej takie ramki były pomijane). Pytania idą po kolei, bo odpowiedź nie niesie polecenia.

- Odczyt (`get …`): name, lat, lon, advert.loc, advert.interval, flood.advert.interval, repeat, flood.max, tx + `gps`, `clock`, `ver`, `sar`.
  To kilkanaście pytań radiem — robić przed akcją.
- Zapis (`set …`) tylko dla pól z listy `RPT_FIELDS`, z walidacją zakresów po stronie aplikacji.
- Przyciski: advert lokalny/flood, `clock sync`, `gps on|off`, `gps setloc`, `sar mode osp|high|car`, `sar on|off`, `sar auto on|off`, restart.
- „Inne polecenie” — dowolne CLI poza zablokowanymi wyżej.

Hasło administratora żyje tylko w pamięci aplikacji (zmienna w module) do jej zamknięcia: nie trafia do `localStorage`,
dziennika ani podglądu poleceń. W podglądzie maskowane są też `password …`, `set guest.password …`, `set ro.password …` i `sar channel …`.

Test: `app/tests/radiocfg_test.py` (atrapa radia `window.__MS_MOCK_BLE`). Nie sprawdzone na prawdziwym radiu i przekaźniku.

### Pulpit dowódcy — własny układ okien (4.12.2026)

Zakładka **Pulpit** w górnym menu dowódcy (pierwsza z lewej). Model i zapis: `app/www/js/pulpit.js`; okna i obsługa
przeciągania: sekcja „Pulpit dowódcy” w `app.js` (`scrPulpit`, `P_BODY`, `bindPulpit`, `pRefresh`).

- **Siatka 12 kolumn**, wiersz 132 px. Okno ma szerokość 2–12 kolumn i wysokość 1–6 wierszy. Okna układają się po kolei
  (kolejność na liście = kolejność na ekranie), więc nic na siebie nie nachodzi. Poniżej 900 px szerokości — jedna kolumna.
- **Okna** (`CATALOG`): liczniki akcji, mini-mapa, zespoły, alarmy, dziennik, sektory i pokrycie, tropy i znaleziska, łączność,
  pogoda, zegar i słońce, czas pracy zespołów, baterie, drony, notatka (jedyna, której może być kilka).
- **Edycja** („Edytuj układ”): z prawej lista okien — przeciągnięcie na pulpit wstawia okno w wybrane miejsce, kliknięcie dodaje
  na końcu. Okna przestawia się przeciąganiem (pasek z lewej/prawej pokazuje miejsce), rozmiar zmienia rogiem, ✕ usuwa.
  Przyciski ‹ › przestawiają bez przeciągania (tablet). Przeciąganie to natywne „drag and drop” przeglądarki.
- **Kilka pulpitów** (do 8): przyciski z nazwami, „+” dodaje pusty, w edycji nazwa, „Usuń pulpit”, „Przywróć domyślny”.
- **Zapis** w pamięci urządzenia (`mesar.pulpity`) — układ jest tego stanowiska, nie idzie radiem ani na serwer.
  Odczyt naprawia zapis: nieznane rodzaje okien wypadają, rozmiary wracają w zakres.
- **Odświeżanie**: przy nowych danych podmieniana jest tylko treść okien (`pRefresh`) — układ, mini-mapa i notatki zostają.
- Strzałka ↗ w nagłówku okna otwiera całą stronę (Mapa, Zespoły, Dziennik…).

Czego na pulpicie nie ma: danych z wywiadu (dane osobowe), stanu osoby odnalezionej oraz POA/POD/stref — to liczy tylko SARIA;
przy sektorach jest wyłącznie „pokrycie śladem” (liczone najwyżej raz na minutę na sektor).

Poprawki z 4.12 (po pierwszym użyciu):
- **Mini-mapa** rysuje to samo co mapa akcji — sektory, punkty, kręgi, zespoły, ślady, tropy, drony — tymi samymi funkcjami
  (`drawSectors`, `drawPoints`, `drawMembers`, `drawClues`, `drawDrones`, `drawLkp`); `pMapDraw` na chwilę podstawia swoją mapę
  i warstwę pod zmienne `map`/`layers`. O tym, co widać, decydują te same ptaszki „na mapie”. Kadr: sektory, ludzie, punkty, tropy.
- **Nagłówek (ekran od 900 px)**: nazwy pulpitów i „+” są zaraz za nazwą akcji, a „Edytuj układ” / „Gotowe” obok koła zębatego.
  Osobny pasek nad oknami pojawia się tylko w edycji (nazwa, „Przywróć domyślny”, „Usuń pulpit”) i na wąskim ekranie.
- **Mapa**: przycisk „Ukryte: n · pokaż” stoi w jednym wierszu z „Zestawy”, więc nie nachodzi na ikony z prawej strony mapy.

Test: `app/tests/pulpit_test.py`.

### Ustawienia dowódcy — zakładki (4.12.2026)

Na ekranie od 900 px ustawienia dowódcy mają zwykłe zakładki u góry (Radio i łączność · Jednostka i konto · Akcja i alarmy ·
Mapy · SARIA i integracje · Aplikacja i wygląd) i pokazują tylko wybraną kategorię. Zastąpiło to menu z lewej, które przewijało
jedną długą stronę. Wybrana zakładka jest pamiętana (`mesar.setCat`). Kod: `arrangeSettings()` — karty trafiają do
`section.setpane[data-pane]`, przyciski `[data-setcat]`. Testy przed kliknięciem w kartę wybierają jej zakładkę.
Na telefonie (ratownik, wąski ekran) bez zmian: jedna lista.

### Wspólne symbole, rozsuwanie znaczników, ekran sztabu (4.12.2026)

- **`app/www/js/symbols.js`** — wspólne dla aplikacji i ekranu sztabu: paleta `MK`, `kindCol`, `headingOf`, `teamSvg` (znacznik
  zespołu: kształt według rodzaju, pierścień łączności, stożek kursu, etykieta), `pointSvg` (punkty akcji), `spread`.
- **Nakładające się znaczniki** (różne zespoły w tym samym miejscu): `spread()` wykrywa znaczniki, które na ekranie na siebie
  zachodzą (z etykietami: 124×64 px razy skala), i ustawia je w kolumnie wokół wspólnego środka (do 6 w kolumnie). Od każdego
  idzie cienka kreska do kropki w prawdziwej pozycji. Dotyczy mapy dowódcy, mini-mapy na pulpicie i ekranu sztabu.
  Ratownicy jednego zespołu stojący razem nadal łączą się w jeden znacznik „×n”.
- **Ekran sztabu (mapa)**: te same symbole co u dowódcy — znaczniki 46 px według rodzaju zespołu, grupowanie zespołu, style
  sektorów według stanu, nowe ikony punktów, tropy z numerem, odnalezienie jako gwiazda (bez stanu osoby — tego ekran nie dostaje).
  Migawka (`screens.js`) niesie dodatkowo `kd` (rodzaj zespołu) i `hd` (kurs) — żadnych danych osobowych. Legenda zaktualizowana.
- **Dół mapy**: plakietki warstw (`.lychips`) stoją nad plakietką wiatru i paskiem osi czasu. Wcześniej leżały na nich —
  plakietka zasłaniała przycisk odtwarzania (stąd niedziałający `odtwarzanie_test`).
- **Testy wymagające serwera**: `net_test.py`, `guests_e2e.py`, `locator_e2e.py`, `ekrany_net_e2e.py` potrzebują
  `npx wrangler dev --port 8788 --local` w katalogu `server/`. `net_test` z serwerem przechodzi; bez niego pada na czekaniu
  na znaczek „Internet” — to nie błąd aplikacji. `guests_e2e` dodatkowo wymaga konfiguracji poczty testowej (`/auth/forgot` ma zwrócić link).

### Ustawienia nie migają przy danych akcji (4.12.2026)

W demo (pakiety co 3 s, dron co sekundę) każda zmiana danych przebudowywała całą stronę ustawień — strona migała.
Teraz zwykłe `render()` na ustawieniach odświeża tylko znaczki w nagłówku i pasek alarmów. Stronę przebudowują wyłącznie zdarzenia,
które zmieniają jej treść, przez `render(setForce())`: radio (`session`), internet (gdy zmieni się stan albo liczba urządzeń),
przekaźnik wozu, SARIA, pozycja (najwyżej co 15 s) i odbiornik dronów (gdy zmieni się jego stan albo lista dronów).
`setForce()` nie wymusza przebudowy, gdy kursor jest w polu albo otwarta jest lista. Test: `app/tests/lista_test.py`.

### Przycisk zapisu sektora (4.12.2026)

Napis zależy od przydziału: „Zapisz sektor” przy „Nikt” (obrys idzie kanałem akcji na mapy, ale nikt nie dostaje przydziału)
albo „Zapisz i wyślij do <zespół>”. Wcześniej zawsze było „Zapisz i wyślij do zespołu”, co sugerowało, że sektor trzeba od razu przydzielić.

### Sektory przed startem akcji — plan (4.12.2026)

Błąd: rysowanie sektora albo pasa wzdłuż linii, gdy akcja jeszcze nie trwała, kończyło się komunikatem
„Cannot read properties of null (reading 'lon')”. Ramka SEKTOR liczy narożniki względem punktu bazowego akcji, a bez akcji go nie ma.
Sektor zapisywał się tylko lokalnie, a pętla pasa przerywała się na pierwszym sektorze.

Teraz bez akcji sektor jest **planem**: `sendSector`, `sectorStatus` i `deleteSector` zapisują zmianę w aplikacji (flaga `planned`)
i nic nie wysyłają. `startAction` zachowuje sektory z planu (resztę czyści jak dotąd), a po ramce AKCJA wysyła je po jednym co 2 s
(z przydziałem i stanem, jeśli były ustawione). Przycisk w panelu sektora brzmi wtedy „Zapisz sektor”, z dopiskiem, że sektor pójdzie
radiem po rozpoczęciu akcji. Sektory narysowane przed tą poprawką nie mają flagi planu — przy starcie akcji znikną.
Test: `app/tests/sektory_plan_test.py`.

## Wymaga uwagi, pozycja przez internet, teren (dowódca, 4.12.2026)

- **Pozycja**: w obsadzie widać źródło GPS (radio / telefon) i drogę (LoRa / internet). Ustawienia → Pozycja → „Pozycja przez internet co” 5 / 15 / 30 s albo wyłączone. Częste pozycje internetowe mają flagę NET_ONLY (16) — dowódca nie przekazuje ich do radia, LoRa zostaje przy 30–60 s.
- **Wymaga uwagi** (nad Obsadą na mapie dowódcy i okno pulpitu): SOS, brak kontaktu, poza sektorem, blisko zagrożenia terenu, **bez ruchu** (status „Szuka”, pozycje dochodzą, a ratownik stoi > 5 min, tolerancja max(25 m, 1,5 × dokładność)), po czasie powrotu, **czas pracy sektora przekroczony**, bateria, zmęczenie. Przyciski: pokaż, „wróć do sektora”, „uwaga stok”.
- **Okno zdjęć z terenu** (ikona po prawej stronie mapy) — otwiera się samo przy nowym zdjęciu (można wyłączyć).
- **Reguły akcji**: bezruch (min), zagrożenie terenu (próg stoku °, odległość m), czas pracy (+% ponad szacunek).
- **Sektory**: przy każdym sektorze szacunkowy czas przeszukania (ludzie z zespołu × odstęp tyraliery × tempo z rodzaju terenu i stoku; bez zespołu 6 os.). Alarm „praca” po przekroczeniu szacunku o zadany %. Start liczony od wysłania zadania albo statusu „W trakcie”.
- **Podziel obszar na sektory** (Sektory): obrys 3–20 punktów, ludzie, odstęp, cel minut na sektor → podgląd z czasem każdego kawałka, cięcia wzdłuż dróg/ścieżek/cieków (BDOT10k, zapas OSM), każdy sektor ≤ 5 narożników, najwyżej 20 sektorów; „Utwórz” tworzy sektory (przed akcją jako plan).
- **Teren** (nowy tryb mapy): zagrożenia terenu (stoki od progu, woda, bagna), czas dojścia ratowników 15/30/60 min z punktu albo od wozu (Tobler + teren), widoczność z punktu (1,7 m / 8 m / dron 120 m, promień 3 km), zasięg RPT 869 MHz z punktu (od 8.12.2026, zamiast łącza między dwoma punktami). Model: `js/teren.js`, dane — patrz INFRASTRUKTURA „Model terenu”. To szacunki dla dowódcy; POA i model zaginionego liczy SARIA.
- **Zasięg RPT** (Teren, 8.12.2026): „Wskaż miejsce RPT” albo „RPT na wozie”, antena RPT 3 m (domyślnie) / 8 / 15 m, radio ratownika 1,5 m, promień 10 km. **Model 1:1 z mapy live.meshcoresouth.pl** (`aventurovan/live-mesh-map-pl`, `carte-live/src/relief.js`: `parametres`, `balayerRayons` w trybie dokładnym, `couverturePng`), skalibrowany pomiarami Mappera SF6: 22 dBm, antena RPT 5 dBi, radio 2,15 dBi, czułość SF6 / 62,5 kHz ≈ −125 dB, zapas na zaniki 6 dB, straty środowiska 33 dB, krzywizna k = 4/3, dyfrakcja ITU-R P.526 na przeszkodzie o największym v w całym profilu. Kolory jak na mapie live: zielony zapas ≥ 10 dB (jest), żółty 0–10 dB (słabo), czerwony −8–0 dB (na granicy), bez koloru — brak. Parametry w `TER.RADIO` (`js/teren.js`) — przy zmianie kalibracji na mapie live poprawić tu tak samo. Wysokość: **Copernicus GLO-30** (model powierzchni) z naszego serwera, `tiles/cop/…`, liczona na siatce ok. 48 m (z12 uśredniona 2×2); poza nim Terrarium AWS (bez drzew — panel ostrzega). Liczenie ok. 0,2–0,5 s. Pierwsza wersja (bez strat środowiska) pokazywała za duży zasięg — poprawione tego samego dnia. Stare „łącze radiowe” z profilem usunięte. Test: `app/tests/teren_test.py`.
- Testy: `npm test` (w tym `tests/teren.test.mjs`), `tests/teren_test.py`.

## Mapa wektorowa BDOT10k — podkład testowy (4.12.2026)

- **Podkłady jasne w dzień, ciemne w nocy** (od 9.12.2026, `baseDark` w `maps.js`): wszystkie mapy rastrowe (topo, OSM, OpenTopoMap, Esri Topo…) w motywie jasnym bez przyciemnienia, w ciemnym przyciemnione; zdjęcia lotnicze nigdy; wyjątek „Miasto (OSM) — ciemna” (`osmmD`, `forceDark`) z zestawu Noc. Miniatury w panelu Mapa robią to samo. Poniżej stary opis (do 9.12.2026):
- **Podkłady tylko ciemne** (od 12.2026): każdy podkład poza zdjęciami (orto, orto HR, Esri) jest ściemniany w obu motywach — stara mapa: klasa `.basedark` na warstwie podkładu (`baseTileLayer` w maps.js, filtr = dawny nocny: invert + hue-rotate 180° + brightness .6), nowa mapa: odwrócona jasność w farbie warstwy rastrowej (`DARK_RASTER` w glmap.js), ekran sztabu tak samo. Nakładki nie są odwracane; szare „Cieniowanie terenu” na ciemnym podkładzie miesza się (soft-light, w nowej mapie przyciemnione). Poziomice są bursztynowe, żeby były widoczne. Zestawy bez orto (Topo + rzeźba, Miasto, Góry) są więc ciemne. **Wydruk** zostaje jasny (papier). Zdjęcia w nocnym motywie — jak dotąd lekko przygaszone.
- Podkład „BDOT10k wektor (test)” w arkuszu warstw — tylko wariant ciemny (Noc, B); stare wybory bdotn/bdotc przechodzą na niego: kafelki wektorowe z `api.mesar.pl/tiles/bdot` (województwa zbudowane w Ustawienia → Mapy → „Mapy na serwerze”), cieniowanie liczone w telefonie z kafelków wysokości Terrarium (bez wolnego cieniowania Geoportalu — przy tym podkładzie nakładka „Cieniowanie terenu” jest pomijana).
- Technicznie: MapLibre GL jako warstwa w obecnej mapie Leaflet (`vendor/maplibre-gl.js`, `vendor/leaflet-maplibre-gl.js`, wczytywane dopiero przy wyborze), styl `js/mapstyle.js`. Etap przejściowy przed pełną mapą MapLibre (obrót, 2.5D, 3D).
- Offline: kafelki wektorowe i wysokości idą przez protokół `mesar://` do tej samej pamięci co rastry (obejrzane zostają; „Pobierz obszar” pobiera BDOT z8–15 i wysokość z8–14). Czcionki podpisów Noto Sans (polskie znaki) w `vendor/glyphs`, w pamięci aplikacji.
- Test: `tests/bdot_podklad_test.py`.

## Nowa mapa (test) — MapLibre (4.12.2026)

- Ustawienia → Mapy → „Nowa mapa (test)” (dowódca): mapa główna na silniku MapLibre GL — obrót i pochylenie (prawy przycisk myszy / dwa palce), wektor BDOT10k, cieniowanie liczone w telefonie. Zmiana przeładowuje aplikację (index.html wczytuje wtedy `vendor/maplibre-gl.js`).
- `js/glmap.js` (klasa GLMap) ma interfejs mapy Leaflet: aplikacja dalej tworzy zwykłe warstwy Leaflet (L.polygon, L.circleMarker, L.circle, L.marker z divIcon, L.layerGroup, L.geoJSON, L.imageOverlay, L.popup, bindTooltip), a GLMap rysuje je w MapLibre: kształty we wspólnych źródłach GeoJSON (osobna warstwa na każdy wzór przerywanej linii), znaczniki i podpisy jako znaczniki HTML z tymi samymi klasami CSS. Kliknięcia, najechanie i przeciąganie znaczników idą jako zdarzenia Leaflet (L.DomEvent.stop działa). Przybliżenie liczone jak w Leaflet (MapLibre = Leaflet − 1).
- Podkład i nakładki: rastry XYZ i WMS (EPSG:3857) przez protokół `mesar://` z pamięcią offline i zapasowym źródłem (np. topo MeSAR → Geoportal poza obszarem); BDOT10k ze stylu `mapstyle.js`.
- Podkład i nakładki: te same warstwy co na starej mapie (`maps.js applyLayers`) — GLMap zamienia L.TileLayer / WMS / grupy z własnym onAdd (siatka, radar, repeatery, hydranty, warstwy z plików, BDL) na źródła MapLibre; rastry XYZ/WMS przez `mesar://` (pamięć offline, zapasowe źródło). Dopasowanie kadru do całkowitego przybliżenia jak w Leaflet.
- Kompas (prawy pasek, tylko nowa mapa): strzałka pokazuje obrót, klik — północ u góry i mapa płasko.
- Widok 3D (przycisk „3D” nad kompasem, zapamiętany): teren z wysokości (NMT MeSAR, poza nim Terrarium) z przewyższeniem 1,4, budynki z BDOT10k podniesione wg kondygnacji (× 3,2 m, od z14, także na ortofotomapie), niebo i mgła przy horyzoncie, pochylenie 60°. Sektory, ślady i znaczniki leżą na terenie. `GLMap.set3D(on)`. **Tylko dowódca** — u ratownika (telefon) nowa mapa jest zawsze płaska: bez pochylania, bez przycisku 3D (`glMap(el, { flat: true })`, decyzja 4.12.2026).
- Sprawdzone na nowej mapie testami: demo akcji, rysowanie sektora, edycja (podział, przeciąganie narożnika, łączenie, usuwanie — `MESAR_GL=1 tests/sektory_edycja_test.py`), pomiar i pas wzdłuż linii, Teren, Cele i trasy, nakładki, kompas (`tests/nowa_mapa_test.py`).
- Minimapa pulpitu i podgląd wydruku przy włączonej nowej mapie też idą na MapLibre (płasko; wydruk: `preserveDrawingBuffer`, skala Leaflet przez `_controlCorners`, przybliżenie co 0,25 jak w Leaflet). PDF z podglądu sprawdzony w teście (`wydruk_test` z flagą).
- Ekran sztabu (`ekran.html`, także kopia `mesar.pl/e/`): MapLibre zawsze, gdy przeglądarka ma WebGL (ustawienie `scrGl`, domyślnie tak), inaczej Leaflet. Przyciski „3D” (zapamiętany `scrD3`) i „N” (północ) w panelu widoku Mapa. Minimapa SOS — MapLibre bez interakcji. Workflow wdrożenia kopiuje teraz do `/e/` cały katalog `js/` (wcześniej brakowało `symbols.js`) oraz MapLibre i czcionki.

## Dowódca na telefonie (< 900 px, makieta K1, 4.12.2026)

- Nagłówek: nazwa akcji, „⋯” (Więcej: Czat, Tryb dzienny/nocny, Ustawienia, stan akcji) i Apel. Zakładki przewijane w poziomie, bez chipów stanu.
- Na mapie tylko „☰ Narzędzia”, warstwy, kompas (nowa mapa) i + / −, na dole „⤢ Pełna mapa”. Menu Narzędzia od dołu: rysowanie (sektor, pas, punkt, trop, cel, pomiar), mapa (kręgi, obiekty OSM, szukaj, co widać, legenda, zdjęcia, drukuj), widok (3D, dopasuj, oś czasu, odtwarzanie). Pozycje menu klikają te same ukryte przyciski paska — jedna logika z komputerem.
- W trybie rysowania widać tylko przyciski tego trybu (np. Rysuję…, Cofnij punkt, Przyciąganie).
- Pełna mapa: bez zakładek, paska trybów i list; pasek stanu na dole (wymaga uwagi, w terenie, sektory), „⤡ Zwiń”.
- 3D na telefonie dowódcy tylko z menu (nie przywraca się samo). Klasy `body.cmdph` / `body.phfull`, test `tests/telefon_dowodcy_test.py`.

## Offline-first: lokalna baza i dwutorowa wysyłka (4.12.2026, wieczór)
Plan wdrożenia z opisu „Architektura Offline-First” (etapy 1–6). Zrobione etapy 1–2:
- **Lokalna baza zdarzeń** (`js/outbox.js`, IndexedDB `mesar-outbox`, zapis transakcyjny — odpowiednik SQLite WAL w PWA i w IPA/APK):
  - `trk` — każdy punkt własnego śladu z UUID i czasem UTC, do końca akcji bez limitu; po ponownym uruchomieniu ślad wraca z bazy.
    Punkt zapisany, gdy działała częsta pozycja przez internet, ma `s = 1` (już doszedł); bez internetu `s = 0` (do dosłania).
  - `q` — meldunki, znaleziska, SOS, raport z sektora, odpowiedź na apel, których nie dało się nadać (brak radia i internetu).
    Meldunek nie przepada: ratownik widzi „W kolejce”, w dzienniku „w kolejce”; wychodzi sam, gdy wróci radio albo internet
    (ten sam numer ramki — dowódca odrzuca powtórki). Przez internet ramka niesie czas zdarzenia; dowódca wpisuje meldunek
    z prawdziwą godziną i dopiskiem „z kolejki, doszło HH:MM” (gdy opóźnienie > 1 min).
  - `ph` — pełne zdjęcia znalezisk czekające na stabilny internet.
  - Ślad starszy niż 7 dni czyści się przy dołączeniu do nowej akcji.
- **Tor lekki** (radio + internet) bez zmian w protokole radiowym.
- **Tor ciężki** (`js/sync.js`, tylko internet):
  - ślad z czasu bez internetu — paczki po 25 punktów (ramka `tr`, szyfrowana kluczem kanału); dowódca wstawia punkty
    w ślad ratownika wg czasu, bez powtórek (`sar.mergeTrack`) — „pokrycie śladem” bez dziur;
  - zdjęcie znaleziska: **miniatura** (640 px, ok. 30 kB) od razu, tylko internetem (jak dotąd); **pełne** (1280 px, ok. 180 kB)
    zapisane w telefonie i wysłane, gdy internet jest stabilny (trzy szybkie odpowiedzi serwera z rzędu). Zaszyfrowane
    w telefonie kluczem kanału, POST `api.mesar.pl/ph?room=…&id=nr:seq` → pokój akcji (Durable Object, tabela `ph`, 48 h,
    maks. 300 zdjęć w akcji, maks. 420 kB). Serwer nie zna klucza. Dowódca dostaje ramkę `phf` i pobiera zdjęcie sam;
    w podglądzie znaleziska pokazuje się pełne, a do tego czasu miniatura z dopiskiem.
- Test: `app/tests/offline_e2e.py` (dwie przeglądarki + `wrangler dev`): brak łączności → ślad i znalezisko ze zdjęciem
  w kolejce → zamknięcie aplikacji → internet wraca → dowódca ma meldunek (raz), brakujący ślad, miniaturę i pełne zdjęcie.
- **Etap 3 — licznik „Kolejka”** (makieta zatwierdzona): gdy coś czeka, na pasku mapy ratownika kafelek „Szum” zamienia się
  w „Kolejka · n” (meldunki + pełne zdjęcia + ślad bez internetu jako jedna pozycja). Dotknięcie → „Czeka na łączność”
  (co, od kiedy) i „Wyślij teraz”.
- **Etap 4 — paczka misji**: dowódca Zespoły → „Paczka misji” (kod QR). Kod = adres `app.mesar.pl/index.html#pm=…`
  z akcją i obszarem mapy (punkt akcji, promień 3–10 km obejmujący sektory i punkty). Ratownik skanuje aparatem →
  „Pobierz mapę obszaru” → kafelki do pamięci telefonu. Przy „Dołącz” (z internetem) telefon pobiera mapę obszaru sam,
  raz na akcję (`packDone`). Sektor, IPP/LKP i zespół przychodzą szyfrowanym kanałem jak dotąd. W kodzie NIE ma klucza
  kanału, danych osoby z SARIA ani punktów wrażliwych. Uwaga: kod otwiera przeglądarkę (PWA) — w aplikacji IPA/APK
  działa pobieranie przy „Dołącz”.
- **Etap 5 — ratownik na mapie wektorowej**: gdy telefon ma WebGL, ratownik zawsze ma nową mapę (MapLibre), płaską, bez 3D.
  Podkład: BDOT10k ciemny, gdy punkt akcji leży w zbudowanym województwie (manifest z serwera, zapamiętany na offline);
  inaczej OSM MeSAR (ciemny). „Pobierz obszar” i paczka: BDOT z8–15 + wysokość z8–13 (albo OSM). Wyłącznik:
  Ustawienia → „Mapa wektorowa”. MapLibre wczytuje się od startu u ratownika (index.html).
  Kafelek bez sieci = pusty, nie zapisywany (bez błędów w konsoli, ponowna próba po powrocie zasięgu).
- Testy: `offline_e2e.py` (z licznikiem kolejki), `paczka_misji_test.py`.
- Etap 6 (Wi-Fi sztabowe na Raspberry Pi 5) — później.

## Mapa dzienna (jasna) — 5.12.2026
- Jedyny jasny podkład: **„BDOT10k dzień (jasna)”** (`bdotd`, wariant A „Topo dzień” w `mapstyle.js`). Wszystkie inne podkłady
  poza zdjęciami zostają ciemne.
- Ratownik (mapa wektorowa): w motywie dziennym sam dostaje mapę dzienną, w nocnym ciemną (wariant B); przy zmianie motywu
  (też „auto” o wschodzie i zachodzie słońca) mapa przełącza się bez przeładowania.
- Dowódca: „BDOT dzień” do wyboru w warstwach (nowa mapa).
- Ratownik bez akcji i bez pozycji: mapa wektorowa wg ostatniej paczki misji albo ostatniego sprawdzenia (`rescVecLast`).

## PUWG 1992, Course-Up, tryb kieszeniowy, stromizna, trackery, obiekty BDOT — 5.12.2026
- **PUWG 1992 (EPSG:2180)**: format współrzędnych „PUWG 1992 (Policja, PSP, GOPR)” (Ustawienia → Format współrzędnych),
  zapis `x 516789  y 497123` (x = północ). Wpisywanie w wyszukiwarce i LKP: „x 516789 y 497123”, „x=516789,5; y=497123”,
  „PUWG 1992: 516789 497123”. Podgląd punktu pokazuje zawsze drugi układ (PUWG albo stopnie). Przeliczenie: Gauss-Krüger,
  południk 19°, skala 0,9993, GRS80 — zgodne z pyproj < 5 cm (`maptools.test.mjs`).
- **Course-Up** (ratownik, nowa mapa): przycisk strzałki na mapie przełącza „północ u góry” ↔ „kierunek marszu u góry”.
  Kierunek: w ruchu kurs z GPS (≥ 10 m w 30 s), w miejscu kompas telefonu (iPhone pyta o zgodę). Mapa idzie za ratownikiem.
- **Tryb kieszeniowy** (ratownik, przycisk telefonu ze strzałką): czarny ekran bez mapy (mapa ukryta, nie rysuje się):
  azymut marszu, żółta strzałka i odległość — do krawędzi swojego sektora (w środku) albo do sektora (na zewnątrz), bez
  sektora do punktu akcji; stan kolejki. Wyjście: przytrzymaj ekran 1 s. Pozycja i wysyłanie działają dalej.
- **Ostrzeżenie przed stromizną** (ratownik, domyślnie włączone, Ustawienia): co 10 s po przejściu ≥ 8 m nachylenie z modelu
  wysokości (z13, ok. 12 m) w punktach 20/40/60 m przed ratownikiem (kierunek ±30°; bez kierunku dookoła, 30 m). Powyżej 30° —
  wibracja i komunikat „Stromo przed tobą: ok. 34° za 40 m (E)”, raz na 2 min dla miejsca. `steep.js`, test `steep.test.mjs`.
- **Trackery zewnętrzne** (dowódca: Zespoły → „Trackery”): Traccar Client / OsmAnd (adres serwera `https://api.mesar.pl/osmand`,
  identyfikator = kod 16 znaków z aplikacji) i Garmin inReach (MapShare ID, opcjonalnie hasło). Serwer: `GET/POST /osmand`,
  `POST /ext/reg|/ext/del?room=`, `GET /ext?room=` (inReach odpytywany co minutę przy odczycie). Pozycje jawne na serwerze
  (urządzenie nie zna klucza), 48 h, bez nazw; kod → pokój w obiekcie `tok:<kod>`. Na mapie dowódcy niebieskie kropki z nazwą.
  Test `trackery_e2e.py`, parser KML `server/test/inreach.test.mjs`.
- **BDOT: obiekty orientacyjne**: warstwy `obiekty` (OT_OIOR_L ogrodzenia trwałe, wały; OT_BUIN_L mosty, kładki, przepusty)
  i `punkty` (OT_OIOR_P ambony, krzyże, kapliczki…; OT_BUIN_P), od z13. Styl: ogrodzenia kropkowane, mosty grubą linią,
  ambony brązowe kropki z opisem od z15. Wymaga przebudowy województwa (śląskie przebudowane 5.12).

## Poprawki mapy dowódcy — 5.12.2026 (przedpołudnie)
- Przyciski „Połącz S-xx + S-yy” na mapie usunięte (zasłaniały mapę); łączenie zostaje w panelu sektora („Połącz z:”).
- LKP (ostatnie znane miejsce) zawsze na mapie dowódcy i na wydruku; „Kręgi” włączają tylko pierścienie ISRID.
- Podkład pamiętany osobno dla motywu dziennego i nocnego (`baseBy` w pamięci przeglądarki, `setMapCfg` / `baseForTheme`
  w maps.js). Bez wyboru dla nocy jasny BDOT zamienia się w nocy na ciemny.

## Makiety 1–4 wdrożone — 5.12.2026 (południe)
- **Zakładka „Akcje”** (górne menu, po Pulpicie): archiwum odbytych akcji i ćwiczeń na tym urządzeniu (IndexedDB `mesar-archive`, moduł `archive.js`). Zdjęcie stanu co 2 min w trakcie akcji i przy „Zakończ akcję”. Akcja na żywo zawsze na górze listy. Wyszukiwanie po nazwie, filtr Wszystkie / Akcje / Ćwiczenia (ćwiczenie = nazwa z „ćwicz”, „trening”, „demo”), rok. Szczegóły: liczby (czas, zespoły, osoby, sektory, średnie pokrycie śladem, znaleziska, km śladów), mapka z sektorami, śladami, znaleziskami, LKP i sztabem, suwak czasu i „Odtwórz”, Raport (HTML), GPX śladów, „Wznów jako nową” (sektory jako plan bez zespołów, tylko gdy nie trwa akcja), „Usuń z archiwum”. Archiwum **nie zawiera danych osoby zaginionej z wywiadu** (tylko współrzędne LKP). Demo zajmuje jeden wpis (nadpisywany).
- **Okno po narysowaniu sektora**: koniec rysowania = klik w pierwszy narożnik, 10. narożnik albo „Zakończ rysowanie”. Zespół (albo „Później”), rodzaj przeszukania, priorytet, powrót, zadanie (18 bajtów). „Zapisz i wyślij do …” = ramka SEKTOR z przydziałem + ramka ZADANIE; „Tylko zapisz” = sektor i szkic karty zadania.
- **Szybkie menu sektora na mapie** (klik w sektor): powierzchnia, zespół, pokrycie śladem, zadanie, powrót; przyciski Przydziel zespół i Status ▾ działają od razu w okienku, Zadanie / Edytuj kształt / Podziel / Połącz / Pokaż pokrycie / Więcej przechodzą do właściwej zakładki.
- **Styl mapy BDOT10k** (Warstwy → „🎨 Styl mapy BDOT10k…”, gdy podkład jest wektorowy): gotowe style MeSAR, Jak OSM, Turystyczna, Kontrast / druk; suwaki Jasność dróg, Drobne drogi od przybliżenia, Grubość linii, Cieniowanie terenu, Kolor lasu; warstwy Ścieżki, Chodniki i aleje, Drogi leśne, Budynki, Budynki 3D, Bagna, Kapliczki/bunkry/mosty, Nazwy: mniej. Ustawienia osobno dla trybu jasnego i ciemnego (`localStorage mesar.bdotSt`), zmiana od razu bez pobierania mapy (tylko styl, `mapstyle.js`). Domyślnie hierarchia dróg i ciemniejsze drogi w nocy.
- **OSM wg motywu**: podkłady OSM (`osm`, `osmm`) w trybie jasnym są jasne, w ciemnym ciemne (odwrócone).

## Drogi jak OSM, legenda, usuwanie tropów — 5.12.2026 (popołudnie)
- **Drogi BDOT10k we wszystkich stylach** (`mapstyle.js` → `roads2`): obwódka + wypełnienie, kolor wg klasy drogi (autostrada/ekspresowa, główna ruchu przyśpieszonego, główna, zbiorcza, lokalna, dojazdowa, wewnętrzna); od z14 szerokość w metrach (na zbliżeniu prawdziwa szerokość jezdni); od z15 rysowane są **jezdnie (JZ)** zamiast osi (DR) — widać obie jezdnie dróg dwujezdniowych i łącznice węzłów. Mosty jako przygaszony pokład pod drogą. Tylko styl — mapa nie była przebudowywana. Numerów dróg (S52, DK) nie ma w kafelkach (wymagałoby dodania pola i przebudowy).
- **Jasność dróg** miesza kolor drogi z tłem (nie samo krycie); domyślnie w dzień 85, w nocy 50. **Kolor lasu** w pełnym zakresie (0 = bez koloru lasu), domyślnie 75. W panelu stylu „Podgląd” z próbkami kolorów, odświeżany na żywo.
- **Legenda** (przycisk „Legenda” obok „Zestawy”, gdy podkład jest wektorowy BDOT): okno w prawym dolnym rogu mapy z kolorami z bieżącego stylu (motyw, gotowy styl, suwaki, włączone warstwy). Stan zapamiętany (`legendOn`).
- **Usuwanie tropów** (dowódca → Tropy → wybierz trop → „Usuń trop”): trop znika z mapy, listy, ekranów sztabu, raportu, GPX i archiwum; w dzienniku zostaje wpis „Usunięto trop: …” (oryginalny wpis oznaczony `deleted`). Trop wysłany już do SARIA trzeba odrzucić w SARIA osobno (komunikat przy potwierdzeniu).

## Ratownik na mapie, zaznaczanie sektorów, okna potwierdzeń — 5.12.2026 (po południu)
- **Zasięg telefonu ratownika**: ramka POZYCJA wysyłana przez internet (NET_ONLY) ma dodatkowy bajt `sig` (kreski 0–4, rodzaj: brak sieci / komórkowa / Wi-Fi). Źródło: Network Information API (Chrome/Android); iPhone nie podaje — pole puste. To szacunek z przepustowości, nie dBm. Ramki radiowe bez zmian (bez dodatkowego bajtu). Bateria telefonu (`pbat`) była już wysyłana. Obsada: „tel. 54% · ▂▄▆· komórkowa”.
- **Okienko ratownika** (dowódca, klik w znacznik ratownika na mapie): zespół, sektor, bateria (radio/telefon), zasięg telefonu, ostatni kontakt radiem (hopy, SNR) i internetem, wiek pozycji, źródło GPS; przyciski Wywołaj, Zespół. Otwiera się przy naciśnięciu (znaczniki są przebudowywane przy każdej ramce).
- **Ekran ratownika nie gaśnie**, dopóki aplikacja jest otwarta (też przed akcją), gdy w ustawieniach włączone „ekran nie gaśnie”. Blokada ekranu (Wake Lock) ponawiana po dotknięciu, powrocie do karty i co 20 s.
- **Zaznaczanie kilku sektorów**: Ctrl (Mac: ⌘) + klik na mapie. Pasek u góry mapy: lista, łączna powierzchnia, przydział zespołu dla wszystkich, „Usuń zaznaczone”, Esc/Anuluj.
- **Po usunięciu sektora mapa się nie oddala** (automatyczne dopasowanie widoku tylko gdy przybywa obiektów spoza widoku).
- **Łączenie sektorów bez zmiany kształtu**: dokładny obrys obu (wspólne boki znikają, narożniki zostają; usuwane tylko punkty leżące na prostej). Gdy sektory nie mają wspólnego boku albo wynik ma więcej niż 10 narożników — komunikat i brak łączenia (wcześniej: obrys wypukły uproszczony do 10 punktów).
- **Okna potwierdzeń w stylu aplikacji** (`dialog.js`: askConfirm, askPrompt, showInfo) zamiast systemowych okien Chrome; Enter = OK, Esc = Anuluj; przy usuwaniu domyślnie zaznaczone „Anuluj”, czerwony przycisk. Testy Playwright potwierdzają automatycznie (navigator.webdriver), `window.__mesarRealDialog = true` pokazuje okno w teście.
- **Widok 3D**: włączenie przy dużym przybliżeniu oddala do z16 i nachyla 55° (wcześniej kamera wchodziła tuż nad teren).

## Płynność mapy 3D (nowa mapa) — 5.12.2026
- **Znaczniki ponownie używane** (`glmap.js` `_recycle`/`_reuse`): przy przebudowie warstw (każda ramka z radia) zdjęty znacznik lub podpis czeka w puli do końca zadania i jest użyty przez identyczny — bez budowania DOM od nowa. Pomiar `tests/perf_3d.py` (demo, obrót kamery 6 s): nowe elementy strony 632 → 9, czas skryptów 1590 → 810 ms (w teście z programowym GPU; na karcie graficznej różnica w klatkach jest większa).
- **W ruchu kamery mapa nie przebudowuje znaczników** — raz po zakończeniu ruchu (poza rysowaniem i pomiarem).
- **3D**: płaskie budynki ukryte pod bryłami, bryły od z15 z pełnym kryciem, nachylenie najwyżej 60° (mniej kafelków po horyzont).
- Poprawki przy okazji: okienka (sektor, ratownik, punkt z wyszukiwania) otwierają się też na nowej mapie (`map.openPopup` zamiast `openOn`); okienko nie zamyka się od kliknięcia, które je otworzyło; podpisy nie psują się po oznaczeniu znaczników ratowników.

## Wiadomości ratownika — 5.12.2026
- Zakładka **„Wiadomości”** w dolnym menu ratownika (między Meldunkami a Punktami) z czerwonym licznikiem nieprzeczytanych.
- Wpisy (`A.inbox`, zapis `mesar.inbox`, do 300, czyszczone przy dołączeniu do nowej akcji): **Od dowódcy** (wiadomość do wszystkich, wywołanie „… odezwij”, apel, nowy punkt, koniec akcji), **Zadanie** (przydział sektora, karta zadania, zmiana statusu mojego sektora, sektor usunięty), **Alarm** (SOS innych, koniec SOS, ODNALEZIONO, Potrzebuję wsparcia, Idę na pomoc), **System** (zatwierdzenie, zespół), **Moje** (własne meldunki z `A.log` ze stanem potwierdzenia).
- Każdy wpis: godzina i droga („radio”, „internet”, „radio + internet” — ta sama ramka drugą drogą zmienia oznaczenie).
- **„✓ Przyjąłem”** przy poleceniach, wywołaniach, alarmach, przydziałach i zadaniach; przy wiadomości dowódcy wysyła ramkę POTWIERDZENIE do dowódcy — w jego Dzienniku przy wiadomości „przyjęli: R3, R5”. Przy alarmach tylko lokalnie (potwierdzenie SOS należy do dowódcy).
- Skróty: „Prowadź do …” (SOS, alarm, nowy punkt → Punkty), „Pokaż na mapie” (zadanie, przydział).
- Zwykłe wpisy liczą się jako przeczytane po 1,5 s na liście; te z „Przyjąłem” — dopiero po potwierdzeniu.
- Dymki u góry ekranu bez zmian. Kolor „Od dowódcy”: w nocy żółty akcent, w dzień ciemnożółty (czerwień zostaje dla alarmów).
- Test: `app/tests/wiadomosci_test.py`.

## Usuwanie osób, nazwa akcji, powiadomienia, Live Activity — 5.12.2026 (wieczór)
- **Usuń z akcji** (dowódca): w okienku ratownika na mapie i w Zespołach przy zatwierdzonych. Wypisuje z zespołu, odbiera dostęp (ramka ZATWIERDZENIE „nie”), usuwa z mapy, obsady i alarmów; wpis w Dzienniku. Telefon dostaje „Dowódca odebrał Ci dostęp”, ponowne zgłoszenie trafia do oczekujących.
- **Zmiana nazwy akcji**: kliknięcie nazwy akcji w nagłówku dowódcy (✎). Nazwa w aplikacji dowódcy, raporcie, archiwum, ekranach sztabu; wpis w Dzienniku. Przez radio nazwa nie idzie (ramka AKCJA jej nie ma).
- **Powiadomienia ratownika z Wiadomości**: każda nowa wiadomość (gdy aplikacji nie widać) jako powiadomienie; polecenia, przydziały i zadania z przyciskiem **„✓ Przyjąłem”** na powiadomieniu (bez otwierania aplikacji) i „Otwórz”; dotknięcie otwiera zakładkę Wiadomości. SOS ma osobne powiadomienie alarmowe.
- **Live Activity (iOS 16.2+)**: ekran blokady i Dynamic Island w czasie akcji — nazwa i czas akcji, mój sektor, zespół, status, godzina powrotu, liczba nieprzeczytanych i ostatnia wiadomość dowódcy, łączność (radio/internet), kolejka meldunków, czerwony pasek SOS. Nowe SOS i nowa wiadomość krótko rozświetlają ekran blokady. Aktualizuje aplikacja w tle (zwykłe zmiany najwyżej co 15 s, co minutę odświeżenie). Kod natywny: `app/native` (wtyczka `LiveActivityPlugin`, rozszerzenie `MesarWidget`, skrypt `add_widget.rb` w workflow IPA; wzór z Azimo). Push z serwera (APNs) — gdy będzie klucz .p8.
- Wymagane iOS 16.2 (cel wdrożenia aplikacji podniesiony z 15.0). W Ustawieniach iOS → MeSAR → „Aktywności na żywo” musi być włączone.

## 3D: przezroczystość budynków i nachylenie kamery — 5.12.2026
- Panel „Styl mapy BDOT10k”: suwak **Przezroczystość budynków 3D** 0–90% (`bld3dOp`, domyślnie 0 = pełne bryły; przezroczystość kosztuje jedno dodatkowe przejście rysowania).
- **Kamera 3D — nachylenie do** 60° (domyślnie, płynniej) / 75° / 85° (widać horyzont) (`pitch3d`). Niebo przy horyzoncie wg motywu: w nocy ciemne, w dzień jasne.
- Sprawdzone na prawdziwych kafelkach (makieta `?b3dop=0.3&ter=1&trk=1`): przezroczystość działa z terenem i bez — ślad widać przez bryły.
- Ślad cyjan przy rzekach: w ciemnych stylach (MeSAR noc, Jak OSM noc, Turystyczna noc) cieki i rowy ciemniejsze (`waterLine` #2b6596 / #35698f), a ciemna obwódka śladu grubsza (6–7 px).

## Podpisy sektorów u ratownika, kolejność warstw 3D — 5.12.2026 (wieczór)
- Ratownik widzi podpis każdego sektora „S-03 · zespół” (mały, w kolorze statusu). Własny: duży „S-04 · MÓJ / status” przy górnej krawędzi **widocznej** części sektora, tuż pod nagłówkiem (`visTop` w app.js) — przelicza się po każdym przesunięciu mapy. Podpis obcego sektora, którego środek wypada pod przyciskami z prawej, przesuwa się na lewy brzeg widocznego pasa.
- Dolny pasek ratownika: „STP-01 · W gotowości · S-04 (sektor przeszukany)”. Nazewnictwo wszędzie `secName()` → S-xx.
- Pasek ratownika po odłączeniu radia: „Radio · rozłączone”, szum „—” (wcześniej zostawały ostatnie dane radia).
- `.mapfull { isolation: isolate }` — znaczniki mapy (z-index 1400) nie wychodzą ponad paski ratownika.
- 3D (glmap.js), kolejność warstw: podkład (z napisami) → kształty aplikacji `s-*` (sektory, ślady, kręgi) → `bud3d` na samej górze. Przy terenie 3D MapLibre rysuje warstwy płaskie leżące NAD bryłą w osobnym przejściu terenu, które bryły zasłaniają w całości (sprawdzone na czystej stronie MapLibre) — ślad pod budynkiem znikał nawet przy 90% przezroczystości. Podkład wstawiany przed `s-fill` (`_baseBefore`). Test: tests/warstwy_3d_test.py. Wcześniej po zmianie stylu/przezroczystości tło i lasy lądowały nad bryłami i budynki znikały. W 3D płaskie budynki są widoczne tylko poniżej z15 (`setLayerZoomRange`), od z15 bryły.

## Wyjście ratownika z akcji, świeżość internetu — 5.12.2026 (wieczór)
- „Opuść akcję” u ratownika: ekrany od razu puste (sektory, zespół, wiadomości, punkty). Dane zostają w telefonie (`leftAct` w pamięci przeglądarki). Akcja jest od razu w menu („Wyszedłeś z akcji — możesz wrócić”, przycisk „Wróć do akcji”), bez czekania na ogłoszenie dowódcy (co 10 min). Po powrocie do tej samej akcji wracają sektor, zespół, wiadomości, dziennik i zatwierdzenie. Test: tests/wyjscie_akcji_test.py.
- Dowódca: „internet” przy ratowniku tylko gdy ramka siecią przyszła w ostatnich 70 s (było 2 min); zasięg telefonu też tylko wtedy. Ta sama ramka drugą drogą (radio + internet) odświeża obie drogi.

## Firmware companion 0.7.0 (5.12.2026, wieczór) — zrobione
- **Akcja z telefonu przez Bluetooth:** radio przyjmuje `sar_base:<lat>,<lon>` (stopnie, 6 miejsc) i `sar_act:<nr>[,<interwał s>]` (0 = telefon poza akcją). Po połączeniu z aplikacją M1/Wio od razu pokazuje akcję („Akcja z telefonu — dołączono”), bez czekania na ramkę AKCJA z eteru. Bez punktu bazowego radio nie dołącza (pozycje liczyłby od zera). Aplikacja wysyła najpierw `sar_base`, potem `sar_act`.
- **M1:** „Wróć” na końcu Menu i Ustawień (wcześniej wyjście tylko przytrzymaniem ▼ 2 s). Włącznik GPS w Ustawieniach był już w 0.6.0 (trzecia pozycja).
- **Sektor do 10 narożników** w ramce SEKTOR (wcześniej radio brało 5 — przy 6–10 obrys był ucięty, ostrzeżenie „poza sektorem” liczone z błędnego kształtu).
- Napis „Znalezisko” zamiast „Ślad / przedmiot”.

## Łączność wóz–ratownik, ping radia — 5.12.2026 (wieczór)
- Ratownik: chip „Wóz 3 min” zastąpiony chipem **„Łączność ● R ● I”** — same kolory, bez czasu. R (radio): ramka od dowódcy albo odpowiedź przekaźnika wozu do 5 min zielony, do 12 min żółty, dalej czerwony, szary bez radia. I (internet): puls dowódcy co 30 s; do 75 s zielony, do 3 min żółty, dalej czerwony, szary bez internetu. Czasy, SNR i skoki: Menu → karta radia („Wóz przez radio / przez internet”).
- Dowódca, Łączność: przycisk **Ping** przy każdym ratowniku i **Ping wszystkich**; wynik w kolumnie „Ping radia” (czas, SNR ping/odpowiedź, skoki). Puls wozu przez radio co 1/2/5 min (domyślnie 2). Test: tests/ping_test.py.
- Firmware 0.8.0: odpowiedź na PING, `sar_net`, ekran „R 3 min · tel. ok”. Protokół: docs/PROTOKOL-SAR.md.

## Nazewnictwo: „Baza” zamiast „Wóz” — 5.12.2026
- Wszędzie w aplikacji i na ekranach radia: „Baza”, „do bazy”, „Przekaźnik bazy”, „Puls bazy”, „Dowódca (baza)”, „Telefon z bazy”. W kodzie zostają nazwy techniczne (`car`, `sar_car`, tryb przekaźnika `sar mode car`, `data-lm="woz"`).

## Firmware companion 0.9.0 (5.12.2026, wieczór) — zrobione
- M1: przy włączaniu logo MeSAR i „MeSAR · fw 0.9.0” zamiast „Loading…” (Wio: napis „MeSAR” i wersja). Ekran główny bez kółka ze strzałką: „AKCJA 777” + status, nazwa akcji (zmienna `sar_name` z telefonu), „do bazy 1,2 km SW”, „radio 3 min · tel. ok”.
- M1: **● krótko na ekranie głównym = „Twój sektor”** (● 3 s dalej SOS): S-xx i zespół (nazwa z ramki ZESPÓŁ), POZA SEKTOREM / JESTEŚ W SEKTORZE, strzałka do sektora (w ruchu względem marszu z GPS, w miejscu strona świata), odległość do sektora albo do granicy — liczone w radiu co 15 s. ▼ = wróć.
- Teksty „baza” zamiast „wóz” na ekranach radia. SF9 i region SAR — w kolejnym wydaniu (częstotliwość SF9 zatwierdzona; region czeka na nazwę).

## Tryb awaryjny SF9 — firmware companion 0.10.0, RPT 0.4.0 (5.12.2026, noc) — USUNIĘTY 15.12.2026
- **15.12.2026:** decyzja Pawła — tryb zbyt ryzykowny, usunięty z aplikacji (przyciski, kafelek zastępcy, chip „SF9”, uprawnienie w liście zastępcy) i z firmware (companion 0.14.0, RPT 0.5.0). Radia zawsze na SF6; aplikacja przy połączeniu wysyła `sar_preset = 0`, żeby radio po starszej wersji wróciło na SF6. Opis poniżej — historyczny.
- **869,432 MHz · BW 62,5 kHz · SF9 · CR 4/5.** Parametry zmieniane tylko w pamięci radia — zapisane ustawienia zostają SF6.
- Na SF9 przechodzą tylko radia companion ratowników i RPT na samochodzie (MeSAR RPT). Repeatery sieci SF6 Południe zostają na SF6 — nie wgrywamy na nie MeSAR RPT (decyzja 6.12.2026).
- Dowódca: przycisk „Tryb awaryjny SF9” / „Wróć na SF6” (z potwierdzeniem). Ramka PRZEŁĄCZ PRESET (0x0b) 3 razy co 3 s z czasem do wspólnej chwili (10 s); radio dowódcy dostaje `sar_preset` przez Bluetooth w tej samej chwili. Chip „SF9” w nagłówku. Puls bazy (radio i internet) niesie flagę SF9 (`ACTION_FLAG.SF9 = 8`).
- Ratownik: aplikacja przestawia swoje radio (`sar_preset`), gdy dowie się radiem albo internetem, że baza jest na SF9 / SF6; wpis w Wiadomościach; „SF9” w chipie Łączność.
- Radio (M1, Wio, XIAO): przełącza się po ramce od dowódcy; wraca na SF6 po **10 min ciszy na SF9**, po końcu akcji (ramka AKCJA-koniec albo `sar_act:0`) i po restarcie, chyba że przełączenie było w ostatnich 2 h. Ręcznie: Ustawienia → „Preset” (M1, Wio). M1: znaczek „SF9” na ekranie głównym; Wio: „SF9” przed statusem. PONG niesie preset (Łączność: „· SF9”).
- Przekaźnik RAK (RPT 0.4.0): odczytuje ramkę PRZEŁĄCZ PRESET i koniec akcji z kanału akcji (klucz z `sar channel` albo z buildu — od 0.4.0 trzymany w pamięci radia), przełącza się razem z resztą; powrót na SF6 po 10 min ciszy, końcu akcji i restarcie. `sar` pokazuje preset. **Przekaźnik ustawiony przed 0.4.0 komendą `sar channel` trzeba ustawić jeszcze raz** (wcześniej zapisywał tylko hash kanału).
- Region (scope): **bez regionu** w akcji. W Ustawieniach → Radio pole „Region (scope) radia” (Ustaw / Bez regionu) — MeshCore CMD 63/64, klucz SHA-256("#" + nazwa)[0..15]. Domyślnie nic nie zmienia.

## Wersja aplikacji na ekranie — 5.12.2026
- `config.js`: `APP_VERSION` i `APP_BUILT` (data · commit) wpisuje workflow: IPA „iOS 0.1.N”, APK „Android 0.1.N”, strona „web-N”; z repozytorium „dev”. Widać w Menu (na dole, razem z wersją firmware radia) i w Ustawieniach → karta „Aplikacja”.

## Sektor i nazwa akcji w radiu z telefonu — firmware 0.10.1 (5.12.2026, noc)
- Telefon ratownika przekazuje radiu przez Bluetooth ramki ZESPÓŁ (z nazwą) i SEKTOR (obrys) swojego zespołu — zmienna `sar_frame:<base64url>` (tylko ramki od nr 0: ZESPÓŁ, SEKTOR, STAN SEKTORA, NAZWA; nie liczą się jako „baza słyszana”). Wysyła po połączeniu, po dołączeniu / powrocie do akcji i przy każdej zmianie zespołu, sektora albo obrysu. Radio, które dołączyło do akcji z telefonu, ma od razu sektor na ekranie „Twój sektor”.
- Nowa ramka **NAZWA (0x16)**: dowódca wysyła nazwę akcji (do 24 B) przy zmianie nazwy, przy ogłoszeniu akcji (co 10 min) i po zatwierdzeniu ratownika. Telefon ratownika aktualizuje nazwę (wpis w Wiadomościach) i przekazuje ją radiu (`sar_name`); radio z 0.10.1 bierze ją też prosto z eteru.

## Zadania na radiu i ponawianie — firmware 0.11.0 (5.12.2026, noc)
- Radio (M1, Wio) obsługuje ramkę ZADANIE dla swojego sektora: wpis „ZADANIE” w Dzienniku („S-04: Szczegółowe · powrót 20:21 · cel”) z przyciskiem **Przyjąłem** (wysyła potwierdzenie ramki do dowódcy), okienko z sygnałem. M1: zadanie na dole ekranu „Twój sektor”, tam ● = Przyjąłem (po potwierdzeniu „· OK”).
- Telefon przekazuje radiu zadanie swojego sektora (`sar_frame`, z numerem ramki od dowódcy).
- Dowódca: gdy nikt z zespołu nie potwierdzi, aplikacja ponawia zadanie **3 razy co minutę** (wpisy w dzienniku), potem alarm „zespół nie potwierdził”. Potwierdzenie dowolnego z wysłanych numerów zamyka sprawę. Telefon ratownika przy ponowieniu tylko potwierdza (bez nowego alarmu).

## Dziennik radia „Wysłano”, pewniejsze przekazywanie sektora — firmware 0.12.1 (6.12.2026)
- Radio zapisuje w Dzienniku meldunki i SOS wysłane przez nie — z menu radia i z telefonu (wpis „WYSŁANO: Znalezisko: odzież · …”). Ponowienia tej samej ramki nie dublują wpisu. Dziennik radia: 16 wpisów (było 10).
- Telefon: przekazanie zespołu / sektora / zadania do radia (`sar_frame`) sprawdza odpowiedź radia; gdy radio nie przyjmie (stary firmware, zajęte łącze) — ponowienie za 30 s; po połączeniu start po 3 s (najpierw numer, akcja, punkt bazowy).
- Uwaga: IPA 0.1.30 (5.12, ~22:10) nie ma jeszcze przekazywania sektora i nazwy akcji do radia — potrzebne nowsze IPA.

## Poprawka 0.12.2 (6.12.2026): sektor znikał po dołączeniu z telefonu
- Objaw (film z M1): „Przydział: sektor 3”, chwilę później „Akcja z telefonu — dołączono” i „Brak sektora”. Telefon wysyła zespół/sektor zaraz po połączeniu, często przed `sar_act`; dołączenie do akcji kasowało sektor i dziennik.
- Teraz dołączenie (z telefonu albo z ramki AKCJA w eterze) nie kasuje sektora, zespołu, nazwy ani dziennika, jeśli w ostatnich 2 min przyszła ramka od telefonu (`sar_frame`).

## Koniec akcji czyści wszystko — firmware 0.12.3 (6.12.2026)
- Ratownik po ramce AKCJA-koniec (radiem albo internetem): sektory, zespoły, zadania, obsada, punkty, meldunki w toku i Wiadomości znikają, wylogowanie z akcji, ekran startowy; jeden wpis „Dowódca zakończył akcję” z prawdziwą drogą (radio / internet — wcześniej zawsze „radio”). Kopia „Wróć do akcji” kasowana. Radio dostaje `sar_act:0`.
- Ratownik, który przegapił koniec akcji, a dostaje ogłoszenie NOWEJ akcji od dowódcy: stara akcja kończy się tak samo („Poprzednia akcja zakończona — dowódca prowadzi nową”), nowa jest do dołączenia.
- Dowódca po „Zakończ akcję” (archiwum zapisane wcześniej): zespoły razem z osobami, sektory, zadania, obsada, zatwierdzenia i dziennik znikają — nowa akcja od zera.
- Ramka NAZWA ma numer akcji (u16 + nazwa) — nazwa nowej akcji nie trafia do starej. Radio 0.12.3 czyta nowy układ.
- Radio (0.12.3): koniec akcji (ramka albo `sar_act:0`) czyści sektor, obrys, zespół, zadanie, nazwę i dziennik.

- Nowa akcja (Wywiad → „Utwórz akcję”): gdy zostały sektory / zespoły z archiwum albo poprzedniej akcji — pola „przy starcie usuń: sektory (N) · zespoły (N, osób M)”, **domyślnie zaznaczone**. Odznaczone = zostają w nowej akcji (sektory idą radiem po starcie).

## Zastępca dowódcy na telefonie — zrobione 6.12.2026 (makiety zaakceptowane)
- Ustalenia: na telefonie dowodzi **zastępca**; część rzeczy robi równolegle z dowódcą po jego zgodzie (ustnie przez krótkofalówkę) — dowódca nadaje uprawnienia na komputerze. Rysowanie sektora palcem na telefonie (też w trakcie wyjazdu).
- Makieta: docs/makiety/zastepca-telefon.png (6 ekranów: Pulpit, Mapa, Sektor palcem, Obsada, Sektor: przydział i zadanie, Uprawnienia).
- **Ekrany TV także na telefonie** (dowódca/zastępca) — decyzja 6.12.2026; rozbudowa, gdy będzie serwer bazy (Lenovo ThinkCentre M75q G2) i RPi przy telewizorach.
- **Drony DJI (Dock 3 + Matrice 4TD, Matrice 300 RTK, Mavic 3E/3T) przez DJI Cloud API / MQTT na serwerze bazy** — opis tematów, telemetrii z gimbalem (stożek kamery), wideo na żywo do MediaMTX i misji WPML: docs/serwer-bazy/DJI-Cloud-API-MQTT.md (z Gemini, do weryfikacji). Wracamy, gdy będzie sprzęt.
- **Terminale TV: Raspberry Pi 4 w trybie kiosk (1 TV = 1 RPi)** — cage + Chromium, Full HD, system tylko do odczytu (OverlayFS) odporny na odcięcie prądu, widoki /tv1 /tv2 z serwera bazy sterowane przez WebSocket: docs/serwer-bazy/RPi-TV-kiosk.md (z Gemini, do weryfikacji).
- **Serwer bazy — architektura** (ThinkCentre M75q G2, offline, Docker, ADS-B, GPS/NTP, drony, NMT): docs/serwer-bazy/ARCHITEKTURA-SERWERA.md (z Gemini, do weryfikacji).
- Dowódca na telefonie (zaakceptowane 6.12.2026): ten sam układ co zastępca, znaczek DOWÓDCA, wszystko aktywne, Menu → „Widok komputera”.
- Zaakceptowane 6.12.2026: domyślne uprawnienia jak w makiecie; sektor z telefonu bez uprawnienia „od razu do zespołów” idzie do dowódcy jako projekt do zatwierdzenia.
- Komputer dowódcy (Full HD): docs/makiety/zastepca-uprawnienia-komputer.png — Zespoły: osoba z oznaczeniem ZASTĘPCA, karta uprawnień (Wszystkie / Domyślne / Odbierz rolę), karta „Do zatwierdzenia” (projekt sektora: Zatwierdź i wyślij / Popraw / Odrzuć; prośba o uprawnienie: Nadaj / Odmów).
- Tylko na komputerze: edycja/dzielenie/łączenie sektorów, wywiad i profil, kręgi, pokrycie, warstwy, 3D, ekrany TV, goście, archiwum, raport i GPX, ustawienia przekaźników i radia bazy.
- **Zrobione 6.12.2026 (aplikacja, bez firmware):**
  - Ramki NADAJ 0x18 (dowódca → ratownik: uprawnienia) i POLECENIE 0x17 (zastępca → dowódca), opis w PROTOKOL-SAR.md. Polecenia wykonuje aplikacja dowódcy jako nr 0 — radia i telefony słuchają tylko dowódcy. Polecenie bez uprawnienia: wpis w dzienniku i ponowne NADAJ z aktualnymi uprawnieniami.
  - Ratownik po NADAJ: pasek Pulpit · Mapa · Obsada · Wiadomości · Menu (Meldunki i Punkty w Menu). Kafelki bez uprawnienia z kłódką — dotknięcie wysyła prośbę do dowódcy. Dotknięcie sektora na mapie: przydział, status, zadanie. Uprawnienia 0 = zwykły ratownik.
  - Sektor palcem: 3–10 narożników; z uprawnieniem „od razu do zespołów” sektor idzie od dowódcy do wszystkich, bez niego projekt czeka u dowódcy w „Wymaga uwagi” (przerywana pomarańczowa linia na mapie, Zatwierdź / Odrzuć). „Popraw” — jeszcze nie (dowódca może zatwierdzić i poprawić w Sektorach).
  - Dowódca na telefonie (szerokość < 900 px): Pulpit (Wymaga uwagi, kafelki, SF9, Zakończ akcję, Ekrany TV, Widok komputera) · Mapa (pełna) · Obsada (zatwierdzanie, ping, „Zastępca” → uprawnienia) · Dziennik · Menu. „Widok komputera” zapamiętuje `deskView`; powrót przyciskiem „Widok telefonu” w nagłówku.
  - Komputer: Zespoły → karta „Zastępca dowódcy” (ustaw, edytuj, odbierz), znaczek ZASTĘPCA w Obsadzie, projekty i prośby w „Wymaga uwagi”.
  - Zastępca widzi czekających na zatwierdzenie z HELLO z flagą „niezatwierdzony” i APPROVE z eteru.
  - Uzupełnione 6.12.2026 wieczorem: polecenia 9 usuń z akcji, 10 SF9/SF6, 11 koniec akcji. Zastępca ma kafelki „Tryb SF9” i „Zakończ akcję” i przycisk „Usuń” w Obsadzie **tylko** wtedy, gdy dostał te uprawnienia (domyślnie ich nie ma). Koniec akcji od zastępcy: dowódca dostaje alarm i wpis w dzienniku.
  - „Popraw” przy projekcie sektora (komputer i telefon dowódcy): projekt otwiera się na mapie z numerowanymi narożnikami — przeciągnij, by przesunąć, dotknij mapy, by dodać, „Cofnij”; „Zatwierdź i wyślij” wysyła poprawiony sektor. Ten sam tryb (przeciąganie narożników) działa przy rysowaniu palcem.
  - Poprawka: w poleceniach 1 i 9 numer osoby jest w polu `who` (wcześniej nadpisywał numer nadawcy — zatwierdzenie przez zastępcę zatwierdziłoby jego samego).
  - Test: app/tests/zastepca_test.py.

## Dziennik diagnostyczny — 6.12.2026
- Moduł app/www/js/diag.js, na każdym urządzeniu (komputer dowódcy, telefony). Ustawienia → „Dziennik diagnostyczny”: zapisuj (wł./wył.), „Zapisz / wyślij plik” (iOS: arkusz udostępniania), „Kopiuj”, „Wyczyść”.
- Pamięć: localStorage `mesar.diag`, do 25 000 zdarzeń / ok. 3,8 MB, najstarsze odpadają.
- Plik `MeSAR-diag-<dowodca|nrN>-<RRRRMMDDGGMM>.jsonl`: linia 1 `hdr` (wersja, platforma, rola, nr, radio, fw, akcja, pełny obraz stanu), dalej po jednym zdarzeniu `{t, k, ...}`.
- Rodzaje `k`: rx / rxerr (ramka odebrana: via, snr, hops, raw, dup, pola; POS skrócone), tx (ramka wysłana, raw), out (droga: r=radio, n=internet), retry, brg (most dowódcy radio↔internet), ble (log sesji, zmienne sar_*), net, dz (wpis Dziennika akcji), toast, nav, st (zmiana stanu co 2 s), snap (pełny stan co 60 s: członkowie, świeżość R/I, kolejka, GPS), op (polecenie zastępcy), err (błędy JS).
- Bez klucza kanału i bez danych z SARIA.

## Do następnego wydania firmware (zbiorczo)
- **Nazwy sektorów z rodzajem (14.12.2026):** M1 i Wio pokazują dziś „S2”; mają pokazywać skrót z ramki SEKTOR (`A1`, `Q2`, `D1`, `P1`, `W1` — bajty rodzaju i numeru po punktach, docs/PROTOKOL-SAR.md 0x08).

## Regiony (scope) MeshCore — ustalenia 5.12.2026
- MeshCore 1.19: pakiet wysłany „w regionie” ma kod regionu w nagłówku. Przekaźnik przekazuje go **tylko, jeśli ma ten region u siebie dopisany**. Przekaźnik bez regionów (większość sieci SF6) taki pakiet **odrzuca** — nie zaśmieca on eteru dalej, ale też nie niesie go dalej.
- Pakiety bez regionu (jak dziś) przekazuje każdy przekaźnik (o ile nie ma zablokowanego „*”).
- Wniosek: region SAR (np. `sar-osp-sb`) ogranicza ruch akcji do naszych przekaźników (OSP, wóz) i tych punktów sieci, których właściciele dopiszą nasz region. Zasięg = tylko te przekaźniki + companiony ratowników (nasz firmware przekazuje ruch akcji).
- Starsze firmware (sprzed regionów) może traktować pakiet z regionem inaczej — do sprawdzenia na przekaźnikach w okolicy.

## Widżety iOS i adresy mesar:// — 7.12.2026
- **„MeSAR — akcja”** (mały, średni; ekran blokady: prostokątny, okrągły, w linii): mój sektor (duży, żółty), zespół, status, licznik akcji, godzina powrotu, nieprzeczytane, ostatnia wiadomość dowódcy, łączność i kolejka; czerwony pasek SOS. Dowódca: nazwa akcji i liczba spraw „Wymaga uwagi”. „stan z HH:MM”, gdy aplikacja nie odświeżała ponad 10 min.
- **„MeSAR — skróty”** (mały: Meldunek; średni: Wiadomości, Meldunek, Mapa, SOS; okrągły na ekranie blokady: Meldunek). Działa zawsze, bez danych z aplikacji. SOS tylko otwiera mapę z pulsującym przyciskiem — wysłanie przytrzymaniem 2 s jak zwykle.
- Dotknięcie Live Activity i widżetu stanu otwiera Wiadomości.
- Technicznie: `app/native/widget/MesarHomeWidgets.swift`, stan `MesarWidgetState` w grupie aplikacji `group.pl.meshcoresouth.mesar` (UserDefaults), zapis z JS `LiveActivity.setWidget` najwyżej co 15 s (od razu przy SOS / nowej wiadomości). Adresy `mesar://wiad|meldunki|mapa|sos` (CFBundleURLTypes w Info.plist) → zdarzenie `openUrl` wtyczki, przy zimnym starcie `takeUrl`.
- **App Group a podpis:** IPA jest niepodpisane (Signulous). Jeśli podpis nie przeniesie grupy aplikacji, widżet stanu pokaże „Otwórz MeSAR, aby pokazać stan akcji”, a skróty i Live Activity działają normalnie. Uprawnienia: `app/native/App.entitlements`, `app/native/widget/MesarWidget.entitlements`.

## Dron z kamerą (DJI przez serwer bazy) — 10.12.2026 (makieta `docs/makiety/dron/`, zaakceptowana)
- **Etykieta drona** u dowódcy (jak na zrzutach SAR): nazwa i model, ▽ wysokość (nad terenem albo nad startem), ▲ n.p.m. (DJI), bateria albo prędkość, godzina ostatniej pozycji (`droneLabel`, klasa `.drlbl`, żółta dla DJI, niebieska dla Remote ID). Ślad DJI ciągły, Remote ID przerywany.
- **Pełna telemetria** idzie tą samą linią co Remote ID (`drones.js onLine`) z `"src":"dji"` i polami `bat, agl, gp, gy, hfov, vfov, cam, model, dock`. Dziś tylko w demo; docelowo z serwera bazy (DJI Cloud API → MQTT, docs/serwer-bazy/DJI-Cloud-API-MQTT.md).
- **Kadr kamery na ziemi** (`dronview.js footprint`) — płaski teren na wysokości `agl`; docelowo serwer bazy przetnie go z NMT. **Obszar obejrzany** (`addCover`, co ~20 m, do 800 kadrów) i **pokrycie sektora kamerą** (`coverPct`, siatka 28×28) w liście dronów. MapLibre: źródła `dr-cov`, `dr-fp`; Leaflet: zwykłe wielokąty.
- **Okno obrazu z kamery** (`#drCam`, dowódca ≥ 900 px, co 0,5 s): obraz poglądowy — każdy blok to promień kamery na ziemię, jasność z szumu terenu, punkty ciepła z `camState.heat`; wykryty punkt ciepła obrysowany. Kliknięcie w obraz → `groundAt` → nowy punkt (rodzaj „inny”, nazwa „Ciepło”/„Z kamery”) radiem do zespołów. ✕ zamyka do końca sesji.
- **3D**: dron powiększony (krzyż ramion, wirniki, kadłub) na wysokości `agl` nad terenem i linia do ziemi (`dr-3d`, fill-extrusion).
- **Demo akcji**: obok drona Remote ID lata BSP-2 (Dock 3 + M4TD) zygzakiem nad S-02, z punktem ciepła. **demo.mesar.pl**: nowy rozdział „Dron” (4:50–5:16): Remote ID → DJI przez serwer bazy → punkt ciepła z obrazu; demo trwa 7:56 (lot drona w 3D usunięty z samouczka 11.12.2026 na prośbę Pawła).
- Test: `app/tests/dron_test.py`; `demo_tour_test.py` sprawdza punkt z kamery.

## Pogoda w stylu Windy — 11.12.2026 (makieta `docs/makiety/pogoda/`, zaakceptowana)
- Pulpit dowódcy: zakładka mapy i pozycja w pasku „Pogoda” (`app/www/js/wxmap.js` + `wxSideHtml/scrPogoda` w app.js).
- Dane: Open-Meteo, siatka 9×7 punktów (~80×65 km wokół akcji), co godzinę, −6…+48 h; modele ICON (`icon_seamless`, domyślny — ICON-D2 kończy się ok. 18,5°E, więc dla Bielska Open-Meteo zwraca błąd „No data is available for this location”; seamless daje D2 tam, gdzie jest, dalej ICON-EU 7 km), ECMWF IFS 0,25°, GFS. Odświeżanie co 3 h, po zmianie modelu albo przesunięciu akcji. Ostatnia siatka w pamięci urządzenia (`wxGrid`) — działa bez internetu.
- Warstwy: Wiatr i Porywy (z cząsteczkami wiatru; przy pozostałych warstwach cząsteczki są wyłączone), Opady, Temperatura, Chmury, Burze (CAPE), Radar (istniejąca warstwa RainViewer). Pole koloru pod znacznikami (GL: za canvasem mapy; Leaflet: panel `wxPane` z 350).
- Skala: siatka akcji 9×7 (punkt co ok. 10 km). Gdy widok wychodzi poza nią (mapa oddalona), po 0,9 s od ruchu dochodzi siatka regionu 12×9 na cały widok +25% (najwyżej ok. 32°×20°, `wxGridR`); poza obszarem akcji pole i smugi biorą wartości z niej, opis modelu pokazuje „poza akcją co ~N km”.
- Oś czasu z odtwarzaniem; klik w mapę → meteogram z „porównaj modele”.
- Panel boczny: Teraz/+3/+6/+12 h w miejscu akcji, ostrzeżenia 24 h (opady, porywy, wiatr dla drona na 120 m, spadek temperatury, burze), zachód słońca.
- „Wymaga uwagi” (dowódca w akcji): ostrzeżenia pogodowe, które zaczną się w ciągu 2 h albo trwają (`soonAlerts`), z przyciskami „Pogoda” i „Wiem”. Prognozę dla miejsca akcji aplikacja dociąga w tle co 10 min (pobiera, gdy starsza niż 3 h).
- Bez internetu w aplikacji z serwera bazy: zapytanie idzie do `/api/wx/v1/forecast` na serwerze bazy — opis w `docs/serwer-bazy/POGODA.md` (serwera jeszcze nie ma).
- Test: `app/tests/pogoda_test.py` (Open-Meteo zamockowane).

## BSP — moduł dronów grupy (12.12.2026, makieta `docs/makiety/drony-modul/`, wersja 2 zaakceptowana)
- Panel boczny mapy dowódcy „BSP” (`app/www/js/bsp.js` + `scrBsp/bspUi` w app.js), karty: Na mapie · Misja · Loty · Flota. Loty i Flota rozwijają panel szeroko, obok zostaje mapa (trasa wybranego lotu).
- **Na mapie**: drony w powietrzu, zapis lotu na żywo, pilot (wybór z osób w akcji, które mają MeSAR), odbiornik Remote ID, lista „przed następną akcją”.
- **Loty**: zapis automatyczny — drony z telemetrią DJI (serwer bazy; w demo symulowane) i drony z floty widoczne w Remote ID (numer seryjny w karcie BSP); lot kończy się po 25 s bez ruchu albo 60 s bez sygnału, krótszy niż 30 s jest pomijany. Akcja i sektory dopisują się same; rodzaj z nazwy akcji (akcja / ćwiczenie / szkolenie). Import logów FlightRecord z Pilot 2 (wersja 13+ z kluczem DJI przez serwer; bez niego lot z nagłówka, bez trasy). Dodanie ręczne, edycja (akcja, pilot, baterie, uwagi), eksport CSV.
- **Flota**: karty dronów (model, numer seryjny, nalot i loty sprzed MeSAR), przeglądy wg programu serwisowego DJI — podstawowy 200 h / 6 mies., rozszerzony 400 h / 12 mies., pełny 600 h / 18 mies. (co pierwsze); śmigła M300 300 h / 12 mies., M4T 200 h / 12 mies. (wg instrukcji serwisowej Matrice 4 — do potwierdzenia), M4TD (Dock 3) 500 h / 12 mies.; progi do zmiany. Baterie z cyklami z lotów i kondycją (< 75% → tylko szkolenia, < 60% → wycofać), rejestr zdarzeń i serwisu.
- **Misja**: pasy równoległe w sektorze (dzielone na 1–4 drony), obwód sektora, kwadrat rozszerzający od punktu (albo LKP), wzdłuż linii; kadr z kamery (termowizja / szeroki, kąty przybliżone), zakładka, prędkość; czas i bateria (80% maks. czasu lotu); ostrzeżenia pogody na 2 h. Plik KMZ dla Pilot 2: punkty co ~50 m, wysokość nad terenem z NMT liczona od punktu startu (baza akcji). „Wyślij do Docka 3 / Pilot 2” — po uruchomieniu serwera bazy.
- Obraz na żywo z każdego drona (makieta v3, ekrany 4–5) — do zrobienia z serwerem bazy (DJI Cloud API → MediaMTX).
- **Wtyczka Pilot 2 (etap 1, 12.12.2026)**: w karcie „Na mapie” sekcja „Aparatury DJI · wtyczka Pilot 2” — „Sparuj aparaturę” daje kod (16 znaków, pokazywany jako 4×4), pilot wpisuje go we wtyczce MeSAR na aparaturze (`plugin-pilot2/`).
  Telemetria z wtyczki wchodzi do listy dronów jako `src: 'dji'` (`app/www/js/plugin.js` → `drones.onLine`): dron na mapie z kadrem kamery, zapis lotu w książce. Punkt z dalmierza: krzyżyk na mapie i „Cel → punkt” (okno nowego punktu). Samoloty z ADS-B (DJI AirSense): ikona samolotu z kursem; poziom ≥ 2 albo < 3 km i ±300 m → pierwsza pozycja „Wymaga uwagi” („Samolot blisko drona …”, przycisk „Wiem”) i krótki dźwięk.
  Odczyt z serwera: co 6 s, gdy jest sparowana aparatura, co 3 s, gdy wtyczka nadaje (inaczej trackery co 20 s). Aparatury nie wchodzą na listę „Trackery”.
- Test: `app/tests/bsp_test.py` (GL; `BSP_GL=false` — Leaflet); wtyczka: `app/tests/wtyczka_test.py` (lokalny `wrangler dev` + „wtyczka” z Pythona).


## Nowy nagłówek (15.12.2026)
- Laptop (lekki pasek): logo MeSAR, „Akcja 2026/14 · nazwa ✎”, pod nią czas akcji i kropki Radio / Internet (`lkDots`, `cmdLink` w app.js — u dowódcy radio = radio USB i kanał, internet = serwer api.mesar.pl). Zakładki jako przyciski, aktywna na jasnożółtym tle. Kafelki radia i internetu z prawej strony zniknęły (zostają plan, BSP, szum, DEMO); „czas akcji” nie dubluje się w kafelkach stanu.
- Telefon dowódcy: logo, nad nazwą akcji numer, czas i kropki R / I.
- Ratownik: w karcie akcji „MeSAR · czas akcji” (numer tylko u dowódcy).
- Numer akcji: `nextActNo()` — licznik `actNo` {rok, n} w tym laptopie, nadawany przy starcie akcji (`startAction({ no })`).

## Poprawki po audycie (15.12.2026, raport Gemini „poprawki_po_audycie_mesar_bez_planowania”)
- **Aktualizacja aplikacji bez przeładowania w akcji:** service worker nie przejmuje strony sam (bez `skipWaiting` przy instalacji). Poza akcją i bez radia nowa wersja wchodzi sama; w akcji albo z podłączonym radiem — pasek „Nowa wersja MeSAR — odśwież po akcji” z przyciskiem (z ostrzeżeniem o zerwaniu radia). Pliki wersji idą od razu z pamięci (bez czekania 4 s na sieć); inne pliki — sieć, bez sieci pamięć. Brakujące moduły (`dialog.js`, `archive.js`, `forest.js`, `tour.js`) dopisane; test `app/tests/sw.test.mjs` pilnuje, że każdy moduł ładowany od `app.js` jest w pamięci offline.
- **Most internet → radio:** przy zatorze wypadają najpierw najstarsze POZYCJE; SOS, koniec SOS, meldunki (w tym ODNALEZIONO) i potwierdzenia nie wypadają nigdy.
- **„Kiedy widziany”** rozumie datę: „wczoraj 14:00”, „przedwczoraj 9:30”, „14.12 14:00”, „14.12.2026 14:00”, „2026-12-14 14:00”, „3 h temu”, „2 dni temu”; pod polem — „Liczę od: … — X temu” (`wywiad.js parseKiedy`). Wcześniej zaginięcie sprzed doby liczyło się o dobę za krótko.
- **PIN dowódcy bez konta:** nie ma już domyślnego 7896 — przy pierwszym wejściu na urządzeniu dowódca ustala własny PIN (dwa razy). `canCommand()` zwraca „nie”, dopóki konto się nie wczyta.
- **Dziennik diagnostyczny** w IndexedDB (`mesar-diag`) zamiast localStorage — nie zabiera miejsca na stan akcji (iPhone); stary zapis przenoszony raz.
- **Wtyczka DJI Pilot 2:** wersja na aparatury podpisywana kluczem z sekretów GitHub `PILOT_KEYSTORE_B64` + `PILOT_KEYSTORE_PASS` (opcjonalnie `PILOT_KEY_ALIAS`); bez nich workflow buduje wersję z kluczem testowym i ostrzega.
- **Firmware 0.14.0 / RPT 0.5.0:** bez SF9; bateria liczona 3,3–4,2 V jak na ekranie; SOS ręczne zawsze z przyczyną „przycisk”, SOS z czuwaka zapisuje czas; `cat` w CLI ratunkowym czyta porcjami; sprawdzanie długości ramek z telefonu; PIN Bluetooth z generatora z ziarnem; bez mappera SF6 w buildach SAR; bezpiecznik 6% czasu nadawania na godzinę dla cudzych pozycji; Wio budzi ekran i gra przy każdym nowym wpisie dziennika (zadanie, czat), „ZNALEZISKO” zamiast „ŚLAD”. Odbiornik Remote ID: pełne ramki przez BLE (bufor 416 B), dane ODID czytane od właściwego miejsca beaconu (paczka albo pojedyncza ramka).
- **Nie robione (decyzje 15.12.2026):** dane akcji na serwerze nie są kasowane przy „Zakończ akcję” (zostaje 12–48 h); PIN na BLE odbiornika Remote ID — Remote ID jest z założenia jawny (odbiera go każdy telefon z aplikacją), więc PIN niczego nie ukrywa; podpisy Ed25519 — osobny etap; SOS bez trybu akcji — wymaga zmiany protokołu.

## Czarny ekran 15.12.2026 — przyczyna i zabezpieczenia
- Przyczyna: w wywiadzie była sama godzina „22:00”, a było 21:13. Godzina wypadła w przyszłości, model ruchu zwrócił null i panel Plan (zapamiętana zakładka) rzucił wyjątek w `render()`. Cała strona została pusta.
- Poprawki: panel Plan pokazuje „Godzina ostatniego widzenia jest w przyszłości — popraw ją w wywiadzie”; `parseKiedy` — sama godzina późniejsza niż teraz o > 5 min znaczy wczoraj (wcześniej > 1 h; z „dziś” zostaje dziś); `render()` łapie błąd ekranu i pokazuje kartę „Ten ekran się nie otworzył” z przyciskami „Wróć do mapy” / „Wywiad”; `index.html` — gdy czeka nowa wersja, a ekran jest pusty, nowa wersja wchodzi po 4 s sama (stara mogła mieć błąd).

## Kalendarz „Kiedy widziany” (15.12.2026)
- Wywiad: obok pola tekstowego „Kiedy widziany” wybór daty i godziny z kalendarza (co 5 min, najpóźniej teraz). Wybór wpisuje do pola „15.12.2026 13:30”; w akcji wpis w dzienniku. Pole tekstowe działa jak dotąd („wczoraj 14:00”, „3 h temu”).


## Ćwiczenie dowódcy — symulator S1 + S2 (17.12.2026)

Ustawienia → „Ćwiczenie dowódcy — symulator z zespołami AI”: akcja ćwiczeniowa na zwykłym interfejsie, zespoły w terenie odgrywa silnik (przyjazd grup, przeszukanie sektorów, meldunki, znalezisko, odnalezienie), pasek ĆWICZENIE z zegarem i tempem, podgląd prowadzącego, odprawa z mapą. Nic nie idzie radiem ani internetem. S2: dron z termowizją (punkty ciepła, baterie, podgląd BSP), pies tropiący i rewirowy, zmierzch i pogoda, wychłodzenie zaginionego, przerwy, błędy zespołów w pełnym realizmie, POD w miejscu zaginionego w odprawie. Szczegóły: `docs/SYMULATOR.md` → Etap S1 i Etap S2.
