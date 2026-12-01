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
