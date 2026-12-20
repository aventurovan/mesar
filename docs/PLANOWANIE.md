# MeSAR — plan modułu planowania poszukiwań

Stan na 13.12.2026. Dokument roboczy: https://claude.ai/artifact/GnLFnUXpEwRbJRY7DL5EfE · makieta ekranu dowódcy (1920×1080): https://claude.ai/artifact/7WrqPEGGwUR91xA5actUnK

## Decyzja i zakres

MeSAR dostaje własny moduł planowania poszukiwań, wzorowany na SARIA za zgodą jej autora. W ustawieniach dowódcy jest wybór **Źródło planu**:

- **MeSAR:** planowanie w całości w MeSAR, także offline,
- **SARIA:** plan liczony w SARIA i importowany przez API, jak dotąd,
- **SARIA z zapasem:** domyślnie SARIA, a gdy nie odpowiada lub brak internetu, MeSAR przejmuje planowanie od ostatniego zaimportowanego stanu.

W danej akcji zawsze aktywne jest jedno źródło. Zmiana źródła w trakcie akcji wymaga PIN-u dowódcy, trafia do dziennika i przenosi bieżący stan planu (strefy, prawdopodobieństwa, przeszukane sektory), żeby dowódca nigdy nie widział dwóch różnych planów naraz.

Moduł obejmuje: profil zaginionego, obszar poszukiwań, podział na sektory, prawdopodobieństwo obszaru (POA), skuteczność przeszukania (POD), aktualizację planu po każdym zadaniu i rekomendacje przydziału. Ten sam moduł zasila symulator szkoleniowy.

## Co robią SARIA i SAR TRACK

SARIA liczy plan automatycznie z profilu, terenu i wywiadu. SAR TRACK zostawia POA dowódcy, ale dokładnie rozlicza przeszukania. MeSAR łączy oba podejścia: automat jako punkt startu i pełną kontrolę ręczną. Stan na 13.12.2026, przegląd panelu bez wprowadzania zmian.

| Funkcja | SARIA | SAR TRACK | MeSAR (plan) |
| --- | --- | --- | --- |
| Profile | 8 profili, wiek, płeć, środek transportu | 16 kategorii, własne kategorie jednostki | kategorie ISRID + własne, środek transportu |
| Pierścienie | liczone automatycznie, ze źródłem statystyki i typem terenu | promienie 25/50/75/95% wpisuje jednostka | automatycznie z możliwością nadpisania i podaniem źródła |
| Zasięg marszu | mniejsza z wartości: prędkość × czas lub zasięg statystyczny; limit obszaru pieszego | brak | to samo plus nachylenie i przeszkody z modelu terenu |
| Wywiad | pola wpływające na sektory (dom, praca, zakupy, poprzednie odnalezienie, telefon) | 16 pytań z ★ zależnych od kategorii, miejsca z wywiadu, szyfrowanie i rejestr dostępu | pytania zależne od kategorii i od razu wpływające na plan |
| Sektory | typy: rdzeń statystyczny, przy wodzie, kierunek do celu, wzdłuż drogi, wzdłuż bariery | rysowane ręcznie | automatyczne typy jak w SARIA, granice z BDOT10k, edycja ręczna |
| POA | automatycznie po strefach, ROW | ręcznie; szybkie wypełnienie po równo lub proporcjonalnie do powierzchni; normalizacja z ROW | model + konsensus + ręczna korekta |
| POD | brak rozliczania przeszukania w podglądzie | 3 metody: ocena zespołu, szerokość efektywna i odstęp, pokrycie śladem GPS; 8 środków | te same 3 metody, domyślnie ślad GPS |
| Kolejność | „Następny ruch” z uzasadnieniem | ranking według gęstości POA na km² | ranking według szansy na godzinę pracy, z uzasadnieniem |
| Inne | posty blokujące wyloty, re-kotwiczenie po obserwacji, przystanki komunikacji, pogoda i ryzyko hipotermii, AI z walidatorem nazw, nauka modelu na zamkniętych akcjach | zmiany operacyjne z migawką przekazania, karta A4 z QR | wszystkie te elementy, własnym kodem |

**Co z tego wynika dla MeSAR:**

- **Dwa tryby POA:** automatyczne POA jako propozycja, ale z polami ręcznymi i szybkimi przyciskami jak w SAR TRACK. Dowódca zawsze może nadpisać wynik.
- **Typowane sektory:** zamiast samych pierścieni sektory z powodem (woda, droga, bariera, cel), jak w SARIA. Dowódca widzi, dlaczego sektor powstał.
- **Zamknięcie obszaru:** posty na wylotach dróg i w wąskich przejściach jako osobne zadanie dla zespołu.
- **Re-kotwiczenie:** późniejsza obserwacja przesuwa środek obszaru.
- **Walidator AI:** analiza AI korzysta tylko z danych wejściowych, a nazwy spoza nich MeSAR oznacza jako niesprawdzone, jak robi to SARIA.
- **Kalibracja lokalna:** po zamknięciu akcji obowiązkowe miejsce odnalezienia, żeby statystyki grupy poprawiały model.
- **Bez kopiowania:** MeSAR odtwarza funkcje własnym kodem i własnym wyglądem, zgodnie z zasadą, że nie kopiujemy cudzych rozwiązań 1:1.

## Przepływ planowania

```
Wywiad → Obszar → Sektory → POA → Przydział zadań → Zadanie w terenie (ślad GPS) → POD → Aktualizacja POA
                                    ↑                                                       │
                                    └──────────── kolejne zadanie, aż do odnalezienia ───────┘
```

Górny rząd buduje plan raz na początku akcji. Dolny rząd to pętla powtarzana po każdym zadaniu. Nowa informacja z wywiadu lub od świadka wraca do górnego rzędu i przelicza obszar oraz POA.

## Wywiad i profil zaginionego

Wywiad to formularz w MeSAR, oparty na polach i profilach z SARIA, zgodnie z wcześniejszym ustaleniem. Na podstawie odpowiedzi MeSAR dobiera kategorię zachowania, a ta ustawia całe dalsze planowanie.

- **Dane podstawowe:** wiek, płeć, opis, zdjęcie, ubiór i obuwie, wyposażenie (telefon, latarka, jedzenie), choroby i leki w zakresie potrzebnym do oceny pilności.
- **Okoliczności:** ostatnie znane miejsce i godzina, kierunek odejścia, cel wyjścia, środek transportu, wcześniejsze zaginięcia i miejsca odnalezienia.
- **Kategoria zachowania:** lista kategorii według statystyk ISRID (osoba z demencją, dziecko w grupach wieku, grzybiarz, turysta, biegacz, osoba w kryzysie psychicznym, osoba z niepełnosprawnością intelektualną i inne). Dowódca może ją zmienić ręcznie.
- **Pilność:** ocena punktowa z wieku, stanu zdrowia, pogody, pory dnia, terenu i wyposażenia. Wynik pokazuje się jako poziom (np. wysoka, średnia, niska) z wyjaśnieniem, co go podnosi.
- **Świadkowie i ślady:** każda nowa informacja trafia do osi czasu akcji z godziną, źródłem i oceną wiarygodności. Może przesunąć ostatnie znane miejsce albo zmienić prawdopodobieństwa.

## Obszar poszukiwań i segmentacja

Obszar powstaje z trzech warstw, a dowódca może każdą włączyć, wyłączyć i poprawić na mapie.

- **Statystyczny:** pierścienie 25%, 50%, 75% i 95% od ostatniego znanego miejsca, według odległości dla kategorii zaginionego i typu terenu (góry, nizina, teren zurbanizowany).
- **Teoretyczny:** jak daleko osoba mogła dojść w czasie od zaginięcia, z prędkością zależną od nachylenia i typu terenu. Uwzględnia przeszkody, których osoba nie pokona (rzeka, urwisko, gęste zarośla).
- **Wyznaczniki terenu:** ścieżki, drogi, cieki, linie energetyczne, skraje lasu, obiekty OSM (schrony, wiaty, punkty widokowe, ruiny). Zaginieni często się przy nich zatrzymują lub wzdłuż nich poruszają.

**Segmentacja.** MeSAR proponuje podział obszaru na sektory po granicach widocznych w terenie z BDOT10k (drogi, ścieżki, cieki, grzbiety, skraje lasu), żeby zespół wiedział, gdzie sektor się kończy. Zasady:

- wielkość sektora dobrana tak, by jeden zespół przeszukał go w jednym zadaniu, według światowego standardu,
- najwyżej 10 narożników na sektor (limit ramki LoRa),
- osobne punkty i odcinki dla zespołów szybkich (wiata, mostek, odcinek ścieżki),
- pełna edycja dowódcy: przesuwanie narożników, dzielenie, łączenie i usuwanie, co MeSAR już ma.

## Prawdopodobieństwo obszaru (POA)

Każdy sektor dostaje POA, czyli szansę, że zaginiony w nim jest. Suma wszystkich sektorów i obszaru poza nimi (ROW, reszta świata) wynosi 100%. MeSAR liczy POA na dwa sposoby i pokazuje je obok siebie.

1. **Model:** mapa prawdopodobieństwa liczona na siatce komórek z odległości od ostatniego znanego miejsca (pierścienie dla kategorii), wyznaczników terenu, dostępności terenu i kierunku odejścia. Wartość sektora to suma jego komórek.
2. **Konsensus:** metoda Mattsona, standard w planowaniu poszukiwań. Kilka osób ze sztabu niezależnie ocenia sektory, a MeSAR uśrednia wyniki i pokazuje, gdzie oceny najbardziej się różnią.

Dowódca zatwierdza końcowe POA: przyjmuje model, konsensus albo ich średnią, i może poprawić pojedyncze sektory. Każda zmiana trafia do dziennika z autorem i powodem.

**ROW** rośnie, gdy kolejne zadania nic nie dają. Wysokie ROW to sygnał, że obszar trzeba poszerzyć albo wrócić do wywiadu.

## Wykrycie (POD) i aktualizacja planu

Po każdym zadaniu MeSAR liczy, z jaką szansą zespół znalazłby osobę, gdyby była w sektorze (POD), i od razu przelicza plan.

**Pokrycie z śladu GPS.** MeSAR ma ślad każdego zespołu, więc pokrycie liczy z faktycznie przebytej trasy, a nie z deklaracji zespołu. Zostają też dwie pozostałe metody: ocena zespołu w procentach oraz szerokość efektywna z odstępem między ratownikami. Pokrycie C to długość tras L razy szerokość przeszukania W, podzielona przez powierzchnię sektora A:

```latex
C = \frac{W \cdot L}{A} \qquad POD = 1 - e^{-C}
```

**Szerokość przeszukania W.** Tabela wartości dla typu zespołu, terenu, widoczności obiektu i pory dnia, z możliwością korekty po własnych ćwiczeniach grupy. Dla psów i zespołów tropiących POD szacuje przewodnik, bo dla nich model szerokości przeszukania się nie stosuje.

**Aktualizacja POA.** Po zadaniu bez wyniku szansa w sektorze spada, a w pozostałych rośnie:

```latex
POA_{nowe} = \frac{POA \cdot (1 - POD)}{1 - POA \cdot POD}
```

**Skumulowane POD i POS.** Kolejne przeszukania tego samego sektora sumują się do skumulowanego POD. Szansa powodzenia zadania (POS) to iloczyn POA i POD. Dowódca widzi ranking sektorów według tego, gdzie następne zadanie da największą szansę znalezienia osoby.

## Przydział zadań

MeSAR podpowiada, który zespół wysłać do którego sektora, ale decyzja zawsze należy do dowódcy.

- **Rekomendacja:** dla każdego wolnego zespołu lista 3 sektorów z najwyższą spodziewaną szansą znalezienia w przeliczeniu na godzinę pracy, z uwzględnieniem dojazdu, typu zespołu i terenu.
- **Faza początkowa:** w pierwszych godzinach MeSAR proponuje najpierw zadania szybkie: ostatnie znane miejsce, ścieżki, cieki i obiekty, przy których zaginieni się zatrzymują.
- **Karta zadania:** sektor, cel, metoda, odstęp między ratownikami, czas i sposób meldowania. Karta trafia do zespołu przez LoRa i internet oraz do druku, tak jak teraz.
- **Odprawa po zadaniu:** zespół potwierdza przebytą trasę, warunki i znaleziska. MeSAR wylicza POD, a przewodnik psa lub dowódca może je skorygować z podaniem powodu.
- **Zmiany:** zmiana POA lub nowa informacja z wywiadu od razu przelicza rekomendacje.

## Zgodność z SARIA i przełącznik źródła

Własny plan MeSAR używa tego samego modelu danych co kontrakt API SARIA↔MeSAR (strefy, sektory, POA, zadania, profil zaginionego). Dzięki temu ekrany MeSAR nie zależą od tego, skąd pochodzi plan.

- **Jeden format:** ten sam typ danych dla planu z SARIA i z MeSAR, z polem źródła i wersji. Dodatkowe dane MeSAR (pokrycie ze śladu GPS, konsensus) są w osobnych polach, których SARIA nie musi rozumieć.
- **Przełączenie SARIA → MeSAR:** MeSAR przejmuje ostatni zaimportowany plan (sektory, POA, wykonane zadania) i dalej liczy go sam.
- **Przełączenie MeSAR → SARIA:** MeSAR eksportuje stan planu do SARIA, jeśli API na to pozwala. Jeśli nie, dowódca dostaje eksport do pliku i zestawienie różnic.
- **Blokada podwójnego planu:** gdy źródłem jest SARIA, edycja POA w MeSAR jest wyłączona (sektory można nadal rysować i wysyłać do SARIA). Gdy źródłem jest MeSAR, import z SARIA nie nadpisuje planu bez potwierdzenia.
- **Wzorowanie na SARIA:** autor SARIA pozwolił wzorować się na rozwiązaniach SARIA. Moduł MeSAR korzysta z własnego kodu i publicznie opisanych metod (statystyki ISRID, metoda Mattsona, teoria poszukiwań), bez kopiowania zamkniętego kodu SARIA.

Do potwierdzenia z autorem SARIA: czy SARIA przyjmie eksport planu z MeSAR (dziś przepływ jest w jedną stronę).

## Offline i architektura

Całe planowanie działa bez internetu, zgodnie z zasadą, że MeSAR zawsze wyprzedza inne systemy w pracy offline.

- **Obliczenia:** silnik planowania w przeglądarce dowódcy (Web Worker w PWA), a przy większej akcji na serwerze bazy w wozie (ThinkCentre). Ten sam kod w obu miejscach.
- **Dane:** BDOT10k i obiekty OSM już są w MeSAR. Dochodzi numeryczny model terenu do nachylenia i widoczności, w tym samym schemacie co mapy offline (Cloudflare R2 do pracy z internetem, kopia na serwerze bazy).
- **Tabele wiedzy:** statystyki kategorii zaginionych, szerokości przeszukania i prędkości marszu jako wersjonowane pliki danych w repozytorium, edytowalne bez zmian w kodzie.
- **Synchronizacja:** stan planu idzie do telefonów i ekranów TV przez sieć w wozie, internet i, w skróconej formie (sektory, zadania), przez LoRa.
- **Historia:** każda wersja planu jest zapisywana, więc można odtworzyć, dlaczego w danej chwili wybrano dany sektor. Z tego korzysta też odprawa w symulatorze.

## Etapy i decyzje

1. **P1 — fundament:** ustawienie Źródło planu, wspólny model danych z kontraktem SARIA, wywiad z kategorią zachowania, pierścienie statystyczne. **ZROBIONE 13.12.2026** — szczegóły niżej.
2. **P2 — obszar i sektory:** obszar teoretyczny z modelu terenu, wyznaczniki terenu, automatyczna propozycja sektorów z BDOT10k. **ZROBIONE 13.12.2026** — szczegóły niżej.
3. **P3 — POA:** mapa prawdopodobieństwa z modelu i konsensus Mattsona, ROW, zatwierdzanie przez dowódcę. **ZROBIONE 14.12.2026**
4. **P4 — POD i aktualizacja:** pokrycie ze śladu GPS, tabele szerokości przeszukania, przeliczanie POA, skumulowane POD i ranking sektorów. **ZROBIONE 14.12.2026**
5. **P5 — rekomendacje i przełączanie:** podpowiedzi przydziału, przejęcie planu z SARIA i eksport do SARIA, tryb SARIA z zapasem. **ZROBIONE 14.12.2026** (eksport do pliku — API SARIA jeszcze nie ma)
6. **P6 — sprawdzenie w terenie:** porównanie z SARIA na tych samych akcjach ćwiczebnych, korekta tabel po ćwiczeniach grupy, podłączenie do symulatora. **W TOKU** — pierwsza runda na archiwum SARIA 14.12.2026 (niżej); podsumowanie całego etapu: `docs/PLANOWANIE-ETAP.md`.

**Do decyzji:**

- ~~Domyślne ustawienie źródła~~ — MeSAR, dopóki SARIA nie ma API (13.12.2026).
- Czy konsensus Mattsona robić na kilku urządzeniach sztabu naraz, czy na jednym laptopie.
- ~~Tabele szerokości przeszukania na start~~ — standardowe z literatury, do czasu pomiarów grupy (14.12.2026).
- Czy prosić autora SARIA o import planu z MeSAR do SARIA.

## Etap P1 — co jest w aplikacji (13.12.2026)

- **Panel „Plan”** — pierwsza ikona na listwie mapy dowódcy (układ z makiety, kolory z DECYZJE.md przez zmienne motywu; makieta poprawiona na te same kolory):
  - **Źródło planu**: MeSAR / SARIA / SARIA z zapasem. Domyślnie **MeSAR**, dopóki SARIA nie udostępni API (decyzja 13.12.2026). W trakcie akcji zmiana wymaga PIN-u dowódcy i trafia do dziennika (wpis systemowy `plan`). To samo w Ustawieniach → Akcja (karta nad SARIA).
  - **Profil zaginionego**: kategoria zachowania, płeć, wiek, transport, godzina ostatniego widzenia; **pilność** z 7 czynników (wiek, zdrowie, kategoria, pogoda przy ostatnim znanym miejscu, pora dnia względem zachodu, wyposażenie, teren i zagrożenia) w skali 1–3 jak w tabeli pilności poszukiwań: suma do 11 = wysoka, 12–15 = średnia, wyżej = niska; każdy czynnik z wyjaśnieniem i ręczną korektą (`wywiad.urgOv`).
  - **Podpowiedź kategorii** z wywiadu (zdrowie, wiek, cel wyjścia) z przyciskiem „Przyjmij” — dowódca zawsze może wybrać inną.
  - **Obszar**: pierścienie 25/50/75/95% z podaniem źródła (ISRID dla kategorii i terenu, własne promienie jednostki albo strefy SARIA), przełącznik terenu, własne promienie, pierścienie na mapie, „Pokaż obszar”.
- **Czip „Plan: …” w nagłówku** (klik = panel Plan); żółty, gdy SARIA nie odpowiada i MeSAR przejął plan („przejęto o HH:MM”).
- **Jeden plan na mapie**: przy źródle SARIA kręgi MeSAR są ukryte (rysowane są strefy SARIA), przy źródle MeSAR plan SARIA nie jest rysowany. Edycja terenu i promieni w MeSAR jest wyłączona, gdy liczy SARIA.
- **SARIA z zapasem**: plan z SARIA starszy niż 10 min, błąd albo brak połączenia → MeSAR przejmuje (ostatnie znane miejsce z PLS SARIA, jeśli w wywiadzie go nie ma); przejęcie i powrót idą do dziennika.
- **Wspólny model**: `app/www/js/plan.js` — `mesarPlan()` buduje plan MeSAR w kształcie planu SARIA (GeoJSON FeatureCollection, `kind: pls | zone`, `percentile`, `radius_m`) plus pole `mesar` (profil, pilność, źródło pierścieni); `zonesOf()` czyta strefy z obu źródeł tak samo.
- **Wywiad**: nowe pola płeć, środek transportu, wyposażenie, zagrożenia w terenie; skrót pilności i podpowiedź kategorii.
- Testy: `app/tests/plan.test.mjs` (w `npm test`), `app/tests/plan_test.py` (panel, PIN, dziennik, wywiad).
- Ograniczenia P1: tabela ISRID ma tylko teren górzysty i płaski (miejski — do uzupełnienia danymi); pogoda do pilności tylko z siatki zakładki Pogoda (bez niej czynnik = 2, „brak prognozy”).

## Etap P2 — co jest w aplikacji (13.12.2026)

W panelu Plan, pod Obszarem (tylko gdy plan liczy MeSAR):
- **Obszar teoretyczny** — „Policz obszar teoretyczny”: z modelu terenu MeSAR (NMT GUGiK 12 m + pokrycie BDOT10k; poza paczką EU-DEM bez pokrycia) MeSAR liczy czas dojścia od ostatniego znanego miejsca (Dijkstra po siatce, tempo z rodzaju terenu i nachylenia — funkcja Toblera; woda nie do przejścia, bagna i młodniki wolno).
  Założenia widoczne w panelu: zaginiony jest w ruchu przez 50% czasu od zaginięcia (najwyżej 8 h), tempo względem dorosłego ratownika zależy od kategorii (`SPEED_K` w `plan.js`, np. demencja ×0,55, dziecko 1–3 ×0,35, turysta ×1,0).
  Wynik: zasięg marszu (km), osiągalna powierzchnia, żółta warstwa na mapie i przerywany obrys z 24 promieni (`teren.js`: `coarsen`, `travelTime(..., spd)`, `reachRing`). Siatka zgrubna 24 m (do 3 km) albo 48 m. Obliczenie trafia do dziennika.
- **Wyznaczniki terenu** — drogi i ścieżki, cieki (bariery BDOT10k z serwera, poza nim drogi z OSM) w obszarze teoretycznym albo w pierścieniu 75% (km), i obiekty OSM z zestawu dobranego do kategorii (`presetFor`). Linie dróg (pomarańczowe) i cieków (niebieskie) na mapie.
- **Propozycja sektorów** — obszar: zasięg teoretyczny przycięty do pierścienia 50%, albo pierścień 50% / 75%. Podział istniejącym algorytmem (`splitArea`: cięcia wzdłuż barier, podobny czas pracy, ≤ 10 narożników), podgląd w zakładce Sektory, „Utwórz” tworzy sektory.
- **Podstawa „Z wędrówki” (15.12.2026)** — `wedArea()` w app.js: gwiazda z 20 promieni wokół PLS, w każdym kierunku odległość, w której jest 80% wirtualnych osób z tego kierunku (kierunki prawie puste: 35% mediany, min. 150 m; wygładzenie przeciw szpilkom). Bez docinania okręgiem. Po policzeniu wędrówki staje się domyślną podstawą; na mapie przerywany obrys. Karta pokazuje, ile wirtualnych osób obejmuje obszar.
- **Sektory po granicach w terenie (19.12.2026)** — `splitArea` tnie po liniach, nie cięciwą: kawałek drogi, cieku albo grzbietu między dwoma kolejnymi przecięciami z brzegiem (do 3 punktów załamania, Douglas–Peucker), premia za granicę: ciek i grzbiet +0,3, droga/ścieżka +0,25 (prosta wygrywa tylko, gdy żadna granica nie dzieli co najmniej 20/80). Grzbiety: `TER.ridges(g, box)` — spływ D8 na odwróconym terenie (siatka ok. 25 m), komórka z ≥ 1,5 ha „spływu pod górę”, TPI ≥ 4 m (120 m) i rzeźba ≥ 25 m (250 m); linie = spójne kawałki maski (najdłuższa droga + odgałęzienia ≥ 300 m), bez dubli. Na podglądzie grzbiety brązową kropkowaną linią, przy sektorze „granice: …”. Przy podstawie „Z wędrówki” brzeg obszaru (`snapNatural`) — każdy narożnik gwiazdy przesunięty na najbliższy ciek, grzbiet albo drogę w 75–130% jego odległości od PLS. Testy: `teren.test.mjs` (zakole potoku, grzbiet, płasko bez grzbietów), `sektory_granice_test.py`.
- **Demo planowania (15.12.2026)** — `plandemo.js`: dymki krok po kroku (wywiad → źródło → profil → okrąg ISRID → obszar teoretyczny → wyznaczniki → wędrówka → sektory z okręgu 50% i z wędrówki → Utwórz → POA z wędrówki → dane z terenu), „Zrób za mnie” klika sam; tylko przed akcją, kopia wywiadu, sektorów i POA wraca po zakończeniu. Test `app/tests/plandemo_test.py`. W pokazie demo.mesar.pl nowy fragment „Sektory: okrąg czy wędrówka” (+20 s, pokaz 9:01).
  Każdy sektor dostaje **powód** (`secType`): rdzeń statystyczny (ostatnie znane miejsce w środku), kierunek do celu (cel w środku), przy wodzie (cieki ≥ 0,4 boku sektora), wzdłuż dróg i ścieżek (≥ 0,8 boku), teren. Powód widać w podglądzie i na liście sektorów (`store 'secTypes'`, tylko u dowódcy).
- Testy: `app/tests/plan.test.mjs` (zasięg z barierą cieku, typy sektorów), `app/tests/plan2_test.py` (syntetyczny model terenu i bariery podstawione w przeglądarce).
- Do sprawdzenia w terenie: założenia tempa i 50% czasu w ruchu; progi powodów sektorów.

Pogoda: od 13.12.2026 prognoza u dowódcy odświeża się sama (sprawdzenie co 5 min, nowe dane, gdy starsze niż 30 min), także bez trwającej akcji i przy otwartym panelu Pogoda; środek: ostatnie znane miejsce → baza akcji → środek mapy.

## Etapy P3–P5 — co jest w aplikacji (14.12.2026)

Panel Plan → karta **Sektory · POA** (po zatwierdzeniu POA przesuwa się na górę panelu, pod Źródło planu, razem z kartą „Następny ruch”).
- **POA z modelu** (`poaModel` w `plan.js`): siatka punktów w kole 95% (~45 tys.), w każdym z czterech pierścieni 25% masy rozłożone równo na powierzchnię, wagi: poza obszarem teoretycznym ×0,3, do 50 m od drogi, ścieżki albo cieku ×1,5 (gdy policzone w P2). Reszta poza sektorami = ROW (z 5% za pierścieniem 95%).
- **Konsensus Mattsona** (`mattson`): oceny kolejnych osób sztabu wpisywane na laptopie dowódcy (punkty na sektory i ROW), normalizacja do 100%, średnia, rozrzut > 15 pkt oznaczony jako sporny. (Decyzja otwarta: oceny z kilku urządzeń naraz — na razie jeden laptop.)
- **Zatwierdzenie**: model, konsensus albo ich średnia; ręczna zmiana sektora (pozostałe i ROW skalują się do 100%) wymaga powodu. Każde zatwierdzenie i zmiana → dziennik (autor, powód), historia wersji (50 ostatnich) w stanie planu. ROW > 40% → ostrzeżenie „poszerz obszar albo wróć do wywiadu”. POA widać też na etykietach sektorów na mapie.
- **POD po raporcie zespołu** (zdarzenie `debrief`, gdy plan liczy MeSAR): domyślnie **ślad GPS** — L = długość śladów członków zespołu w sektorze od wysłania zadania do raportu, W z tabeli `SWEEP_W` (pokrycie terenu sektora z modelu terenu: otwarty 40 m, las 18 m, młodnik 8 m…; noc ×0,5; osoba, która może nie reagować — demencja, autyzm, kryzys, małe dziecko — ×0,7), C = W·L/A, POD = 1 − e^−C. Bez śladu: ocena zespołu (przeszukane % × skuteczność warunków 0,8/0,6/0,4). Psy: POD podaje przewodnik (% z raportu). Tabela W do korekty po ćwiczeniach grupy.
- **Aktualizacja POA** (Bayes): POA_k' = POA_k(1 − POD)/(1 − POA_k·POD), pozostałe i ROW dzielone przez (1 − POA_k·POD). **POD skumulowane** = 1 − Π(1 − POD), **POS** łącznie w nagłówku tabeli. Lista przeszukań sektora pod liczbą w kolumnie POD.
- **Ranking** (`rank`): szansa na godzinę = POA × POD następnego zadania (pokrycie 1 → 63%) / (czas przeszukania z modelu terenu + dojście 4 km/h); w pierwszych 3 h akcji sektory „rdzeń / drogi / woda / cel” ×1,5 (faza szybkich zadań). Sektory z trwającym zadaniem pomijane.
- **Następny ruch** (P5): dla wolnych zespołów (bez trwającego zadania, nie na przerwie) 3 najlepsze sektory liczone od pozycji zespołu; „Przydziel i przygotuj zadanie” przypisuje zespół do sektora i otwiera kartę zadania w Zadaniach (wysyła dowódca), „Inna propozycja” — kolejny sektor. Przyjęcie rekomendacji → dziennik.
- **Przejęcie z SARIA**: przy przełączeniu SARIA → MeSAR (ręcznie albo w trybie z zapasem) POD z zadań SARIA trafia jako przeszukania do powiązanych sektorów MeSAR (`sariaTask`); przycisk „Dopisz POD z zadań SARIA”.
- **Eksport planu** do pliku JSON: kształt planu SARIA (strefy, PLS) + sektory z powodem, POA, POD skum., przeszukaniami, ROW i historią — do przekazania do SARIA (gdy będzie API) albo archiwum.
- Gdy źródłem jest SARIA: POA i POD w MeSAR wyłączone (sektory można rysować i wysyłać).
- Stan planu: `store 'planPoa:<start akcji>'` (tylko u dowódcy). Testy: `plan.test.mjs` (POA modelu, Mattson, Bayes, POD, ranking, długość śladu w sektorze), `plan2_test.py` (cały przepływ P2–P5 w demo).

## Etap P6 — pierwsze porównanie z SARIA na odbytych akcjach (14.12.2026)

Źródło: „Moje akcje” w saria.one (konto OSP Stare Bielsko), 8 zapisanych akcji; 5 ma miejsce odnalezienia (1 testowa). Bez danych osobowych — tylko profil, odległość PLS → odnalezienie, czas, pierścienie. Szerokości przeszukania (`SWEEP_W`) zostają standardowe (decyzja 14.12.2026).

| Akcja | Profil | Odl. odnalezienia | Czas | MeSAR (ISRID, góry) pierścienie 25/50/75/95% | MeSAR | SARIA pierścienie | SARIA |
|---|---|---|---|---|---|---|---|
| A1 (XII) | demencja K70 | 14 m (w domu) | 7,4 h | 320/800/1930/8210 | 25% | 700/1600/5800 + cel „dom” 200 m | cel dom |
| A2 (XI, test) | turysta M65 | 0,9 km | 3,1 h | 1130/3060/5790/11420 | 25% | 3100/5800/18300 | p1 |
| A3 (XI) | demencja K82 | 1,3 km | 13,5 h | 320/800/1930/8210 | 75% | 700/1600/5800 | p2 |
| A4 (X) | depresja M45 | 8,8 km (zabudowa) | 6,4 h | kryzys: 320/1130/3220/8690 | poza 95% | 2200/6200/35000 | p3 |
| A5 (VIII) | demencja M80 | 1,5 km | 4,7 h | 320/800/1930/8210 | 75% | 1600/5300/10000 (mężczyzna) | p1 |

Gęstość POA w miejscu odnalezienia (%/km², więcej = model trafniejszy): A1 MeSAR 78 / SARIA 33 (ale SARIA miała cel „dom”), A2 6,2 / 1,6, A3 2,6 / 3,8, A4 ~0,007 / ~0,006 (oba źle), A5 2,6 / 5,6. Obszar teoretyczny MeSAR (P2) objął wszystkie miejsca odnalezienia.

Wnioski (próba mała — 4 prawdziwe akcje, bez przestawiania tabel na ślepo):
- Demencja: oba odnalezienia „w terenie” były 1,3–1,5 km od PLS, czyli za pierścieniem 50% MeSAR (800 m). SARIA rozdziela profile **po płci i środku transportu** (dane Grampian: mężczyzna z demencją pieszo 50% = 1,6 km, kobieta 0,7 km) i w A5 trafiła lepiej. → propozycja: pierścienie MeSAR zależne od płci i transportu tam, gdzie są dane.
- A1: osoba była w domu — SARIA ma automatyczny cel „dom” (sektor zero) z wywiadu. → propozycja: adresy z Wywiadu (dom, praca, ostatnie zakupy, poprzednie odnalezienie) jako automatyczne Cele z wysokim POA.
- A4: depresja nie ma w MeSAR osobnej kategorii (trafia do „kryzys”, mniejsze pierścienie); odnalezienie 8,8 km w zabudowie po 6,4 h — prawdopodobnie transport. → propozycja: kategoria „depresja” i ostrzeżenie, gdy transport nieznany.
- Zapisane akcje SARIA nie zawierają sektorów z POA/POD ani wyników zadań (status „todo”, POD 0) — porównania sektorów i POD nie da się zrobić na archiwum; tylko na ćwiczeniu prowadzonym równolegle w obu systemach.

Wprowadzone po porównaniu (14.12.2026, decyzja Pawła „zrób wszystkie 1–6”):
1. Pierścienie Grampian z płcią i transportem dla demencji i depresji (`isrid.js ringInfo`); na akcjach z tabeli: A5 (mężczyzna) w pierścieniu 50% zamiast 75%, A3 (kobieta) bez zmian.
2. Miejsca z wywiadu → Cele i 20% POA w kołach 200 m (`poaModel targets`); A1 (odnaleziona w domu) trafia w cel „dom”.
3. Kategoria Depresja (Grampian; ISRID jak „kryzys”, gdy brak danych).
4. Nazwy sektorów z rodzajem A/Q/DRON/P/W.
5. Pytania do wywiadu wg kategorii.
6. Ostrzeżenie o ryzyku samobójstwa przy demencji po 65. roku życia i przy depresji.
Szerokości przeszukania (`SWEEP_W`) bez zmian. Do sprawdzenia na kolejnych akcjach: udział 20% dla miejsc z wywiadu i promień 200 m.

## Model wędrówki na „wirtualnych osobach” (14.12.2026, makieta `docs/makiety/wedrowka/`)

- **Wzorzec:** model agentowy Hashimoto, Heintzman, Koester, Abaid (*Scientific Reports* 12, 2022, doi:10.1038/s41598-022-09502-4) — zachowanie wirtualnej osoby jako zmienna losowa z rozkładu znanych strategii osób zaginionych (Koester, *Lost Person Behavior*); model sprawdzony tam na danych ISRID metodą leave-one-out (profil turysty).
- **W MeSAR** (`app/www/js/wedrowka.js`): 5000 osób rusza z PLS i idzie po siatce terenu MeSAR (NMT + pokrycie BDOT10k, drogi i cieki z warstwy barier). Strategie: droga/ścieżka, zatrzymanie przy barierze (ciek, woda, stromizna > 30°), marsz w jednym kierunku, błądzenie, wchodzenie wyżej, zawracanie, miejsce z wywiadu, pozostanie w miejscu; strategia bywa losowana od nowa (2% na krok). Tempo Toblera × pokrycie × tempo kategorii, czas w ruchu jak w obszarze teoretycznym (`theoMove`). Na końcu wagi osób dopasowują odległości do pierścieni kategorii (Grampian/ISRID): teren mówi, którędy i gdzie, statystyka — jak daleko. Pierścień, do którego nikt nie doszedł, jest zgłaszany, a jego masa przechodzi na bliższe.
- **Udziały strategii** dla kategorii (`MIX`) to założenia MeSAR na podstawie opisów Koestera — w publikacji dopasowano tylko turystę. Dowódca zmienia je w panelu („Zmień udziały”, zapis na kategorię).
- **Panel Plan:** karta „Model wędrówki” (zachowania, gdzie najwięcej osób — grupy wg otoczenia i kierunku, zgodność z pierścieniami, POA sektorów, „Użyj jako POA”, „Średnia z modelem”), zakładka „Wędrówka” w Sektory · POA, na mapie mapa cieplna, 40 przykładowych tras, etykiety 3 miejsc i legenda z przełącznikami. Liczy się offline w przeglądarce (ok. 0,5–3 s).
- **Sprawdzenie metodą MapScore** (Twardy, Koester i in.; Sava i in., *Transactions in GIS* 2016) na 5 akcjach z SARIA, teren MeSAR, kwadrat 20 × 20 km, komórki 100 m (`docs/makiety/wedrowka/walidacja-mapscore.mjs`, uruchomione w przeglądarce na danych api.mesar.pl). Wynik = (komórek mniej prawdopodobnych − bardziej prawdopodobnych) / wszystkich; w nawiasie obszar, który trzeba przeszukać w kolejności modelu, zanim trafi się na miejsce odnalezienia:

| Akcja | Odległość | Same pierścienie | Model wędrówki |
|---|---|---|---|
| A1 demencja K (w domu) | 14 m | 1,000 (0 km²) | 1,000 (0 km²) |
| A2 turysta M (test) | 0,9 km | 0,990 (2,0 km²) | 0,987 (2,6 km²) |
| A3 demencja K | 1,3 km | 0,976 (4,8 km²) | **0,988 (2,4 km²)** |
| A4 depresja M | 8,8 km | −0,302 (260 km²) | **−0,129 (226 km²)** |
| A5 demencja M | 1,5 km | 0,977 (4,6 km²) | **0,990 (2,0 km²)** |

  Wniosek: przy demencji model wędrówki wskazał miejsce odnalezienia o połowę mniejszym obszarem niż same pierścienie; w akcji testowej (turysta) nieco gorzej; w A4 (prawdopodobnie odjazd) oba modele zawodzą. Próba jest mała (4 prawdziwe akcje) — model zostaje jako dodatkowe źródło POA obok pierścieni i konsensusu, decyzja należy do dowódcy. Kolejne akcje grupy dopisywać do tej tabeli.

## Etap P7 — po recenzji Gemini + namiar BTS (14.12.2026, decyzja Pawła „Zrób, dołącz też namiar BTS”)

Przyjęte z recenzji (z poprawkami) i wprowadzone:
- **POD z siatki śladów** (`podraster.js rasterPod`): sektor dzielony na komórki 12 m; każda komórka dostaje sumę „wykrywalności” od kawałków śladu w pobliżu (krzywa zasięgu bocznego Gaussa o szerokości W, całka = W), POD komórki = 1 − e^(−η·E), POD sektora = średnia ważona gęstością POA w komórce (`plan.js poaDensity`: pierścienie, obszar teoretyczny ×0,3 poza, blisko drogi/cieku ×1,5). Dwa przejścia tą samą ścieżką dają 1 − (1 − POD)², a nie podwójne pokrycie (wada wzoru W·L/A). Ślad czyszczony z postojów, dryfu GPS i skoków (`cleanTrack`). **Bez mnożnika 1,3** z recenzji (brak źródła).
- **Szerokość z pomiaru Rd** (Koester, Chiacchia, Twardy i in., *Wilderness & Environmental Medicine* 25:132–142, 2014): W = 1,8 / 1,6 / 1,1 × Rd dla widoczności wysokiej / średniej / niskiej; karta „Dane z terenu” → Szerokość przeszukania. Bez pomiaru — tabela `SWEEP_W` jak dotąd (noc ×0,5, osoba nie reaguje ×0,7). Tempo > 3 km/h obniża W (×3/v, najmniej ×0,55 — założenie).
- **Dron**: zespół rodzaju „Dron” — ślad z `DR.list` w oknie zadania, `droneSensor`: pas ≈ wysokość lotu (20–120 m), skuteczność w lesie 0,3 (dzień) / 0,5 (noc), w terenie otwartym 0,75 / 0,95. **Noc nie obniża POD drona z termowizją** (odwrotnie niż u pieszych). Wartości to założenia do sprawdzenia na lotach grupy.
- **Pies**: bez zmian — POD podaje przewodnik.
- **Kierunek odejścia (DOT)** w wywiadzie: wirtualne osoby startują w tym kierunku ± 45°.
- **Tryb odjazdu** w modelu wędrówki: transport „samochód”/„komunikacja” → 70%, depresja/kryzys z transportem „nie wiadomo” → 25% osób zaczyna od losowego parkingu lub przystanku (paczki OSM MeSAR) w promieniu 9 km z połową czasu marszu; ta część nie podlega pierścieniom odległości od PLS. Bez przystanków/parkingów w danych — liczone pieszo (komunikat w karcie).
- **Poszlaki** (`plan.js clueUpdate`): Bayes z P(poszlaka | osoba w sektorze) / P(poszlaka | gdzie indziej) = potwierdzona 0,9/0,01, prawdopodobna 0,7/0,1, niepewna 0,5/0,3 (założenia); pozostałe sektory i ROW maleją w tej samej proporcji.
- **Następny ruch**: czas dojścia z Dijkstry po terenie (Tobler × pokrycie) od pozycji zespołu, liczony w tle i trzymany 10 min; do czasu policzenia — odległość / 4 km/h. Wzór rankingu bez zmian (POA × POD / czas) — **bez podwójnej kary (1 − POD)** z recenzji, bo POA po Bayesie już ją zawiera.
- **Namiar BTS** (`bts.js`): maszt, azymut i szerokość wiązki (domyślnie 65°), technologia, Timing Advance (krok: GSM 553,5 m, LTE 78,12 m, NR 30 kHz 39,06 m), wysokość masztu, zasięg. Wiarygodność punktu = wiązka (Gauss po kącie) × pasmo TA (asymetryczne: bliżej szersze — odbicia) × widoczność masztu z modelu terenu (zasłonięty grzbietem ×0,05, płytko ×0,35). Do tego 15% szans, że namiar myli (dalszy maszt, odbicia, przełączenie komórki — założenie): wiarygodność = 0,15 + 0,85 × powyższe, żeby jeden namiar nie zerował ROW i innych sektorów. Bayes na sektorach i ROW (średnia wiarygodność w kole pierścienia 95% poza sektorami). Na mapie: wycinek wiązki i pasmo TA. **Dane BTS zostają tylko w laptopie dowódcy** (stan planu), nie idą do ratowników, na ekrany ani do SARIA.

Uzupełnienie (14.12.2026 wieczorem, po przejrzeniu modułu GSM w SARIA — rozwiązania własne, nie kopia): operator i godzina logowania, ID komórki rozkładane na stację i komórkę (3GPP), UMTS bez TA, współrzędne w zapisie UKE, warstwa zgodności kilku namiarów (iloczyn wiarygodności zamiast konturu części wspólnej). SARIA rysuje sektor binarnie na osobnej mapie i nie zmienia POA; MeSAR liczy wiarygodność z terenem i aktualizuje POA.

Nie przyjęte: „profile empiryczne z 300 tys. przypadków” (brak źródła), wzór hipotermii z recenzji (jest `hypo.js`), mnożnik 1,3.

Walidacja MapScore: strona `app/www/narzedzia/walidacja.html` (przypadki tylko w adresie po #, strona nie zawiera danych akcji). Wynik po P7 (14.12.2026, uruchomił Paweł): A1–A3 i A5 bez zmian (1,000 / 0,987 / 0,988 / 0,990 — silnik pieszy ten sam), a dla A4:

| Wariant A4 (depresja M, odnaleziony 8,8 km od PLS) | Pierścienie | Model wędrówki | Średnia |
|---|---|---|---|
| transport „pieszo” (jak dotąd) | −0,302 | −0,129 | −0,303 |
| transport „nie wiadomo” → tryb odjazdu 25% (3740 parkingów i przystanków w 9 km) | −0,302 | **0,893** | 0,846 |
| jw. + hipotetyczny kierunek odejścia „północ” | −0,302 | −0,268 | −0,411 |

Ostrożnie z wnioskiem: odnalezienie było w zabudowie, gdzie parkingów i przystanków jest gęsto, więc odjazd w praktyce mówi „miejscowości w promieniu 9 km” — to trafia, ale obszar jest duży. Wariant z kierunkiem wypadł gorzej, choć kierunek był zgodny — 1250 osób „od węzłów” na 3740 węzłów to próba rzadka i wynik zależy od losowania. Drugi przebieg (5 ziaren, 14.12.2026 wieczorem): A1, A3, A5 stabilne (1,000 / 0,983 ± 0,007 / 0,991 ± 0,003); A4 pieszo −0,131. A4 z odjazdem: średnio 0,33 (od −0,27 do 0,78), z kierunkiem 0,32 (od −0,27 do 0,85) — duży rozrzut, bo 1250 osób na 3740 węzłów. A2 spadło do −0,05 we wszystkich ziarnach — najpewniej brakująca paczka terenu w tym przebiegu: nieudana paczka zostawała w pamięci strony jako pusta (dziura, przez którą osoby nie przechodzą). Poprawki: nieudana paczka nie jest zapamiętywana i jest jedna ponowna próba (`teren.js`), karta modelu ostrzega o brakujących paczkach, w trybie odjazdu liczba osób rośnie tak, by każdy węzeł dostał co najmniej jedną (`agentsFor`, najwyżej 20 000), walidacja podaje `missTiles` i `agents`.

**Trzeci przebieg (po poprawkach, 5 ziaren, missTiles 0 we wszystkich) — wynik obowiązujący:**

| Akcja | Pierścienie | Model wędrówki (średnia, min–maks) | Średnia z pierścieniami |
|---|---|---|---|
| A1 demencja K | 1,000 | 1,000 | 1,000 |
| A2 turysta M (test) | 0,990 | 0,986 (0,982–0,987) | 0,992 |
| A3 demencja K | 0,976 | 0,983 (0,975–0,988) | 0,981 |
| A4 depresja M, pieszo | −0,302 | −0,131 | −0,303 |
| A4, transport „nie wiadomo” → odjazd 25%, 14 956 osób | −0,302 | **0,667 (0,52–0,80)** | 0,497 |
| A4 jw. + hipotetyczny kierunek „północ” | −0,302 | 0,647 (0,34–0,80) | 0,501 |
| A5 demencja M | 0,977 | 0,991 (0,988–0,993) | 0,988 |

Wnioski: A2 wróciło do 0,986 — potwierdza, że spadek był z brakującej paczki terenu. Tryb odjazdu w A4 daje stabilnie dodatni wynik (miejsce odnalezienia w lepszej 1/6 mapy zamiast w gorszej połowie), ale obszar jest duży (miejscowości w 9 km). Kierunek odejścia nie pomógł — przy 8,8 km decyduje część „odjazdowa”, a kierunek działa tylko na osoby piesze. Przy depresji z nieznanym transportem lepiej użyć samego modelu wędrówki niż średniej z pierścieniami (0,67 wobec 0,50). Jeden przypadek — dopisywać kolejne akcje.

Poprawione 14.12.2026: osoby „od węzłów” biorą węzły po kolei ciągiem złotego podziału (każda inny węzeł, równomiernie), strona walidacji liczy 5 przebiegów z różnym ziarnem i podaje średnią, minimum i maksimum MapScore.

## Ekran Plan — wariant B (15.12.2026)
Makieta: https://claude.ai/artifact/FmxFrCE8HTpijdowTggYrv — Paweł zaakceptował wariant B.
- „Plan” to zakładka górnego menu (DTABS, między Wywiad a Mapa); w MAPTABS zostaje (warstwy planu na mapie), ale nie podświetla „Mapa” i nie zapisuje się jako `mapMode`.
- `scrPlan()`: `#plside` = `dbody plan3`: lewa kolumna `#plsteps` (380 px, kroki), środek mapa, prawa `#plres` (520 px, `planP3Html` + `fieldDataHtml` + przycisk demo).
- Kroki (`planSteps()`): Wywiad (PLS + godzina) · Obszar (kręgi; obszar teoretyczny i wyznaczniki w środku) · Model wędrówki · Sektory (propozycja) · POA (skróty „Użyj wędrówki jako POA”, źródła w tabeli po prawej) · Zadania. Rozwinięty: `PU.step` albo pierwszy niezrobiony; akcje ustawiają `PU.step` na swój krok (zostaje otwarty po przeliczeniu).
- Pokaz demo i demo planowania otwierają krok przez `planStep(n)` / `openStep(n)`.

## Ręczna poprawka proponowanych sektorów (20.12.2026)
W podglądzie propozycji (zakładka Sektory, przed „Utwórz”) `splitHandles()` w `app.js` dodaje uchwyty: duże kółka na narożnikach zewnętrznego brzegu (przeciąganie myszką) i małe na środkach boków zewnętrznych (podział boku na pół — przeciągnięcie albo kliknięcie). Narożnik wspólny dla kilku sektorów przesuwa się we wszystkich; sektor, którego bok tylko tędy przechodzi, dostaje w tym miejscu narożnik. Po puszczeniu działa przyciąganie (jeśli włączone) i przeliczenie czasu pracy (`TER.sweepTime`). Limit `SEC_MAX` (10) narożników na sektor. „Przelicz” liczy podział od nowa i kasuje ręczne poprawki. Test: `app/tests/sektory_granice_test.py`.

## Rysowanie sektora: gumka i przeciąganie narożników (20.12.2026)
Przy „Nowy sektor” (`drawPts`) od ostatniego klikniętego punktu do kursora idzie przerywana linia z odległością, a od trzeciego punktu także odległość do pierwszego (`rubberDraw`, `rubberBind` w `app.js`; nasłuch ruchu myszy na kontenerze mapy, działa na obu silnikach mapy). Koniec linii pokazuje miejsce po przyciągnięciu. Narożniki rysowanego sektora są znacznikami do przeciągania; po puszczeniu działa przyciąganie. Klik w pierwszy narożnik zamyka sektor. Test: `app/tests/sektor_rysowanie_test.py`.
