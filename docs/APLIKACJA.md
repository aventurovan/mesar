# Aplikacja MeSAR: ekrany i przepływ pracy

Makieta: artefakt „MeSAR – makieta” w Claude.

## Ratownik (telefon)

1. **Start i dołączenie:** stan radia (L1 Pro, bateria, sieć, GPS, przekaźnik, czy słychać wóz), karta „Nowa akcja od dowódcy” → Dołącz. Kafle AKCJA / MOJE ŚLADY / USTAWIENIA. Na Androidzie ostrzeżenie o optymalizacji baterii.
2. **Mapa w terenie:** własna pozycja i ślad, pozostali ratownicy, wóz, sektor z pokryciem, szybkie przyciski (Ślad, Wsparcie, Meldunek…) i **SOS**.
3. **Status i meldunek:** status zespołu (W gotowości / Sprawdzanie sektora / Powrót / Praca zakończona), duży przycisk **ODNALEZIONO**, kafle meldunków, krótki opis, lista ostatnich meldunków ze stanem ACK.
4. **Prowadzenie do punktu:** strzałka kierunku, odległość, azymut; punkty akcji (wóz, znaleziska, miejsca niedostępne); „Oznacz punkt w moim miejscu”.
5. **SOS:** alarm aktywny, licznik kolejnego nadania, pozycja, przyczyna; odwołanie przez przytrzymanie 3 s.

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

Zakładki: Wywiad · Mapa · Zespoły · Sektory · Pokrycie.

1. **Wywiad:** osoba zaginiona (kryptonim, wiek, ubiór, zdrowie, telefon do przekazania Policji), profil, ostatnie znane miejsce i czas, zgłaszający, nr zdarzenia, obsada. „Utwórz akcję i wyślij do zespołów”.
2. **Mapa akcji:** obsada z alarmami (SOS, brak sygnału, bateria, hopy), mapa z sektorami i pozycjami, dziennik, wiadomość do wszystkich, **Apel**, przełącznik **Tryb awaryjny SF9**.
3. **Zespoły i sektory:** tabela zespołów (kryptonim, typ, sektor, nawigator, skład, status, ostatnio słyszany, komentarz, przydział), sektory nieprzypisane, tablica statusów sektorów.
4. **Nowy sektor:** rysowanie wielokąta, podział obszaru, import GPX, nazwa, powierzchnia w ha, podpowiedź rozmiaru (~5 ha na trójkę w trudnym lesie, do 20 ha dla drona), 6 statusów, przydział zespołu, wysyłka (maks. 5 narożników przez radio).
5. **Pokrycie i raport:** promień wykrywania 2–100 m, zakres czasu, pokrycie per sektor, **luki na czerwono**, „Luki jako nowy sektor do ponownego”, „Zakończ akcję · raport PDF + GPX”.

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
