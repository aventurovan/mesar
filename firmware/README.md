# Firmware MeSAR

Dwa firmware na bazie MeshCore 1.18 z ustawieniami sieci MeshCore Południe (preset SF6). Budują się same w GitHub Actions („Firmware MeSAR”). Gotowe pliki są w wydaniu **„Firmware – najnowszy build”**.

| Plik | Urządzenie | Co to jest |
|---|---|---|
| `MeSAR-Companion-WioTrackerL1-<wersja>.uf2` | Seeed Wio Tracker L1 / L1 Pro | Companion MeshCore z ekranem SAR |
| `MeSAR-Companion-ThinkNodeM1-<wersja>.uf2` | Elecrow ThinkNode M1 | Companion MeshCore z prostym ekranem SAR (e-papier) |
| `MeSAR-Repeater-RAK4631-<wersja>.uf2` | RAK4631 | Repeater SF6 z trybem akcji SAR |

Wgrywanie: dwa razy szybko reset, pojawi się dysk USB, przeciągnij na niego plik `.uf2`.

## Companion SAR (Wio Tracker L1 / L1 Pro)

To companion z polskim ekranem MC SF6 i mapperem. Pierwsza strona to **SAR** (joystick w lewo/prawo zmienia strony).

- **Wiersz stanu:** rola (R1…R6), przydzielony sektor (S2), ile minut temu odezwał się wóz; „bez GPS”, gdy nie ma fixa.
- **Lista (joystick góra/dół, OK):** Ślad / przedmiot, Wsparcie, ODNALEZIONO, Wezwij do mnie, Status (przełącza na następny), SOS.
- **Każde wysłanie trzeba potwierdzić:** pierwsze OK pokazuje „OK = POTWIERDŹ”, drugie OK w ciągu 3 s wysyła.
- **Meldunek** jest ponawiany 3 razy co 20 s, dopóki dowódca nie potwierdzi.
- **SOS** jest ponawiany co 30 s, a po potwierdzeniu co 2 min. Cały ekran pokazuje SOS, a podwójne OK go odwołuje.
- **Okienko z dźwiękiem** pojawia się przy: potwierdzeniu dowódcy, przydziale sektora, nowej akcji i wiadomości dowódcy do wszystkich.

**Bez telefonu** radio samo wysyła pozycję z własnego GPS co tyle sekund, ile ustawił dowódca, i odpowiada na apel. Gdy telefon z aplikacją MeSAR jest połączony, robi to aplikacja. Radio musi wtedy mieć widok nieba: szelka plecaka albo ramię kurtki.

**Ostrzeżenia liczone w radiu (3.12.2026)** — działają też bez telefonu, z GPS radia:
- **Poza sektorem:** radio zna obrys przydzielonego sektora (z ramki SEKTOR). Gdy ratownik jest ponad 50 m za granicą (dwa pomiary z rzędu, co 15 s) — okienko z dźwiękiem „POZA SEKTOREM S2 · 120 m”, przypomnienie co 5 min; w wierszu stanu „POZA S2 120m”; po powrocie „Z powrotem w sektorze”.
- **SOS w pobliżu:** gdy radio usłyszy SOS innego ratownika (do 3 km) — „SOS R5 · 450 m · 230° SW”, przypomnienie co 2 min; w wierszu stanu na bieżąco odległość i kierunek (liczone z własnego GPS). Znika po odwołaniu SOS albo po 30 min.
- **Czuwak bez telefonu:** w trakcie przeszukania (status „Sprawdzanie sektora”), gdy telefon nie jest połączony, a radio nie rusza się (25 m) i nikt nie naciska przycisków przez N min (jak w aplikacji, domyślnie 20; zmienna `sar_czuwak`, 0 = wyłączony — aplikacja wpisuje ją sama) — pełny ekran „CZY OK? SOS za 60 s”; dowolny przycisk = OK, brak reakcji = SOS z przyczyną „brak ruchu”.
- Stan: buduje się w Actions, **nie sprawdzone na urządzeniu** — do testu w terenie.

**Przekazywanie:** w trakcie akcji companion przekazuje dalej (jak repeater) tylko pakiety kanału akcji. Obcy ruch idzie tylko wtedy, gdy w ustawieniach jest włączone zwykłe „repeat”.

**Ustawienia:** aplikacja MeSAR po połączeniu sama wpisuje do radia rolę (`sar_id`) i numer kanału akcji (`sar_ch`). Bez aplikacji radio bierze pierwszy kanał o nazwie zaczynającej się od `#mesar`.

**Akcja:** radio dołącza samo, gdy usłyszy ramkę AKCJA od dowódcy. Bez akcji nie wysyła meldunków, bo nie zna punktu bazowego.

## Companion SAR (Elecrow ThinkNode M1)

Ta sama logika SAR co w Wio Tracker L1 (`SarCore`), ale osobny, prosty ekran `companion_sar/ui-m1/` — e-papier odświeża się wolno i są tylko dwa przyciski. Nie ma menu MC SF6 ani mappera na ekranie; ustawienia robi aplikacja.

- **Ekran:** rola i sektor (R3 S2), bateria, „AKCJA woz X min”, GPS, „tel OK” albo PIN Bluetooth do parowania, wybrana pozycja listy, komunikat.
- **Przycisk 1 (główny):** klik = następna pozycja (Ślad / przedmiot, Wsparcie, ODNALEZIONO, Wezwij do mnie, Status, SOS); przytrzymanie = wybierz, **drugie przytrzymanie w 5 s = wyślij**; klik anuluje.
- **Przycisk 2:** przytrzymanie 3 s = **SOS**; w trakcie SOS przytrzymanie 3 s = odwołanie.
- **GPS:** suwak GPS na obudowie musi być włączony.
- Napisy bez polskich znaków (czcionki e-papieru).
- Stan: buduje się w Actions, **nie sprawdzone na urządzeniu** (1.12.2026) — do weryfikacji: który fizyczny przycisk to „1”, a który „2”, orientacja ekranu, brzęczyk.

## Repeater SAR (RAK4631)

To zwykły repeater SF6 z trybem akcji:

- Pakiety kanału akcji idą zawsze i z krótszym opóźnieniem, czyli mają pierwszeństwo.
- Obcy ruch w trakcie akcji ma limit czasu nadawania na godzinę. Domyślnie jest to 2%, czyli 72 s na godzinę.
- Akcja włącza się sama, gdy repeater usłyszy pakiet kanału akcji, i wyłącza się po 2 godzinach ciszy.

Komendy (konsola USB albo zdalnie jako admin):

```
sar                       stan: akcja, kanał, tryb, zużyty budżet, ile SAR przekazano, ile odrzucono
sar channel #mesar-test   kanał akcji (#hashtag albo 32 znaki hex klucza) — trzeba ustawić raz
sar mode osp              punkt OSP: obcy ruch w akcji z limitem (domyślnie)
sar mode high             wysoki punkt: obcy ruch bez limitu, SAR pierwszy
sar mode car              repeater w wozie: w akcji tylko SAR
sar budget 2              limit obcego ruchu w %/h (tryb osp)
sar on | sar off          akcja ręcznie
sar auto on | sar auto off  włączanie akcji po usłyszeniu kanału akcji
```

## Ograniczenia tej wersji

- Kanał akcji jest rozpoznawany po 1-bajtowym hashu kanału, więc 1 obcy kanał na 256 może zostać wzięty za SAR.
- Ramek sterujących od dowódcy podpisanych Ed25519 jeszcze nie ma. Tryb akcji w repeaterze włącza się sam albo z CLI.
- Firmware nie był jeszcze sprawdzony na sprzęcie. Najpierw test na 2–3 radiach i jednym repeaterze.

## Jak to jest zbudowane

- `companion_sar/`: kopia przykładu Companion + SF6 Mapper (repo meshcore-sf6-mapper-firmware) plus `SarCore.*` i strona SAR w `ui-sf6/UITask.cpp`.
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

- **Wi-Fi beacon** (DJI w UE), **Wi-Fi NAN** i **Bluetooth LE** (reklamy klasyczne, UUID 0xFFFA). Kanały Wi-Fi: głównie 6, co jakiś czas 1/3/9/11/13.
- Wyjście: linie JSON przez **USB** (115200) i **Bluetooth LE** (Nordic UART, nazwa `MeSAR-RID`). Dowódca łączy się w Ustawieniach → „Odbiornik dronów”.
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

### Tryb „szukaj telefonu” (od 0.2.0)

Aplikacja wysyła do odbiornika jedną linię (USB albo zapis na charakterystykę 6E400002, kawałki po 20 B):
`find ssid=<sieć>\tpass=<hasło>\tmac=<12 hex>` (pola opcjonalne, rozdzielone tabulatorem) i `find off`.

- **Zapytania sond Wi-Fi** (probe request, podtyp 0x40) z nazwą sieci domowej → `{"t":"dev","k":"probe","src":"wifi","rssi":…,"ch":…}`. Telefony wysyłają nazwy tylko części zapamiętanych sieci (sieci ukryte, starsze Androidy) — przynęta działa pewniej.
- **Znany adres MAC** (Wi-Fi albo BLE, np. zegarek/opaska) → `{"t":"dev","k":"mac","src":"wifi|ble",…}`.
- **Przynęta** (z hasłem ≥ 8 znaków): punkt dostępu o tej nazwie i haśle na kanale 6, bez przeskakiwania kanałów. Telefon z zapisaną siecią łączy się sam → co 2 s `{"t":"dev","k":"ap","rssi":…}` dla każdego połączonego urządzenia. Telefon dostaje Wi-Fi bez internetu — może się po chwili rozłączyć, ale zwykle próbuje ponownie.
- Co 2 s `{"t":"near","wifi":n,"ble":m,"best":rssi,"ap":bool}` — tylko liczby urządzeń z ostatnich 10 s (skróty adresów w pamięci odbiornika, adresy obcych osób nie wychodzą z płytki).
- Potwierdzenie polecenia: `{"t":"find","on":true,"ssid":bool,"mac":bool,"ap":bool}`.
- Trafienia są wysyłane najwyżej raz na sekundę na rodzaj.

Ograniczenia: zasięg kilkadziesiąt metrów (antena płytki), telefon wyłączony / w trybie samolotowym / rozładowany nie nadaje; iOS i nowy Android losują adres MAC dla każdej sieci (adres z routera domowego działa tylko w domu tej sieci, czyli też przy przynęcie). Użycie przynęty i danych rodziny — do sprawdzenia prawnego (zgoda rodziny, RODO). Nie sprawdzone na sprzęcie.

Ograniczenia: Bluetooth 5 Long Range (Coded PHY) jeszcze nie jest odbierany (tylko reklamy klasyczne). Drony bez Remote ID (stare, klasa C0 bez modułu) nie będą widoczne. Firmware nie był jeszcze sprawdzony na sprzęcie.
