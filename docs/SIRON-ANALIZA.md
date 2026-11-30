# SIRON: analiza funkcjonalna

SIRON (poszukiwania.org, autor Błażej Busza) to darmowy system koordynacji poszukiwań używany przez Policję, PSP, OSP i grupy SAR. Poniżej, co robi i co z tego bierzemy do MeSAR. Przejmujemy **funkcje i nazewnictwo znane strażakom**, nie wygląd.

## Aplikacja mobilna (Android)
- Wysyła co 3 s: współrzędne, czas, kryptonim, SOS, baterię, dokładność GPS. Wymaga internetu; bez zasięgu buforuje i dosyła później.
- Menu: AKCJA, MOJE ŚLADY, USTAWIENIA (duże kafle, wysoki kontrast). Stałe ostrzeżenie o optymalizacji baterii.
- Funkcje: podgląd innych uczestników, rysowanie trasy, SOS z powtarzanym alarmem dźwiękowym u wszystkich, podgląd przydzielonych sektorów, wiadomości z głośnym powiadomieniem, punkt z kierunkiem i odległością, kryptonim, tryb ukryty, udostępnianie baterii.

## Panel koordynatora (web)
- Menu: Strona główna, **Wywiad**, Mapa, Zespoły, Komunikator, Raport, Ślady, GPS, **Zdarzenia**, Opcje.
- Mapa: lista zespołów, punktów i sektorów; sektory nazywane np. A-01, B-02; punkty z opisem („Śpiwór”, „bagno”, „Miejsce niedostępne pieszo”).
- **Zespoły:** tabela (kryptonim, sektor, nawigator, liczba osób, telefon, status, komentarz, aktualizacja), typy zespołów (pieszy, pies, quad), statusy: W gotowości, Sprawdzanie sektora, Powrót, Praca zakończona. Pod tabelą: sektory nieprzypisane, tablica statusów sektorów, liczba zespołów w statusach.
- **Sektory:** kolory wg przeznaczenia (niebieski – woda, czerwony – do przeszukania, żółty – do ponownego, zielony – przeszukany, jasnoniebieski – dron/śmigłowiec, czarny – zakaz wejścia), import GPX, powierzchnia w ha.
- **Historia i pokrycie:** punkty, ścieżki lub pokrycie z promieniem 2–100 m; luki bez pokrycia widoczne na czerwono.
- Warstwy WMS (cieniowanie, BDOT10k), hydranty, drogi pożarowe, IMGW.

## Metodyka (z artykułu „Co potrafi SIRON”, Przegląd Pożarniczy)
- Podstawowa jednostka: **szybka trójka**. Jedna osoba z telefonem trzyma kierunek i odstęp od poprzedniej linii, dwie idą po bokach.
- Sektor: ok. **5 ha** dla trójki w trudnym lesie, do **20 ha** dla drona.

## Co bierzemy do MeSAR
- Statusy zespołów i kolory sektorów 1:1 (znane słownictwo).
- Tabela zespołów + sektory nieprzypisane + tablica statusów.
- Pokrycie z regulowanym promieniem i lukami na czerwono.
- Punkty-znaleziska z podpisem, prowadzenie do punktu.
- Zakładki Wywiad i Zdarzenia (dziennik).
- Ostrzeżenie o optymalizacji baterii na Androidzie.

## Gdzie MeSAR jest inny
- Działa **offline przez mesh** (dowódca widzi zespoły bez GSM).
- Potwierdzenia (ACK) meldunków i SOS, apel, alarm braku sygnału.
- Android i iPhone.
- Pozycja przez radio co 30–60 s (nie co 3 s); gęsty ślad synchronizowany później.
