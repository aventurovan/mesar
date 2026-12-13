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

## Zmiany po przeglądzie rozwiązań na świecie (13.12.2026)

Zakres: **tylko poszukiwania na lądzie.** Moduł nie obejmuje poszukiwań na wodzie (brak profilu „zwłoki w wodzie”, łodzi i dryfu). Woda jest w planie tylko jako element terenu: cieki i zbiorniki jako bariery, wyznaczniki i miejsca do sprawdzenia z brzegu.

Przegląd badań i systemów pokazał trzy rozwiązania lepsze od pierwszej wersji planu. Żaden system lądowy nie ma udowodnionej przewagi, więc wynik sprawdzamy w etapie P6.

1. **POA z symulacji agentów zamiast stałych wag.** Wirtualni zaginieni o różnych profilach chodzą po prawdziwym terenie (BDOT10k, model wysokości) i sami podejmują decyzje: iść ścieżką, schodzić w dół, trzymać się cieku, zatrzymać się w schronieniu. Mapa prawdopodobieństwa to gęstość ich położeń po zadanym czasie. Wzorzec: badania nad modelami agentowymi osób zaginionych w terenie (Uniwersytet w Glasgow, Virginia Tech).
   - Ten sam silnik agenta zasila symulator szkoleniowy (docs/SYMULATOR.md), więc powstaje raz.
   - Obliczenia w Web Workerze w przeglądarce dowódcy, offline; na serwerze bazy przy większej liczbie agentów.
   - Wynik jest powtarzalny (ziarno losowania) i przeliczany po każdej nowej informacji z wywiadu lub obserwacji.
2. **Prawdopodobieństwo i pokrycie na siatce komórek, nie na sektorach.** Każda komórka ma własne POA i skumulowane POD ze śladów GPS zespołów. Sektor jest tylko zadaniem dla zespołu i jednostką raportu; jego wartości to sumy komórek.
   - Częściowo przeszukany sektor nie udaje przeszukanego: mapa pokazuje luki.
   - Zadanie poza sektorem (ścieżka, punkt, fragment) też zmienia plan.
   - Dowódca nie musi rysować wszystkich sektorów, zanim wyśle pierwsze zespoły.
3. **Przydział wszystkich zespołów naraz.** Jedna optymalizacja szansy powodzenia (POS) dla wszystkich wolnych zespołów, z uwzględnieniem typu zespołu, dojścia, terenu i czasu, zamiast osobnego rankingu dla każdego zespołu. Dowódca dostaje gotową propozycję obsady i może zmienić każdą pozycję.

Bez zmian: algorytm proponuje, dowódca zatwierdza. Konsensus Mattsona zostaje jako kontrola modelu.

Źródła: [model agentowy, Glasgow 2024](https://arxiv.org/abs/2412.13317) · [model agentowy osoby zaginionej, Virginia Tech 2019](https://par.nsf.gov/servlets/purl/10136837) · [współpraca człowieka z automatem w planowaniu, BYU](https://faculty.cs.byu.edu/~mike/mikeg/papers/LinGoodrich1615.pdf) · [Searching without segments](https://emenendez.github.io/searching-without-segments)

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

1. **Model (symulacja):** kilka tysięcy wirtualnych zaginionych rusza z ostatniego znanego miejsca i idzie po prawdziwym terenie według strategii swojego profilu (metoda Monte Carlo). Gęstość ich położeń po czasie od zaginięcia daje mapę prawdopodobieństwa na siatce komórek. Pierścienie ISRID służą do kalibracji i kontroli wyniku, a nie jako jedyne źródło. Wartość sektora to suma jego komórek. Szczegóły: sekcja „Zmiany po przeglądzie rozwiązań na świecie”.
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
2. **P2 — obszar i sektory:** obszar teoretyczny z modelu terenu, wyznaczniki terenu, automatyczna propozycja sektorów z BDOT10k.
3. **P3 — POA:** mapa prawdopodobieństwa z symulacji agentów (Monte Carlo) na siatce komórek i konsensus Mattsona, ROW, zatwierdzanie przez dowódcę.
4. **P4 — POD i aktualizacja:** pokrycie ze śladu GPS liczone komórka po komórce, tabele szerokości przeszukania, przeliczanie POA, skumulowane POD i ranking sektorów.
5. **P5 — rekomendacje i przełączanie:** przydział wszystkich wolnych zespołów jedną optymalizacją POS, przejęcie planu z SARIA i eksport do SARIA, tryb SARIA z zapasem.
6. **P6 — sprawdzenie w terenie:** porównanie z SARIA na tych samych akcjach ćwiczebnych, korekta tabel po ćwiczeniach grupy, podłączenie do symulatora.

**Do decyzji:**

- Domyślne ustawienie źródła dla nowej akcji: MeSAR, SARIA czy SARIA z zapasem.
- Czy konsensus Mattsona robić na kilku urządzeniach sztabu naraz, czy na jednym laptopie.
- Skąd wziąć tabele szerokości przeszukania na start: literatura czy własne pomiary grupy.
- Czy prosić autora SARIA o import planu z MeSAR do SARIA.

## Etap P1 — co jest w aplikacji (13.12.2026)

- **Panel „Plan”** — pierwsza ikona na listwie mapy dowódcy (układ z makiety, kolory z DECYZJE.md przez zmienne motywu; makieta poprawiona na te same kolory):
  - **Źródło planu**: MeSAR / SARIA / SARIA z zapasem. Domyślnie **SARIA z zapasem** (bez połączenia z SARIA liczy MeSAR). W trakcie akcji zmiana wymaga PIN-u dowódcy i trafia do dziennika (wpis systemowy `plan`). To samo w Ustawieniach → Akcja (karta nad SARIA).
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
