# Aplikacja MeSAR: ekrany i przepływ pracy

Makieta: artefakt „MeSAR – makieta” w Claude.

## Ratownik (telefon)

1. **Start i dołączenie:** stan radia (L1 Pro, bateria, sieć, GPS, przekaźnik, czy słychać wóz), karta „Nowa akcja od dowódcy” → Dołącz. Kafle AKCJA / MOJE ŚLADY / USTAWIENIA. Na Androidzie ostrzeżenie o optymalizacji baterii.
2. **Mapa w terenie:** własna pozycja i ślad, pozostali ratownicy, wóz, sektor z pokryciem, szybkie przyciski (Ślad, Wsparcie, Meldunek…) i **SOS**.
3. **Status i meldunek:** status zespołu (W gotowości / Sprawdzanie sektora / Powrót / Praca zakończona), duży przycisk **ODNALEZIONO**, kafle meldunków, krótki opis, lista ostatnich meldunków ze stanem ACK.
4. **Prowadzenie do punktu:** strzałka kierunku, odległość, azymut; punkty akcji (wóz, znaleziska, miejsca niedostępne); „Oznacz punkt w moim miejscu”.
5. **Znalezisko:** przycisk „Ślad” na mapie albo „Znalezisko…” w Meldunkach → rodzaj (odzież, przedmiot, ślady stóp, świadek, wskazanie psa, ślady pobytu, inne), opis do 12 znaków, opcjonalnie zdjęcie (zmniejszone do ok. 30 kB, idzie tylko internetem; bez zasięgu czeka w kolejce).
6. **Zadanie i raport z sektora:** karta od dowódcy (rodzaj, priorytet, cel, godzina powrotu) w Meldunkach i jednej linii na mapie; po zakończeniu „Raport z sektora…”: przeszukane %, warunki, liczba znalezisk, uwagi, opcjonalnie status „Powrót”.
7. **Czuwak:** podczas „Sprawdzania sektora” brak ruchu i dotyku przez 10–30 min → pytanie „Wszystko w porządku?”, bez odpowiedzi w 60 s → SOS (brak ruchu). Włączany w Ustawieniach.
8. **SOS:** alarm aktywny, licznik kolejnego nadania, pozycja, przyczyna; odwołanie przez przytrzymanie 3 s.

### Jak działa ratownik
1. Przed wyjazdem: L1 Pro naładowany i sparowany, optymalizacja baterii wyłączona.
2. Dowódca ogłasza akcję: **Dołącz do akcji**.
3. Dojście na sektor: status **Sprawdzanie sektora**.
4. Nawigator trójki trzyma kierunek i odstęp od poprzedniej linii, boczni idą obok.
5. Znalezisko: **Meldunek → Ślad / przedmiot**. Pozycja dołącza się sama, czekaj na potwierdzenie dowódcy.
6. Koniec sektora: **Sektor zakończony**, czekaj na przydział.
7. Zagrożenie: **SOS** (przytrzymaj 2 s albo przycisk na L1 Pro). Odwołanie: przytrzymaj 3 s.
8. Apel: telefon odpowiada sam.
9. Powrót: status **Powrót**, przy wozie **Praca zakończona**.

## Dowódca (tablet / laptop)

Zakładki: Wywiad · Mapa · Zespoły · Sektory · Zadania · Znaleziska · Pokrycie · Warunki.

1. **Wywiad:** osoba zaginiona (kryptonim, wiek, ubiór, zdrowie, telefon do przekazania Policji), profil ISRID (13 grup: demencja, dzieci wg wieku, grzybiarz, turysta, myśliwy, osoba w kryzysie, autyzm…), teren górzysty/płaski, **pierścienie 25/50/75/95%** wokół ostatniego znanego miejsca (albo własne promienie), wskazówki „gdzie szukać”, zgłaszający, nr zdarzenia, obsada. „Utwórz akcję i wyślij do zespołów”. Kręgi widać też na mapie akcji (przycisk „Kręgi ISRID”).
   - Wartości ISRID (Koester, *Lost Person Behavior*, 2008, strefa umiarkowana) są w `app/www/js/isrid.js` i są **orientacyjne** — do sprawdzenia przez grupę z podręcznikiem.
2. **Mapa akcji:** obsada z alarmami (SOS, brak sygnału, bateria, hopy), mapa z sektorami i pozycjami, dziennik, wiadomość do wszystkich, **Apel**, przełącznik **Tryb awaryjny SF9**.
3. **Zespoły (dowolna liczba):** kryptonim, rodzaj (pieszy, pies, dron, quad, konny, łódź), jednostka (OSP/PSP/policja), telefon, komentarz.
   - Ratownicy z radiem są wybierani z listy słyszanych w sieci (numer + kryptonim z ramki PRZEDSTAWIENIE). Osoby bez radia wpisuje się jako liczbę.
   - Do zespołu można przypisać kilka sektorów. Status zespołu z radiem przychodzi z telefonów, a zespołu bez radia ustawia się strzałkami.
   - Ratownik nie wybiera zespołu sam: ma numer w sieci (losowy, do zmiany w Ustawieniach) i kryptonim, a zespół przydziela dowódca.
   Dawny opis: **Zespoły i sektory:** tabela zespołów (kryptonim, typ, sektor, nawigator, skład, status, ostatnio słyszany, komentarz, przydział), sektory nieprzypisane, tablica statusów sektorów.
4. **Nowy sektor:** rysowanie wielokąta, podział obszaru, import GPX, nazwa, powierzchnia w ha, podpowiedź rozmiaru (~5 ha na trójkę w trudnym lesie, do 20 ha dla drona), 6 statusów, przydział zespołu, wysyłka (maks. 5 narożników przez radio).
5. **Zadania:** karta zadania dla każdego sektora: rodzaj przeszukania, priorytet, cel (do 18 bajtów przez radio), godzina powrotu, uwagi na odprawę (tylko wydruk). „Wyślij zadanie” → potwierdzenia od ratowników ✓. Raport po powrocie z POD ≈ %×skuteczność; status sektora ustawia się sam. „Drukuj kartę” → A4 z narożnikami sektora, opisem zaginionego i polami na raport.
6. **Znaleziska:** rejestr numerowany jak na mapie: rodzaj, kto, kiedy, sektor, odległość od ostatniego znanego miejsca, zdjęcie (gdy doszło internetem), ocena: do sprawdzenia / ważne / odrzucone. Wszystko trafia do raportu końcowego.
7. **Hipotermia (Warunki):** szacunek, kiedy temperatura głęboka może spaść do 35 / 32 / 28 °C. Bierze pod uwagę wiek, masę, wzrost, płeć, ubranie (clo), przemoczenie, alkohol/leki, teren, godziny w ruchu i od zaginięcia oraz pogodę godzinową z Open-Meteo (48 h wstecz i 72 h naprzód). Pokazuje wykres. **Bez „procentu przeżycia”**: wynik mówi o pilności i sprzęcie, nie jest podstawą do zakończenia poszukiwań. Model: `app/www/js/hypo.js`.
8. **Kontrola czasu:** pasek alarmów pod zakładkami: **brak kontaktu** z ratownikiem po ustalonym progu (Zespoły → 5/10/15/20/30 min) i **spóźniony powrót** zespołu bez raportu. Sygnał dźwiękowy co 30 s do przyjęcia; „Wywołaj” wysyła „<kryptonim> odezwij”.
8. **Pokrycie i raport:** promień wykrywania 2–100 m, zakres czasu, pokrycie per sektor, **luki na czerwono**, „Luki jako nowy sektor do ponownego”, „Zakończ akcję · raport PDF + GPX”.

### Jak działa dowódca
1. Wywiad: dane zaginionego, ostatnie znane miejsce i czas, profil. Utwórz akcję.
2. Podziel teren na sektory: ok. 5 ha na trójkę w trudnym lesie, do 20 ha dla drona.
3. Zespoły: przypisz sektor każdej trójce.
4. Mapa: pozycje, ostatnio słyszany, alarmy SOS i brak sygnału.
5. Apel co 30–60 min.
6. Pokrycie: czerwone luki oznacz Do ponownego przeszukania.
7. Udostępnij służbom link tylko do podglądu.
8. Koniec: Zakończ akcję, raport PDF i GPX.

## PIN dowódcy

Przełączenie roli na **Dowódca (wóz)** wymaga PIN-u (Ustawienia → Kim jestem → Rola). Domyślny PIN testowy: **7896**. Dowódca zmienia go w Ustawieniach przyciskiem „Zmień PIN dowódcy”. Po trzech błędnych próbach rola zostaje bez zmian.

PIN chroni przed przypadkowym przełączeniem telefonu ratownika na dowódcę. Jest zapisany w telefonie (jako skrót SHA-256), więc nie zastępuje podpisu ramek sterujących Ed25519, który dojdzie w firmware MeSAR RPT.
