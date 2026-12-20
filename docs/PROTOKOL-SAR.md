# Protokół MeSAR

Wersja robocza 0.1 · 30.11.2026

Warstwa aplikacyjna SAR wspólna dla aplikacji MeSAR, firmware MeSAR RPT (Wio Tracker L1 Pro) i repeaterów OSP.

---

## 1. Radio i sieć

### 1.1 Tryb podstawowy: sieć SF6 + region SAR

- Akcja korzysta z istniejącej sieci **MeshCore SF6** (MeshCore Południe).
- Kanał akcji jest przypisany do **regionu (scope) SAR**, np. `sar-<jednostka>`.
- **Flood w regionie SAR** mają włączony tylko: repeatery OSP, auto (repeater mobilny) i wybrane **wysokie punkty sieci**. Pozostała część sieci SF6 nie przekazuje pakietów SAR, więc akcja nie zalewa całego Południa.
- Pozycja co **30–60 s** (SF6 ma krótki czas nadawania).

### 1.2 Tryb awaryjny SF9 — usunięty (15.12.2026)

Decyzja Pawła 15.12.2026: przełączanie radiów akcji na osobny preset SF9 jest zbyt ryzykowne (radio, które nie usłyszy polecenia, zostaje na innym kanale niż reszta) i zostało usunięte z aplikacji i firmware (companion 0.14.0, repeater wozu RPT 0.5.0). Radia zawsze pracują na SF6. Ramka 0x0B PRZEŁĄCZ PRESET i bit SF9 w AKCJI zostają w protokole tylko jako zarezerwowane: nowe radia przyjmują z nich wyłącznie powrót na SF6 (dla radia po starszym firmware), aplikacja ich nie wysyła. Opis z 5.12.2026 (869,432 MHz · BW 62,5 kHz · SF9 · CR 4/5) — w historii repozytorium.

### 1.3 Uprawnienia: kto co przekazuje

W trybie akcji:

| Radio | Ruch SAR | Obcy ruch |
|---|---|---|
| Companiony ratowników (L1 Pro) | przekazują | **nie przekazują** |
| Auto (repeater mobilny) | przekazuje, zawsze pierwszy w kolejce | **nie przekazuje** |
| Stałe repeatery OSP | priorytet | maks. **2% czasu nadawania / h** (0,5% przy kanale zajętym > 25% w ostatnich 5 min, 0 podczas SOS) |
| Wysokie punkty sieci (firmware SF6) | priorytet (kolejka SAR) | bez limitu |

Dodatkowo w trybie akcji na repeaterach OSP:
- obce adverty floodowe nie są przekazywane;
- w ramach limitu pierwszeństwo mają pakiety kierowane po ścieżce (DM, odpowiedzi), potem wiadomości kanałowe;
- obce pakiety dostają dodatkowe opóźnienie 0,5–2 s.

Tryb akcji wyłącza się po ramce zakończenia albo po ciszy: **companion po 6 h bez ramki AKCJA** (dowódca nadaje ją co 1–10 min), **repeater wozu po 2 h bez żadnego pakietu kanału akcji** (sam włącza się po usłyszeniu kanału akcji). Stan w kodzie 15.12.2026 (`SarCore.cpp` ACTION_TTL_MS, `SarRpt.h`).

Filtr działa na kodzie regionu i hashu kanału w nagłówku, bez odszyfrowywania cudzego ruchu. Filtr zatrzymuje tylko **przekazywanie** przez nasze radia, nie wycisza obcych nadajników.

---

## 2. Założenia warstwy SAR

- Ramki są binarne. **Od 10.12.2026 (firmware 0.13.0) idą w eterze jako GRP_DATA kanału akcji** — bez base64 i bez nazwy nadawcy (rozdz. 2.1). Wcześniej jechały jako tekst kanału „Nadawca: §” + base64url.
- GRP_DATA: MeshCore dodaje typ danych (2 B) i długość (1 B), **bez znacznika czasu**, i szyfruje blokami 16 B. Ramki do 29 B mieszczą się w dwóch blokach.
- Współrzędne: **przesunięcie od punktu bazowego akcji**, 3 B na oś, rozdzielczość 0,00001° (~1 m), zakres ±0,83° (~90 km).
- ID w sieci akcji: **0 = dowódca/wóz, 1–250 = ratownicy, 255 = wszyscy** (protokół 0.2). Ratownik losuje numer sam i go pamięta. Gdy usłyszy PRZEDSTAWIENIE ze swoim numerem i innym znacznikiem urządzenia, losuje nowy.
- Zespoły: dowolna liczba (1–250), skład wysyła dowódca ramką ZESPÓŁ. Sektor przydziela się **zespołowi**.

### 2.1 Transport GRP_DATA (10.12.2026)

- **Typ danych MeshCore: FF50–FF5F** (zakres testowy FF00–FFFF; kanał akcji jest prywatny, więc zbieżność numeru z inną aplikacją niczego nie psuje). Odbiorca przyjmuje cały zakres.
- **Numer próby 0–63:** GRP_DATA nie ma znacznika czasu, a szyfr MeshCore nie ma losowego elementu — ponowienie tej samej ramki (meldunek 3×, SOS co 2 min do odwołania, zadanie) byłoby bajt w bajt takie samo, a repeatery pamiętają 160 ostatnich pakietów bez limitu czasu i odrzuciłyby je jako duplikat. Dlatego nadawca liczy, ile razy wysłał tę samą ramkę (10 min od ostatniego nadania), i wpisuje numer próby: **bity 0–3 → dolne 4 bity typu danych, bity 4–5 → bity 6–7 bajtu typu ramki** (typy ramek kończą się na 0x3F). Odbiorca zeruje oba miejsca — kolejne próby to dla niego ta sama ramka (deduplikacja po nadawcy i seq). Ta sama ramka powtórzy się w eterze bajt w bajt dopiero po 64 próbach (SOS co 2 min: po ok. 2 h).
- **Wewnątrz aplikacji ramka dalej jest tekstem „§” + base64url** (internet, most wozu, dziennik, zmienna radia `sar_frame`). Zamiana tylko na styku z radiem: `session.js` (CMD 62 `CMD_SEND_CHANNEL_DATA` / RESP 27 `CHANNEL_DATA_RECV`), w firmware `SarCore::send` / `SarCore::onChannelData`.
- Firmware i aplikacja nadal **odbierają** dawny tekst „§…” (np. z telefonu ze starą aplikacją), ale wysyłają już tylko GRP_DATA. Przełącznika nie ma (decyzja 10.12.2026) — wszystkie radia muszą mieć firmware 0.13.0+, a telefony nową aplikację.
- Repeatery sieci Południe (zwykły firmware MeshCore) przekazują GRP_DATA tak samo jak tekst: przekazywanie floodu nie zależy od rodzaju pakietu, działają te same limity (`flood.max`, region/scope). Repeater MeSAR (RAK) rozpoznaje kanał akcji po hashu kanału dla GRP_TXT i GRP_DATA.

| Ramka | Bajty w eterze: tekst → GRP_DATA (nazwa radia ok. 10 znaków) |
|---|---|
| POZYCJA (17 B) | 55 → 39 (ok. −22% czasu nadawania) |
| MELDUNEK (27 B) | 71 → 39 (ok. −32%) |
| SEKTOR, 10 rogów (47 B) | 87 → 71 (ok. −15%) |
| ACK / PONG | 39 → 23 (ok. −25%) |

### Nagłówek (4 B, każda ramka)

| Bajt | Pole | Opis |
|---|---|---|
| 0 | typ | kod ramki (bity 0–5); w eterze bity 6–7 = część numeru próby (rozdz. 2.1) |
| 1 | id | nadawca 0–6 |
| 2–3 | seq | licznik ramek nadawcy (uint16) |

---

## 3. Ramki

### 0x01 POZYCJA (16 B, z aplikacji 17 B)
Co 30–60 s w ruchu (po > 20 m), rzadziej na postoju. Bez ACK.

| Pole | B | Opis |
|---|---|---|
| nagłówek | 4 | |
| dLat, dLon | 3+3 | int24, przesunięcie od bazy |
| wysokość | 2 | int16, m n.p.m. |
| dokładność | 1 | m; 255 = brak fixa |
| bateria | 1 | 7 bit %, 1 bit ładowanie |
| status | 1 | bity: w ruchu, w sektorze, SOS aktywny, GPS z radia/telefonu |
| sektor | 1 | 0 = brak |

**Bajt 17 (opcjonalny, od 4.12.2026):** bateria **telefonu** — bity 0–6: procent 0–100 (127 = nieznana), bit 7 = pole
`bat` (bajt baterii wyżej) pochodzi z **radia**. Wysyła go aplikacja; samo radio (firmware companion) i starsze
aplikacje wysyłają 16 B — odbiorca traktuje wtedy `bat` jako jedyną znaną wartość. Ramka dalej mieści się w dwóch
blokach szyfru (17 + 4 B). Firmware nie czyta cudzych ramek pozycji, więc nie wymaga zmian.

### 0x02 MELDUNEK (12–24 B)
Z ACK, ponawiany 3× co 20 s. Nagłówek 4 + dLat/dLon 6 + kod 1 + odniesienie 1 (sektor/ID) + tekst do 12 B UTF-8 (kolejność jak w `sarproto.js`; numer meldunku to seq z nagłówka — osobnego pola nie ma, poprawka 15.12.2026).

Kody meldunków:

| Kod | Znaczenie |
|---|---|
| 0x01 | Sektor zakończony |
| 0x02 | Miejsce niedostępne |
| 0x03 | Znalezisko (do 4.12.2026 „Ślad / przedmiot”) |
| 0x04 | Potrzebuję wsparcia |
| 0x05 | **ODNALEZIONO** |
| 0x06 | Wezwij do mnie |
| 0x07 | Niska bateria |
| 0x08 | Wszystko OK (odpowiedź na wywołanie dowódcy; ThinkNode M1: „Przyjąłem” po wiadomości dowódcy) |
| 0x09 | Idę na pomoc — odniesienie = numer ratownika, który nadał SOS (ThinkNode M1: „Idę”) |
| 0x10 | Wolny tekst |

Rodzaje znalezisk (meldunek z pozycją, tekst = opis do 12 B; zdjęcie tylko łączem internetowym):

| Kod | Znalezisko |
|---|---|
| 0x30 | Odzież |
| 0x31 | Przedmiot |
| 0x32 | Ślady stóp |
| 0x33 | Świadek |
| 0x34 | Wskazanie psa |
| 0x35 | Ślady pobytu (ognisko, opakowania) |
| 0x36 | Inne |

Kody statusu zespołu (jak w SIRON):

| Kod | Status |
|---|---|
| 0x20 | W gotowości |
| 0x21 | Sprawdzanie sektora |
| 0x22 | Powrót |
| 0x23 | Praca zakończona |
| 0x24 | Przerwa (od firmware 0.2.0 / aplikacji z 3.12.2026; starsze aplikacje pokażą to jako zwykły meldunek) |

### 0x03 ACK (7 B)
Nagłówek 4 + ID nadawcy potwierdzanej ramki 1 + jej seq 2.

### 0x04 APEL (5 B, dowódca)
Nagłówek 4 + nr apelu 1.

### 0x05 ODPOWIEDŹ NA APEL (12 B)
Nagłówek 4 + nr apelu 1 + dLat/dLon 6 + bateria 1. Każdy odpowiada **w swoim slocie: ID × 3 s** po usłyszeniu apelu. Brak odpowiedzi w 25 s = alarm u dowódcy.

### 0x06 SOS (11 B)
Nagłówek 4 + dLat/dLon 6 + przyczyna 1 (przycisk / brak ruchu X min / z aplikacji). Co 30 s do ACK dowódcy, potem co 2 min do odwołania.

### 0x07 SOS KONIEC (5 B)
Nagłówek 4 + numer osoby, której SOS się kończy (1 B). Wysyła poszkodowany albo dowódca (wtedy numer poszkodowanego).

### 0x08 SEKTOR (maks. 47 B, dowódca)
Nagłówek 4 + nr sektora 1 + **nr zespołu** 1 (0 = nieprzydzielony; w protokole 0.1 była tu maska bitowa ratowników 1–6) + liczba punktów 1 + punkty po 4 B (int16 E/N, jednostki 5 m od bazy), **maks. 10 punktów** (od 5.12.2026; wcześniej 5 i 27 B). Większe kształty są upraszczane przed wysłaniem. Tekst w kanale ok. 65 znaków; pakiet w eterze ok. 100 B (SF9: ok. 1,2 s). Sektor nie jest nadawany cyklicznie, tylko przy utworzeniu, przydziale i zmianie kształtu.

**Rodzaj sektora (14.12.2026):** po punktach opcjonalnie 2 B — rodzaj (1 = A obszarowy, 2 = Q szybki, 3 = DRON, 4 = P pies, 5 = W woda; 0/brak = stary sektor „S-nn”) i numer w rodzaju. Nazwa: `A-01`, `DRON-02` (`secLabel` w `sarproto.js`); na ekran radia skrót `A1`, `D2` (`secShort`). Ramka do 49 B. Radia i aplikacje sprzed zmiany ignorują dwa bajty na końcu (firmware czyta tylko `3 + n·4` B). Companion 0.14.1 (M1, Wio) pokazuje te nazwy: pasek „R3·A1” / „R3·D1”, ekran sektora i alarm „POZA SEKTOREM A-01”, wpis „Przydział: sektor DRON-01”.

**Zgodność:** radio z firmware sprzed zmiany bierze pierwsze 5 punktów (bez awarii, ale obrys obcięty → możliwy fałszywy alarm „POZA SEKTOREM”). Firmware z obsługą 10 punktów — w następnym wydaniu firmware (zbiorczo z innymi zmianami).


**Usunięcie sektora (3.12.2026):** ramka SEKTOR bez narożników (n = 0) i z zespołem 0 — odbiorcy kasują sektor i jego kartę zadania; radio zwalnia przydział. Podział i łączenie sektorów w aplikacji dowódcy to zwykłe ramki SEKTOR (nowy kształt, nowy numer) oraz usunięcie.

**Liczba narożników (20.12.2026):** aplikacja wysyła do 20 narożników (`SEC_MAX` w `sarproto.js`; ramka do 87 B). Firmware radia przyjmuje 20 od zmiany w `SarCore` z 20.12.2026 (`_poly_e[20]`); radio ze starszym firmware bierze pierwsze 10 i ma ucięty obrys (błędne „poza sektorem”) — do czasu wgrania nowego firmware sektory dla zespołów z radiem lepiej trzymać do 10 narożników.
### 0x09 STATUS SEKTORA (7 B)
Nagłówek 4 + nr sektora 1 + status 1 + pokrycie % 1.

Statusy sektora (kolory jak w SIRON):

| Kod | Status | Kolor |
|---|---|---|
| 0 | Do przeszukania | czerwony |
| 1 | Do ponownego przeszukania | żółty |
| 2 | Przeszukany | zielony |
| 3 | Nad wodą | niebieski |
| 4 | Dron / śmigłowiec | jasnoniebieski |
| 5 | Zakaz wejścia | czarny |
| 6 | W trakcie | (kolor zespołu) |

### 0x0D ZADANIE (≤ 27 B, dowódca)
Karta zadania dla sektora. Nagłówek 4 + nr sektora 1 + rodzaj 1 (0 szybkie, 1 szczegółowe, 2 wzdłuż linii, 3 punkt/obiekt) + priorytet 1 (1 wysoki, 2 normalny, 3 niski) + godzina powrotu 1 (0–23, 255 = brak) + minuta 1 + cel do 18 B UTF-8.
Ratownicy przypisani do sektora odpowiadają ACK (seq ramki ZADANIE) — dowódca widzi, kto potwierdził. Godzina powrotu jest lokalna (czas telefonu); po jej upływie bez raportu dowódca dostaje alarm.

### 0x0E RAPORT PO POWROCIE (≤ 21 B)
Nagłówek 4 + nr sektora 1 + przeszukane % 1 + warunki 1 (0 dobre, 1 średnie, 2 słabe) + liczba znalezisk 1 + uwagi do 12 B. Z ACK jak meldunek.
Dowódca ustawia status sektora sam: ≥ 90% i dobre warunki → przeszukany, inaczej → do ponownego (i rozsyła STATUS SEKTORA). POD w aplikacji ≈ przeszukane % × 0,8 / 0,6 / 0,4 (szacunek).

### 0x0F DRON (14 B, dowódca)
Pozycja drona z odbiornika Remote ID (ESP32 w wozie). Nagłówek 4 + nr drona 1 + dLat/dLon 6 + wysokość nad startem int16 (m) 2 + prędkość 1 (0,5 m/s). Co 60 s na drona, tylko gdy włączone „Wysyłaj pozycję drona zespołom”. Bez ACK.

### 0x10 ZESPÓŁ (≤ 27 B, dowódca)
Nagłówek 4 + nr zespołu 1 + rodzaj 1 (0 pieszy, 1 pies, 2 dron, 3 quad, 4 konny, 5 łódź, 6 inny) + nawigator 1 + liczba ratowników z radiem k 1 (≤ 8) + ich numery k + nazwa (reszta, ≤ 19−k B UTF-8).
Wysyłana przy zmianie składu i po każdej ramce AKCJA, co 2 s na zespół. Pusta lista i pusta nazwa oznaczają usunięcie zespołu. Radio/telefon, którego numer jest na liście, przyjmuje ten zespół. Gdy numeru nie ma, a był w tym zespole, radio zostaje bez zespołu. Zespoły bez radia (np. PSP) zna tylko dowódca.

### 0x11 PRZEDSTAWIENIE (≤ 20 B, ratownik)
Nagłówek 4 + zespół 1 + flagi 1 (bit 0: GPS z radia, bit 1: czekam na zatwierdzenie) + znacznik urządzenia 2 (losowy, stały) + kryptonim do 12 B.
Wysyłane po dołączeniu do akcji, po zmianie numeru i co 10 min; **dopóki dowódca nie zatwierdzi — co minutę** (zgłoszenie do akcji).
Numer z konta (telefony z wozu 1–6, konta osobowe 7–199) jest stały: przy kolizji aplikacja tylko ostrzega, nie losuje nowego. Dowódca uzupełnia listę osób. Gdy radio zgłasza zespół inny niż w składzie dowódcy, dowódca ponawia ramkę ZESPÓŁ.

### 0x12 PUNKT (≤ 26 B, dowódca)
Nagłówek 4 + nr punktu 1 + rodzaj 1 (0 sztab, 1 dom zaginionego, 2 pustostan/budynek, 3 punkt koncentracji, 4 lądowisko LPR, 5 zagrożenie, 6 punkt wywiadu, 7 inny; **255 = usuń**) + dLat/dLon 6 + promień uint16 (m, 0 = bez okręgu) + nazwa ≤ 12 B.
Wysyłany po utworzeniu lub zmianie punktu i powtarzany po ramce AKCJA (za zespołami, co 2 s). U ratownika punkt jest na mapie i na liście „Prowadź do punktu”.

### 0x13 ZATWIERDZENIE (10 B, dowódca)
Nagłówek 4 + numer ratownika 1 + znacznik urządzenia 2 (z PRZEDSTAWIENIA; 0 = dowolne) + kod 2 (1000–9999) + tak/nie 1 (1 zatwierdzony, 0 odebrany dostęp).
Dowódca wysyła po zatwierdzeniu (ręcznie albo automatycznie) i ponawia, gdy dostaje PRZEDSTAWIENIE z flagą „czekam” od już zatwierdzonego (nie częściej niż co 30 s). Ratownik przyjmuje ramkę tylko ze swoim numerem i znacznikiem. Niezatwierdzeni są u dowódcy na mapie szarzy; ich ramki (pozycja, meldunki, **SOS**) są normalnie obsługiwane.

### Apel (protokół 0.2)
Okno odpowiedzi: (numer mod 20) × 3 s + losowo 0–2 s. Dowódca czeka 65 s.

### 0x0A AKCJA (18 B + podpis 68 B, dowódca)
Przy starcie i co 10 min. Nagłówek 4 + ID akcji 2 + baza lat/lon int32 1e-6 (8 B) + interwał pozycji 1 + flagi 1 (bit 0: tryb akcji, bit 1: koniec akcji) + rezerwa 2. Podpis dowództwa (czas 4 B + Ed25519 64 B): rozdz. 5.

---

### Kontrola czasu (logika w aplikacji dowódcy, bez nowych ramek)
- **Brak kontaktu:** brak jakiejkolwiek ramki od ratownika przez ustawiony próg (5–30 min, domyślnie 10) → alarm dźwiękowy, wpis w dzienniku, przycisk „Wywołaj” (wiadomość „<kryptonim> odezwij”). Przyjęty alarm przypomina się po kolejnym progu ciszy. Ratownik ze statusem „Praca zakończona” nie jest pilnowany.
- **Spóźniony powrót:** minęła godzina powrotu z ramki ZADANIE, a nie ma RAPORTU PO POWROCIE.
- **Czuwak (telefon ratownika):** w statusie „Sprawdzanie sektora”, gdy przez 10–30 min (domyślnie 20) pozycja nie zmienia się o więcej niż 25 m i nikt nie dotyka telefonu — pytanie „Wszystko w porządku?”; bez odpowiedzi w 60 s → SOS z przyczyną 2 (brak ruchu).

## 4. Przekazywanie (firmware MeSAR RPT i repeater w aucie)

| Typ | Limit hopów | Wygaszanie powtórek |
|---|---|---|
| wszystkie ramki SAR | **7** | tak |
| SOS, SOS KONIEC | 7 | **nie** (każdy przekazuje zawsze, raz) |

Zasady:
1. **Deduplikacja:** tablica 64 ostatnich hashy pakietów na 5 min. Każde radio przekazuje dany pakiet najwyżej raz, więc limit hopów nie zwiększa obciążenia kanału.
2. **Opóźnienie:** losowe, krótsze przy słabszym SNR odbioru (dalsze radio nadaje pierwsze).
3. **Wygaszanie powtórek:** jeśli w czasie oczekiwania radio usłyszy przekazanie tego pakietu z SNR > −5 dB, rezygnuje. *(Stan 15.12.2026: niezaimplementowane — companion przekazuje flood MeshCore z deduplikacją z pkt 1.)*
4. **Retransmisja z auta = potwierdzenie:** radio, które usłyszy, że auto przekazało pakiet, rezygnuje bez względu na SNR. *(Niezaimplementowane, jak pkt 3.)*
5. **Auto** zawsze przekazuje ruch SAR i nie stosuje wygaszania.
6. **Bezpiecznik:** przy własnym nadawaniu > 6% w ostatniej godzinie radio przestaje przekazywać pozycje (meldunki i SOS przekazuje dalej). *(Zaimplementowane w companionie 0.14.0: liczy czas własnych ramek i przekazań w kubełkach minutowych; pomija cudzą POZYCJĘ, gdy suma z nią przekroczyłaby 216 s/h.)*

Różne ścieżki są zaletą: pakiet idzie równolegle kilkoma drogami, pierwsza kopia wygrywa, kolejne są odrzucane jako duplikaty.

---

## 5. Ramki sterujące i podpisy dowództwa (17.12.2026, firmware 0.15.0)

Ramki, które zmieniają stan radia albo telefonu ratownika, są **podpisane kluczem dowództwa Ed25519**:

| Ramka | Kto sprawdza podpis (ramki z radia) | Skutek bez ważnego podpisu |
|---|---|---|
| 0x0A AKCJA (start, punkt bazowy, interwał, koniec akcji, puls) | radio companion 0.15.0+, aplikacja ratownika | radio i aplikacja ignorują ramkę (wpis „Odrzucono AKCJA bez podpisu dowództwa” w dzienniku radia, najwyżej co 10 min) |
| 0x13 ZATWIERDZENIE (dostęp ratownika do akcji, odebranie dostępu) | aplikacja ratownika | ignorowana |

- **Format:** `[ramka][czas u32 LE, sekundy Unix][podpis 64 B]` — AKCJA 18 → 86 B, ZATWIERDZENIE 10 → 78 B. Podpisana treść = ramka z wyzerowanymi bitami numeru próby (bity 6–7 bajtu 0) + czas. Starsze dekodery czytają pola ramki i pomijają dopisane bajty.
- **Ochrona przed powtórzeniem:** odrzucana ramka z czasem starszym niż ostatnio przyjęta podpisana ramka albo różniącym się o ponad 15 min od zegara radia/telefonu (radio sprawdza okno tylko przy ustawionym zegarze).
- **Klucz:** jedna para kluczy dowództwa dla grupy (nie klucz radia dowódcy). Generuje ją workflow „Klucz dowództwa” (`.github/workflows/klucz-dowodztwa.yml`): ziarno prywatne tylko jako sekret Workera `CMD_SIGN_KEY` (+ `CMD_SIGN_PUB`), klucz publiczny w `app/www/js/cmdkey.js` i `firmware/companion_sar/CmdKey.h`. Aplikacja dowódcy pobiera ziarno z `GET /auth/cmdkey` (tylko konta dowódca/admin, nie urządzenia) i trzyma je lokalnie — podpisuje bez internetu. Serwer bazy ma kopię w kopii kont (`/auth/sync`). Wylogowanie albo konto ratownika usuwa ziarno z urządzenia.
- **Wymiana klucza:** workflow z polem „nowy” = WYMIEŃ → nowe ziarno, nowy klucz publiczny w aplikacji i firmware; radia trzeba przeflashować.
- **Ramki z internetu** (serwer z kontami, most bazy) i ramki od własnego telefonu przez Bluetooth (`sar_frame`, `sar_act`) nie wymagają podpisu.
- **Puls przez internet** (AKCJA z `NET_BEAT`) nie jest podpisywany.
- **Zgodność:** radia przed 0.15.0 odrzucają ramki > 64 B. Dopóki nie wszystkie radia mają 0.15.0, aplikacja dowódcy (Łączność → „Zgodność z radiami przed 0.15.0”, domyślnie włączone) nadaje obok podpisanej AKCJI kopię bez podpisu (+21 B na puls). Nowe radia i aplikacje kopię odrzucają. Po wgraniu 0.15.0 wszędzie — wyłączyć.
- Bez klucza publicznego w aplikacji/firmware (`CMD_PUB` puste, `MESAR_CMD_KEY_ON 0`) wszystko działa jak przed 0.15.0.
- **Bez podpisu zostają** (świadomie): SEKTOR, ZADANIE, ZESPÓŁ, PUNKT, NAZWA, PING, wiadomości — częste lub długie, a ich podrobienie nie zmienia działania radia. Chroni je prywatny klucz kanału akcji.

### Zamknięta lista poleceń

| Polecenie | Companion | Repeater OSP / auto |
|---|---|---|
| Tryb akcji wł./wył. | tak | tak |
| ~~Przełącz preset SF6 ↔ SF9~~ — usunięte 15.12.2026 | – | – |
| Interwał pozycji | tak | – |
| Limit obcego ruchu (0–5%) | – | tak |
| Przekazywanie (RPT) wł./wył. | tak | – |

**Nie da się zmienić ramką:** kluczy, haseł, listy zaufanych, dowolnej częstotliwości ani parametrów radia, firmware. Trwałe zmiany repeaterów robi administrator przez zwykłe zdalne logowanie MeshCore.

### 0x0B PRZEŁĄCZ PRESET — zarezerwowana (SF9 usunięty 15.12.2026)
Aplikacja jej nie wysyła. Companion 0.14.0 przyjmuje z niej tylko wartość 0 (powrót na SF6 radia, które zostało na SF9 po starszym firmware); repeater RPT 0.5.0 jej nie czyta. Dawniej: 6 B, nagłówek 4 + preset 1 + za ile sekund 1; powrót sam po 10 min ciszy.

### 0x0C USTAWIENIE (podpisana)
Pozostałe polecenia z listy powyżej (kod polecenia 1 B + wartość).

---

## 6. Bramka w aucie i panel

- Companion dowódcy odszyfrowuje wszystkie ramki, tablet / router LTE wysyła je jako JSON na serwer (kolejka przy braku zasięgu).
- Panel dla innych służb: **tylko podgląd**, link z tokenem akcji wygasający po jej zamknięciu.
- **Bez MQTT** (obserwatorzy sieci nie przekazują ruchu SAR).
- Gęsty ślad (co kilka sekund) zapisywany lokalnie w telefonie; przez radio idą tylko punkty co 30–60 s. Pełny ślad synchronizuje się przez LTE lub po powrocie do wozu, dla dokładnego pokrycia terenu.

---

## 7. Bilans kanału (6 ratowników)

SF6 ma kilka razy krótszy czas nadawania niż dawny SF9 (pakiet ok. 40 B — rzędu 0,1 s). Pozycja co 30–60 s przy średnio 2 nadaniach na pakiet daje kilka procent zajętości kanału. Bezpiecznik 6%/h (rozdz. 4 pkt 6) chroni przed zalaniem kanału przez jedno radio. (Bilans dla SF9 z 5.12.2026 — w historii repozytorium.)


## Zmiany 4.12.2026

- **MELDUNEK 0x05 ODNALEZIONO:** pole `ref` — bity 6–7 = stan osoby (0 nieznany, 1 przytomna, 2 nieprzytomna / pilna
  pomoc, 3 brak funkcji życiowych), bity 0–5 = numer sektora (sektor > 63 wysyłany jako 0). Radio bez aplikacji wysyła
  stan 0. Starsza aplikacja potraktuje `ref` jako numer sektora (64–255) — tylko błędny sektor we wpisie.
- **ZESPÓŁ:** nowe wartości `kind`: 7 szybka trójka, 8 tyraliera, 9 pies tropiący, 10 pies rewirowy.


### POZYCJA — drugi bajt dodatkowy (5.12.2026)
Tylko w ramkach przez internet (flaga NET_ONLY): po bajcie baterii telefonu opcjonalny bajt zasięgu telefonu — bity 0–2 kreski 0–4 (7 = nieznane), bity 3–4 rodzaj (0 nieznany, 1 brak sieci, 2 komórkowa, 3 Wi-Fi). Dekoder czyta go tylko, gdy jest. Ramki radiowe go nie mają.


## PING / PONG i puls dowódcy (5.12.2026, firmware 0.8.0)
- **PING 0x14** (dowódca, 7 B): nagłówek 4 + do kogo 1 (255 = wszyscy w akcji) + numer pingu u16. Odpowiada **samo radio** ratownika (firmware ≥ 0.8.0), także gdy telefon jest połączony — aplikacja ratownika PING ignoruje. Do jednej osoby: odpowiedź po 0,1–0,6 s; do wszystkich: radio nr N odpowiada po (N mod 20) s + do 0,8 s.
- **PONG 0x15** (radio ratownika, 9 B od firmware 0.10.0): nagłówek 4 + numer pingu u16 + SNR pingu w radiu ratownika (i8, ×4) + bateria radia % + preset 1 B (od 0.14.0 zawsze 0 = SF6; starsze radia: 8 B bez tego bajtu). Dowódca liczy tylko PONG, który doszedł radiem (nie internetem).
- Aplikacja dowódcy: do jednej osoby 3 próby co 10 s; do wszystkich jedna ramka i wynik po 25 s.
- **Puls przez radio:** dowódca nadaje ramkę AKCJA co 1/2/5 min (domyślnie 2; Łączność → Puls wozu). Radio ratownika liczy „wóz słyszany” od każdej ramki od numeru 0.
- **Puls przez internet:** AKCJA z flagą `NET_BEAT` (4) co 30 s, tylko internetem — most wozu nie przekazuje jej do radia.
- Zmienna `sar_net:0|1` (telefon → radio co 30 s): telefon ma kontakt z wozem przez internet. Ekran radia: „R 3 min · tel. ok” (bez telefonu jak dawniej „słyszany N min”).


## NAZWA 0x16 (5.12.2026, firmware 0.10.1)
Nagłówek 4 + numer akcji u16 (od 6.12.2026, firmware 0.12.3) + nazwa akcji UTF-8 do 24 B. Od dowódcy (nr 0): przy zmianie nazwy, ogłoszeniu akcji i zatwierdzeniu ratownika. Zmienna radia `sar_frame:<base64url ramki>` — telefon przekazuje radiu ramki ZESPÓŁ / SEKTOR / STAN SEKTORA / NAZWA od nr 0.

## POLECENIE 0x17 i NADAJ 0x18 — zastępca dowódcy (6.12.2026, tylko aplikacja)
**NADAJ 0x18** (od dowódcy nr 0): nagłówek 4 + target u8 + uprawnienia u16 (bity: 0 zatwierdzanie, 1 przydział, 2 zadania, 3 wiadomości i apel, 4 status sektorów, 5 rysowanie, 6 sektor od razu do zespołów, 7 usuwanie, 8 SF9/SF6, 9 koniec akcji). 0 = odebranie roli. Domyślnie 0b111111. Dowódca powtarza NADAJ przy ogłoszeniu akcji i po odrzuconym poleceniu.
**POLECENIE 0x17** (od zastępcy, z potwierdzeniem ACK jak meldunek): nagłówek 4 + op u8 + dane:
- 1 zatwierdź: id u8 · 2 przydział: nr sektora u8, zespół u8 · 3 status sektora: nr u8, status u8
- 4 zadanie: nr u8, rodzaj u8, priorytet u8, godz. powrotu u8 (255 = brak), min u8, cel UTF-8 do 18 B
- 5 wiadomość do wszystkich: tekst UTF-8 do 60 B · 6 apel (bez danych)
- 7 projekt sektora: liczba narożników u8 + i16 wsch./półn. w jednostkach 5 m względem bazy (jak SEKTOR)
- 8 prośba o uprawnienie: numer bitu u8
- 9 usuń z akcji: nr osoby u8 · 10 tryb SF9/SF6 — usunięty 15.12.2026, ignorowany · 11 koniec akcji (bez danych)
- W aplikacji numer osoby (op 1 i 9) to pole `who` — `id` w nagłówku to zawsze nadawca.
Radia (firmware) tych ramek nie interpretują — skutki idą od dowódcy zwykłymi ramkami (SEKTOR, ZADANIE, ZATWIERDZENIE…).
