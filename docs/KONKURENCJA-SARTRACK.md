# SAR TRACK (sartrack.pl) — przegląd panelu, 2.12.2026

Źródło: panel jednostki OSP Stare Bielsko (konto administratora jednostki), wersja panelu 2.7.1, instrukcje `/pomoc/panel` i `/pomoc/app`.
Na koncie nie było żadnej akcji, więc widoki akcji (mapa, zespoły, sektory, planowanie, historia) znamy z instrukcji i konfiguracji, nie z działania na żywo.
Niczego nie zmieniano. To własne streszczenie, bez kopiowania treści.

## Co to jest
- System sztab (przeglądarka) + aplikacja ratownika. Android: aplikacja natywna (APK / Google Play, 3,2 MB, automatyczne aktualizacje). iPhone: strona w przeglądarce, GPS tylko przy otwartej aplikacji i włączonym ekranie.
- **Tylko internet.** Bez zasięgu dane czekają w telefonie. Sami piszą: nie zastępuje łączności radiowej.
- Technika (z ekranu konfiguracji): PHP 8.4 / Laravel, Leaflet, kafelki OpenStreetMap + Esri + Geoportal; interwał GPS 3 s; „GPS nieaktualny” po 60 s; „utrata łączności” po 300 s.
- Tempo: cztery wersje aplikacji Android w dniach 29–30.11.2026. Projekt jest świeży i szybko rośnie.
- Publiczna lista zgłoszeń z głosowaniem (`/zgloszenia`): na 2.12 tylko 2 pozycje (granice administracyjne, nazwy ulic).

## Układ panelu
Dashboard · Aktywne akcje · Archiwum · Mapa operacyjna · Zespoły · Sektory · Planowanie · Lokalizatory · Zgłoszenia terenowe · Komunikator · Historia GPS · Akcje spontaniczne · Raporty · Użytkownicy i uprawnienia · Konfiguracja systemu.
Górny pasek: wybór bieżącej akcji, przełącznik Panel / Koordynator / Tablica, stan połączenia, zegar, Pomoc (F1, opis bieżącego ekranu + wyszukiwarka), lista skrótów.
Dwa osobne widoki: `/koordynator` (mapa na cały ekran z paskiem czatu i licznikami) i `/tablica` (kafle zespołów na telewizor: zielona/pomarańczowa/czerwona ramka).

## Funkcje, których MeSAR nie ma (kandydaci do backlogu)
| # | Funkcja | Jak to działa u nich | Ocena dla MeSAR |
|---|---|---|---|
| 1 | **Lokalizator SMS osoby zaginionej** | Link SMS-em (albo skopiowany), osoba klika „Wyślij moją lokalizację”; fioletowy znacznik z okręgiem dokładności, alarm jak SOS, „Wyślij zespół” od najbliższego; link wygasa po 3 dniach; treści SMS edytowalne, limit miesięczny | Wysoka wartość. Stronę mamy (gość), brak bramki SMS; wersja „skopiuj link” możliwa od ręki |
| 2 | **Kamery / monitoring do sprawdzenia** | Punkt z właścicielem, kierunkiem i kątem widzenia, godzinami, terminem zabezpieczenia nagrań (pulsuje, gdy pilne), statusem; wydruk listy dla Policji; wynik tworzy obserwację | Łatwe: nowy rodzaj punktu + termin + wydruk |
| 3 | **Obserwacje „widziany tutaj”** | Punkt z godziną i kierunkiem ruchu; kolejne łączą się w trasę obserwacji; „Ustaw jako LKP”, „Sektor wokół”, pierścienie 250 m–2 km | Łatwe/średnie |
| 4 | **Statusy punktów** | nowy → sprawdzany → potwierdzony / wykluczony, z historią i zdjęciami; „Wyślij zespół” (lista od najbliższego) | Średnie |
| 5 | **Akcja spontaniczna** | Ratownik zakłada akcję bez sztabu (identyfikator typu WILK-4821 + QR), sztab w promieniu 40 km od remizy ją przejmuje z historią; „To nie nasz sztab” | Średnie; u nas wymaga serwera (bez internetu radiem już się widzimy) |
| 6 | **Odtwarzanie historii GPS** | Suwak czasu, oś dla każdego zespołu (ruch / postój / brak danych), klawisze | Średnie; ślady mamy |
| 7 | **Typy zespołów z ikonami** | pieszy, pies, dron, quad, łódź, konny, PSP, Policja; telefon może zaproponować nazwę i typ | Łatwe |
| 8 | **Tablica synoptyczna + panel koordynatora** | Osobne adresy na drugi monitor / telewizor | Łatwe/średnie |
| 9 | **Dashboard z kafli** | Układy na koncie, szablony, eksport JSON | Niski priorytet |
| 10 | **Lokalizatory zewnętrzne** | Garmin inReach (MapShare), Traccar/OsmAnd, APRS (aprs.fi); ślad 12 h | Średnie; APRS i Traccar pasują do nas |
| 11 | **Kontrola „czy OK?”** | Telefon pyta co X minut, brak odpowiedzi = alarm | Mamy czuwak (bezruch) — można dodać pytanie okresowe |
| 12 | **SOS do najbliższych zespołów** | Po SOS powiadamia 2/4/wszystkie najbliższe zespoły z odległością i „Prowadź” | U nas SOS idzie do wszystkich po radiu; „Prowadź do SOS” warto sprawdzić |
| 13 | **Geofencing sektora** | Sygnał przy wyjściu poza sektor (tolerancja 25 m, 3 punkty) | Łatwe |
| 14 | **Zmiany (okresy operacyjne)** | Cele, bezpieczeństwo, łączność, pogoda; migawka stanu; wydruk przekazania zmiany | Średnie |
| 15 | **Role i audyt** | Role na jednostkę lub jedną akcję z datą wygaśnięcia (gość z Policji), obserwator, dziennik audytowy, logowanie dwuetapowe | Średnie |
| 16 | **Reguły akcji** | Czy zespoły widzą inne zespoły, wymuszenie dźwięków, rysopis udostępniany zespołom tylko po zaznaczeniu | Łatwe |
| 17 | **Narzędzia mapy** | Azymut i odległość, współrzędne w DMS / UTM / PUWG 1992 z kopiowaniem, pomiar powierzchni | Łatwe |
| 18 | **Drony** | Nalot na obszar, zdjęcia z pozycją z EXIF, oznaczanie wykryć | U nas Remote ID na żywo; zdjęcia EXIF do rozważenia |
| 19 | **Kamery publiczne** | Warstwa kamer (Windy + kamery jednostki za zgodą właściciela) | Niski/średni |
| 20 | **Skróty klawiszowe** | Konfigurowalne, wspólne dla jednostki | Niski |
| 21 | **Własne typy punktów** | Do 20 na jednostkę (np. „Szlaban – klucz u leśniczego”) | Łatwe |
| 22 | **Ważne miejsca jednostki** | Remiza, druga baza, lądowisko, punkt czerpania wody — stałe, start mapy nowej akcji | Łatwe |

## Co mamy podobnie
Zespoły na żywo, sektory z pokryciem i lukami (u nich próg 90% i bufor 15 m), SOS z potwierdzeniem, komunikaty z potwierdzeniem, zgłoszenia ze zdjęciem, karta zadania A4, raport PDF, GPX, pierścienie wokół LKP, POA/POD (u nich liczone w systemie metodą Bayesa; u nas liczy SARIA), dołączanie kodem QR, mapy offline (u nich pakiety mbtiles wgrywane ręcznie przez jednostkę).

## Gdzie MeSAR ma przewagę
- **Radio LoRa/MeshCore:** pozycje, meldunki, SOS, apel, sektory i zadania bez internetu. To jedyna zasadnicza różnica i oni jej nie mają.
- **Natywna aplikacja iOS** (GPS w tle); u nich iPhone działa tylko z włączonym ekranem.
- Sprzęt: companion z ekranem i przyciskiem SOS bez telefonu, repeater na wozie, odbiornik Remote ID dronów.
- Ortofotomapa i topo GUGiK na własnym serwerze, obiekty OSM dla planisty, IMGW, model wychłodzenia, profile ISRID, integracja z SARIA.
