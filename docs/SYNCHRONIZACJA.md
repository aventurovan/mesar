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

## Etap 2 — równoczesna edycja (do zrobienia)
1. Zmiany jako operacje na rekordach (sektor, zespół, zadanie, punkt, wpis dziennika, pole wywiadu) z czasem i urządzeniem; łączenie
   „ostatni zapis rekordu wygrywa”, dziennik jako suma wpisów. Serwer: Durable Object konta z WebSocketem (jak pokój akcji).
2. Wpisywanie zmian bez przeładowania strony: funkcje „odśwież z magazynu” dla `sar.js` (A.*), wywiadu i planu.
3. Nadawanie: urządzenia bez radia wysyłają polecenia przez urządzenie prowadzące (jak dziś zastępca dowódcy, `deputyOp`); automaty
   (alarmy, auto-zatwierdzanie, ponowienia, goście) działają tylko na prowadzącym. Prowadzenie = urządzenie z radiem; przejęcie automatyczne
   po podłączeniu radia.
4. Pozycje i ślady na urządzeniach bez radia: z pokoju akcji (internet) albo przekazywane przez prowadzącego.

## Etap 3 — serwer bazy bez internetu (do zrobienia)
Kopia stanu konta na serwerze bazy (`/auth/state` lokalnie, w kopii kont), praca w sieci wozu bez internetu, wyrównanie z chmurą po
powrocie sieci (wersje + operacje z etapu 2).

## Etap 4 — kilku dowódców
Podgląd i przejmowanie prowadzenia między różnymi kontami (dowódca, zastępca) — po etapie 2.
