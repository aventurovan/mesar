# Firmware MeSAR

Firmware na bazie **MeshCore 1.19** (od 3.12.2026; wcześniej 1.18) z ustawieniami sieci MeshCore Południe (preset SF6). Budują się same w GitHub Actions („Firmware MeSAR”). Gotowe pliki są w wydaniu **„Firmware – najnowszy build”**.

| Plik | Urządzenie | Co to jest |
|---|---|---|
| `MeSAR-Companion-WioTrackerL1-<wersja>.uf2` | Seeed Wio Tracker L1 / L1 Pro | Companion MeshCore z ekranem SAR |
| `MeSAR-Companion-ThinkNodeM1-<wersja>.uf2` | Elecrow ThinkNode M1 | Companion MeshCore z ekranem SAR na e-papierze (logo, strzałki, ustawienia, discovery) |
| `MeSAR-Repeater-RAK4631-<wersja>.uf2` | RAK4631 | Repeater SF6 z trybem akcji SAR |

Wgrywanie: dwa razy szybko reset, pojawi się dysk USB, przeciągnij na niego plik `.uf2`.

## Companion SAR 0.13.0 — ramki jako GRP_DATA (10.12.2026)

Wszystkie companiony MeSAR (Wio, M1, XIAO USB) wysyłają ramki SAR jako **GRP_DATA** kanału akcji (typ danych FF50–FF5F), a nie jako tekst „§…”. Pakiet jest krótszy o 15–32% (bez base64 i bez nazwy radia). Numer próby ponowienia idzie w typie danych i w bitach 6–7 bajtu typu ramki, żeby sieć nie odrzucała ponowień meldunku i SOS jako duplikatów (szczegóły: `docs/PROTOKOL-SAR.md`, rozdz. 2.1). Radio dalej odbiera dawny tekst „§…”. **Wgrać na wszystkie radia razem z nową aplikacją** — radio ze starszym firmware nie zrozumie ramek od nowej aplikacji i od dowódcy. Repeater RAK się nie zmienia (przekazywał już GRP_DATA kanału akcji).

## Companion SAR (Wio Tracker L1 / L1 Pro) — firmware 0.5.0

Od 0.5.0 Wio ma **tylko ekran MeSAR** (`companion_sar/ui-wio/`), ten sam układ co ThinkNode M1, ułożony pod joystick. Dawny ekran „MC SF6” (wiadomości, mapper, zarządzanie repeaterami) został usunięty — do tego służy osobny firmware MC SF6.

**Sterowanie:** joystick góra/dół = wybór, **OK** (środek) albo w prawo = dalej / potwierdź, w lewo albo przycisk wstecz = wróć. **OK przytrzymane 3 s = SOS**; w trakcie SOS lewo (albo wstecz) przytrzymane 2 s = odwołanie.

**Ekrany:** Start (logo, „Ratownik N · fw”), Główny (pasek `R3·S2`, zasięg z SNR, satelity, bateria; strzałka względem marszu albo strona świata, odległość do wozu, „słyszany N min”, ostatni komunikat), Meldunek (Znalezisko, Wsparcie, Odnaleziono, Wezwij do mnie, Teren niedostępny, Status, Wiadomości, Ustawienia — potwierdzenie w 5 s), Status, SOS (cały ekran świeci), Czuwak, Poza sektorem, SOS innego ratownika („Idę”), Wiadomość dowódcy („Przyjąłem”), Bateria (20% i 10%), Ustawienia, Discovery (tylko przekaźniki MeSAR).

**Ustawienia:** Dźwięk (włączony / tylko alarmy / wyłączony), Jasność (średnia / niska / wysoka), Wygaszanie ekranu (1 min / 5 min / nigdy; pierwsze naciśnięcie tylko budzi ekran, alarm budzi go sam), GPS co, Wiadomości, Discovery, Wyłącz radio.

**Dowódca:** radio z rolą 0 pokazuje „DOW” i „Dowódca · fw”; łączy się z aplikacją przez Bluetooth. Do laptopa po kablu służy XIAO nRF52840 (firmware USB).

Podgląd ekranów bez urządzenia: `sh firmware/tools/m1sim/run.sh` → `out/ekrany_wio.png`. Stan: buduje się w Actions, **nie sprawdzone na urządzeniu** (3.12.2026).

**GPS z telefonu (0.11.0):** połączony telefon co ~5 s (po 10 m ruchu co 2 s) przekazuje radiu przez Bluetooth swoją pozycję, dokładność i kurs (zmienna `sar_pos`, tylko w pamięci, bez zapisu do flasha). Gdy jest świeża (do 20 s) i dokładna (do 50 m), radio liczy z niej strzałkę marszu, „Do wozu”, „Poza sektorem” i „SOS w pobliżu” — radio w kieszeni albo plecaku nie musi widzieć nieba. W nagłówku zamiast liczby satelitów jest „TEL”, w Ustawieniach GPS: „z telefonu”. Po rozłączeniu albo 20 s bez pozycji radio wraca do własnego GPS. Aplikacja nie wysyła pozycji w trybie „tylko GPS Wio”.

**Z telefonu do radia (0.12.0):** gdy radio nie ma zasięgu LoRa, a telefon ma internet, telefon przekazuje radiu przez Bluetooth to, co doszło internetem: wiadomość dowódcy do wszystkich, zadanie, sektor, zespół i nazwę akcji (`sar_frame`; radio odrzuca powtórki po numerze ramki) oraz wiadomości z czatu (`sar_msg`, do 60 bajtów). Każda trafia do dziennika radia z dźwiękiem i wybudzeniem ekranu. Wiadomość dowódcy i czat, które przyszły z telefonu, nie mają „Przyjąłem” na radiu — potwierdza się je w telefonie (zadanie można potwierdzić na radiu jak dotąd).

**Bez telefonu** radio samo wysyła pozycję z własnego GPS co tyle sekund, ile ustawił dowódca, i odpowiada na apel. Gdy telefon z aplikacją MeSAR jest połączony, robi to aplikacja. Radio musi wtedy mieć widok nieba: szelka plecaka albo ramię kurtki.

**Ostrzeżenia liczone w radiu (3.12.2026)** — działają też bez telefonu, z GPS radia:
- **Poza sektorem:** radio zna obrys przydzielonego sektora (z ramki SEKTOR). Gdy ratownik jest ponad 50 m za granicą (dwa pomiary z rzędu, co 15 s) — okienko z dźwiękiem „POZA SEKTOREM S2 · 120 m”, przypomnienie co 5 min; w wierszu stanu „POZA S2 120m”; po powrocie „Z powrotem w sektorze”.
- **SOS w pobliżu:** gdy radio usłyszy SOS innego ratownika (do 3 km) — „SOS R5 · 450 m · 230° SW”, przypomnienie co 2 min; w wierszu stanu na bieżąco odległość i kierunek (liczone z własnego GPS). Znika po odwołaniu SOS albo po 30 min.
- **Czuwak bez telefonu:** w trakcie przeszukania (status „Sprawdzanie sektora”), gdy telefon nie jest połączony, a radio nie rusza się (25 m) i nikt nie naciska przycisków przez N min (jak w aplikacji, domyślnie 20; zmienna `sar_czuwak`, 0 = wyłączony — aplikacja wpisuje ją sama) — pełny ekran „CZY OK? SOS za 60 s”; dowolny przycisk = OK, brak reakcji = SOS z przyczyną „brak ruchu”.
- Stan: buduje się w Actions, **nie sprawdzone na urządzeniu** — do testu w terenie.

**Przekazywanie:** w trakcie akcji companion przekazuje dalej (jak repeater) tylko pakiety kanału akcji. Obcy ruch idzie tylko wtedy, gdy w ustawieniach jest włączone zwykłe „repeat”.

**Ustawienia:** aplikacja MeSAR po połączeniu sama wpisuje do radia kanał akcji z kluczem, rolę (`sar_id`), numer tego kanału (`sar_ch`) i początek klucza przekaźnika wozu (`sar_car`).

**Kanał akcji jest zawsze prywatny (z kluczem).** Klucz jest w aplikacji; radio dostaje go tylko od niej. Kanałów `#nazwa` radio nie przyjmuje jako kanału akcji (ich klucz wynika z nazwy, więc zna go każdy), a zapas „pierwszy kanał `#mesar…`” i „pierwsza ramka SAR wskazuje kanał” zostały usunięte (firmware 0.3.0). Radio, którego nigdy nie połączono z aplikacją, nie ma kanału akcji.

**Kanał wgrany z firmware (0.4.0):** gdy w repozytorium jest sekret GitHub `MESAR_CHANNEL_KEY` (32 znaki hex — klucz kanału z aplikacji: Ustawienia → Kanał akcji → pokaż klucz), build wkłada go do companionów (Wio L1, M1, XIAO USB). Radio przy starcie samo dopisuje kanał `mesar` z tym kluczem i ustawia go jako kanał akcji — działa od razu po wgraniu, bez łączenia z aplikacją. Klucza nie ma w repozytorium ani w logach; jest w plikach `.uf2`, więc nie wolno ich udostępniać poza grupę. Bez sekretu firmware buduje się jak dotąd (kanał wpisuje aplikacja). Po zmianie klucza: zmień sekret i uruchom build.

**Tylko kanał akcji (0.4.0):** radio MeSAR nie przekazuje na ekran ani do aplikacji wiadomości z innych kanałów (Public, hashtagi). Wiadomości prywatne działają.

**Nazwa Bluetooth (0.4.0):** `MeSAR-<nazwa radia>` (wcześniej `MeshCore-…`). Aplikacja od 3.12.2026 widzi obie nazwy; starsza wersja aplikacji pokaże takie radio dopiero po „Pokaż wszystkie”.

**Pozycja wozu:** gdy w aplikacji wybrano „Przekaźnik wozu”, radio bierze pozycję wozu z advertu tego przekaźnika (repeater z GPS i `set advert.loc share`, MeshCore 1.19). „Do wozu” liczy się wtedy do tej pozycji (advert z ostatnich 12 h), a bez niej do punktu bazowego akcji. Pozycje ratowników nie idą advertami — tylko zaszyfrowaną ramką na kanale akcji.

**Akcja:** radio dołącza samo, gdy usłyszy ramkę AKCJA od dowódcy. Bez akcji nie wysyła meldunków, bo nie zna punktu bazowego.

## Companion SAR (Elecrow ThinkNode M1) — firmware 0.10.0

**0.15.0 (17.12.2026):** podpisy dowództwa — ramka AKCJA z eteru (start, punkt bazowy, koniec akcji, puls) przyjmowana tylko z ważnym podpisem Ed25519 kluczem dowództwa (`CmdKey.h`, zapisuje workflow „Klucz dowództwa”; bez klucza jak dawniej), ochrona przed powtórzeniem (czas, okno ±15 min), odrzucenia w dzienniku radia; ramki z eteru do 128 B. Z telefonu przez Bluetooth bez zmian. Opis: `docs/PROTOKOL-SAR.md` rozdz. 5.

**0.14.1 (15.12.2026):** krótkie nazwy sektorów na ekranach M1 i Wio jak w aplikacji — pasek „R3·A1” (D = dron), ekran „SEKTOR A-01”, alarm „POZA SEKTOREM DRON-01”, dziennik „Przydział: sektor Q-02”. Bez zmian w protokole (bajty rodzaju i numeru aplikacja wysyła od 14.12.2026).

**0.14.0 / RPT 0.5.0 (15.12.2026):** tryb SF9 usunięty (zawsze SF6; zapisany SF9 kasowany przy starcie, z ramki/telefonu przyjmowany tylko powrót na SF6); poprawki z audytu: bateria 3,3–4,2 V, SOS (przyczyna, czas z czuwaka), `cat` porcjami, długości ramek z telefonu, PIN BLE z `fast_rng`, bez mappera SF6 (`MESAR_SAR`), bezpiecznik 6%/h dla cudzych pozycji, Wio: dziennik budzi ekran, „ZNALEZISKO”; z ustawień M1 i Wio zniknęła pozycja „Preset”. Remote ID: bufor BLE 416 B, dane ODID z właściwego miejsca beaconu.

**0.10.0 (5.12.2026):** tryb awaryjny SF9 (869,432 MHz · BW 62,5 · SF9 · CR 4/5) na polecenie dowódcy, z telefonu albo ręcznie (Ustawienia → Preset); powrót na SF6 po 10 min ciszy, końcu akcji i restarcie (chyba że przełączenie < 2 h temu). Repeater RAK 0.4.0 przełącza się razem z radiami (po `sar channel` ustaw kanał ponownie).

**0.9.0 (5.12.2026):** ekran startowy MeSAR z wersją zamiast „Loading…”; ekran główny z numerem i nazwą akcji (bez kółka ze strzałką); górny przycisk ● krótko = ekran „Twój sektor” ze strzałką i odległością do sektora / granicy; „baza” zamiast „wóz”. Nie sprawdzone jeszcze na urządzeniu.

**0.8.0 (5.12.2026):** radio samo odpowiada na PING dowódcy (sprawdzenie zasięgu radiowego); ekran główny „R 3 min · tel. ok” — kiedy radio słyszało wóz i czy telefon ma kontakt z wozem przez internet (`sar_net`). Wio tak samo.

**0.7.0 (5.12.2026):** akcja z telefonu przez Bluetooth (`sar_act`, `sar_base`) — radio pokazuje akcję zaraz po połączeniu z aplikacją; „Wróć” na końcu Menu i Ustawień; obrys sektora do 10 narożników. Dotyczy też Wio Tracker L1 (ta sama logika SarCore). Nie sprawdzone jeszcze na urządzeniu.

Ta sama logika SAR co w Wio Tracker L1 (`SarCore`), osobny ekran `companion_sar/ui-m1/` według makiety zatwierdzonej 3.12.2026. Companion MeshCore w presecie **SF6** (869,618 MHz, BW 62,5 kHz), Bluetooth do aplikacji MeSAR; kanał akcji (prywatny, z kluczem) ustawia aplikacja.

Baza 1.19 jest dla M1 konieczna: w 1.18 drugi przycisk miał zły pin (11 zamiast 39) i był starszy sterownik e-papieru.

**Przyciski** (podpisy są zawsze na dolnym pasku ekranu):
- **● górny:** wybierz / potwierdź; **przytrzymanie 3 s = SOS** (na każdym ekranie).
- **▼ dolny:** dalej; **przytrzymanie 2 s = wstecz**; w trakcie SOS przytrzymanie 2 s = odwołanie.
- Górny (●) to przycisk 2 (pin 39), dolny (▼) to przycisk 1 (pin 42) — sprawdzone na urządzeniu 3.12.2026 (w 0.3.1 były odwrotnie). **Ustawienia → Ręka: lewa** zamienia przyciski miejscami, **Obrót ekranu** obraca obraz o 180°.

**Ekrany:**
- **Start:** logo MeSAR, w odwróconym pasku „Ratownik N · fw wersja” (4 s albo do naciśnięcia).
- **Główny:** pasek `R3·S2` (ratownik, sektor), kreski zasięgu z SNR w dB, satelita z liczbą satelitów, bateria z procentami. Niżej status, strzałka i odległość do wozu, „słyszany N min”, na dole ostatnia wiadomość dowódcy albo komunikat. Bez akcji: PIN Bluetooth do parowania.
- **Menu (▼) — od 0.6.0 skrócone do minimum** (ratownik i tak ma telefon): **SOS, Odnaleziony, Wsparcie**, Dziennik, Ustawienia. Meldunek trzeba potwierdzić w 5 s (pierścień), inaczej się anuluje. SOS z menu też pyta o potwierdzenie; przytrzymanie ● 3 s wysyła SOS od razu. Zniknęły: Znalezisko (dawniej „Ślad / przedmiot”), Wezwij do mnie, Teren niedostępny i wybór statusu (status ustawia aplikacja, radio go tylko pokazuje).
- **SOS:** cały ekran w negatywie, potwierdzenie dowódcy, liczba wysłań, godzina i współrzędne.
- **Czuwak, Poza sektorem, SOS innego ratownika:** pełny ekran z odliczaniem albo strzałką i odległością. „Idę” wysyła meldunek 0x09 z numerem ratownika; „Wiem” wycisza „poza sektorem” do powrotu, „Zamknij” na 5 min.
- **Dziennik (0.6.0):** 10 ostatnich wpisów — wiadomości dowódcy („DOWÓDCA”, do 63 znaków, „Przyjąłem” wysyła meldunek „Wszystko OK” 0x08), rozkazy („ROZKAZ”: przydział sektora, zespół, nowa akcja, koniec akcji) i czat akcji / wiadomości prywatne („CZAT”). ▼ pokazuje starsze wpisy. Dziennik jest w pamięci radia — znika po wyłączeniu i przy nowej akcji.
- **Każda wiadomość = głośny sygnał i wybudzenie ekranu (0.6.0):** nowy wpis dziennika gra długi sygnał w paśmie, gdzie brzęczyk jest najgłośniejszy (ok. 2,6–3,5 kHz), włącza podświetlenie na 30 s i pokazuje wpis na całym ekranie (także z menu i ustawień). Dopóki nikt nie naciśnie przycisku, sygnał wraca po 30 i 90 s. Ustawienie Dźwięk → „wyłączony” wycisza także to; „tylko alarmy” — nie.
- **Bateria:** alarm przy 20% i 10% + meldunek „Niska bateria” do dowódcy; przy 3,3 V radio samo się wyłącza.
- **Podświetlenie:** włącza się na 15 s po każdym naciśnięciu przycisku, przy zdarzeniu (30 s przy alarmie) i przez cały czuwak; Ustawienia → Podświetlenie: auto 15 s / wyłączone / stałe. (W 0.3.0 nie świeciło wcale: w MeshCore 1.19 sterownik sam go nie włącza.)
- **Ustawienia:** Dźwięk (włączony / tylko alarmy / wyłączony), Podświetlenie, **GPS (włącz / wyłącz)**, GPS co (wg dowódcy / 15 s / 30 s / 1 min / 2 min), Ręka, Obrót ekranu, Discovery, Wyłącz radio.
- **GPS — dlaczego nie było satelitów:** MeshCore ma GPS domyślnie **wyłączony w ustawieniach radia** (`gps_enabled = 0`) i suwak z boku sam go nie włącza — suwak tylko pozwala. Od 0.6.0 nowe radio ma GPS włączony, a w Ustawieniach jest pozycja „GPS” z podpowiedzią: „wyłączony”, „suwak wył.” (suwak z boku obudowy), „szuka sat.” / „szuka · 3 sat”, „wł. · 9 sat”. Radio wgrane wcześniej pamięta stare ustawienie — trzeba raz włączyć GPS w Ustawieniach (albo z aplikacji: Ustawienia radia → GPS w radiu). Pierwsze złapanie satelitów na dworze trwa do kilku minut.
- **Discovery:** zapytanie discover (zero-hop) o przekaźniki; lista do 3 najlepiej słyszanych z SNR — tylko przekaźniki, które mają „MeSAR” w nazwie (nazwa z kontaktów radia). Radio pyta też samo co 5 min, gdy w akcji przez 5 min nie przyszedł żaden pakiet od dowódcy.
- **Wyłączony:** logo i „Znalazłeś? OSP Stare Bielsko, tel. 33 815 93 91” — rysowany przy „Wyłącz radio” i przy samoczynnym wyłączeniu (e-papier trzyma obraz bez prądu). Wyłączenie suwakiem zasilania tego ekranu nie narysuje.

**Strzałki:** radio nie ma kompasu, więc kierunek marszu liczy z kolejnych pozycji GPS (po przejściu 10 m, przy co najmniej 5 satelitach). W ruchu strzałka pokazuje kierunek względem marszu: góra ekranu = tam, gdzie idę. Po 30 s bez ruchu kierunek jest nieznany i zamiast strzałki jest skrót strony świata (N, NE, E…). Dotyczy ekranu głównego, „Poza sektorem” i „SOS innego ratownika”.

**Zasięg na pasku:** SNR ostatniego odebranego pakietu SAR albo odpowiedzi discover (ostatni skok). Kreski: 4 od +5 dB, 3 od 0 dB, 2 od −7 dB, 1 poniżej; po 3 min bez pakietu o jedną mniej, po 5 min o dwie, po 10 min brak odczytu.

**Jak to jest zbudowane:**
- `ui-m1/M1Screens.cpp` — samo rysowanie (Adafruit_GFX, 200×200 px), bez zależności od MeshCore.
- `ui-m1/M1Fonts.h`, `M1Logo.h` — czcionki Liberation Sans z polskimi znakami i logo; generuje `tools/m1_assets.py` (logo z `tools/mesar-logo-mask.png`).
- `tools/m1sim/run.sh` — symulator: kompiluje rysowanie na komputerze i zapisuje podgląd wszystkich ekranów do `tools/m1sim/out/ekrany.png`. Uruchom po każdej zmianie ekranów.
- `ui-m1/UITask.cpp` — przyciski, przejścia, ostrzeżenia; rysuje bezpośrednio przez GxEPD2 (pełne odświeżenie przy SOS, po obrocie i co 40 szybkich odświeżeń).

Stan: ekrany sprawdzone w symulatorze, firmware buduje się w Actions, **nie sprawdzone na urządzeniu** (3.12.2026). Do weryfikacji w ręku: który przycisk jest górny, orientacja ekranu, brzęczyk, czytelność najmniejszych napisów, czas szybkiego odświeżania.

## Repeater SAR (RAK4631)

To zwykły repeater SF6 z trybem akcji:

- Pakiety kanału akcji idą zawsze i z krótszym opóźnieniem, czyli mają pierwszeństwo.
- Obcy ruch w trakcie akcji ma limit czasu nadawania na godzinę. Domyślnie jest to 2%, czyli 72 s na godzinę.
- Akcja włącza się sama, gdy repeater usłyszy pakiet kanału akcji, i wyłącza się po 2 godzinach ciszy.

Komendy (konsola USB albo zdalnie jako admin):

```
sar                       stan: akcja, kanał, tryb, zużyty budżet, ile SAR przekazano, ile odrzucono
sar channel <32 znaki hex> kanał akcji: klucz kanału prywatnego z aplikacji MeSAR (kanałów #nazwa nie przyjmuje); z sekretem MESAR_CHANNEL_KEY kanał jest wgrany z firmware i komenda nie jest potrzebna
sar mode osp              punkt OSP: obcy ruch w akcji z limitem (domyślnie)
sar mode high             wysoki punkt: obcy ruch bez limitu, SAR pierwszy
sar mode car              repeater w wozie: w akcji tylko SAR
sar budget 2              limit obcego ruchu w %/h (tryb osp)
sar on | sar off          akcja ręcznie
sar auto on | sar auto off  włączanie akcji po usłyszeniu kanału akcji
```

**Pozycja wozu z repeatera (MeshCore 1.19):** repeater z modułem GPS po komendzie `set advert.loc share` wysyła swoją pozycję w advertach. Radia MeSAR i aplikacja biorą z niej pozycję wozu (patrz wyżej). Bez GPS w repeaterze można wpisać stałą pozycję (`set lat`, `set lon`, polityka `prefs`).

## Ograniczenia tej wersji

- Kanał akcji jest rozpoznawany po 1-bajtowym hashu kanału, więc 1 obcy kanał na 256 może zostać wzięty za SAR.
- Ramek sterujących od dowódcy podpisanych Ed25519 jeszcze nie ma. Tryb akcji w repeaterze włącza się sam albo z CLI.
- Firmware nie był jeszcze sprawdzony na sprzęcie. Najpierw test na 2–3 radiach i jednym repeaterze.

## Jak to jest zbudowane

- `companion_sar/`: kopia przykładu Companion (MeshCore 1.19) + moduł mappera w rdzeniu (bez ekranu) plus `SarCore.*`; ekrany: `ui-wio/` (Wio, OLED) i `ui-m1/` (ThinkNode M1, e-papier).
- `repeater_sar/SarRpt.h` i `apply_sar.py`: dokładają tryb akcji do oficjalnego `examples/simple_repeater`. Skrypt przerywa budowanie, gdy kod MeshCore się zmieni.
- Ustawienia SF6 nakłada `apply-sf6.py` z repo meshcore-sf6-firmware (ten sam plik `sf6.conf`).

## Companion USB (Seeed XIAO nRF52840) — radio dowódcy przy laptopie

Plik `MeSAR-Companion-XiaoNRF52-USB-<wersja>.uf2` jest dla XIAO nRF52840 z modułem Wio-SX1262. Nie ma ekranu ani GPS i łączy się tylko przez kabel USB.

1. Wgraj plik `.uf2`: dwa razy szybko reset, potem przeciągnij plik na dysk XIAO.
2. Podłącz radio do laptopa i otwórz wersję przeglądarkową MeSAR w Chrome albo Edge.
3. Kliknij **Ustawienia → Połącz przez USB** i wybierz port radia. Za następnym razem aplikacja połączy się sama.
4. W pasku adresu Chrome wybierz „Zainstaluj aplikację”. MeSAR będzie wtedy działał jak program w Windows, w osobnym oknie, także bez internetu.

## Odbiornik Remote ID dronów (ESP32) — `rid_esp32/`

Odbiera Remote ID, który drony nadają same (UE: klasy C1–C6, rozporządzenie 2019/945; DJI Mini 3/4 Pro, Mavic 3, Air 3, Matrice 30/350 i inne). Nie potrzebuje internetu, ATAK ani konfiguracji kontrolera.

- **Wi-Fi beacon** (DJI w UE), **Wi-Fi NAN** i **Bluetooth LE** (reklamy klasyczne, UUID 0xFFFA). Kanały Wi-Fi: głównie 6, co jakiś czas pozostałe (1–13).
- Wyjście: linie JSON przez **USB** (115200) i **Bluetooth LE** (Nordic UART, nazwa `MeSAR-RID`). Najprościej wpiąć go w USB **serwera bazy** (panel → Odbiornik Remote ID; dowódca dostaje drony sam). Bez serwera: Ustawienia → „Odbiornik dronów”.
- Dane z drona: numer seryjny, ID operatora, pozycja, wysokość nad startem i n.p.m., prędkość, kierunek, pozycja pilota, RSSI.
- Zasięg zależy od drona i anteny. Typowo kilkaset metrów, w otwartym terenie więcej. Odbiornik trzymaj na zewnątrz wozu, wysoko.

Płytki (plik w wydaniu `fw-latest`):

| Plik | Płytka |
|---|---|
| `MeSAR-RID-esp32dev-*.bin` | dowolny ESP32 (DevKit, WROOM) |
| `MeSAR-RID-xiao_esp32c3-*.bin` | Seeed XIAO ESP32-C3 |
| `MeSAR-RID-xiao_esp32s3-*.bin` | Seeed XIAO ESP32-S3 (zalecany, z anteną zewnętrzną) |

Wgrywanie: Chrome → https://espressif.github.io/esptool-js/ → Connect → plik `.bin` od adresu **0x0** → Program.

W aplikacji dowódca widzi drona na mapie (ikona, ślad przelotu, pilot), na liście „Drony” obok obsady i w nagłówku („BSP · n”). Opcja „Wysyłaj pozycję drona zespołom” nadaje co minutę ramkę DRON (0x0F, 14 B) przez radio i internet — ratownicy widzą drona na swojej mapie.

Ograniczenia: Bluetooth 5 Long Range (Coded PHY) jeszcze nie jest odbierany (tylko reklamy klasyczne). Drony bez Remote ID (stare, klasa C0 bez modułu) nie będą widoczne. Firmware nie był jeszcze sprawdzony na sprzęcie.
