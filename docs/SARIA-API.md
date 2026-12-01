# Integracja MeSAR ↔ SARIA: propozycja API

Zasada: **SARIA planuje** (strefy, sektory, wywiad, GSM, AI), **MeSAR prowadzi akcję w terenie** (łączność MeshCore bez internetu, pozycje, meldunki, SOS, znaleziska, drony). Nie dublujemy planowania w MeSAR.

## Przepływ
1. Dowódca planuje w SARIA.
2. MeSAR dowódcy pobiera plan: punkt ostatniego widzenia (PLS), punkty, strefy i sektory z priorytetami.
3. MeSAR upraszcza sektory do 5 narożników i wysyła je radiem do zespołów. Pełny kształt zostaje u dowódcy.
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
  - adres API w zmiennej `SARIA_URL` (domyślnie `https://test.saria.one/api/v1`).
  Sekrety dodaje się w GitHub → Settings → Secrets and variables → Actions. Workflow „Wdróż na Cloudflare” wgrywa je do Workera.
- W aplikacji: Ustawienia → SARIA (tryb „Przez serwer MeSAR” z tokenem albo „Bezpośrednio (test)”). Wywiad → „Plan z SARIA”, Sektory → „Sektory ze stref SARIA”.
