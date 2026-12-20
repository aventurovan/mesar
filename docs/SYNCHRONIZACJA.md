# Synchronizacja akcji między urządzeniami dowódcy

Decyzje (20.12.2026): stan akcji może leżeć w chmurze (zaszyfrowany); odblokowuje go samo konto dowódcy; cel — równoczesna praca
jednego dowódcy na laptopie, tablecie i telefonie, na żywo, przez `api.mesar.pl` i `local.mesar.pl`.

## Skąd problem
Stan dowódcy (akcja, wywiad, plan, sektory, zespoły, zadania, dziennik, klucz kanału) leży w przeglądarce — `localStorage` i IndexedDB —
osobno dla każdego adresu i urządzenia. `app.mesar.pl` na telefonie i `local.mesar.pl` na komputerze nic o sobie nie wiedziały.

## Etap 1 — zrobiony 20.12.2026: stan na koncie, jedno urządzenie prowadzi
- Serwer: `server/src/auth.js`, tabele `ustate` (jeden wiersz na konto: wersja, czas, urządzenie, opis, treść) i `ukey` (klucz konta).
  `GET /auth/state/meta`, `GET /auth/state`, `POST /auth/state { base, dev, label, body, take?, force? }`. Tylko dowódca i admin.
  Odpowiedź 409 `not_lead` (prowadzi inne urządzenie) albo `stale` (w chmurze jest nowsza wersja).
- Treść szyfruje przeglądarka (AES-GCM) kluczem konta z serwera; w tabeli leży szyfrogram. Serwer ma klucz, więc technicznie może
  odczytać dane — to świadoma decyzja („samo konto dowódcy”).
- Aplikacja: `app/www/js/stan.js` (zbieranie, szyfrowanie, zapis, odczyt) i sekcja „stan akcji na koncie” w `app.js` (`stanTick` co 12 s).
  Zakres danych jak w pliku „Przekazanie zmiany” (`collectState` / `applyState` w `handover.js`): bez ustawień urządzenia, sesji, PIN-u.
- Role: **prowadzi** urządzenie, które ostatnie zapisało albo przejęło; zapisuje stan co ok. 12 s przy planowaniu i co 45 s w akcji
  (końcówki śladów co 5 min). Pozostałe **podglądają**: nie nadają (`setTxGate` w `sar.js` — bramka na `tx()` i na transporcie) i nie
  zapisują na konto. Nagłówek: „Konto ✓ gg:mm” albo „Podgląd · prowadzi … · Przejmij prowadzenie”.
- Wczytanie na urządzeniu podglądającym = wpisanie stanu i przeładowanie strony: samo przy starcie, samo przy pustym urządzeniu, samo
  przed startem akcji, gdy urządzenie nie jest dotykane 20 s; w trakcie akcji tylko znacznik „są nowsze dane” (ramki z sieci i tak dochodzą).
- Konflikt (na urządzeniu są dane, których nie ma na koncie): okno z wyborem „Wczytaj z konta” / „Zostaw to, co tutaj”.
- Tryb demo i ratownik: bez synchronizacji. Bez internetu: nic się nie psuje, zapis wraca po powrocie sieci.
- Testy: `app/tests/stan_konta_e2e.py` (dwie przeglądarki + `wrangler dev`), `app/tests/przeniesienie_planu_test.py` (plik z hasłem).

### Dlaczego jeszcze nie „wszyscy edytują naraz”
Dwa równocześnie nadające urządzenia dowódcy (oba z numerem 0) wysyłałyby zdublowane polecenia: różne kody zatwierdzeń, podwójne
potwierdzenia meldunków, podwójne ponowienia zadań, ten sam licznik ramek. Stan jest też zapisywany całymi kluczami (np. wszystkie sektory
razem), więc dwie edycje naraz nadpisywałyby się. Etap 1 daje bezpieczne przesiadanie się i podgląd na żywo; równoczesną edycję — etap 2.

## Etap 2 — zrobiony 20.12.2026: równoczesna edycja z kilku urządzeń konta
Pliki: `app/www/js/zmiany.js` (rekordy, cień, łączenie), sekcja „etap 2” w `app.js`, `sar.js` (`reloadState`, `setTxRelay`, `txRelayed`, `auto`),
serwer `POST /auth/rec` w `server/src/auth.js` (tabele `urec`, `udev`, `ulead`). Test: `app/tests/zmiany_e2e.py`.

- **Rekordy.** Stan dowódcy (te same klucze `mesar.*` co w etapie 1) jest dzielony na rekordy: mapy (`sectors`, `teams`, `tasks`, `points`,
  `approved`, `txq`, `wt:<akcja>`) → rekord na pozycję; `log` → rekord na wpis; `chat:<akcja>` → rekord na wiadomość; obiekty (`wywiad`, `rules`,
  `roster`, `clueMeta`, `celePts`…) → rekord na pole; reszta → rekord na klucz. Ustawienia widoku (zakładka, warstwy, układ pulpitu, styl mapy,
  liczniki ramek — lista `LOCAL` w `zmiany.js`) zostają na urządzeniu.
- **Cień.** Urządzenie trzyma w `mesar.stanSh` skróty rekordów uzgodnionych z serwerem (`r`), kursor (`since`), epokę i czasy zmian lokalnych
  (`p` — zapamiętywane także bez sieci). Wysyła tylko rekordy, które różnią się od cienia.
- **Łączenie.** Ostatni zapis rekordu wygrywa (czas z urządzenia skorygowany do zegara serwera; serwer przycina czas do „teraz + 2 s”). Dwie osoby
  zmieniające różne sektory / zespoły / pola wywiadu nie nadpisują się; ten sam rekord — zostaje późniejsza zmiana. Zmiana zrobiona bez sieci
  wchodzi po powrocie sieci ze swoim czasem, więc nie cofa nowszych zmian innych urządzeń.
- **Na żywo.** Po zapisie urządzenie „szturcha” pozostałe przez pokój WebSocket (`/ws?room=SHA-256('mesar-konto-rec:' + klucz konta)`, treść
  bez danych); te od razu pobierają rekordy. Bez WebSocketu — odpytywanie co 5 s (z WebSocketem kontrolnie co 20 s). Zmiany wchodzą do pamięci
  bez przeładowania strony (`reloadState`, odświeżenie wywiadu, czatu, czasu pracy); ekran przerysowuje się, gdy nikt akurat nie pisze w polu.
  Start albo koniec akcji na innym urządzeniu i zmiana kanału = przeładowanie aplikacji (czysty start).
- **Dziennik.** Każde urządzenie, które słyszy ramki, zapisuje własne wpisy; przy łączeniu ten sam wpis (ten sam nadawca, rodzaj, kod, treść
  w odstępie do 2 min) zostaje raz — wcześniejszy.
- **Nadawanie.** Ramki w eter wysyła jedno urządzenie („nadaje”, `ulead` na serwerze). Pozostałe wykonują polecenia dowódcy lokalnie (stan
  od razu widać), a ramkę odkładają do kolejki `txq` (rekord stanu); urządzenie nadające wysyła ją raz (`txRelayed`: zadanie dostaje numer
  ramki i ponowienia, apel — licznik odpowiedzi). Typy przekazywane: SEKTOR, STATUS SEKTORA, ZADANIE, ZESPÓŁ, PUNKT, ZATWIERDZENIE, APEL,
  UPRAWNIENIA, PING, NAZWA, KONIEC SOS, DRON. Polecenie starsze niż 10 min nie jest nadawane (wpis w dzienniku).
  Automaty (potwierdzenia meldunków, auto-zatwierdzanie, puls, ogłoszenia, ponowienia zadań, automatyczny apel, polecenia zastępców) działają
  tylko na nadającym — w `sar.js` oznaczone `auto(...)` i `follower()`.
  Start akcji z urządzenia, które nie nadaje = to urządzenie przejmuje nadawanie. Koniec akcji — tylko z nadającego.
  Przejęcie: przycisk „Przejmij” w nagłówku; samo, gdy do urządzenia podłączono radio, a nadające go nie ma. Przy przejęciu licznik ramek +1000.
- **Nagłówek.** „Na żywo · N urządz. · nadajesz” albo „Na żywo · nadaje: … · Przejmij” (+ „czeka: n” dla poleceń w kolejce, „nie odpowiada”,
  gdy nadające milczy ponad 90 s); „Konto: brak połączenia” bez sieci (edycja działa dalej, zmiany wejdą po powrocie).
- **Pierwsze spotkanie urządzenia z kontem.** Puste urządzenie wczytuje konto samo. Urządzenie z innymi danymi akcji niż na koncie pyta:
  „Wczytaj z konta” albo „Zostaw to, co tutaj” (to drugie zastępuje stan konta — nowa epoka, pozostałe urządzenia wczytują od zera).
- **Migawka z etapu 1** (`/auth/state`) zostaje jako kopia zapasowa i nośnik śladów: zapisuje ją tylko urządzenie nadające, co minutę.
- **Szyfrowanie.** Treść każdego rekordu szyfruje przeglądarka kluczem konta (AES-GCM). Serwer widzi nazwy rekordów (np. `sectors␁3`,
  `wywiad␁opis`, znaczniki czasu wpisów dziennika) i szyfrogram; klucz konta leży na serwerze (decyzja „samo konto dowódcy”).

### Poprawka 20.12.2026 po południu — urządzenia równorzędne, chmura najpierw
Decyzja użytkownika: dowódca pracuje na kilku urządzeniach jednocześnie BEZ przełączania; wszystko w chmurze, serwer bazy pobiera kopię
i jest tylko zapasem na czas bez internetu (jak LoRa).
- **Bez „nadaje / Przejmij”.** Każde urządzenie konta wysyła polecenia dowódcy samo, swoim łączem (radio albo internet) — `tx()` w `sar.js`.
  Tylko automaty (potwierdzenia meldunków, auto-zatwierdzanie, puls, ogłoszenia, ponowienia zadań, automatyczny apel, polecenia zastępców)
  działają na jednym urządzeniu (`ulead`), które wybiera serwer: zmiana, gdy dotychczasowe milczy ponad 25 s albo nie ma radia, a pytające ma.
  Dowódca tego nie widzi i nic nie klika (`setAutoGate`, `ZM.lead`). Kolejka `txq` została jako zapas dla urządzenia bez żadnego łącza.
  Nagłówek: tylko „Na żywo · N urządz.”.
- **Numery ramek.** Gdy konto ma więcej niż jedno urządzenie, każde używa własnej „ścieżki” numerów (reszta z dzielenia przez 8 wg
  identyfikatora urządzenia, `setSeqSlot`), żeby dwa urządzenia dowódcy nie wysłały ramki z tym samym numerem.
- **Mapa.** Błąd z pierwszej wersji: po każdej zmianie z innego urządzenia ekran był przebudowywany w całości (`render(true)`), więc mapa
  w Planie / na Mapie traciła kafle i kręgi. Teraz zmiany wchodzą zwykłym odświeżeniem (`reloadState` → `change`), bez przebudowy mapy.
- **Serwer bazy: chmura najpierw.** `local.mesar.pl/auth/rec` idzie prosto do chmury, gdy serwer bazy ma internet (sesja z chmury, limit 4 s);
  lokalna kopia (`rekordy.db`) odpowiada tylko bez internetu. Odpowiedź niesie `src` („chmura” / „baza”); aplikacja trzyma osobny kursor
  dla każdego (`since`, `sinceB`), a rekordy z serwera wpisuje tylko wtedy, gdy są nowsze od znanych — to samo pobrane drugi raz nic nie psuje.
  Przy zmianie serwera urządzenie wysyła mu komplet swoich rekordów z ich czasami. Kopia w bazie z niższą epoką niż urządzenie jest pomijana
  do czasu wyrównania. Lustro bazy z chmurą działa jak dotąd (2–15 s).
- Testy: `zmiany_e2e.py` (m.in. stałość mapy, wysyłka własnym łączem, samoczynne przejście automatów), `lustro_bazy_test.py`.
  Uwaga do testów: `wait_for_function` Playwrighta nie czeka na funkcje `async` — używać pomocnika `wf()`.

### Ograniczenia etapu 2
- Pozycje ratowników, alarmy i lista oczekujących na zatwierdzenie nie są rekordami — urządzenie widzi je, gdy samo słyszy ramki (radio albo
  internetowy pokój akcji). Urządzenie bez radia i bez internetu do pokoju akcji widzi plan, zespoły, dziennik, ale nie ruch na mapie.
- Warstwy użytkownika zostają na urządzeniu, na którym powstały (archiwum akcji — patrz niżej — jest na koncie).
- Dwie osoby piszące jednocześnie w TYM SAMYM polu wywiadu: zostaje późniejszy zapis całego pola.
- Stara wersja aplikacji na którymś urządzeniu (nieodświeżona) działa po staremu (migawka) i nie widzi zmian na żywo.

## Etap 3 — zrobiony 20.12.2026: serwer bazy bez internetu
Pliki: `serwer-bazy/auth/rekordy.py` (kopia rekordów w SQLite `/opt/mesar/data/auth/rekordy.db`, ten sam algorytm co w chmurze),
`serwer-bazy/auth/auth.py` (`POST /auth/rec` obsługiwany lokalnie), chmura `POST /auth/rec/mirror` (nagłówek `x-baza-token`, ten sam token co
kopia kont). Test: `app/tests/lustro_bazy_test.py`.

- (Zmienione tego samego dnia — patrz „chmura najpierw” wyżej.) Urządzenia pod `local.mesar.pl` synchronizują się przez chmurę, a przez serwer
  bazy tylko bez internetu (własna numeracja zmian).
- Wątek „lustro” w `mesar-auth` wymienia rekordy z chmurą: co 2 s, gdy ktoś w wozie pracuje (i od razu po zmianie), inaczej co 15 s.
  Rekordy idą z oryginalnym czasem i urządzeniem, więc wynik łączenia jest ten sam po obu stronach; tak samo „kto nadaje” i lista urządzeń.
- Klucz konta baza dostaje z chmury przy pierwszym lustrze (leży w `rekordy.db`). Zanim to nastąpi, `/auth/rec` w bazie odpowiada 503.
- Zastąpienie stanu („Zostaw to, co tutaj”) to nowa epoka: strona z wyższą epoką wygrywa, druga czyści swoje rekordy i bierze całość.
- Aplikacja pokazuje „Na żywo · tylko w wozie”, gdy baza od ponad 30 s nie wymieniła się z chmurą.
- Przy okazji poprawka: `auth.py` obcinał treść żądań do 64 kB, więc zapis większej migawki (`/auth/state`) z `local.mesar.pl` kończył się
  błędem — limit dla `/auth/rec` i `/auth/state` to teraz 4 MB.
- Migawka `/auth/state` i ślady nadal idą tylko przez chmurę (bez internetu nowe urządzenie w wozie dostanie plan i dziennik, bez śladów).

## Archiwum akcji na koncie — zrobione 20.12.2026
Pliki: `app/www/js/archsync.js`, `archive.js` (`putArchive`), serwer `GET/POST /auth/arch`, `GET /auth/arch/item?k=` (tabela `uarch`).
Test: `app/tests/archiwum_konta_e2e.py`.

- Każda ZAKOŃCZONA akcja z zakładki „Akcje” idzie na konto jako jedna paczka: gzip + AES-GCM kluczem konta w przeglądarce (do 1,8 MB po
  spakowaniu; przy większej ślady są rozrzedzane). Paczka = to, co archiwum: nazwa, czasy, sektory, zespoły, zadania, punkty, dziennik,
  ślady, współrzędne LKP — bez wywiadu.
- Pozostałe urządzenia konta pobierają akcje w tle (od najnowszej) do własnego IndexedDB, więc archiwum działa potem także bez sieci.
  Uzgodnienie: 8 s po starcie aplikacji, co 5 min i przy wejściu w zakładkę „Akcje”.
- Akcje, które leżały tylko w jednej przeglądarce, wysyłają się same przy pierwszym uruchomieniu nowej wersji na tym urządzeniu.
- Usunięcie akcji usuwa ją na wszystkich urządzeniach konta (znacznik usunięcia na serwerze). Nowszy zapis wygrywa; zakończona akcja nie jest
  zastępowana niezakończoną kopią z innego urządzenia. Pokaz („demo”) i trwająca akcja nie są wysyłane. Limit: 400 akcji na konto.
- Serwer bazy przekazuje `/auth/arch` do chmury (wymaga internetu); bez internetu archiwum uzgodni się po powrocie łącza.

## Etap 4 — kilku dowódców
Wspólna akcja między różnymi kontami (dowódca, zastępca, drugi dowódca): do zrobienia. Wymaga klucza akcji dzielonego między kontami
i uprawnień na serwerze; dziś każde konto ma własny stan.

## Dwie karty tej samej przeglądarki (20.12.2026, noc)

Dwie karty pod tym samym adresem dzielą `localStorage`, identyfikator urządzenia (`stanDev`) i cień synchronizacji, ale każda ma własny stan w pamięci. Karta ze starym stanem nadpisywała zmiany drugiej: zakończona akcja „wracała”, nowo utworzona znikała w karcie, w której ją utworzono.
Poprawka (`app.js`): nasłuch zdarzenia `storage` — zmianę zapisaną przez inną kartę wczytujemy tą samą drogą co zmianę z innego urządzenia konta (`zmApplied`; start / koniec akcji → przeładowanie tej karty). Klucze tylko tego urządzenia (`zmIsLocal`) są pomijane. Test: `app/tests/dwie_karty_test.py`.
Druga część poprawki (ta sama noc): karta, która dowiedziała się o starcie / końcu akcji (z innej karty albo z innego urządzenia konta), przeładowuje się po ok. 1 s. W tym czasie każde zdarzenie (ramka z radia, zegar) zapisywało jej stary stan z pamięci — zakończona akcja wracała także między urządzeniami. `sar.js`: `freezeState()` wstrzymuje zapis stanu do przeładowania; wołane od razu przy zdarzeniu `storage` dla klucza `action` i w `zmApplied` przy zmianie akcji.
Trzecia część (ta sama noc) — **znacznik zakończonej akcji** `actEnded { id, at }`: zapisywany przy „Zakończ akcję” i synchronizowany jak reszta stanu. Rekord `action` jest jeden i wygrywa w nim ostatni zapis, więc karta w tle albo urządzenie, które jeszcze nie wiedziało o końcu, zapisywało akcję z powrotem (zmierzone na żywo: powrót po 15 s, zapisany przez urządzenie „serwer bazy”). Teraz: `save()` nie zapisuje akcji o numerze ze znacznika (`sar.js`, `endedId`, zdarzenie `actionGone` → przeładowanie), `zmApplied` i nasłuch `storage` kasują taką akcję ponownie. Nowa akcja ma inny numer.

Czwarta część (ta sama noc, główna przyczyna „akcja wraca po kilku–kilkunastu sekundach”) — **migawka z etapu 1 nadpisywała rekordy**. Urządzenie nadające zapisuje co ok. 60 s migawkę całego stanu (`/auth/state`, kopia zapasowa i nośnik śladów). Po każdym przeładowaniu strony (a start / koniec akcji gdzie indziej zawsze kończy się przeładowaniem) pierwsze `stanTick` szło jeszcze ścieżką etapu 1, bo `ZM.on` ustawia się dopiero po pierwszym uzgodnieniu rekordów: urządzenie nienadające widziało na koncie „nowszą” migawkę, wczytywało ją (`stanLoad` → `applyState(replace)`) i przeładowywało się jeszcze raz. Migawka miała do minuty — była w niej jeszcze trwająca akcja i stary znacznik `actEnded`. Następne uzgodnienie rekordów wysyłało te stare dane jako NOWE zmiany, więc akcja wracała na wszystkich urządzeniach i kartach, a znacznik końca cofał się do poprzedniej akcji. Zapis z nocy (akcja „Test przez internet”): koniec 23:34:50, powrót akcji i starego znacznika 23:34:54 (local) / 23:34:55 (app).
Poprawka (`app.js`, `stanTick`): urządzenie, które już zna rekordy konta (`zmKnown()`, czyli ma epokę w cieniu `stanSh`), nigdy nie wczytuje migawki — migawkę tylko zapisuje urządzenie nadające. Migawkę wczytuje wyłącznie urządzenie zupełnie nowe (bez epoki). Test: `app/tests/migawka_test.py` (lokalny `wrangler dev :8788`; na starym kodzie pada: „akcja wróciła na B po 1.5 s”).
