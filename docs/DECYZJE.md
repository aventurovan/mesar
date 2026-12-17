# Ustalenia projektowe MeSAR

Stan na 30.11.2026.

## Zakres
- System dla **grupy poszukiwawczej OSP**: 6 ratowników z jednego wozu (2 trójki) + dowódca w wozie.
- Skupiamy się na **własnej obsadzie**. Inne służby dostają tylko **panel na żywo do podglądu**.
- Nazwa projektu i aplikacji: **MeSAR** (Mesh + SAR). Firmware: **MeSAR RPT**.
- Kolorystyka aplikacji: **wariant A – Noc**: czarne tło, ostrzegawczy żółty (#FFD400) jako akcent, biały tekst, SOS czerwony (#FF2D2D), wysoki kontrast bez przezroczystości, przyciski min. 60 px.
- Tryb dzienny: **wariant B – Dzień**: białe tło, czarny tekst, akcent strażacka czerwień (#D7261E). Przełączanie automatyczne wg wschodu/zachodu słońca dla pozycji GPS albo ręczne. Ekran SOS ciemny w obu trybach.
- Szczegóły aplikacji dowódcy: do ustalenia po rozmowie z OSP.

## Aplikacja
- Budowana na bazie **MeshSpeed** (Capacitor). Ratownicy mają różne telefony: Android i iPhone.
- Funkcje wzorowane na SIRON (poszukiwania.org): statusy zespołów, statusy i kolory sektorów, pokrycie terenu z lukami, punkty-znaleziska, prowadzenie do punktu, wywiad.
- Przewagi nad SIRON: pełny offline przez mesh, potwierdzenia (ACK), iPhone, alarm braku sygnału, apel.

## Sieć
- **Główna: sieć SF6** (MeshCore Południe) z **regionem SAR**.
- ~~**Awaryjnie: preset SF9**~~ — **usunięty 15.12.2026** (decyzja Pawła: zbyt ryzykowny; radia zawsze na SF6). Dawniej: (869,432 MHz / 62,5 kHz / SF9 / CR 4/5), przełączany ramką dowódcy. Przełączają się **tylko** radia companion ratowników i RPT na samochodzie; repeatery SF6 Południe nie (ustalone 6.12.2026) — na SF9 łączność idzie bezpośrednio i przez RPT samochodu.
- Odrzucone: osobny preset na stałe (SF6 + region SAR daje zasięg całej sieci).
- Sąsiednie sieci: Polska SF8 (869,618 / 62,5 / SF8 / CR8), Słowacja SF7, Meshtastic EU_868 (869,525 / BW250).
- Stałe punkty: **repeatery OSP off-grid** + istniejące **wysokie punkty sieci**. Montaż przy remizach: bez problemu.
- Przy montażu obok bramek PSP (SOiA, Milesight UG67): rozsunąć anteny (pionowo 2–3 m).
- Telemetria repeaterów (bateria, ładowanie): we własnym firmware dla wszystkich RPT, po wydaniu MeshCore 1.19.

## Ruch w trybie akcji
- Companiony ratowników: **tylko SAR**.
- Auto: **tylko SAR**.
- Stałe repeatery OSP: SAR z priorytetem, obcy ruch maks. 2%/h (adaptacyjnie mniej).
- Wysokie punkty sieci: SAR z priorytetem, obcy ruch bez limitu.

## Sprzęt
- Ratownik: telefon + **Seeed Wio Tracker L1 Pro** (nRF52840, SX1262, GPS L76K, OLED 1,3", BLE).
- Companion + RPT na **wszystkich** companionach (wygaszanie powtórek ogranicza ruch).
- Pies tropiący: L1 Pro w trybie beacon.
- Wóz: repeater na maszcie (10–15 km, w dolinach mniej) + companion dowódcy + tablet + LTE.

## Internet
- Tylko przez **bramkę LTE w wozie**.
- **Bez MQTT.**

## Bezpieczeństwo
- Prywatny kanał akcji.
- Ramki sterujące podpisane Ed25519 przez dowódcę, zamknięta lista poleceń. Zrobione 17.12.2026 (firmware 0.15.0): podpisane AKCJA i ZATWIERDZENIE, jeden klucz dowództwa grupy (nie klucz radia), szczegóły w PROTOKOL-SAR.md rozdz. 5.
- Dane osobowe zaginionego usuwane po zamknięciu akcji. Do radiów idzie tylko punkt bazowy i nazwa akcji.

## Do ustalenia z OSP
- ~~Konfiguracja RX2 bramek SOiA~~ — ustalone 6.12.2026: tryb SF9 na 869,432 MHz nie przeszkadza SOiA (potwierdził Paweł).
- ~~Które stałe punkty przełączają się na SF9~~ — ustalone 6.12.2026: **żadne**. Repeatery sieci SF6 Południe zostają na SF6 i działają jak zwykle. Na SF9 przechodzą tylko radia companion ratowników i RPT na samochodzie (MeSAR RPT).
- ~~Wywiad: jakie pola i profile osób zaginionych~~ — ustalone 6.12.2026: pola wywiadu i profile osób zaginionych bierzemy z SARIA (MeSAR ich nie definiuje).
- ~~Promienie pokrycia i rozmiary sektorów~~ — 6.12.2026 przyjęty standard światowy (do korekty przez grupę):
  - **Promienie:** pierścienie odległości ISRID (R. Koester, „Lost Person Behavior”) — 25/50/75/95% odnalezionych, według profilu osoby i terenu (Beskidy = góry strefy umiarkowanej); w aplikacji: warstwa „Kręgi ISRID”, app/www/js/isrid.js.
  - **Sektor:** obszar dla jednego zespołu na 4–6 h, ok. 0,25 mi² = 0,4 km² = **40 ha** (szkolenia SAR w USA: NASAR, Alpine Rescue, ASRC). W aplikacji: podpowiedź przy rysowaniu i „duży” powyżej 80 ha (stała SEG_HA w app.js).
  - Granice sektorów po elementach widocznych w terenie (drogi, potoki, grzbiety), nie prostokąty.
- Szczegóły aplikacji dowódcy.

## Uczestnicy akcji i dostęp (ustalenia 1.12.2026, zbudowane)

Trzy rodzaje uczestników:

1. **Telefony z wozu: „Ratownik 1” … „Ratownik 6”.** Stałe urządzenia grupy, stały numer w sieci 1–6. Admin paruje telefon raz (jednorazowy kod), logowanie pamiętane bez końca, odłączenie w panelu kont. Do nazwy można dopisać imię osoby, która akurat go ma.
2. **Członkowie grupy na prywatnych telefonach.** Konto imienne (e-mail + hasło), logowanie odnawiane przy połączeniu z internetem, działa w terenie bez sieci.
3. **Osoby z zewnątrz do pomocy przy większych akcjach.** Bez instalowania aplikacji i bez konta — przez przeglądarkę.
   - Dowódca wyświetla na ekranie, drukuje albo wysyła (SMS/komunikator) **kod QR akcji**.
   - Osoba podaje: imię, **numer telefonu (obowiązkowy)**, jednostkę/grupę (OSP …, PSP, Policja, GOPR, PCK, inna).
   - Dowódca zatwierdza, potem przydziela zespół i sektor.
   - Łączność tylko przez internet + GPS telefonu (przeglądarka na iPhonie nie połączy się z radiem).
   - **Nie dostają klucza kanału grupy** — ich ramki idą przez serwer osobnym pokojem akcji, a dowódca łączy oba światy.
   - Okrojone funkcje: mapa z własnym sektorem i punktami akcji, własny ślad, SOS, meldunek/znalezisko ze zdjęciem, prowadzenie do punktu, karta zadania. Bez pozycji innych zespołów, bez wywiadu i danych zaginionego poza rysopisem, bez eksportu.
   - Dostęp wygasa przy „Zakończ akcję” (najpóźniej po 24 h); dowódca może odebrać dostęp pojedynczej osobie w każdej chwili.

Wspólne:
- **Numer telefonu obowiązkowy dla wszystkich** (członkowie w koncie, goście przy dołączeniu); widzi go tylko dowódca i raport.
- **Zgłoszenie i zatwierdzenie:** każde urządzenie zgłasza się do akcji (radiem i internetem), dowódca widzi listę „Oczekujące”, zatwierdza (kod zatwierdzenia idzie radiem i internetem), potem przypisuje zespół i sektor. Przełącznik „zatwierdzaj automatycznie” na duże akcje. Niezatwierdzeni są na mapie szarzy, ich meldunki osobno.
- Dane osobowe gości (imię, telefon) usuwane razem z danymi akcji po jej zamknięciu i eksporcie raportu.

## GPS telefonu do radia (5.12.2026)
- Telefon przekazuje radiu (M1, Wio) swoją pozycję przez Bluetooth (`sar_pos`, firmware 0.11.0), żeby funkcje liczone w radiu działały, gdy radio nie widzi nieba. Pozycja z telefonu ma pierwszeństwo, gdy jest świeża (≤ 20 s) i dokładna (≤ 50 m); inaczej GPS radia.

## Nazewnictwo: ślad, znalezisko, trop (4.12.2026)
- **Ślad** (ślady) — tylko zapis trasy GPS (np. „Moje ślady”, eksport GPX, ślady na mapie).
- **Znalezisko** — to, co zgłasza ratownik: przycisk na mapie, „Znalezisko…” w Meldunkach, meldunek 0x03 w radiu (dawniej „Ślad / przedmiot”).
- **Tropy** — u dowódcy zbiorcza oś czasu: znaleziska ratowników + świadkowie, kamery, pies wpisane przez dowódcę.
- „Ślady stóp” zostają jako rodzaj znaleziska.

## Transport ramek: GRP_DATA (10.12.2026)
- Ramki SAR idą przez radio jako **GRP_DATA** kanału akcji (typ danych FF50–FF5F, zakres testowy MeshCore) zamiast tekstu „§” + base64url. Powód: krótsze pakiety (POZYCJA −22%, MELDUNEK −32% czasu nadawania), mniejsza zajętość kanału SF6/SF9. Pomysł z cotygodniowego przeglądu nowości SAR.
- **Bez przełącznika** — od razu wszystko na nowo (Paweł, 10.12.2026): aplikacja i firmware companion 0.13.0 wysyłają tylko GRP_DATA; odbiór dawnego tekstu zostaje jako zabezpieczenie.
- Numer próby ponowienia w typie danych + bitach 6–7 bajtu typu (inaczej sieć odrzuca ponowienia jako duplikaty).
- Rejestracja własnego numeru typu danych w MeshCore — nie teraz (zostajemy w zakresie testowym).

## Własne planowanie poszukiwań i symulator (12–13.12.2026)
- **Własny moduł planowania w MeSAR** (zmienia wcześniejsze ustalenie, że strefy i POA liczy tylko SARIA). Autor SARIA zgodził się, żeby wzorować się na SARIA; MeSAR pisze własny kod, bez kopiowania SARIA ani SAR TRACK 1:1.
- W ustawieniach dowódcy **Źródło planu**: MeSAR / SARIA / SARIA z zapasem. W akcji zawsze jedno aktywne źródło; zmiana wymaga PIN-u i trafia do dziennika.
- Plan: docs/PLANOWANIE.md (z porównaniem SARIA i SAR TRACK z 13.12.2026).
- **Symulator szkoleniowy** (tryb Ćwiczenie) z zespołami AI, jak najbardziej realistyczny — osobna opcja MeSAR. Plan: docs/SYMULATOR.md. Publiczna gra odrzucona.

## Nagłówek aplikacji (15.12.2026)
- Makieta: https://claude.ai/artifact/8mKRmdkwr4G73hP7su9L15 — Paweł zaakceptował **wariant A**.
- Po lewej logo **MeSAR** („SAR” w kolorze akcentu), dalej „Akcja 2026/14 · nazwa akcji”, pod spodem czas akcji i kropki **Radio** / **Internet** (zielona = jest, żółta = słabo / łączy, czerwona = brak). Zamiast „SF6 · kanał”.
- Zakładki jako przyciski; aktywna: jasnożółte tło, żółty napis (noc). W motywie dziennym jasnożółte tło i ciemny napis.
- Numer akcji: rok / kolejna akcja w tym roku, liczony w laptopie dowódcy przy „Rozpocznij akcję” (demo bez numeru). Ratownicy numeru nie dostają (nie ma go w ramkach radia) — u nich „MeSAR · czas akcji”.

## Do zrobienia później
- **ThinkNode M5 (Elecrow) jako companion SAR**: firmware MeSAR companion (jak dla Wio Tracker L1 Pro) na ThinkNode M5 — Paweł kupuje urządzenie (1.12.2026). Sprawdzić wariant MeshCore dla M5, GPS, przycisk SOS, ekran.

- **ThinkNode M1 zamiast M5 (2.12.2026):** Paweł kupił ThinkNode M1 (nRF52840, e-papier). Firmware `MeSAR-Companion-ThinkNodeM1` dodany (ekran `ui-m1`), czeka na test na urządzeniu.
- Serwer w bazie: **Lenovo ThinkCentre M75q G2** (Ryzen 3 5300GE, 16 GB, NVMe, Ubuntu Server) — decyzja 7.12.2026. **Obsługuje też aplikację MeSAR** (ta sama aplikacja, lokalnie, bez internetu). **Zasilanie: 230 V przez UPS.** Raspberry Pi tylko jako terminale przy telewizorach. Plan: docs/serwer-bazy/.
