# Propozycje rozwoju MeSAR (2.12.2026)

Zasada: nie kopiujemy cudzych systemów. Bierzemy rozwiązania sprawdzone na świecie i dokładamy to, czego czysto internetowe systemy nie zrobią: radio LoRa, własny sprzęt, dane, które już mamy (OSM, mapy na serwerze, SARIA).
Stan: **1 (lokalizator) i 4 (tablica tropów) zrobione 2.12.2026** — opis w `APLIKACJA.md`; w 4 brakuje jeszcze „trop jako propozycja do SARIA” (czeka na v0.3 kontraktu). Reszta to lista do decyzji Pawła. Nakład to szacunek.

| # | Propozycja | Na czym polega | Co jest nasze / lepsze | Nakład |
|---|---|---|---|---|
| 1 | Lokalizator zaginionego „rozmowa” | Link (SMS z własnego telefonu, później bramka) → strona w przeglądarce wysyła pozycję | Dwukierunkowo: przyciski „ranny / nie mogę iść / słyszę was”, polecenia od dowódcy, bateria i dokładność; pozycja idzie radiem do zespołów | mały |
| 2 | Nasłuch telefonu / zegarka zaginionego | Odbiornik ESP32 (ten od dronów) szuka urządzeń Wi-Fi/Bluetooth osoby | Tryb „szukaj urządzenia” u ratownika lub na dronie, pozycja radiem do dowódcy. Ograniczenia: losowe adresy telefonów, zasięg dziesiątki metrów; do testu w terenie i sprawdzenia prawnego | średni |
| 3 | Ostrzeżenia liczone w radiu | Wyjście poza sektor, okresowe „czy OK?”, SOS z kierunkiem dla najbliższych zespołów | Działa bez internetu i bez wyciągania telefonu | średni |
| 4 | Tablica tropów | Jedna oś czasu: obserwacje, świadkowie, pies, znaleziska, nagrania; status i wiarygodność | Potwierdzony trop jednym kliknięciem jako propozycja do SARIA | średni |
| 5 | Kamery z automatu | Kamery z OSM z warstwy na serwerze + termin zabezpieczenia nagrań + wydruk dla Policji | Dowódca nie nanosi ich ręcznie; ratownik może dodać brakującą | mały |
| 6 | Mieszkańcy jako pomocnicy | Plakat z QR: „sprawdziłem posesję”, „mam kamerę”, obserwacja | Mapa sprawdzonych posesji; zgłoszenia jako niepotwierdzone tropy. Wymaga przemyślenia RODO i moderacji | średni |
| 7 | Akcja bez sztabu bez internetu | Pierwsi ratownicy tworzą grupę samym radiem; dowódca przejmuje podpisaną ramką | Nie wymaga serwera ani zasięgu | duży |
| 8 | Znaczniki LoRa (pies, quad, łódź) | Mały nadajnik widoczny na mapie jak ratownik | Bez abonamentu; ślad psa liczony do pokrycia z własną szerokością | średni |
| 9 | Odtwarzanie akcji i przekazanie zmiany | Suwak czasu, pokrycie w czasie, miejsca utraty łączności; automatyczne przekazanie zmiany; alert zmęczenia | Mapa „gdzie brakowało radia” podpowiada, gdzie postawić przekaźnik | średni |
| 10 | Meldunek głosem | Mowa → tekst → krótka ramka radiowa z pozycją | Do sprawdzenia rozpoznawanie mowy bez internetu na telefonach jednostki | mały–średni |
| 11 | **Cele i trasy** (planowanie od końca) | Lista możliwych punktów końcowych: cele z wywiadu SARIA + obiekty OSM pod profil; trasy po ścieżkach OSM od miejsca zaginięcia do celu; zadania „sprawdź cel”, „przejdź trasę od celu”, „obstaw rozwidlenia”; punkty decyzyjne na trasie | Trasy po drogach zamiast samych kręgów; cele i zadania idą radiem. **Nie liczy POA** — tylko geometria. Przed startem pytanie do SARIA o podział ról (issue #1). Trasy tak dobre jak ścieżki w OSM → ręczna poprawka przez dowódcę | średni |

Sugerowana kolejność: 1, 5, 4 (dużo za mało pracy) → 11 (po odpowiedzi SARIA) → 3 → 2 (po teście w terenie).

Kontekst: `docs/KONKURENCJA-SARTRACK.md` (przegląd innego systemu). Pomysł 11 jest odpowiedzią na metody „planowania od końca” i „hipotetycznego punktu końcowego” prezentowane przez inną grupę — znamy je tylko z dwóch zdań opisu, budujemy własne narzędzie.
