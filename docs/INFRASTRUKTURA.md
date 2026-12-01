# Infrastruktura MeSAR

Stan na 2026-12-01.

## Domena mesar.pl

| Co | Gdzie |
|---|---|
| Rejestrator | AfterMarket.pl (panel: Domeny → mesar.pl → Serwery DNS) |
| Serwery nazw (NS) | `brenda.ns.cloudflare.com`, `david.ns.cloudflare.com` (od 2026-12-01, strefa aktywna; wcześniej `ns1/ns2.kylos.pl`) |
| DNS | Cloudflare, strefa `mesar.pl`, plan Free |
| Konto Cloudflare | `Kontakt@mesar.pl`, Account ID `4c09ead94d98af7de76261450db97616` |
| Poczta i stary hosting | Kylos (DirectAdmin), IP `94.154.117.247` — **poczta zostaje tam** |

## Rekordy DNS w Cloudflare

Wszystkie skopiowane z DirectAdmin, **bez proxy (DNS only, szara chmurka)** — inaczej poczta przestałaby działać.

- A: `mail`, `smtp`, `pop`, `webmail`, `ftp`, `cpanel` → `94.154.117.247` (`mesar.pl` i `www` od 2026-12-01 wskazują na stronę startową w Pages, nie na Kylos)
- MX: `mesar.pl` → `mail.mesar.pl` (priorytet 10)
- TXT: SPF, `_dmarc`, `x._domainkey` (DKIM), `_acme-challenge`

Nie ruszać rekordów pocztowych. Nowe usługi MeSAR dostają własne subdomeny:

| Subdomena | Usługa | Tworzy |
|---|---|---|
| `mesar.pl`, `www.mesar.pl` | Cloudflare Pages, projekt `mesar-www` (strona startowa z katalogu `site/`) | workflow „Wdróż na Cloudflare” (rekordy A na Kylos zastąpione CNAME) |
| `app.mesar.pl` | Cloudflare Pages, projekt `mesar` (aplikacja web/PWA) | workflow „Wdróż na Cloudflare” |
| `api.mesar.pl` | Cloudflare Worker `mesar` (sesje, relay, pośrednik `/saria/*`) | workflow „Wdróż na Cloudflare” |

## GitHub Actions (repo aventurovan/mesar)

Settings → Secrets and variables → Actions:

| Nazwa | Typ | Stan |
|---|---|---|
| `MESAR_DOMAIN` = `mesar.pl` | zmienna | ustawiona |
| `CLOUDFLARE_ACCOUNT_ID` | sekret | ustawiony |
| `CLOUDFLARE_API_TOKEN` | sekret | ustawiony (token „MeSAR GitHub deploy”, bez wygasania) |
| `SARIA_KEY`, `SARIA_PROXY_TOKEN` | sekrety | później, gdy SARIA udostępni API |
| `SARIA_URL` | zmienna (opcjonalna) | później |

Uprawnienia tokenu Cloudflare (My Profile → API Tokens → Create Custom Token):
- Account → Workers Scripts: Edit
- Account → Cloudflare Pages: Edit
- Zone → Workers Routes: Edit
- Zone → Zone: Read
- Zone → DNS: Edit
- Zone Resources: Include → Specific zone → `mesar.pl`

## Wdrożenie

Actions → „Wdróż na Cloudflare” → Run workflow. Workflow:
1. wdraża Worker z `server/` i podpina `api.mesar.pl` (custom domain),
2. wdraża `app/www` do Pages `mesar` i dodaje domenę `app.mesar.pl`,
3. ustawia sekrety SARIA w Workerze, jeśli są w repo.

Kontrola po wdrożeniu: `https://api.mesar.pl/health`, `https://app.mesar.pl`, wysłanie i odebranie maila na `@mesar.pl`.

## Stan wdrożenia (2026-12-01)

- `https://app.mesar.pl` — działa (Pages `mesar`, także `https://mesar.pages.dev`).
- `https://api.mesar.pl/health` — zwraca `ok` (Worker `mesar-api`, custom domain).
- Subdomena workers.dev konta: `kontakt-c09.workers.dev` (Cloudflare wymaga jej do wdrażania Workerów, nawet gdy używamy tylko własnej domeny; tworzy się przy pierwszym wejściu w Workers & Pages).
- Pośrednik SARIA wyłączony do czasu dodania sekretów `SARIA_KEY` / `SARIA_PROXY_TOKEN`.

## Znane pułapki

- Token API nie da się utworzyć, dopóki e-mail konta CF nie jest potwierdzony („An unknown error occurred… Please verify your email”).
- „Workers Routes” to uprawnienie **strefy** (Zone policy), nie konta.
