# Małe ekrany 3,5" w bazie (24.12.2026)

Trzy ekrany dotykowe Guition JC3248W535 (ESP32-S3 N16R8, 480 × 320). Łączą się przez Wi-Fi bazy z serwerem bazy, internet nie jest potrzebny.

## Wgranie programu
1. Pobierz `MeSAR-Ekran35-JC3248W535-<wersja>.bin` z wydania „ekran-latest” (GitHub → Releases). To pełny plik.
2. Podłącz ekran kablem USB-C do komputera i otwórz w Chrome https://espressif.github.io/esptool-js/.
3. „Connect”, wybierz port. Gdy nie łączy: przytrzymaj BOOT, naciśnij RESET, puść BOOT.
4. Adres `0x0`, wskaż plik, „Program”. Po zakończeniu naciśnij RESET. Nie zaznaczaj „Erase Flash”: od wersji 0.2.2 Wi-Fi i kod ekranu zostają po aktualizacji (leżą na końcu pamięci). Przejście z wersji starszej niż 0.2.2 kasuje je ostatni raz.

## Pierwsze uruchomienie
1. Na ekranie wybierz sieć Wi-Fi bazy i wpisz hasło (tylko 2,4 GHz). Ekran sam szuka serwera: ostatni adres, `10.10.0.10`, potem cała podsieć.
2. Panel serwera bazy → „Ekrany” → „Dodaj mały ekran”, podaj nazwę. Panel pokaże kod: 8 cyfr, 30 minut, jednorazowy.
3. Wpisz kod na ekranie.
4. Ustawienia na ekranie (głośność, jasność, obrót, Wi-Fi, nowy kod): przytrzymaj ekran 2 sekundy.

## Co pokazuje
- Ustawia dowódca osobno dla każdego: Mapa (24.12.2026 zamiast radaru, w danych dalej `radar`), Kod QR do akcji, Wygaszony; alarmy i dźwięk osobno. Ekran o nazwie zaczynającej się od „Wej” startuje z kodem QR i bez alarmów.
- Mapa: sektory w kolorach statusu z nazwami, zespoły z numerem (SOS czerwony), baza. Kadr sam obejmuje akcję; baza daleko od miejsca akcji nie pomniejsza mapy. Po zmroku ciemna.
- Znaki obok mapy: „Radio LoRa” (companion bazy podłączony, bez błędu), „Internet” (serwer bazy), „GPS baza” (przekaźnik ma pozycję, odczyt młodszy niż 3 min). Zielony: działa, pomarańczowy „!”: nie działa.
- Alarmy: SOS (dopóki trwa i dowódca go nie przyjął), Wsparcie i Odnaleziony (do 30 min, dopóki dowódca nie potwierdził ich w Dzienniku). „Przyjąłem” wycisza wszystkie małe ekrany, w aplikacji nic nie zmienia. Kropka zespołu z SOS zostaje czerwona do końca SOS.
- Bez danych osobowych: numer radia zamiast imienia.
- **Ograniczenie:** dane idą z aplikacji dowódcy. Gdy nie jest otwarta na żadnym urządzeniu, ekran pokazuje „Otwórz aplikację” i alarmy nie dojdą. Mały ekran nie zastępuje alarmu w laptopie i telefonie.
- Na każdym ekranie: siła Wi-Fi (cztery słupki) i znak „Baza” (zielony: serwer odpowiedział w ostatnich 7 s).
- Bez kontaktu z serwerem przez 20 s: „Brak łączności z bazą”. **Kod QR zostaje**: ekran trzyma go w pamięci stałej razem z nazwą akcji, więc pokazuje go bez Wi-Fi i po zaniku prądu. Nazwa akcji jest pod kodem, żeby było widać, do której prowadzi.
- Kod QR zna urządzenie, na którym dowódca otworzył dostęp dla gości. Serwer pamięta go osobno (`ekrany-ust.json.qr`), więc nie znika, gdy obraz akcji wysyła inne urządzenie dowódcy ani po restarcie. Kasuje go: „Zamknij dostęp”, koniec akcji, nowa akcja albo termin kodu. Ekran poza zasięgiem dowie się o tym dopiero po powrocie do sieci; zeskanowany stary kod pokaże wtedy „Akcja zakończona”.

## Technicznie
- Klucz ekranu: serwer trzyma tylko skrót (`ekrany-ust.json`, pole `male`), ekran w pamięci NVS. Nowy kod albo „Odbierz dostęp” kasuje poprzedni klucz.
- Ekran pyta `GET /ekrany/maly` co 1,5 s; geometrię (odległość, azymut od bazy) liczy serwer (`ekrany.py`, `maly_obraz`).
- Mapę rysuje serwer: `auth/mapa_ekran.py` (Pillow, pakiet `python3-pil`), 330 × 320, surowe RGB565, najwyżej co 5 s i tylko po zmianie. Kafle: usługa `kafle`, warstwa `mapa` (OSM: powiat bielski na dysku, reszta z internetu i pamięci); gdy brakuje ponad ćwierci, ortofotomapa z dysku. Odpowiedź `/ekrany/maly` ma numer obrazu `mapa`, ekran pobiera po zmianie numeru `GET /ekrany/maly/mapa?nr=<numer>&od=<bajt>`: paczka zlib (paleta 256 kolorów i numery kolorów, `mapaz` bajtów) w kawałkach po 8 KB, osobnym zadaniem i połączeniem. Bez `nr` serwer oddaje surowy obraz 211 KB dla programu 0.2.0, w którym urwane pobieranie wstrzymywało pytania o alarmy i dawało „Brak łączności” (24.12.2026). Ekran z kodem QR mapy nie dostanie (404).
- Czcionki ekranu mają tylko polski alfabet i podstawowe znaki. Serwer podmienia resztę (`ekrany.py`, `na_ekran`): długi myślnik na krótki, obce litery bez ogonków, emoji pomija.
- Program 0.1.0 dalej działa z nowym serwerem (pokazuje radar).
- Wygląd (`lib/ui`, LVGL 9.2.2) działa też bez sprzętu: `sim/` robi obrazy i test, uruchamia go każdy build. Czcionki i logo: `tools/zasoby.sh`.
- Piny: QSPI CS45 SCK47 D0–D3 21/48/40/39, podświetlenie 1, dotyk I2C SDA4 SCL8 adres 0x3B, głośnik I2S BCLK42 LRCK2 DOUT41. Sterownik AXS15231B dostaje zawsze całą klatkę.
- Partycje mają dwa miejsca na program (`partycje.csv`), więc aktualizację przez Wi-Fi można dodać później.
- Testy: `app/tests/ekran_maly_test.py`, `app/tests/mapa_ekran_test.py`, `firmware/ekran35/sim`, `serwer-bazy-test.yml`.
