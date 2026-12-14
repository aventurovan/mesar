# MeSAR — etap planowania poszukiwań (podsumowanie, 14.12.2026)

Dokument zbiorczy: co powstało w etapie planowania (P1–P6 i uzupełnienia), jak z tego korzysta dowódca, jakie są założenia i jak to sprawdzono. Szczegóły techniczne każdego etapu, decyzje i tabele są w `docs/PLANOWANIE.md`; opis dla użytkownika w instrukcji dowódcy (mesar.pl/instrukcja/dowodca, rozdziały 2 i 3).

## 1. Cel i decyzje wyjściowe

- MeSAR ma **własne planowanie poszukiwań**, wzorowane na SARIA (za zgodą jej autora, Łukasza). Dowódca wybiera **źródło planu**: MeSAR, SARIA albo „SARIA z zapasem”.
- Domyślne źródło: **MeSAR**, dopóki SARIA nie udostępni API (decyzja 13.12.2026).
- Plan liczy się w laptopie dowódcy, **także bez internetu** (teren i drogi z paczek MeSAR).
- MeSAR nie kopiuje 1:1 cudzych rozwiązań (SARIA, SAR TRACK, SIRON) — przegląda je i robi własne, lepiej dopasowane do grupy.
- Liczby są **podpowiedziami**. Każde zatwierdzenie i każda zmiana trafia do dziennika z autorem i powodem; decyzja zawsze należy do dowódcy.
- Szerokości przeszukania zostają **standardowe** (z literatury) do czasu pomiarów grupy (decyzja 14.12.2026).

## 2. Przepływ pracy dowódcy

1. **Wywiad** — ostatnie znane miejsce (PLS) i godzina, kategoria zachowania, płeć, wiek, transport; pytania do wywiadu dla kategorii; miejsca ważne dla osoby.
2. **Plan → Profil i pilność** — podpowiedź kategorii z wywiadu, pilność z 7 czynników.
3. **Obszar** — pierścienie 25/50/75/95% (Grampian albo ISRID), obszar teoretyczny z terenu, wyznaczniki terenu.
4. **Sektory** — propozycja z granicami w terenie i powodem sektora; nazwy z rodzajem (A, Q, DRON, P, W).
5. **Model wędrówki** — mapa cieplna 5000 wirtualnych osób, miejsca, gdzie kończy ich najwięcej.
6. **POA sektorów** — Model / Wędrówka / Konsensus / Ręcznie → zatwierdzenie; ROW.
7. **Następny ruch** — dla wolnych zespołów sektory z największą szansą znalezienia na godzinę pracy.
8. **Raport zespołu** → POD (ze śladu GPS) → POA przelicza się samo (Bayes) → kolejny ruch.
9. **Eksport** planu do pliku (kształt planu SARIA + POA, POD, historia).

## 3. Co jest w aplikacji — etapy

| Etap | Zakres | Stan |
|---|---|---|
| P1 | Źródło planu (MeSAR / SARIA / z zapasem, PIN, dziennik), profil i pilność, podpowiedź kategorii, pierścienie ze źródłem, wspólny model danych z kontraktem SARIA | zrobione 13.12 |
| P2 | Obszar teoretyczny z NMT i BDOT10k (Tobler, bariery), wyznaczniki terenu, propozycja sektorów z powodem | zrobione 13.12 |
| P3 | POA z modelu, konsensus Mattsona, ROW, zatwierdzanie i ręczna korekta | zrobione 14.12 |
| P4 | POD po raporcie (ślad GPS / ocena zespołu / przewodnik psa), aktualizacja Bayesa, POD skumulowane, ranking | zrobione 14.12 |
| P5 | Następny ruch, przejęcie POD z SARIA, eksport planu | zrobione 14.12 (do SARIA tylko plik — brak API) |
| P6 | Porównanie z SARIA na odbytych akcjach, poprawki modelu | pierwsza runda 14.12; dalej na ćwiczeniach |
| + | Wywiad wg kategorii, miejsca → Cele, ryzyko samobójstwa, Grampian (płeć, transport), Depresja, nazwy sektorów, model wędrówki, demo, instrukcja | zrobione 14.12 |

### 3.1 Źródło planu
- **MeSAR** — wszystko liczy MeSAR. **SARIA** — plan i strefy z SARIA, obliczenia MeSAR wyłączone (sektory można rysować). **SARIA z zapasem** — SARIA; gdy plan starszy niż 10 min, błąd albo brak połączenia, MeSAR przejmuje od ostatniego stanu (przejęcie i powrót w dzienniku).
- Zmiana w czasie akcji wymaga PIN-u dowódcy. Czip „Plan: …” w nagłówku; jeden plan na mapie naraz.

### 3.2 Wywiad
- **Pola**: płeć, wiek, środek transportu (pieszo, rower, samochód, komunikacja, inny, nie wiadomo — domyślnie „nie wiadomo”), wyposażenie, zagrożenia w terenie, zdrowie, cel wyjścia.
- **Pytania do wywiadu** zależne od kategorii (grupy: demencja; kryzys i depresja; dzieci i młodzież; autyzm i choroba psychiczna; teren — grzybiarz, turysta, myśliwy; plus pytania wspólne). ★ = pytać najpierw, licznik odpowiedzi i ★ bez odpowiedzi. Pytania napisane dla MeSAR (porównane z SIRON — baza wiedzy Grampian i pytania WGPR bez zapisu odpowiedzi — oraz z SAR TRACK — formularz sekcjami, miejsca z wywiadu). Odpowiedzi znikają z danymi osobowymi po akcji.
- **Ostrzeżenia**: demencja i wiek ≥ 65 lub nieznany → „Oceń ryzyko samobójstwa”; depresja → to samo z podpowiedzią zmiany kategorii; odpowiedź o liście / wypowiedziach o śmierci → czerwone „Sygnały zamiaru samobójczego”; brak transportu → „Ustal środek transportu”.
- **Miejsca z wywiadu** (dom, dawny adres, praca, działka, kościół, cmentarz, sklep/apteka, ulubione, poprzednie odnalezienie, cel wyjścia, inne): adres albo współrzędne → od razu **Cel** na mapie (oznaczony „wywiad”), a w modelu POA razem **20% masy** w kołach 200 m (dom, cel wyjścia i poprzednie odnalezienie ×2). Usunięcie w Wywiadzie albo w Celach zdejmuje oba.
- **Podpowiedź kategorii** z wywiadu (np. „depresja” w zdrowiu → Depresja; list, myśli samobójcze → Osoba w kryzysie).

### 3.3 Pierścienie (odległość od PLS)
- **Grampian** (szkocka policja, *Missing Persons*, 2007) — tam, gdzie są dane z płcią i środkiem transportu: **demencja** (pieszo, transport publiczny) i **depresja** (pieszo, pojazd, transport publiczny). Płeć nieznana → szersze z dwóch wariantów.
- **ISRID** (Koester) — pozostałe kategorie, z terenem górzystym albo płaskim.
- **Własne promienie** jednostki zawsze mają pierwszeństwo.
- Źródło i uwagi (np. „transport nieznany — liczone pieszo”) widać pod pierścieniami i w planie.

### 3.4 Pilność
7 czynników w skali 1–3 (wiek, zdrowie, kategoria, pogoda przy PLS, pora dnia względem zachodu, wyposażenie, teren i zagrożenia); suma ≤ 11 — wysoka, 12–15 — średnia, wyżej — niska. Każdy czynnik z wyjaśnieniem i ręczną korektą.

### 3.5 Obszar teoretyczny i wyznaczniki
- Czas dojścia od PLS po siatce terenu MeSAR (NMT GUGiK ok. 12 m + pokrycie BDOT10k; poza paczką EU-DEM), tempo z rodzaju terenu i nachylenia (Tobler), woda nie do przejścia, bagna i młodniki wolno.
- Założenia: osoba w ruchu przez 50% czasu od zaginięcia (najwyżej 8 h), tempo względem ratownika wg kategorii (`SPEED_K`, np. demencja ×0,55, depresja ×0,85, turysta ×1,0).
- Wyznaczniki: drogi, ścieżki, cieki (bariery BDOT10k, poza paczką drogi OSM) i obiekty OSM dobrane do kategorii.

### 3.6 Sektory
- **Propozycja**: obszar teoretyczny przycięty do pierścienia 50% albo pierścień 50/75%; cięcia wzdłuż barier, podobny czas pracy, ≤ 10 narożników (ramka radiowa).
- **Powód sektora**: rdzeń statystyczny, kierunek do celu, przy wodzie, wzdłuż dróg i ścieżek, teren.
- **Nazwy z rodzajem**: **A** obszarowy (tyraliera), **Q** szybki (drogi, ścieżki, cieki), **DRON**, **P** pies, **W** woda; numer osobno w każdym rodzaju (A-01, Q-02, DRON-01); stare sektory „S-nn”. Rodzaj podpowiada się sam (szybkie i wzdłuż linii → Q; podział: rdzeń, teren → A; drogi, cel → Q; woda → W), zmiana w okienku sektora („Rodzaj ▾”) albo przy tworzeniu. Rodzaj i numer idą w ramce SEKTOR (2 bajty na końcu), więc ratownicy widzą tę samą nazwę; radia M1/Wio — w najbliższym wydaniu firmware (skróty A1, Q2, D1, P1, W1).

### 3.7 Model wędrówki na „wirtualnych osobach”
- Od 14.12.2026: kierunek odejścia z wywiadu (± 45°) i tryb odjazdu (start od parkingów/przystanków przy samochodzie, komunikacji albo depresji z nieznanym transportem).
- **Wzorzec**: model agentowy Hashimoto, Heintzman, Koester, Abaid (*Scientific Reports* 12, 2022) — zachowanie wirtualnej osoby jako zmienna losowa z rozkładu strategii osób zaginionych (Koester, *Lost Person Behavior*); w publikacji sprawdzony na danych ISRID (profil turysty).
- **W MeSAR**: 5000 osób z PLS po prawdziwym terenie. Strategie: droga lub ścieżka, zatrzymanie przy barierze (ciek, woda, stromizna > 30°), marsz w jednym kierunku, błądzenie, wchodzenie wyżej, zawracanie, dojście do miejsca z wywiadu, pozostanie w miejscu; strategia bywa losowana od nowa (2% na krok). Czas w ruchu i tempo jak w obszarze teoretycznym.
- **Dopasowanie do statystyki**: wagi osób ustawiają rozkład odległości jak w pierścieniach (25/25/25/20/5%) — teren decyduje, którędy i gdzie osoby się zatrzymują, statystyka — jak daleko. Pierścień, do którego nikt nie doszedł, jest zgłaszany.
- **Udziały zachowań** dla kategorii to założenia MeSAR (np. demencja: droga 40%, bariera 20%, kierunek 15%, błądzi 15%, zostaje 10%); dowódca zmienia je po wywiadzie („Zmień udziały”, zapis na kategorię).
- **Wynik**: mapa cieplna, 40 przykładowych tras, 3 grupy miejsc z kierunkiem, odległością i udziałem, zgodność z pierścieniami, POA sektorów, „Użyj jako POA” / „Średnia z modelem”. Liczy się w przeglądarce, offline, w kilka sekund.

### 3.8 POA sektorów
- **Model**: pierścienie (po 25% masy w pierścieniu, 5% za 95%), poza obszarem teoretycznym ×0,3, do 50 m od drogi, ścieżki albo cieku ×1,5, miejsca z wywiadu 20%.
- **Wędrówka**: z modelu wędrówki.
- **Konsensus Mattsona**: kolejne osoby sztabu rozdzielają po 100 punktów na sektory i ROW; średnia, rozrzut > 15 pkt — sektor sporny.
- **Ręcznie**: POA sektora z powodem, reszta i ROW skalują się do 100%.
- Zatwierdzenie modelu, wędrówki, konsensusu albo średniej; historia 50 wersji; ROW > 40% → ostrzeżenie. POA na etykietach sektorów.

### 3.9 POD, aktualizacja i ranking
- **POD po raporcie „bez wyniku”**: ślad GPS zespołu w sektorze (C = W·L/A, POD = 1 − e^−C; W z tabeli szerokości przeszukania wg pokrycia terenu, noc ×0,5, osoba, która może nie reagować ×0,7); bez śladu — ocena zespołu; pies — przewodnik.
- **Bayes**: POA sprawdzonego sektora spada, pozostałych i ROW rośnie; POD skumulowane i POS łącznie.
- **Ranking i Następny ruch**: szansa na godzinę = POA × POD następnego zadania / (czas przeszukania + dojście 4 km/h); w pierwszych 3 h szybkie zadania ×1,5. „Przydziel i przygotuj zadanie” otwiera kartę zadania (wysyła dowódca).

- **Od 14.12.2026 (P7)**: POD z siatki śladów (komórki 12 m, krzywa zasięgu bocznego, waga gęstością POA, powtórne przejście bez podwójnego liczenia); W z pomiaru Rd (1,8/1,6/1,1 × Rd, Koester 2014) albo z tabeli; dron z termowizją (noc go nie karze); poszlaki (Bayes); czas dojścia w rankingu z terenu (Tobler). Szczegóły: PLANOWANIE.md, „Etap P7”.

### 3.11 Namiar BTS
- Karta „Dane z terenu” → Dodaj namiar BTS: maszt, azymut, szerokość wiązki, technologia, Timing Advance, wysokość masztu, zasięg. Bayes na POA sektorów z uwzględnieniem zasłonięcia masztu przez teren; na mapie wiązka i pasmo TA. Dane tylko w laptopie dowódcy.

### 3.10 Współpraca z SARIA
- Odczyt planu SARIA (strefy, cele, PLS) i przejęcie POD z zadań SARIA do sektorów MeSAR.
- Eksport planu MeSAR do pliku w kształcie planu SARIA. Import do SARIA — gdy będzie API (czeka na klucz i API od Łukasza).

## 4. Sprawdzenie (P6)

### 4.1 Porównanie z odbytymi akcjami SARIA
8 akcji w „Moje akcje” (saria.one), 5 z miejscem odnalezienia (1 testowa); bez danych osobowych.
- Demencja: odnalezienia 1,3–1,5 km od PLS — za dawnym pierścieniem 50% MeSAR (0,8 km). → pierścienie Grampian z płcią i transportem.
- Osoba odnaleziona w domu — SARIA miała cel „dom”. → miejsca z wywiadu jako Cele i część POA.
- Depresja odnaleziona 8,8 km dalej, w zabudowie (prawdopodobnie odjazd) — zawodzą oba systemy. → kategoria Depresja i ostrzeżenie o transporcie.
- Archiwum SARIA nie zapisuje sektorów z POA/POD ani wyników zadań — POD da się porównać tylko na ćwiczeniu prowadzonym w obu systemach.

### 4.2 Model wędrówki — metoda MapScore
MapScore (Twardy, Koester i in.): ocena mapy prawdopodobieństwa na prawdziwej akcji; w nawiasie obszar do przeszukania w kolejności modelu, zanim trafi się na miejsce odnalezienia. Teren MeSAR, kwadrat 20 × 20 km, komórki 100 m.

| Akcja | Odległość | Same pierścienie | Model wędrówki |
|---|---|---|---|
| A1 demencja K (w domu) | 14 m | 1,000 (0 km²) | 1,000 (0 km²) |
| A2 turysta M (test) | 0,9 km | 0,990 (2,0 km²) | 0,987 (2,6 km²) |
| A3 demencja K | 1,3 km | 0,976 (4,8 km²) | **0,988 (2,4 km²)** |
| A4 depresja M | 8,8 km | −0,302 (260 km²) | **−0,129 (226 km²)** |
| A5 demencja M | 1,5 km | 0,977 (4,6 km²) | **0,990 (2,0 km²)** |

Przy demencji model wędrówki wskazał miejsce odnalezienia o połowę mniejszym obszarem; w akcji testowej turysty nieco gorzej; przy odjeździe zawodzą oba. Próba mała (4 prawdziwe akcje) — model jest dodatkowym źródłem POA, nie zastępstwem.

## 5. Założenia do sprawdzenia na ćwiczeniach i akcjach

- Udziały zachowań dla kategorii innych niż turysta.
- 50% czasu w ruchu, najwyżej 8 h; tempo kategorii (`SPEED_K`).
- Udział 20% i promień 200 m dla miejsc z wywiadu.
- Wagi modelu POA (×0,3 poza obszarem teoretycznym, ×1,5 przy liniach).
- Tabela szerokości przeszukania (`SWEEP_W`) — standardowa do czasu pomiarów grupy.
- Faza szybkich zadań: 3 h, ×1,5.
- Progi powodów sektorów (woda ≥ 0,4 boku, drogi ≥ 0,8 boku).

## 6. Otwarte sprawy

- Ćwiczenie prowadzone równolegle w MeSAR i SARIA (porównanie sektorów, POA i POD).
- Pomiary szerokości przeszukania grupy → korekta `SWEEP_W`.
- Konsensus Mattsona z kilku urządzeń sztabu naraz (dziś jeden laptop).
- API SARIA (klucz, import planu z MeSAR do SARIA).
- Firmware M1/Wio: nazwy sektorów z rodzajem (w najbliższym wydaniu, zbiorczo z innymi zmianami).
- Podłączenie planowania do symulatora szkoleniowego (docs/SYMULATOR.md).
- Każdą kolejną akcję z miejscem odnalezienia dopisywać do tabel w punkcie 4 (skrypt `docs/makiety/wedrowka/walidacja-mapscore.mjs`).

## 7. Demo i instrukcja

- **demo.mesar.pl**: rozdział „Plan” (2:30–3:00) — panel Plan, „Policz model wędrówki”, mapa cieplna i miejsca, „Użyj jako POA”; demo trwa 8:26. W wywiadzie demo: mężczyzna, pieszo, godzina ostatniego widzenia 3 h przed startem.
- **Demo akcji** w aplikacji (ćwiczenie na jednym urządzeniu): sektory A-01 i Q-01; planowanie dostępne jak w akcji.
- **Instrukcja dowódcy**: rozdział 2 (wywiad: kategorie, pytania, ostrzeżenia, miejsca, pierścienie) i rozdział 3 „Plan poszukiwań i model wędrówki”, zrzuty `d-wywiad-pytania` i `d-wedrowka` (workflow „Zrzuty do instrukcji”).

## 8. Pliki i testy

| Plik | Zawartość |
|---|---|
| `app/www/js/plan.js` | źródło planu, model danych (kształt SARIA), pilność, podpowiedź kategorii, tempo i czas w ruchu, POA modelu, Mattson, Bayes, POD, ranking |
| `app/www/js/isrid.js` | kategorie, pierścienie ISRID i Grampian (`ringInfo`), podpowiedzi |
| `app/www/js/wywiad.js` | pytania wg kategorii, miejsca z wywiadu, ostrzeżenia |
| `app/www/js/wedrowka.js` | model wędrówki (przygotowanie terenu, symulacja, wagi, gęstość, miejsca, POA) |
| `app/www/js/teren.js` | siatka terenu, czas dojścia, obszar teoretyczny, podział obszaru |
| `app/www/js/sarproto.js` | ramka SEKTOR z rodzajem, `secLabel`, `secShort` |
| `app/www/js/app.js` | panel Plan, karty, mapa (warstwy stałe `keepOverlay`), Wywiad, Cele |
| `app/www/js/tour.js` | rozdział „Plan” w demo.mesar.pl |
| `docs/PLANOWANIE.md` | plan etapów, szczegóły P1–P6, tabele porównań |
| `docs/makiety/wedrowka/` | makieta (dzień, noc), skrypt walidacji MapScore |
| `site/public/instrukcja/dowodca.html` | instrukcja dowódcy |

Testy: `app/tests/plan.test.mjs` (w `npm test`: plan, P2 teren, P3–P5, wywiad / Grampian / nazwy sektorów, wędrówka), `plan_test.py`, `plan2_test.py`, `wywiad_test.py`, `wedrowka_test.py`, `demo_tour_test.py`.

## 9. Źródła

- Koester R. J., *Lost Person Behavior* (2008) i baza ISRID.
- Grampian Police, Gibb G. J., Woolnough P., *Missing Persons: Understanding, Planning, Responding* (2007).
- Hashimoto A., Heintzman L., Koester R., Abaid N., *An agent-based model reveals lost person behavior based on data from wilderness search and rescue*, Scientific Reports 12 (2022), doi:10.1038/s41598-022-09502-4.
- Sava E., Twardy C., Koester R., Sonwalkar M., *Evaluating Lost Person Behavior Models*, Transactions in GIS (2016) — MapScore.
- Koopman B. O., *Search and Screening* (1980) — POD = 1 − e^−C; Mattson — konsensus POA.
