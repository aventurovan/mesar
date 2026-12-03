# Ekrany MeSAR (TV w wozie i u innych jednostek)

Stan na 3.12.2026. Plan bez kodu, implementacja po decyzji Pawła.

## 1. Stan w wozie (349S14)

| Urządzenie | Rola | Co pokazuje |
|---|---|---|
| Laptop 1 (dowódca) | MeSAR PWA w Chrome i companion XIAO nRF52840 na USB | jedyne źródło danych z mesha offline |
| TV1 | ekran rozszerzony laptopa 1 przez HDMI | dowolne okno dowódcy, bez dodatkowego sprzętu |
| Laptop 2 | zwykła praca, **nic nie wysyła na TV** | — |
| TV2 (w wozie) | **RPi A** | widok MeSAR albo obraz udostępniony z laptopa 1 |
| TV3 (na zewnętrznej ścianie busa) | **RPi B** | jak wyżej |
| RPi C (zapasowe, w walizce) | dla innej jednostki **albo** dodatkowego TV | rolę nadaje dowódca przy parowaniu |
| Router wozu z **LTE** | sieć lokalna i internet | — |

Założenia:
- **MeshCore nie jest podłączany do RPi.** Offline dane pochodzą tylko z laptopa dowódcy.
- Wszystkie RPi mają **ten sam obraz systemu** i są wymienne.
- Bez nowego kabla HDMI na zewnątrz: każdy TV ma własne RPi.

## 2. Wymagania

**Ekrany**
- Pełnoekranowe widoki MeSAR na TV: Panel, Koordynator, Tablica, mapa. Duże fonty do czytania z 2–3 m, tryb dzień/noc wg schematu aplikacji.
- Podgląd stron spoza MeSAR (SIRON, SARIA, radar IMGW itp.) przez **udostępnienie karty z laptopa dowódcy** (lustro).
- Ekrany tylko wyświetlają, nikt nic na nich nie klika.
- Dowódca z laptopa decyduje, co pokazuje każdy ekran, i zmienia to zdalnie.

**Łączność (automatyczny wybór na RPi)**
1. Lokalnie: laptop 1 w sieci wozu, więc dane z „MeSAR Lokalny” (offline).
2. Internet: brak laptopa w sieci, więc api.mesar.pl (laptop wysyła tam dane przez LTE).
3. Brak obu: ostatni stan z godziną i czerwonym paskiem „dane nieaktualne”.

**Ekran innej jednostki (RPi C)**
- Parowanie i zatwierdzenie przez dowódcę, rola **„Ekran zewnętrzny”**.
- Dowódca wybiera, które widoki i udostępnienia trafiają na ten ekran.
- W zasięgu routera wozu działa lokalnie, u siebie przez internet.
- Konfiguracja Wi-Fi bez komputera.

**Niezawodność**
- System plików tylko do odczytu (overlay), odporny na nagłe odcięcie prądu.
- Start bez obsługi po włączeniu zasilania.
- Mapy offline (OSM i ortofoto powiatu) zapisane na każdym RPi.

## 3. Elementy do zbudowania

| # | Element | Gdzie działa | Opis |
|---|---|---|---|
| A | **Widoki ekranowe** `/ekran/*` | aplikacja MeSAR | pełnoekranowe widoki pod TV, testowalne od razu na TV1 |
| B | **Parowanie i zarządzanie ekranami** | MeSAR (panel dowódcy) i api.mesar.pl | kod/QR na ekranie, zatwierdzenie, przypisanie widoku, zdalne przełączanie, role „Ekran” / „Ekran zewnętrzny”, uprawnienia widoków |
| C | **MeSAR Lokalny** | laptop 1 (Windows, w tle, ikona w zasobniku) | most PWA → sieć wozu na brak LTE (szczegóły w pkt 4) |
| D | **Udostępnianie karty/okna** | MeSAR i RPi | przycisk „Udostępnij na ekran” (WebRTC). Zestawianie połączenia przez api.mesar.pl albo C, obraz przez TURN Cloudflare, gdy trzeba |
| E | **Obraz systemu RPi** | Raspberry Pi | Raspberry Pi OS Lite, kiosk Chromium (cage/labwc), system tylko do odczytu, auto-wybór źródła, mapy offline. Budowany przez GitHub Actions (pi-gen) i pobierany jako `.img` |
| F | **Konfiguracja Wi-Fi** | RPi | patrz pkt 6 |
| G | **Widok „Strona WWW”** | RPi | RPi samo otwiera publiczne strony z listy dowódcy (bez logowania), działa bez laptopa, jeśli jest internet |
| H | **Dokumentacja** | `docs/` | sieć wozu, adresy, instalacja, instrukcja dla innej jednostki |

## 4. MeSAR Lokalny a problem SSL

- Odrzucony wariant: PWA z `https://app.mesar.pl` łączy się przez sieć do `http://192.168…`. Chrome to blokuje (mieszana treść), więc trzeba by certyfikatu SSL działającego offline.
- MeSAR Lokalny: PWA rozmawia **tylko z `localhost`** na laptopie. Chrome traktuje localhost jako bezpieczny (raz pyta o dostęp do sieci lokalnej), więc **certyfikat nie jest potrzebny**. RPi pobierają od niego zwykłą stronę http, bez konfliktu https.
- Kolejność wdrożenia: najpierw wszystko przez api.mesar.pl (LTE w routerze), MeSAR Lokalny później jako zapas na brak LTE.

## 5. Udostępnianie stron (SIRON itd.)

1. Dowódca otwiera stronę w osobnej karcie Chrome.
2. W MeSAR klika „Udostępnij na ekran” i wybiera ekran oraz kartę/okno.
3. TV pokazuje obraz z paskiem „Udostępnia: Dowódca”, a „Zakończ” wraca na widok MeSAR.

- Działa z każdą stroną. Sesja SIRON zostaje na laptopie, RPi nie loguje się nigdzie.
- Domyślnie udostępniamy **karty**, bo działają w tle. Zminimalizowane okno może się zamrozić.
- W wozie obraz płynie bezpośrednio przez router. Do innej jednostki przez internet (TURN).
- Kilka ekranów jednocześnie z różnymi treściami. Obciążenie laptopa do sprawdzenia w praktyce.
- Udostępnianie SIRON obcej jednostce: do akceptacji w GPR.
- Odrzucone: Miracast / Chromecast / AirPlay na RPi (niestabilne), logowanie do SIRON na RPi.

## 6. Konfiguracja Wi-Fi na RPi

1. Znane sieci wgrane z góry: router wozu, ewentualnie hotspot telefonu dowódcy.
2. **Konfiguracja telefonem (główna):** brak znanej sieci, więc RPi tworzy Wi-Fi „MeSAR-Ekran-XXXX”, TV pokazuje QR, a na stronie w telefonie wybiera się sieć i wpisuje hasło.
3. Pilot TV przez HDMI-CEC: menu „Ustawienia → Wi-Fi” z klawiaturą ekranową.
4. Mini klawiatura z touchpadem (2,4 GHz/USB) w walizce RPi C.
5. Kabel Ethernet, opcjonalnie modem LTE na USB lub tethering telefonu.

## 7. Sprzęt

- **3× Raspberry Pi 5 (2 GB):** A (TV2), B (TV3), C (zapas). Pi 5 zamiast Pi 4 dla płynnej mapy i obrazu z udostępniania.
- 3× microSD 64–128 GB (mapy offline).
- 2× przetwornica 12 V → 5 V / 5 A (A i B), 1× zasilacz sieciowy (C).
- 3× kabel micro-HDMI → HDMI (krótki).
- RPi B na zewnątrz: obudowa IP65 za telewizorem, pochłaniacz wilgoci, zasilanie z tego samego miejsca co TV3. **Przed montażem sprawdzić zasięg Wi-Fi przez karoserię.** W razie potrzeby karta Wi-Fi USB z anteną albo przeniesienie routera.
- RPi C: walizka z zasilaczem, kablem HDMI i mini klawiaturą.
- Router wozu z LTE: model do wyboru.

## 8. Kolejność prac

1. **A:** widoki ekranowe, testowane na TV1.
2. **B:** parowanie, zarządzanie ekranami, uprawnienia dla innej jednostki.
3. **E i F:** obraz RPi i Wi-Fi, praca przez api.mesar.pl.
4. **D:** udostępnianie kart (SIRON itd.).
5. **G:** widok „Strona WWW”.
6. **C:** MeSAR Lokalny, tryb bez LTE.
7. **H:** dokumentacja.

Po etapie 3 ekrany działają z internetem, po etapie 6 także bez LTE.
