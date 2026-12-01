# MeSAR a SIRON i SARIA: czego brakuje dowódcy

Przegląd paneli 1.12.2026: SIRON (poszukiwania.org, konto GPR OSP Stare Bielsko) i SARIA (test.saria.one, wersja beta v2026.11.18).
Notatka opisuje **funkcje**. Teksty, dane osobowe i kod tych systemów nie są kopiowane.

## SIRON: panel koordynacyjny

| Obszar | SIRON | MeSAR teraz | Propozycja |
|---|---|---|---|
| Zespoły | dowolna liczba, typ (pieszy, quad, dron, pies), jednostka (OSP/PSP/WSP), kilka sektorów na zespół, telefon, komentarz, czas w statusie | stałe Z1/Z2, ratownicy R1–R6, 1 sektor | **zespoły dynamiczne**: zmiana protokołu (ID 1–250, przydział sektora po numerze zespołu zamiast maski bitowej) |
| Punkty | obiekty z promieniem i polem widzenia (sztab, dom, pustostan) | brak (tylko znaleziska) | ramka PUNKT (nazwa, typ, promień) do zespołów |
| Sektory | edycja, powierzchnia, historia, status | rysowanie do 5 narożników, status | import z GPX/SARIA, historia zmian |
| Wywiad | profile z pytaniami do wywiadu (demencja, dziecko, depresja, samobójstwo, psychoza, ChAD, ADHD, ciało w wodzie) | profile ISRID, wskazówki | lista pytań do wywiadu na profil (własne opracowanie) |
| Pogoda | IMGW, BSP (wiatr na wysokościach, oblodzenie), prognoza, przetrwanie (hipotermia) | ✅ IMGW, BSP, prognoza; przetrwanie — decyzja dowódcy | model czasu do hipotermii bez „procentu przeżycia” |
| Warstwy: teren | BDL (oddziały, turystyka, zakazy, obwody łowieckie, drzewostany, formy własności), ambony, BDOT10k, Corine, sozologiczna, KINA adresy, pikietaż dróg, szczyty, szlaki OSM, NMT: nachylenie, ekspozycja, warstwice, miejsca niebezpieczne, zagłębienia, hipsometria | ✅ BDL ×3, hydranty, cieniowanie, topo, orto, KIEG | NMT: nachylenie/warstwice/hipsometria, szlaki OSM, obwody łowieckie |
| Warstwy: inne | radar IMGW, stacje IMGW, pożary (FIRMS, FWI, obszary spalone), powódź (ISOK), kolej PLK (przejazdy, linie), lotnictwo (PANSA UAV/SORA, strefy, drone-tower, przeszkody, OpenAIP) | radar RainViewer | **PANSA strefy UAV** (dla drona), przejazdy kolejowe |
| Drony | ATAK/TAK, DJI Enterprise (Cloud API), pole widzenia kamery | ✅ Remote ID przez ESP32 (bez internetu) | pole widzenia kamery z wysokości drona |
| Lokalizacja zaginionego | LOC-ME: link SMS ustala pozycję telefonu | brak | po uruchomieniu domeny (wymaga serwera i strony) |
| Trackery | Teltonika, TAK | radia MeshCore | — |
| Komunikator | czat sztabu | wiadomość do wszystkich (12 znaków) | czat przez internet (po domenie) |
| Raport | punkty, sektory z ha, odprawa zespołów, log zdarzenia, raport multimediów | ✅ raport HTML + GPX, zadania, znaleziska ze zdjęciami | log decyzji dowódcy |

## SARIA: planowanie akcji (asystent)

- Planowanie od miejsca ostatniego widzenia (PLS) i czasu. Promień „confinement” = prędkość profilu × czas (percentyl). Strefy rdzenna ≤50%, rozszerzona ≤75% i dalej.
- Sektory wzdłuż rzek, dróg i obszarów leśnych z OSM, priorytet wg typu sektora × profilu, klin w kierunku celu.
- Wywiad pogłębiony (dom, sklep, praca, poprzednie odnalezienie) zmienia sektory.
- Zeszyt obserwacji (świadek, monitoring, ślad) przesuwa punkt startu planu. Jest dziennik decyzji i zegar od ostatniego widzenia z progiem profilu.
- Moduł GSM (sektory BTS) i analiza AI online.
- **Eksport: GPX, JSON, raport PDF, CSV.** Na tym oprzemy integrację.

### Integracja SARIA → MeSAR (plan)
1. Dowódca planuje w SARIA, potem „Eksport GPX” albo „Pobierz JSON”.
2. W MeSAR (Wywiad lub Sektory) wybiera „Import planu SARIA”. Wczytują się PLS (ostatnie znane miejsce), punkty (dom, praca, koncentracja), strefy jako kręgi i sektory.
3. Sektory upraszczane do 5 narożników idą przez radio do zespołów. Pełny kształt zostaje u dowódcy i w internecie.
4. Odwrotnie: znaleziska i ślady z MeSAR eksportujemy do GPX, a dowódca wczytuje je w SARIA jako obserwacje.

**Decyzja (1.12.2026):** planowania nie budujemy w MeSAR. Rozwija je SARIA, a my się z nią łączymy. Propozycja API dla autorów SARIA jest w `docs/SARIA-API.md`.
