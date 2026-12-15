# Integracja MeSAR ↔ SARIA: propozycja API

Zasada: **SARIA planuje** (strefy, sektory, wywiad, GSM, AI), **MeSAR prowadzi akcję w terenie** (łączność MeshCore bez internetu, pozycje, meldunki, SOS, znaleziska, drony). Nie dublujemy planowania w MeSAR.

## Przepływ
1. Dowódca planuje w SARIA.
2. MeSAR dowódcy pobiera plan: punkt ostatniego widzenia (PLS), punkty, strefy i sektory z priorytetami.
3. MeSAR upraszcza sektory do 10 narożników i wysyła je radiem do zespołów. Pełny kształt zostaje u dowódcy.
4. MeSAR odsyła do SARIA:
   - status i pokrycie sektorów;
   - raporty zespołów po powrocie (% przeszukania, warunki, POD);
   - znaleziska i obserwacje z pozycją i godziną.
5. Gdy SARIA przeliczy plan (nowa obserwacja, wywiad), MeSAR pobiera nową wersję i pokazuje dowódcy różnice przed wysłaniem do zespołów.

## Proponowane punkty API (REST, JSON, WGS84)

Autoryzacja: klucz API jednostki (`Authorization: Bearer …`), osobny dla każdej OSP, z możliwością odwołania. Klucz trzyma serwer MeSAR (Cloudflare Worker, sekret). Aplikacja w telefonie nie zna klucza, a serwer przekazuje zapytania.

| Metoda | Ścieżka | Co robi |
|---|---|---|
| GET | `/api/v1/actions?status=active` | lista aktywnych akcji jednostki: `id`, `name`, `profile`, `created_at`, `updated_at`, `plan_version` |
| GET | `/api/v1/actions/{id}/plan` | plan jako **GeoJSON FeatureCollection** (niżej); nagłówek `ETag` / `plan_version`, żeby pytać co 1–2 min bez pobierania całości |
| POST | `/api/v1/actions/{id}/observations` | obserwacja / znalezisko z MeSAR: `{type, lat, lon, time, text, source:"MeSAR", team, photo_url?}` |
| POST | `/api/v1/actions/{id}/sectors/{sector_id}/status` | `{status, coverage_pct, pod, team, time, note}` |
| GET (opcjonalnie) | `/api/v1/actions/{id}/events` | SSE lub webhook „plan zmieniony”, zamiast odpytywania |

### Plan — GeoJSON
Każdy obiekt ma `properties.kind`:
- `pls`: punkt ostatniego widzenia, `time` (ISO 8601);
- `point`: `subtype` = dom | praca | koncentracja | obserwacja | cel, `name`;
- `zone`: okrąg/obszar strefy, `percentile` (25/50/75/95), `radius_m`;
- `sector`: wielokąt (lub linia dla sektorów wzdłuż rzek/dróg z `buffer_m`):
  - `id` (stały między wersjami planu), `name` (S1, S2…);
  - `priority` (1 = najwyższy), `zone` (rdzenna / rozszerzona…);
  - `type` (las, rzeka, droga, klin, rdzeń…), `area_ha`;
  - `suggested_team` (pieszy, pies, dron, quad);
- `bts` (opcjonalnie): sektor BTS z modułu GSM.

**Bez danych osobowych w planie.** Wywiad, telefony i nazwiska zostają w SARIA. MeSAR potrzebuje tylko geometrii, priorytetów i profilu (np. „demencja”), bo plan trafia do wielu telefonów ratowników.

### Wymagania techniczne
- Stałe `id` sektorów między przeliczeniami (MeSAR wiąże z nimi zespoły i statusy).
- Odpowiedź planu do ok. 200 kB; współrzędne do 6 miejsc po przecinku.
- Limit zapytań, np. 60/min na klucz.
- Środowisko testowe (test.saria.one) z kluczem testowym.

## Do czasu API
Import ręczny: w SARIA „📡 Eksport GPX” lub „💾 Pobierz JSON” → w MeSAR (Wywiad lub Sektory) „Import planu SARIA”. Do zrobienia po otrzymaniu przykładowych plików.


---

## Wersja 1 uzgodniona z autorem SARIA (1.12.2026)

Odpowiedź SARIA: API zrobią na swoich funkcjach w Vercelu i bazie Supabase, ale z ograniczeniami:
- Trwające akcje nie są dziś w chmurze (tabela `operations` dostaje akcję dopiero po „Zamknij akcję”). Trzeba dodać zapis w trakcie ze statusem „aktywna”.
- SARIA **nie liczy wielokątnych sektorów**. Ma strefy-okręgi wokół punktu (percentyl 50/75/95 + POA), klin kierunku i punkty z OSM.
- Stałe ID są do wprowadzenia (dziś zadania mają numery w rodzaju `t0s0`).
- Obserwacje z MeSAR trafiają do skrzynki do zatwierdzenia. Plan przelicza dowódca w SARIA, a nie przeliczenie automatyczne.
- Statusy zadań z MeSAR trafiają do osobnej tabeli, którą SARIA scala w panelu dowódcy.
- Klucze: osobny dla każdej jednostki, w bazie tylko skrót, z możliwością odwołania. Klucz testowy widzi tylko akcje testowe.

### Stanowisko MeSAR (propozycja)
1. **Zapis trwających akcji w chmurze: tak.** Bez tego API nie ma sensu.
2. **Dom i praca:** przychodzą jako `point` z `subtype: "istotny"`, bez opisu i adresu, z flagą `sensitive: true`.
   - W MeSAR trafiają tylko do aplikacji dowódcy (przez serwer MeSAR) i **nie są wysyłane automatycznie** na telefony ratowników.
   - Dowódca sam decyduje, czy zrobić z nich punkt akcji (ramka PUNKT z nazwą, którą sam nada).
3. **Na start strefy-okręgi w obecnym kształcie.** Sektory dzieli MeSAR po stronie dowódcy: strefa (pierścień 50/75/95%) → wycinki wg kierunku, wielokąty do 5 narożników do radia. Wielokątne sektory z terenem w SARIA to temat na później.

### Format v1 (propozycja do odpowiedzi)
`GET /api/v1/actions?status=active` → `[{id, name, profile, created_at, updated_at, plan_version, test}]`

`GET /api/v1/actions/{id}/plan` → GeoJSON FeatureCollection, `properties.kind`:
- `pls`: `{time, source: "pls" | "obserwacja"}` (aktualny punkt odniesienia po re-kotwiczeniu);
- `zone`: Point + `{id, percentile, radius_m, poa}`, okrąg wokół punktu;
- `wedge`: Polygon + `{id, bearing_deg, spread_deg}`, klin kierunku ruchu;
- `task`: `{id (stały), zone_id, name, priority, status, pod, team}`, jeśli zadania są w panelu dowódcy;
- `point`: Point + `{id, subtype: woda | cel | istotny | koncentracja, name?, sensitive?}`.

Nagłówki: `ETag` = `plan_version`; `If-None-Match` → 304.

`POST /api/v1/actions/{id}/observations` → do skrzynki „do zatwierdzenia”: `{type, lat, lon, time, text, team, source: "MeSAR", photo_url?}`.

`POST /api/v1/actions/{id}/tasks/{task_id}/status` → `{status, coverage_pct, pod, team, time, note}` (osobna tabela, scalana w panelu).

### Pliki umowy i atrapa (1.12.2026)
- `docs/saria-api.openapi.yaml`: dokładna umowa v1 (OpenAPI 3.1) dla autora SARIA.
- `tools/saria-mock/`: atrapa API SARIA, na której MeSAR jest już zrobiony i przetestowany (`app/tests/saria_test.py`).
- Serwer MeSAR (`server/src/index.js`) ma pośrednika `/saria/*`:
  - przepuszcza tylko ścieżki z umowy;
  - dokłada klucz SARIA z sekretu `SARIA_KEY`;
  - wymaga tokena dowódcy `X-MeSAR-Token` (sekret `SARIA_PROXY_TOKEN`);
  - adres API w zmiennej `SARIA_URL` (domyślnie `https://test.saria.one/api/mesar/v1`).
  Sekrety dodaje się w GitHub → Settings → Secrets and variables → Actions. Workflow „Wdróż na Cloudflare” wgrywa je do Workera.
- W aplikacji: Ustawienia → SARIA (tryb „Przez serwer MeSAR” z tokenem albo „Bezpośrednio (test)”). Wywiad → „Plan z SARIA”, Sektory → „Sektory ze stref SARIA”.

---

## Umowa 0.1.0-draft od SARIA (1.12.2026, wieczór) — wdrożona w MeSAR

`docs/saria-api.openapi.yaml` jest teraz **kopią pliku SARIA** (źródło prawdy: repo `lczernik/saria-app`, zmiany przez pull request do SARIA). Nasz wcześniejszy szkic jest w historii gita.

Co się zmieniło względem naszego szkicu i jak to obsługuje MeSAR:
- Adres: `https://test.saria.one/api/mesar/v1` (domyślny `SARIA_URL` w Workerze i w workflow); produkcja `https://saria.one/api/mesar/v1`.
- `GET /actions` zwraca `{actions:[…]}`, pole `profile_category`.
- Plan: nagłówek `saria` (wersja, `notices`, `blocked`, `twin_track`). **`notices` pokazujemy dowódcy w całości** (karta „Plan z SARIA”). `blocked` → komunikat, brak stref.
- Strefy to wielokąty-pierścienie z `percentile_min/max`, `poa`, `poa_residual`, `track`. MeSAR rysuje geometrię z SARIA i pokazuje POA — nic nie przelicza.
- Zadania (`kind: task`) mają wielokąt i stałe `id` (np. `T-0001`). Sektory → „Zadania SARIA” → „→ sektor”: kształt upraszczany do 10 narożników (`simplifyRing` w `saria.js`, tylko transport), sektor pamięta `sariaTask`.
- Meldunki z zadań (`POST …/tasks/{id}/status`): `przydzielone` przy przydziale zespołu do sektora z zadaniem SARIA; `zakonczone` po raporcie zespołu — `coverage_pct`, `pod` (0–1 = % × skuteczność warunków 0,8/0,6/0,4), `note`. Idempotentne (`external_id`).
- Obserwacje: typy `znalezisko | slad | swiadek | zagrozenie | inne`, pola `observed_at`, `description`, `team_name`. Rodzaj znaleziska z MeSAR (odzież, przedmiot, ślady stóp, pies…) idzie na początku opisu. „Odnaleziono” idzie jako `inne` z opisem „ODNALEZIONO OSOBĘ”.
- „Obszary dowódcy ze stref SARIA” (podział pierścienia na wycinki) zostają, ale bez POA i nie wracają do SARIA (zasada 3 umowy).
- Atrapa `tools/saria-mock` i test `app/tests/saria_test.py` są przepisane na tę umowę (walidacja pól, 422, duplikaty).

Uwagi do przekazania SARIA: patrz rozmowa z 1.12.2026 (przykład w `getPlan`, liczba wierzchołków stref, typ „odnaleziono”, limit zapytań).

---

## Umowa 0.2.0-draft (1.12.2026, 21:00) — wdrożona w MeSAR

Źródło prawdy: prywatne repo **`lczernik/saria-mesar`** (plik `saria-api.openapi.yaml`, issue #1 „Integracja SARIA ↔ MeSAR (API v1)” — tam pytania; zmiany przez pull request). Konto `aventurovan` jest współpracownikiem. Kod SARIA (`saria-app`) pozostaje zamknięty.

Różnice względem 0.1 i obsługa w MeSAR:
- **Zadania = zadania panelu dowódcy SARIA**, bez własnych kształtów: strefy mają `task_id` (`t{tor}s{nr}`), `code` (S1…), `status`, `pod_pct`; punkty-zadania: `s0` (dom/praca, `sensitive`), `cel{nr}`. `kind: task` zarezerwowane na wersję 2.
- MeSAR: Sektory → „Zadania SARIA” → **Podziel** (strefa → obszary dowódcy, każdy pamięta `sariaTask`). Raport zespołu z obszaru → **zbiorczy meldunek z zadania strefy**: `coverage_pct` i `pod_pct` = średnia po obszarach strefy (brak raportu = 0), status `w_toku` dopóki nie ma raportów ze wszystkich obszarów, potem `zakonczone`. Przydział zespołu do obszaru → `w_toku` (raz na zadanie).
- Meldunek ręczny z listy zadań (w toku / zakończone / do ponowienia) — także dla `cel{nr}` i `s0`.
- `pod_pct` w % (było `pod` 0–1); statusy meldunku: `w_toku | zakonczone | do_ponowienia`.
- Klin ±45°, `basis`: `obserwacje | drzwi_wyjscia`.
- Atrapa `tools/saria-mock` i `app/tests/saria_test.py` są na 0.2.
- Status SARIA: test.saria.one jeszcze nie odpowiada (osobna baza → API → panel); dadzą znać w issue #1.

### Ustalenia z issue #1 (1.12.2026, 21:25) — wejdą do umowy jako v0.3, w MeSAR już są
- Jeden meldunek na `task_id` strefy; `coverage_pct` i `pod_pct` = **średnia ważona powierzchnią** obszarów (bez raportu = 0); POD obszaru po kilku przejściach = `1 − Π(1 − POD_k)`. SARIA trzyma jedną wartość na zadanie, każdy zatwierdzony meldunek ją zastępuje. (`taskAgg` w `app.js`.)
- Strefy: okrąg ≥ 48 wierzchołków, pierścień jako Polygon z otworem.
- Nowy typ obserwacji `odnaleziono_osobe` (alarm na górze skrzynki SARIA, nadal do potwierdzenia przez dowódcę).
- 429 z `Retry-After`, limit 120 zapytań/min na klucz — MeSAR wstrzymuje zapytania na wskazany czas (pośrednik przepuszcza nagłówek).
- Klucz testowy i akcja `test: true` — po wdrożeniu API na test.saria.one (informacja przyjdzie w issue).

## Umowa 0.4-draft (repo saria-mesar, commit e3abf22, 2.12.2026) — narzędzie „Cele i trasy”

Odpowiedź SARIA w issue #1 (2.12, 21:58) i zmiany w `saria-api.openapi.yaml`. Stan po naszej stronie: **wdrożone 3.12.2026 na atrapie** (`tools/saria-mock` wg 0.4): posty i waga celów w karcie planu i w zakładce „Cele”, trasy liczone w MeSAR, meldunki z celu jako status `cel{nr}`; obsadzenie posta tymczasowo jako obserwacja `inne`.

- **Trasy do celów liczy MeSAR** (czysta geometria). SARIA tras nie wyznacza i w v1 nie planuje.
- **Punkty blokad bierzemy z SARIA**, nie liczymy własnej listy. W planie dochodzi obiekt `kind: post` (moduł „Rozstaw teraz”): `post_id`, `rank` (1 = obsadzić najpierw), `line_class`, `name`, `choke` (gardło: most, tunel, jedyne wyjście), `corridor` (np. rzeka — obserwacja, nie blokada), `in_wedge`, `action`, `ring_radius_m`, `computed_at`. Pierścień rośnie z czasem; posty są przeliczane przy zapisie planu (nowa `plan_version`).
- **Cele `cel{nr}`** dostają `poa` (0–1) i `priority` (1 = sprawdzić najpierw). To założenie projektowe SARIA, niezwalidowane na danych polskich — pokazać to dowódcy. Obiekty dobrane przez MeSAR z OSM nie mają wagi: w ekranie muszą być wyraźnie oddzielone od celów SARIA i bez liczbowego priorytetu.
- **Przejście trasy** = meldunek zadania `cel{nr}` (status + notatka, np. „trasa cel→PLS przebyta”). Trasa nie przenosi POD na strefy. Znaleziska z trasy idą jako obserwacje. Trasy z POD ewentualnie w v2, razem ze śladami GPS.
- Nadal brak: klucza testowego i działającego `test.saria.one`.

## Odpowiedź SARIA 3.12.2026 (issue #1) — zapowiedź v0.5

- Klucz testowy: generują w panelu admina, przekażą Pawłowi bezpośrednio (nie w issue). Trafi do sekretów `SARIA_KEY` / `SARIA_PROXY_TOKEN`.
- Adres potwierdzony: `https://test.saria.one/api/mesar/v1` (przetestowane: lista, plan + 304, obserwacje + duplikat, meldunki, 401/403/404/409/422).
- Akcja testowa z celem i postami pojawi się w `GET /actions?status=active` z `test: true`.
- **Obsadzenie posta — NIE jako obserwacja „inne”** (zatwierdzona obserwacja może przesunąć kotwicę planu). v0.5: typ obserwacji `post_obsadzony` z polami `post_id`, `plan_version` i `lat`/`lon` posta. W SARIA dowódca tylko „odnotowuje” — trafia do chronologii sztabu, nie do zeszytu obserwacji, nie zmienia planu.
  MeSAR (3.12.2026): `sendPostManned()` w `app/www/js/saria.js` wysyła `{external_id: "mesar-post-<post_id>-v<plan_version>", type: "post_obsadzony", post_id, plan_version, observed_at, lat, lon, team_name, source: "MeSAR"}` — jeden meldunek na post w danej wersji planu. Atrapa przyjmuje ten typ. Do sprawdzenia z `saria-api.openapi.yaml` v0.5, gdy się pojawi (stan repo: v0.4, commit e3abf22).
- ETag z Vercel bywa słaby (`W/"…"`); serwer SARIA przyjmuje w `If-None-Match` obie postacie. MeSAR odsyła ETag bez zmian — nic do zmiany.

## Umowa 0.5-draft opublikowana (repo saria-mesar, commit e88c759, 3.12.2026)

Sprawdzone 3.12.2026 wieczorem. Zmiany względem 0.4: typ obserwacji `post_obsadzony` z polami `post_id`
(wzorzec `^P[0-9]+$`) i `plan_version` (liczba całkowita ≥ 1), `lat`/`lon` = położenie posta; słaby ETag (`W/"…"`)
przyjmowany w `If-None-Match`. `sendPostManned()` w `app/www/js/saria.js` wysyła dokładnie te pola — bez zmian w kodzie.
W issue #1 ostatni wpis jest nasz (3.12, 09:10); SARIA nie odpowiedziała jeszcze w sprawie klucza testowego i akcji
`test: true`. Pośrednik `api.mesar.pl/saria/*` zwraca 503 `not_configured`, dopóki nie ma sekretów `SARIA_KEY` i
`SARIA_PROXY_TOKEN`. Lokalna kopia `docs/saria-api.openapi.yaml` jest starsza niż umowa w repo SARIA.
