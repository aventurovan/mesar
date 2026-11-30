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
- **Awaryjnie: preset SF9** (propozycja 869,432 MHz / 62,5 kHz / SF9 / CR 4/5), przełączany ramką dowódcy.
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
- Ramki sterujące podpisane Ed25519 przez dowódcę, zamknięta lista poleceń.
- Dane osobowe zaginionego usuwane po zamknięciu akcji. Do radiów idzie tylko punkt bazowy i nazwa akcji.

## Do ustalenia z OSP
- Konfiguracja RX2 bramek SOiA (kanał i SF), zanim zatwierdzimy SF9 na 869,432 MHz.
- Które stałe punkty zostają repeaterami SF6.
- Wywiad: jakie pola i profile osób zaginionych.
- Promienie pokrycia i rozmiary sektorów używane przez grupę.
- Szczegóły aplikacji dowódcy.
