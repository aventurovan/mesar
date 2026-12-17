# MeSAR — plan symulatora szkoleniowego z AI

Stan na 17.12.2026: **etap S1 zrobiony** (opis na końcu). Dokument roboczy: https://claude.ai/artifact/N8tGUmfA1qwuoZ9n6diBPY

## Cel i założenia

Symulator to osobny tryb MeSAR o nazwie roboczej **Ćwiczenie**. Dowódca prowadzi w nim akcję na prawdziwym interfejsie MeSAR, a zespoły w terenie odgrywa sztuczna inteligencja. Celem jest trening decyzji dowódcy w warunkach zbliżonych do realnej akcji: niepełne informacje, presja czasu, zmęczenie ludzi, zawodna łączność.

- **Ten sam interfejs:** dowódca używa ekranów, Pulpitu, mapy, sektorów, dziennika i ramek MeSAR, tylko z danymi ćwiczenia. Trening od razu uczy obsługi aplikacji.
- **Realizm z danych, nie z wyobraźni:** ruch zespołów, skuteczność przeszukania i zachowanie zaginionego wynikają z modeli używanych w poszukiwaniach (statystyki zachowań osób zaginionych, szerokość przeszukania, prędkość marszu zależna od nachylenia).
- **Pełna separacja od akcji:** dane ćwiczenia nigdy nie mieszają się z prawdziwą akcją. Każdy ekran, ramka i wydruk ma oznaczenie ĆWICZENIE.
- **Offline jako zasada:** silnik symulacji działa bez internetu (w przeglądarce dowódcy albo na serwerze bazy). AI językowa jest dodatkiem, który przy braku sieci zastępują gotowe szablony meldunków.
- **Powtarzalność:** każdy scenariusz ma ziarno losowania, więc tę samą akcję mogą przećwiczyć różni dowódcy i porównać wyniki.

## Role w ćwiczeniu

| Rola | Kto | Co robi |
| --- | --- | --- |
| Dowódca ćwiczący | człowiek, na laptopie w MeSAR | przeprowadza wywiad, planuje sektory, przydziela zespoły, prowadzi dziennik i łączność |
| Prowadzący (instruktor) | człowiek, osobny panel | wybiera scenariusz, widzi prawdziwe położenie zaginionego, wstrzykuje zdarzenia, pauzuje i przyspiesza czas |
| Zespoły | AI, od 2 do kilkunastu | poruszają się po terenie, przeszukują, męczą się, meldują przez ramki MeSAR i czat |
| Rodzina i świadkowie | AI językowa | odpowiada na pytania wywiadu tak, jak zrobiłby to zdenerwowany członek rodziny |
| Ratownicy realni (opcja) | ludzie z telefonami MeSAR | w trybie mieszanym część zespołów to prawdziwi ludzie w terenie, reszta to AI |

Prowadzący jest opcjonalny: bez niego zdarzenia losuje silnik według scenariusza. Tryb mieszany pozwala zrobić ćwiczenie terenowe z jednym prawdziwym zespołem i kilkoma wirtualnymi, bez angażowania całej grupy.

## Model zaginionego

Zaginiony to agent poruszający się po prawdziwym terenie według profilu z badań nad zachowaniem osób zaginionych (Robert Koester, *Lost Person Behavior*, baza ISRID). Jego położenie jest ukryte przed dowódcą, widzi je tylko prowadzący.

- **Profil:** kategoria (osoba z demencją, dziecko w kilku grupach wieku, grzybiarz, turysta, biegacz, osoba w kryzysie psychicznym), stopień sprawności, ubiór, wyposażenie (telefon, latarka).
- **Odległość od ostatniego znanego miejsca:** losowana z rozkładu dla danej kategorii. Na przykład w badaniu Koestera osoby z otępieniem typu alzheimerowskiego oddalały się średnio na 0,88 km w linii prostej, a mediana wynosiła 0,8 km ([źródło](https://dbs-sar.com/SAR_Research/WEM_article.htm)).
- **Strategie ruchu:** chodzenie prosto przed siebie, schodzenie w dół doliną, trzymanie się ścieżki lub cieku, kierunek na znany cel, zatrzymanie się w schronieniu. Każdy profil ma inne wagi tych strategii.
- **Przeszkody:** osoba z demencją nie przedziera się przez gęste zarośla i utyka w nich. Często nie reaguje na wołanie i może przyglądać się mijającemu ją zespołowi bez słowa.
- **Stan fizyczny:** pasek wychłodzenia i zmęczenia liczony z temperatury, wiatru, opadów, ubioru i czasu. Od stanu zależy, czy zaginiony jeszcze się porusza i czy reaguje na głos.
- **Mobilność a czas:** zaginiony porusza się głównie w pierwszych godzinach, potem coraz mniej. Dzięki temu wczesne decyzje dowódcy mają największą wagę, jak w prawdziwej akcji.

Model służy do wiarygodnego ukrycia osoby na mapie. Nie zastępuje planowania obszarów prawdopodobieństwa, które w realnej akcji liczy SARIA.

## Zespoły AI

Każdy zespół AI to agent z własnym stanem, który wykonuje zadanie od dowódcy tak, jak zrobiłby to prawdziwy zespół, łącznie z typowymi błędami.

**Ruch.** Zespół idzie po drogach i ścieżkach z BDOT10k, a w terenie poza nimi wolniej. Prędkość zależy od nachylenia z modelu wysokości terenu (funkcja marszu Toblera), od typu pokrycia (las, zarośla, łąka, skały) i od pory dnia. Nocą i w deszczu tempo spada.

**Skuteczność przeszukania.** Szansa wykrycia zależy od szerokości przeszukania (sweep width), czyli jednej liczby opisującej łącznie wykrywalność obiektu, teren i metodę. Wylicza się ją z eksperymentów terenowych ([źródło](https://apps.dtic.mil/sti/pdfs/ADA511593.pdf)). Na tej podstawie silnik liczy prawdopodobieństwo wykrycia z pokrycia sektora (krzywa wykładnicza). Szerokość przeszukania zależy od widoczności obiektu: dla średnio widocznego obiektu jest ok. 1,6 raza większa od mierzonego zasięgu wzroku ([źródło](https://katalog.lib.cas.cz/KNAV/EdsRecord/edsair,edsair.doi.dedup.....9da8182edf4c5ed701d84c31a3a09da4)).

| Typ zespołu | Mocne strony | Ograniczenia w symulacji |
| --- | --- | --- |
| Szybki (hasty) | szybko sprawdza ścieżki, schrony, punkty charakterystyczne | niskie pokrycie terenu poza trasą |
| Tyraliera | najwyższe prawdopodobieństwo wykrycia w sektorze | wolna, szybko się męczy, wymaga wielu ludzi |
| Pies tropiący | podejmuje trop od miejsca ostatniego widzenia | skuteczność spada z wiekiem śladu i w deszczu |
| Pies terenowy | duży zasięg przy dobrym wietrze | zależny od kierunku wiatru, potrzebuje przerw |
| Dron z termowizją | szybkie pokrycie otwartego terenu, najlepszy nocą | czas baterii, wiatr, korony drzew ograniczają wykrycie |

**Stan zespołu.** Każdy zespół ma zmęczenie, wodę i jedzenie, baterie radia i telefonu oraz ryzyko urazu w trudnym terenie. Przemęczony zespół zwalnia i szybciej przeoczy osobę.

**Realistyczne błędy.** Silnik z małym prawdopodobieństwem symuluje sytuacje znane z akcji:

- zespół zgłasza sektor jako przeszukany, a faktycznie pokrył tylko część,
- zespół gubi się lub schodzi do sąsiedniego sektora,
- meldunek przychodzi z opóźnieniem albo nie przychodzi wcale,
- zespół znajduje fałszywe znalezisko (np. czapkę innej osoby),
- zespół mija zaginionego, który nie reaguje na wołanie.

## Środowisko: teren, pogoda, łączność

Symulacja działa na tych samych danych map, które MeSAR już ma, więc ćwiczenie można rozegrać w dowolnym miejscu Polski.

- **Teren:** BDOT10k (drogi, ścieżki, cieki, zabudowa, pokrycie terenu) i numeryczny model terenu do nachylenia oraz widoczności. Silnik dzieli obszar na siatkę komórek z typem terenu, prędkością przejścia i wykrywalnością.
- **Pogoda:** scenariusz ustawia ją ręcznie albo pobiera historyczny przebieg z IMGW dla wybranego dnia. Temperatura, wiatr i opady wpływają na wychłodzenie, tempo zespołów, pracę psów i loty drona.
- **Światło:** wschód, zachód słońca i zmierzch cywilny liczone dla miejsca i daty.
- **Łączność LoRa:** model zasięgu z terenu (linia widzenia i tłumienie w dolinach) dla przekaźnika bazy, przekaźników sieci SF6 i radiotelefonów zespołów. Zespół w cieniu radiowym nie dostaje rozkazów i melduje z opóźnieniem. Ćwiczy się przestawienie bazy, wysłanie przekaźnika i przejście w tryb awaryjny SF9.
- **Internet:** uproszczona mapa zasięgu LTE. Telefon zespołu z zasięgiem przekazuje dane przez api.mesar.pl, tak jak w realnej akcji.
- **Baterie:** radia, telefony i drony rozładowują się w czasie, szybciej na mrozie.

## Integracja z MeSAR i SARIA

Symulator podszywa się pod warstwę łączności MeSAR. Zespoły AI wysyłają te same ramki (pozycje, statusy, znaleziska, SOS) co prawdziwe radia i telefony, więc ekrany dowódcy nie wymagają osobnej wersji.

- **Wejście:** pozycja Ćwiczenie w menu dowódcy, chroniona PIN-em dowódcy, z wyborem scenariusza i poziomu trudności.
- **Oddzielne dane:** ćwiczenie ma własny identyfikator akcji, nie trafia do historii prawdziwych akcji i nie wysyła nic na kanale mesar. Ekrany TV w wozie pokazują pasek ĆWICZENIE.
- **Tryb mieszany:** prawdziwi ratownicy dołączają do ćwiczenia przez kod QR jak do akcji. Ich ramki idą osobnym kanałem ćwiczeniowym z innym kluczem.
- **SARIA:** w realnej akcji to SARIA liczy strefy i prawdopodobieństwo, a MeSAR je wyświetla. W ćwiczeniu są dwa warianty: (1) jeśli SARIA udostępni tryb testowy w API, dowódca planuje w SARIA jak naprawdę; (2) bez tego scenariusz ma gotowy plan stref przygotowany wcześniej. Symulator nie liczy własnego planowania, żeby nie dublować SARIA.
- **Gdzie działa:** silnik w przeglądarce dowódcy (PWA, offline) dla pojedynczego ćwiczenia; na serwerze bazy, gdy ćwiczy kilka osób naraz albo w trybie mieszanym.

## Gdzie AI, gdzie silnik

O wyniku zawsze decyduje deterministyczny silnik: kto co znalazł, gdzie jest zespół, jaki ma stan. Model językowy (Claude API przez Worker MeSAR) odpowiada tylko za język i zachowanie ludzi, nigdy za fakty w symulacji.

| Element | Silnik symulacji | AI językowa |
| --- | --- | --- |
| Położenie i ruch zaginionego | tak | nie |
| Ruch zespołów, zmęczenie, wykrycie | tak | nie |
| Zasięg radia i internetu | tak | nie |
| Wywiad z rodziną i świadkami | podaje fakty o zaginionym | mówi jak zdenerwowana osoba: emocje, pomyłki, sprzeczności |
| Meldunki zespołów na czacie | podaje treść meldunku | ubiera ją w naturalny język, czasem nieprecyzyjny |
| Pytania zespołów do dowódcy | wykrywa sytuację (koniec sektora, przeszkoda) | formułuje pytanie i rozumie odpowiedź dowódcy |
| Odprawa po ćwiczeniu | liczy metryki | pisze omówienie decyzji |

Bez internetu wywiad działa z listy pytań i gotowych odpowiedzi, a meldunki z szablonów. Rozkazy dowódcy pisane na czacie AI zamienia na polecenia dla silnika (np. „T2 przejdźcie do sektora C”). Gdy AI nie zrozumie rozkazu, zespół dopytuje, jak zrobiłby to człowiek.

## Scenariusze

Scenariusz to plik z miejscem, datą i godziną, pogodą, profilem zaginionego, faktami do wywiadu, dostępnymi zespołami oraz listą zdarzeń. Prowadzący może je edytować i tworzyć własne.

| Scenariusz | Miejsce | Czego uczy |
| --- | --- | --- |
| Senior z demencją, popołudnie | zapora Wapienica | szybka reakcja, wywiad, przeszukanie okolic cieku |
| Dziecko 6 lat, wieczór | las przy osiedlu | presja czasu, duża liczba ochotników, zabezpieczenie terenu |
| Grzybiarz, następny dzień | duży kompleks leśny | wieloetapowe poszukiwania, rotacja zespołów |
| Turysta, załamanie pogody | stok w Beskidach | ryzyko dla ratowników, decyzja o wstrzymaniu działań |
| Akcja nocna z dronem | otwarty teren i las | użycie termowizji, baterie, bezpieczeństwo nocne |
| Utrata łączności | głęboka dolina | przestawienie bazy, przekaźnik, tryb awaryjny SF9 |
| Duża akcja | kilka gmin | zewnętrzne zespoły przez kod QR, dziennik, wiele sektorów |

**Poziomy trudności:** od ćwiczenia z podpowiedziami (zespół sugeruje działania, czas można zatrzymać) po pełny realizm (czas rzeczywisty, błędy zespołów, brak podpowiedzi).

**Zdarzenia do wstrzyknięcia:** nowy świadek, telefon od rodziny, uraz ratownika, zgubiony zespół, zerwanie łączności, rozładowany dron, załamanie pogody, media na miejscu, fałszywy trop.

## Ocena i odprawa

Po ćwiczeniu MeSAR pokazuje odprawę (AAR): odtworzenie całej akcji na osi czasu z odsłoniętą drogą zaginionego i śladami wszystkich zespołów.

**Metryki:**

- czas do odnalezienia i stan zaginionego w chwili odnalezienia,
- skumulowane prawdopodobieństwo wykrycia w obszarze, gdzie faktycznie była osoba,
- czas od zgłoszenia do wysłania pierwszego zespołu,
- wykorzystanie zespołów (praca, dojazd, bezczynność, odpoczynek),
- bezpieczeństwo: urazy, przemęczenie, zespoły bez łączności dłużej niż ustalony limit,
- jakość dziennika: potwierdzone meldunki, czas reakcji na SOS i znaleziska.

**Momenty kluczowe:** silnik zaznacza chwile, w których inna decyzja najbardziej zmieniłaby wynik. Przykład: „o 15:10 pies w sektorze C skróciłby czas o około 40 min”. Wylicza to, odgrywając tę samą akcję z inną decyzją.

**Omówienie:** AI pisze krótkie podsumowanie co zadziałało, a co nie, oparte wyłącznie na metrykach z silnika. Wyniki trafiają do historii szkoleń dowódcy, widocznej dla prowadzącego.

## Program szkolenia

Program ma 7 modułów, od obsługi aplikacji do pełnej akcji. Każdy moduł trwa około 1–2 godzin i kończy się odprawą. Proponowany rytm to jedno ćwiczenie w miesiącu na dowódcę.

| Moduł | Temat | Scenariusz | Zaliczenie |
| --- | --- | --- | --- |
| 1 | Obsługa MeSAR dowódcy | prosty, z podpowiedziami | akcja założona, zespoły przyjęte i przydzielone |
| 2 | Wywiad i profil zaginionego | senior z demencją | kluczowe fakty zebrane w ciągu 15 min |
| 3 | Sektory i przydział zespołów | grzybiarz | pierwszy zespół w terenie w ciągu 20 min, sensowny dobór typów |
| 4 | Łączność awaryjna | utrata łączności | każdy zespół odzyskuje łączność, poprawne przejście w SF9 i powrót |
| 5 | Noc, pogoda, bezpieczeństwo | akcja nocna z dronem | brak urazu, decyzja o wstrzymaniu lub kontynuacji z uzasadnieniem |
| 6 | Duża akcja | wiele gmin, zespoły zewnętrzne | spójny dziennik, brak „zgubionych” zespołów |
| 7 | Egzamin | losowy, pełny realizm | wynik w ustalonym progu i omówienie z prowadzącym |

Progi zaliczeń to propozycja do ustalenia z dowódcami grupy.

## Etapy wdrożenia i decyzje

1. **S1 — silnik i jeden scenariusz:** teren z BDOT10k i modelu wysokości, ukryty zaginiony z profilem demencji, 2 typy zespołów AI, ramki MeSAR w trybie Ćwiczenie, oznaczenie na ekranach.
2. **S2 — realizm przeszukania:** wszystkie typy zespołów, szerokość przeszukania i prawdopodobieństwo wykrycia, zmęczenie, błędy zespołów, pogoda i światło.
3. **S3 — AI językowa:** wywiad z rodziną, meldunki i rozkazy na czacie, szablony offline.
4. **S4 — łączność:** model zasięgu LoRa i LTE — odłożone (opinia pod „Etap S2”); utrata łączności zespołu jako zdarzenie w S5.
5. **S5 — odprawa i panel prowadzącego:** odtwarzanie akcji, metryki, momenty kluczowe, wstrzykiwanie zdarzeń.
6. **S6 — tryb mieszany i biblioteka:** prawdziwi ratownicy razem z AI, 7 scenariuszy, historia szkoleń.

**Do decyzji:**

- Czy prosić autora SARIA o tryb testowy w API do ćwiczeń.
- Kto w grupie będzie prowadzącym i kto zatwierdza scenariusze.
- Progi zaliczeń modułów i czy wyniki mają być widoczne dla całej grupy.
- Czy w trybie mieszanym prawdziwi ratownicy używają radiów, czy tylko telefonów.

## Źródła

- [Koester, Stooksbury — zachowanie zaginionych osób z chorobą Alzheimera](https://dbs-sar.com/SAR_Research/WEM_article.htm)
- [Sweep Width Estimation for Ground Search and Rescue (DTIC)](https://apps.dtic.mil/sti/pdfs/ADA511593.pdf)
- [Szacowanie szerokości przeszukania z zasięgu wzroku — 10 eksperymentów](https://katalog.lib.cas.cz/KNAV/EdsRecord/edsair,edsair.doi.dedup.....9da8182edf4c5ed701d84c31a3a09da4)

## Etap S1 — zrobione 17.12.2026

**Gdzie:** Ustawienia → Demo i pokaz → „Ćwiczenie dowódcy — symulator z zespołami AI” (tylko dowódca, bez trwającej akcji).
Kod: `app/www/js/cwsim.js` (silnik, bez DOM — test `app/tests/cwsim.test.mjs`), `app/www/js/cwiczenie.js` (scenariusz, izolacja, zegar), interfejs w `app.js` (sekcja „ĆWICZENIE”), test przeglądarkowy `app/tests/cwiczenie_test.py`.

- **Scenariusz:** „Senior z demencją — zapora Wapienica” (postać fikcyjna), zgłoszenie 15:00, ostatnio widziany 95 min wcześniej, zmrok 15:50 (od S2), 6°C. Okno „Zgłoszenie” z faktami; w trybie z podpowiedziami przycisk „Wpisz zgłoszenie do wywiadu”.
- **Zaginiony:** droga z modelu wędrówki (`wedrowka.js`, nowa opcja `onStep`) na terenie z NMT i BDOT10k (paczka „Teren” / internet), bez terenu — teren uproszczony (las, płasko). Spośród 24 wirtualnych osób wybierana ta, która odeszła 350 m – 2,6 km (ziarno → powtarzalnie). Na drodze leży znalezisko (szary kaszkiet). Stan przy odnalezieniu: przytomna do 6 h, potem coraz gorzej.
- **Siły:** 4 grupy przyjeżdżają w 0., 12., 24. i 35. minucie (szybkie trójki GPR OSP i GOPR, tyraliery OSP Jaworze i JRG 1 PSP), każda z przedstawieniem (do zatwierdzenia) i wpisem w dzienniku. Z podpowiedziami — zatwierdzone i ułożone w zespoły od razu; pełny realizm — dowódca robi to sam, a zespoły czasem zgłaszają 100% pokrycia sektora, którego nie przeszły całego.
- **Zespoły AI:** po przydziale sektora (ramka SEKTOR z zespołem) idą do sektora (3,5 km/h × teren), meldują „Sprawdzanie sektora”, przeszukują: tyraliera (rodzaj 8 albo sektor obszarowy) pasami co (ludzie × 20 m) z prędkością 1,1 km/h, szybka trójka (rodzaj 7 albo sektor szybki) obwodem 15 m od granicy i przekątną z prędkością 2,6 km/h. Potem „Sektor zakończony”, „Powrót”, raport po powrocie (procent pokrycia) i „W gotowości” w bazie. Zmęczenie zwalnia marsz i obniża wykrywalność. Potwierdzają zadania i wiadomości, odpowiadają na apel. Pozycje co minutę czasu ćwiczenia.
- **Wykrycie:** krzywa zasięgu bocznego p(d) = exp(−π·d²/W²), W z `plan.js sweepW` (pokrycie terenu w miejscu osoby, noc, kategoria — demencja nie reaguje na wołanie), losowane raz na przejście ratownika w chwili największego zbliżenia. Sprawdzenie: jedno przejście tyraliery 6 os. co 20 m przez las → POD ok. 0,5 (teoria 1 − e^(−W/S) = 0,47).
- **Izolacja:** jak demo (atrapa transportu, łącze internetowe wyłączone na czas ćwiczenia, nic w eterze — sprawdza test), akcja „ĆWICZENIE — …” (w archiwum jako ćwiczenie). Wywiad i plan dowódcy odkładane na bok i przywracane po ćwiczeniu. Ramki ćwiczenia omijają sprawdzanie podpisu dowództwa (tworzy je aplikacja).
- **Czas:** pasek ĆWICZENIE (zegar scenariusza, czas od zgłoszenia, tempo ×1/×2/×5, pauza, Zgłoszenie, Prowadzący, Zakończ). „Prowadzący” po potwierdzeniu pokazuje na mapie zaginionego, jego drogę i znalezisko.
- **Odprawa:** po odnalezieniu (albo „Zakończ”): wynik, czas do pierwszego zespołu w sektorze, znalezisko, praca i czekanie zespołów, przebieg; „Pokaż na mapie” — droga zaginionego, ślady wszystkich ratowników, miejsce odnalezienia.
- **Poza S1 (następne etapy):** łączność z modelem zasięgu (S4), pies, dron, pogoda i noc (S2 — zrobione), AI językowa w wywiadzie i meldunkach (S3), panel prowadzącego, wstrzykiwanie zdarzeń i momenty kluczowe (S5), tryb mieszany z prawdziwymi ratownikami i biblioteka scenariuszy (S6). Stan ćwiczenia nie przeżywa odświeżenia strony. Ekrany TV pokazują „ĆWICZENIE” tylko w nazwie akcji.

## Etap S2 — zrobione 17.12.2026

Kod: `app/www/js/cwsim.js` (silnik), `app/www/js/cwiczenie.js` (scenariusz, dron w podglądzie BSP), odprawa w `app.js`. Testy: `app/tests/cwsim2.test.mjs` (w `npm test`), `app/tests/cwiczenie_test.py` (teraz też dron w podglądzie BSP).

- **Nowe siły w scenariuszu Wapienica:** BSP OSP Stare Bielsko (dron z termowizją, operator + obserwator, 15. min), zespół psa tropiącego (20. min), zespół psa rewirowego (30. min). Z podpowiedziami ułożone w zespoły „BSP”, „Pies tropiący”, „Pies rewirowy”.
- **Pies tropiący (rodzaj 9, albo pies przy sektorze nie-obszarowym):** idzie najpierw do PLS. Szansa podjęcia tropu = 0,92 − 0,1 × wiek śladu w godzinach (najmniej 0,08), × 0,55 w deszczu, × 0,8 przy wietrze > 10 m/s. Podjęty — idzie drogą zaginionego z odchyleniem ±8 m, trop urywa się po 50–100% znanej drogi, wtedy meldunek „pies stracił trop” i krąg 80 m. Niepodjęty — meldunek „pies nie podjął tropu” i krąg 120 m wokół PLS.
- **Pies rewirowy (rodzaj 10, albo pies w sektorze obszarowym/psim):** pasy co 70 m, 2 km/h; nos przy przewodniku: W = 50 m (× 0,6 przy bezwietrzu, × 0,5 przy wietrze > 10 m/s, × 0,8 w deszczu).
- **Dron (rodzaj 2):** pasy co 60 m, 25 km/h, 25 min lotu, potem powrót i wymiana baterii 5 min. Nie startuje w deszczu ani przy wietrze > 12 m/s (meldunek). Termowizja: W = 40 m × przenikalność pokrycia (las 0,25, młodnik 0,4, otwarte 1) × noc 1,3 / dzień 0,8 × deszcz 0,7, a przy hipotermii (stan 3) × 0,3. Trafienie to **punkt ciepła** (meldunek „punkt ciepła” z pozycją, kropka w obrazie kamery) — odnalezienie potwierdza zespół naziemny. W pełnym realizmie bywa fałszywy punkt ciepła (zwierzę). Pozycje drona idą do podglądu BSP jak z wtyczki DJI (`ĆW-BSP-n`, kamera IR, kadr i „obszar obejrzany” na mapie).
- **Światło i pogoda:** zmrok 15:50, potem marsz × 0,7 i W nocne z `plan.js sweepW`. Pogoda zmienia się według osi scenariusza (od 16:45 deszcz, wiatr 7 m/s, później 3°C) — deszcz × 0,9 prędkości. Zmiany i zmierzch w dzienniku ćwiczenia; na pasku ĆWICZENIE: dzień/noc, temperatura, wiatr, deszcz.
- **Zaginiony:** wychłodzenie liczone z czasu, temperatury, deszczu i wiatru (ok. 6 h do pogorszenia przy 6°C na sucho, krócej w deszczu) — stan przy odnalezieniu: dobry / wychłodzony, osłabiony / ciężki (hipotermia).
- **Zmęczenie i przerwy:** po 2 h przeszukania zespół melduje przerwę 15 min, potem wraca do sektora.
- **Błędy zespołów (pełny realizm):** zejście z sektora o ok. 50 m (15% przydziałów pieszych/tyralier/psa rewirowego, pokrycie rzeczywiste −30%), co trzeci meldunek statusu przychodzi 2–8 min później, fałszywe znalezisko (rękawiczka, 20% sektorów), zgłaszanie 100% pokrycia mimo braków.
- **Odprawa:** łączne POD w miejscu, gdzie był zaginiony (z wszystkich przejść zespołów), termowizja (czy i kiedy punkt ciepła na zaginionym, fałszywe punkty), fałszywe znaleziska, kiedy zapadł zmrok, w tabeli zespołów sposób pracy (też „nie podjął tropu”) i rzeczywiste pokrycie („zszedł z sektora”). W przebiegu kursywą zdarzenia, których dowódca w trakcie nie widział (błędy zespołów, fałszywe punkty ciepła).
- **Wydajność:** ramki z jednego kroku ćwiczenia dają jedno odświeżenie ekranu (wcześniej każde przedstawienie/pozycja przerysowywało mapę), dron najwyżej 4 pozycje na sekundę.

**S4 (łączność) — opinia 17.12.2026:** osobny symulator zasięgu LoRa/LTE nie jest teraz potrzebny. Po usunięciu SF9 nie ma trybu awaryjnego do ćwiczenia, a do planowania zasięgu są prawdziwe narzędzia (mapa pokrycia, analiza LOS). Wartość szkoleniowa łączności to „zespół chwilowo bez kontaktu” i „meldunek spóźniony” — opóźnione meldunki są już w S2, a wyłączenie zespołu z łączności na kilka–kilkanaście minut lepiej dodać jako zdarzenie wstrzykiwane przez prowadzącego w S5.

## Realizm ruchu — zrobione 17.12.2026

Kod: `app/www/js/cwteren.js` (teren dla symulatora, bez DOM), ruch w `cwsim.js`; ćwiczenie podaje silnikowi siatkę ok. 12 m z paczki „Teren” (BDOT10k + NMT), bez paczki — płaski las. Test: `app/tests/cwteren.test.mjs` (w `npm test`, na syntetycznym terenie).

1. **Trasa po terenie.** Dojście do sektora i powrót do bazy: A* po siatce o najkrótszym czasie, nie najkrótszej linii. Prędkość = rodzaj terenu (`teren.js WALK`) × funkcja Toblera (pod górę i stromo w dół wolniej). Woda i stoki ≥ 30° nie do przejścia. Przy planowaniu drogi i ścieżki ×1, otwarty teren ×0,85, las ×0,7, młodnik ×0,6, bagno ×0,5, ciek ×0,4, zabudowa ×0,35 — zespół wybiera drogę, nawet dłuższą, a w las wchodzi tam, gdzie musi.
2. **Każdy ratownik osobno.** Własne tempo (0,85–1,15), miejsce w linii (tyraliera co 20 m, pies rewirowy i przewodnik obok siebie, małe zespoły w kolumnie co 4 m). Odchylenie od miejsca w linii zmienia się powoli: ok. 1 m na otwartym, 3 m w lesie, 6 m w młodniku, na bagnie i w skałach. Miejsce w przeszkodzie — przesunięcie w bok do 18 m, a jak się nie da, ratownik czeka (dziura). Przeszkodę na drodze obchodzi (skręt do 105°), a gdy odstał o ponad 40 m za przeszkodą — idzie trasą obejścia. Doganianie do 2,2 km/h w tyralierze. Kotwica linii zwalnia, gdy ktoś odstaje o ponad 10 m, staje przy 25 m (czeka na najwolniejszego); po 3 min czekania rusza wolniej, a maruder dogania.
3. **Pasy wzdłuż poziomic.** Kierunek z uśrednionego spadku w sektorze (średnia z podwojonego kąta, żeby grzbiet się nie znosił); przy nachyleniu < 3° — wzdłuż dłuższego boku. Odcinek pasa przez przeszkodę zastąpiony obejściem (A*). **Pokrycie** liczone z rzeczywistych pozycji ratowników na siatce 10 m (tyraliera: pas 2 × 10 m wokół każdego, pies rewirowy 2 × 35 m, dron 2 × 30 m; woda poza mianownikiem) — dziury za stawem i w gęstwinie obniżają procent w odprawie i w dzienniku.
4. **Szybka trójka po ścieżkach.** Punkty charakterystyczne w sektorze co ≥ 35 m: drogi i ścieżki, cieki, brzegi wód i cieków, skraj bagna, skały; kolejno od najbliższego, połączenia przez przeszkody obejściem. Mniej niż 4 punkty — jak dawniej obwód i przekątna.
5. **Ślad jak z GPS.** Pozycja w ramce POS = prawdziwa + wolno zmienny błąd (2 m na otwartym, 4 m w lesie, zmiana w ok. 2 min), w lesie 5% pozycji ze skokiem 15–40 m (dokładność 25 m). Postoje 1–3 min (picie, odpoczynek, zgranie linii) średnio co 40 min przeszukania, oprócz przerwy po 2 h. Ślady w odprawie to te same pozycje co minutę, które widział dowódca. Wykrywanie liczy się z prawdziwej pozycji.

Prędkości przeszukania bez zmian (tyraliera 1,1 km/h, szybka trójka 2,6 km/h, pies rewirowy 2 km/h), mnożone przez teren pod kotwicą (prędkość marszu / 4 km/h, 0,25–1,2). Dron lata po prostej.
