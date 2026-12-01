# MeSAR — serwer łącza internetowego

Cloudflare Worker z Durable Object (`Room`): jeden „pokój” na kanał akcji. Aplikacje łączą się przez WebSocket i wymieniają te same ramki SAR co przez radio, zaszyfrowane w telefonie (AES-GCM, klucz wyprowadzony z klucza kanału akcji). Serwer tylko przekazuje ramki i trzyma ich historię przez 12 h, żeby po ponownym połączeniu aplikacja dostała to, co ją ominęło. Nie zna treści ramek.

- Adres: `wss://api.<domena>/ws?room=<64 hex>&since=<ms>`, a do sprawdzenia, czy serwer żyje: `https://api.<domena>/health`.
- Nazwa pokoju to SHA-256 z „mesar-room:” + klucz kanału. Klucz szyfrowania to SHA-256 z „mesar-net-key:” + klucz kanału.
- Limity: ramka do 2 kB, 240 ramek na minutę na połączenie, historia 12 h lub najwyżej 2000 ramek.

## Wdrożenie

Wdraża workflow `.github/workflows/deploy-cloudflare.yml` po każdej zmianie w `server/` albo `app/www/`. Potrzebne ustawienia w repo (Settings → Secrets and variables → Actions):

| Nazwa | Rodzaj | Co to jest |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | sekret | token z uprawnieniami: Account → Cloudflare Pages: Edit, Account → Workers Scripts: Edit, Zone → Zone: Read, Zone → Workers Routes: Edit, Zone → DNS: Edit |
| `CLOUDFLARE_ACCOUNT_ID` | sekret | identyfikator konta Cloudflare |
| `MESAR_DOMAIN` | zmienna (Variables) | domena, np. `mesar.pl`; serwer trafi na `api.<domena>`, wersja web na `app.<domena>` |

Ten sam workflow publikuje wersję web (PWA) na Cloudflare Pages w projekcie `mesar`, z adresem serwera wpisanym w `js/config.js`. Buildy APK i IPA też biorą adres z `MESAR_DOMAIN`.

## Lokalnie

```
cd server && npm install && npx wrangler dev --port 8787
```

Test z dwiema przeglądarkami, bez radia: `python3 app/tests/net_test.py`.

## Pośrednik SARIA (`/saria/*`)

Aplikacja dowódcy pobiera plan z SARIA przez ten serwer, więc klucz API SARIA nie trafia do telefonów.
- Ścieżki: tylko z umowy `docs/saria-api.openapi.yaml`:
  - `GET /saria/actions`;
  - `GET /saria/actions/{id}/plan` (z ETag);
  - `POST /saria/actions/{id}/observations`;
  - `POST /saria/actions/{id}/tasks/{task}/status`.
- Sekrety (GitHub → Settings → Secrets and variables → Actions):
  - `SARIA_KEY`: klucz jednostki od SARIA;
  - `SARIA_PROXY_TOKEN`: dowolny długi losowy ciąg. Ten sam wpisuje dowódca w aplikacji (Ustawienia → SARIA).
- Zmienna `SARIA_URL` (opcjonalnie): domyślnie `https://test.saria.one/api/v1`.
- Bez sekretów pośrednik odpowiada `503 not_configured`, a reszta serwera działa normalnie.
