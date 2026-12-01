# Atrapa API SARIA

Serwer zgodny z `docs/saria-api.openapi.yaml`, do pracy nad MeSAR, zanim SARIA wystawi prawdziwe API.

```
node tools/saria-mock/server.mjs        # http://127.0.0.1:8790/api/mesar/v1, klucz: test-key-mesar
```

- Jedna aktywna akcja testowa `op_test_beskidy` (profil demencja). Plan zawiera:
  - PLS i strefy 25/50/75/95%;
  - klin SW;
  - punkty z OSM: woda, punkt koncentracji;
  - punkt istotny `sensitive: true`;
  - dwa zadania.
- `POST /_bump`: „dowódca w SARIA przelicza plan” (rośnie `plan_version`, punkt odniesienia przechodzi na ostatnią obserwację).
- `GET /_inbox`: obserwacje i statusy zadań, które przyszły z MeSAR.

W MeSAR (dowódca): Ustawienia → SARIA → „Bezpośrednio (test)” → adres `http://127.0.0.1:8790/api/mesar/v1`, klucz `test-key-mesar` → „Sprawdź połączenie”.
Test automatyczny: `python3 app/tests/saria_test.py`.

Dla autora SARIA: atrapa pokazuje dokładnie, czego MeSAR oczekuje (kształt odpowiedzi, ETag/304, idempotencja obserwacji po `external_id`).
