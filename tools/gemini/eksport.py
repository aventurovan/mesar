"""Zrzut kodu MeSAR do plików Markdown do przeglądu przez inny model (np. Gemini).

  python3 tools/gemini/eksport.py [katalog_wyjścia]

Trzy pliki: 1 — aplikacja web + serwer (Cloudflare), 2 — firmware radia i wtyczka DJI, 3 — dokumentacja projektowa.
Pomija: biblioteki zewnętrzne (vendor, node_modules), obrazy, czcionki i bitmapy w nagłówkach firmware, kod MeshCore.
Zamazuje identyfikatory konta (32 znaki hex). Sekretów w repozytorium nie ma (są w GitHub Secrets)."""
import os, re, sys, subprocess, datetime
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '..', 'gemini')
os.makedirs(OUT, exist_ok=True)
LANG = {'.js': 'javascript', '.mjs': 'javascript', '.html': 'html', '.css': 'css', '.json': 'json', '.webmanifest': 'json', '.toml': 'toml',
        '.cpp': 'cpp', '.h': 'cpp', '.ini': 'ini', '.py': 'python', '.kt': 'kotlin', '.gradle': 'groovy', '.xml': 'xml', '.md': 'markdown', '.properties': 'properties'}
SKIP = re.compile(r'(leaflet\.(js|css)$|vendor/|node_modules/|\.pio/|/img/|fonts/|Font\.h$|Fonts\.h$|Logo\.h$|MapperGfx\.h$|\.keystore$|package-lock\.json$)')
HEX = re.compile(r'\b[0-9a-f]{32}\b')
commit = subprocess.run(['git', '-C', ROOT, 'log', '-1', '--format=%h %cd', '--date=short'], capture_output=True, text=True).stdout.strip()

def files(*globs):
    out = []
    for g in globs:
        p = os.path.join(ROOT, g)
        if os.path.isfile(p): out.append(g); continue
        for d, _, fs in os.walk(p):
            for f in sorted(fs):
                rel = os.path.relpath(os.path.join(d, f), ROOT)
                if os.path.splitext(f)[1] in LANG and not SKIP.search(rel): out.append(rel)
    return out

def dump(name, title, intro, groups):
    parts, toc, total = [], [], 0
    for head, fl in groups:
        parts.append(f'\n## {head}\n')
        for rel in fl:
            src = open(os.path.join(ROOT, rel), encoding='utf-8', errors='replace').read()
            src = HEX.sub('<zamazane-id>', src)
            n = src.count('\n') + 1; total += n
            fence = '````' if '```' in src else '```'
            toc.append(f'- `{rel}` — {n} linii')
            parts.append(f'\n### `{rel}`\n\n{fence}{LANG.get(os.path.splitext(rel)[1], "")}\n{src.rstrip()}\n{fence}\n')
    body = f'# {title}\n\nRepozytorium aventurovan/mesar, commit {commit}, zrzut {datetime.date.today():%d.%m.%Y}. Razem {len(toc)} plików, {total} linii.\n\n{intro}\n\n## Spis plików\n\n' + '\n'.join(toc) + '\n' + ''.join(parts)
    path = os.path.join(OUT, name); open(path, 'w', encoding='utf-8').write(body)
    print(f'{path}: {len(toc)} plików, {total} linii, {os.path.getsize(path) // 1024} KB')

PROMPT = """## Kontekst i prośba o przegląd

**MeSAR** to aplikacja dla Grupy Poszukiwawczo-Ratowniczej OSP Stare Bielsko do prowadzenia akcji poszukiwania osób zaginionych:
- ratownicy (telefony Android/iOS jako PWA i aplikacja Capacitor) łączą się przez Bluetooth z radiami LoRa MeshCore (sieć SF6, kanał prywatny „mesar” z kluczem), a równolegle przez internet (Cloudflare Worker `api.mesar.pl` z Durable Objects);
- dowódca pracuje na laptopie (Chrome PWA, radio XIAO przez USB): mapa (MapLibre z nakładką zgodną z API Leaflet — `glmap.js`), sektory, zespoły, zadania, dziennik, czat, ekrany sztabowe, drony (Remote ID, wtyczka DJI Pilot 2), pogoda, planowanie poszukiwań (pierścienie ISRID/Grampian, obszar teoretyczny z modelu terenu, POA/POD, konsensus Mattsona, model wędrówki na „wirtualnych osobach”);
- **działanie bez internetu jest kluczowe** (mapy, teren, adresy z paczek; ramki radiowe w `sarproto.js`, opis w docs/PROTOKOL-SAR.md);
- dane osobowe zaginionych i ratowników nie mogą trafiać na telefony ratowników ani na ekrany TV; klucz kanału nie może trafić do repozytorium, logów ani kodów QR.

Kod jest pisany bez frameworka (moduły ES), interfejs po polsku. Proszę o **przegląd techniczny** i odpowiedź po polsku, w punktach, każdy z plikiem, funkcją i (jeśli się da) linią:
1. **Błędy** — logika, wyścigi (async, odświeżanie mapy), wycieki pamięci i nasłuchów, przypadki brzegowe (brak GPS, brak internetu, brak radia, zerwane Bluetooth/USB, strefy czasowe, północ).
2. **Bezpieczeństwo i prywatność** — uwierzytelnianie i role w Workerze, PIN dowódcy, tokeny, XSS (szablony HTML z `esc()`), dane osobowe (RODO), klucze.
3. **Protokół radiowy** — zgodność kodowania i dekodowania ramek między aplikacją a firmware, długości ramek, kompatybilność wsteczna.
4. **Planowanie** — poprawność matematyki (POA, Bayes, POD = 1 − e^−C, Mattson, ważenie w modelu wędrówki), jednostki i założenia.
5. **Działanie offline i wydajność** — service worker, pamięć podręczna, ciężkie obliczenia w wątku głównym.
6. **Utrzymanie** — duplikacje, zbyt długie funkcje, martwy kod — tylko tam, gdzie to realnie przeszkadza.

Na końcu: lista 10 najważniejszych poprawek w kolejności pilności. Nie przepisuj całych plików; pokaż tylko poprawione fragmenty."""

web = [
    ('Aplikacja web — strona, style, service worker', files('app/www/index.html', 'app/www/ekran.html', 'app/www/manifest.webmanifest', 'app/www/sw.js', 'app/www/css')),
    ('Aplikacja web — moduły JS (app/www/js)', files('app/www/js')),
    ('Cloudflare Pages — middleware (logowanie)', files('app/functions', 'site/functions', 'demo/functions')),
    ('Serwer — Cloudflare Worker api.mesar.pl', files('server/wrangler.toml', 'server/package.json', 'server/src')),
    ('Strona mesar.pl (logowanie, panel admina)', files('site/public/index.html', 'site/public/manifest.webmanifest', 'site/public/admin', 'site/public/g', 'site/public/l')),
]
dump('MeSAR-1-aplikacja-i-serwer.md', 'MeSAR — kod aplikacji web i serwera (do przeglądu)', PROMPT, web)
fw = [
    ('Firmware companion MeSAR (Wio Tracker L1, ThinkNode M1, XIAO) — tylko kod MeSAR, bez MeshCore', files('firmware/platformio-sar.ini', 'firmware/companion_sar')),
    ('Firmware repeatera MeSAR (RAK4631)', files('firmware/repeater_sar')),
    ('Odbiornik Remote ID (ESP32)', files('firmware/rid_esp32/platformio.ini', 'firmware/rid_esp32/src')),
    ('Wtyczka DJI Pilot 2 (Android, MSDK V5)', files('plugin-pilot2')),
]
dump('MeSAR-2-firmware-i-wtyczka.md', 'MeSAR — firmware radia i wtyczka DJI (do przeglądu)', PROMPT + '\n\nTen plik: kod firmware (C++, na bazie MeshCore — kod MeshCore pominięty, bitmapy czcionek i logo pominięte) i wtyczka DJI. Kod aplikacji i serwera jest w pliku MeSAR-1, dokumentacja (m.in. PROTOKOL-SAR.md) w MeSAR-3.', fw)
docs = [('Dokumentacja projektowa', files('README.md', 'docs/DECYZJE.md', 'docs/PROTOKOL-SAR.md', 'docs/APLIKACJA.md', 'docs/INFRASTRUKTURA.md', 'docs/PLANOWANIE-ETAP.md', 'docs/PLANOWANIE.md', 'docs/SARIA-API.md', 'docs/WTYCZKA-PILOT2.md', 'docs/SYMULATOR.md', 'firmware/README.md'))]
dump('MeSAR-3-dokumentacja.md', 'MeSAR — dokumentacja projektowa (kontekst do przeglądu)', 'Dokumentacja do plików MeSAR-1 (aplikacja i serwer) i MeSAR-2 (firmware). Opisuje decyzje, protokół radiowy, infrastrukturę i planowanie — pozwala sprawdzić, czy kod robi to, co zapisano.', docs)
