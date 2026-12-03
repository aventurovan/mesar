"""Zrzuty ekranu do instrukcji na mesar.pl — wymyślona akcja przy zaporze w Wapienicy (tryb „Demo akcji”).

Uruchamia aplikację z app/www w przeglądarce (Playwright), przechodzi przez ekrany dowódcy i ratownika
i zapisuje obrazy do site/public/instrukcja/img/. Mapy (ortofotomapa MeSAR, obiekty OSM) idą z internetu,
więc pełne zrzuty powstają w GitHub Actions („Zrzuty do instrukcji”); lokalnie bez internetu mapy będą puste.

  python3 tools/instrukcja/shots.py [dowodca|ratownik]
"""
import http.server, threading, functools, os, sys, json, time
from playwright.sync_api import sync_playwright

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
WWW = os.path.join(ROOT, 'app', 'www')
OUT = os.environ.get('SHOTS_OUT') or os.path.join(ROOT, 'site', 'public', 'instrukcja', 'img')
os.makedirs(OUT, exist_ok=True)
PORT = 8791
# wóz na parkingu przy zaporze; sektory na południe, w dolinę (sy = -1)
BASE = json.loads(os.environ.get('SHOTS_BASE') or '{"lat": 49.7805, "lon": 18.9752, "sy": -1, "name": "Ćwiczenie Wapienica"}')
ONLY = sys.argv[1] if len(sys.argv) > 1 else ''


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), functools.partial(Quiet, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
made, problems = [], []


def init(my_id, screen, extra=''):
    ls = {'mesar.roleChosen': 'true', 'mesar.myId': str(my_id), 'mesar.demoBase': json.dumps(BASE),
          'mesar.mapcfg': json.dumps({'base': 'ortom', 'over': []}), 'mesar.screen': f'"{screen}"', 'mesar.dtab': f'"{screen}"', 'mesar.demoSilent': '100000'}
    sets = ''.join(f"localStorage.setItem({json.dumps(k)}, {json.dumps(v)});" for k, v in ls.items())
    return "if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear();" + sets + extra + "}"


def shot(page, name, sel=None, wait=1800):
    """Zrzut całego ekranu albo jednego elementu; czeka chwilę na kafelki mapy."""
    try:
        try: page.wait_for_load_state('networkidle', timeout=8000)
        except Exception: pass
        page.wait_for_timeout(wait)
        path = os.path.join(OUT, name + '.png')
        (page.locator(sel).first if sel else page).screenshot(path=path)
        made.append(name)
    except Exception as e:
        problems.append(f'{name}: {str(e).splitlines()[0]}')


def step(name, f):
    try: f()
    except Exception as e: problems.append(f'{name}: {str(e).splitlines()[0]}')


def close_sheet(page):
    if page.locator('#sheet [data-x]').count(): page.locator('#sheet [data-x]').first.click(); page.wait_for_timeout(300)


def dowodca(b):
    ctx = b.new_context(viewport={'width': 1180, 'height': 820}, device_scale_factor=1.5, locale='pl-PL', timezone_id='Europe/Warsaw')
    c = ctx.new_page(); c.add_init_script(init(0, 'ustawienia'))
    c.on('dialog', lambda d: d.accept('Pan Jan') if d.type == 'prompt' else d.accept())
    c.goto(f'http://127.0.0.1:{PORT}/index.html'); c.wait_for_timeout(800)
    t0 = time.time(); c.click('#fullDemoBtn'); c.wait_for_timeout(9000)
    at = lambda s: c.wait_for_timeout(max(0, int((t0 + s - time.time()) * 1000)))

    shot(c, 'd-mapa')
    c.click('[data-go=wywiad]'); shot(c, 'd-wywiad')
    at(26); c.click('[data-go=zespoly]'); c.wait_for_timeout(600); shot(c, 'd-zespoly')
    step('lokalizator', lambda: (c.click('[data-ext=lok]'), c.click('#locNew'), c.wait_for_selector('#sheet', timeout=5000)))
    shot(c, 'd-lokalizator-link', '#sheet .sheetbox', wait=600); close_sheet(c)
    step('goscie', lambda: c.get_by_text('Pokaż QR', exact=True).click()); shot(c, 'd-goscie-qr', '#sheet .sheetbox', wait=700); close_sheet(c)
    c.click('.dtabs [data-go=sektory]'); shot(c, 'd-sektory')
    def zad():
        c.click('.dtabs [data-go=zadania]'); c.wait_for_timeout(500)
        c.click('[data-tdue="120"]'); c.fill('#tGoal', 'brzegi jeziora i ścieżka'); c.click('#tSend'); c.wait_for_timeout(3500)
    step('zadania', zad); shot(c, 'd-zadania')
    at(60)
    def trop():
        c.click('.dtabs [data-go=znaleziska]'); c.wait_for_timeout(800)
        c.click('#tropBtn'); c.wait_for_timeout(300)
        box = c.locator('#map').bounding_box(); c.mouse.click(box['x'] + box['width'] * 0.62, box['y'] + box['height'] * 0.38)
        c.wait_for_selector('#sheet', timeout=5000)
    step('trop', trop); shot(c, 'd-trop-nowy', '#sheet .sheetbox', wait=500)
    def trop2():
        if c.locator('#sheet textarea, #sheet input[type=text]').count(): c.locator('#sheet textarea, #sheet input[type=text]').first.fill('Starszy pan w czerwonej kurtce szedł w górę doliny')
        c.click('#trSave'); c.wait_for_timeout(800); c.locator('[data-csel]').first.click(); c.wait_for_timeout(400)
    step('trop zapis', trop2); shot(c, 'd-tropy')
    at(82); c.click('.dtabs [data-go=mapa]'); c.wait_for_timeout(500); shot(c, 'd-alarm-sos')
    step('lokalizator2', lambda: (c.click('.dtabs [data-go=zespoly]'), c.wait_for_timeout(500), c.locator('[data-loc]').first.click(), c.wait_for_selector('#sheet', timeout=5000)))
    shot(c, 'd-lokalizator', '#sheet .sheetbox', wait=600); close_sheet(c)
    at(100)
    c.click('.dtabs [data-go=pokrycie]'); shot(c, 'd-pokrycie')
    c.click('.dtabs [data-go=warunki]'); shot(c, 'd-warunki', wait=3500)
    c.click('.dtabs [data-go=mapa]'); c.wait_for_timeout(600)
    step('warstwy', lambda: (c.click('[data-layers]'), c.wait_for_selector('#sheet', timeout=5000)))
    shot(c, 'd-warstwy', '#sheet .sheetbox', wait=500); close_sheet(c)
    def punkt():
        c.click('#ptBtn'); c.wait_for_timeout(300)
        box = c.locator('#map').bounding_box(); c.mouse.click(box['x'] + box['width'] * 0.45, box['y'] + box['height'] * 0.6)
        c.wait_for_selector('#sheet', timeout=5000)
    step('punkt', punkt); shot(c, 'd-punkt', '#sheet .sheetbox', wait=500); close_sheet(c)
    def osm():
        c.click('#osmBtn'); c.wait_for_selector('#sheet', timeout=5000); c.wait_for_timeout(400)
    step('osm', osm); shot(c, 'd-osm', '#sheet .sheetbox', wait=500)
    def osm2():
        c.click('#osmGet'); c.wait_for_timeout(6000); close_sheet(c)
    step('osm pobierz', osm2); shot(c, 'd-osm-mapa', wait=2500)
    def osmbase():
        c.click('[data-layers]'); c.wait_for_selector('#sheet', timeout=5000); c.click('#sheet [data-base="osmm"]'); c.wait_for_timeout(500); close_sheet(c)
    step('podkład OSM', osmbase); shot(c, 'd-mapa-osm-noc', wait=3000)
    step('dzień', lambda: c.locator('[data-themetg]').first.click()); shot(c, 'd-mapa-osm-dzien', wait=3000)
    ctx.close()


def ratownik(b):
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='pl-PL', timezone_id='Europe/Warsaw', is_mobile=True, has_touch=True)
    r = ctx.new_page(); r.add_init_script(init(37, 'start', "localStorage.setItem('mesar.roster', JSON.stringify({37: 'Ryś-3'}));"))
    r.on('dialog', lambda d: d.accept())
    r.goto(f'http://127.0.0.1:{PORT}/index.html'); r.wait_for_timeout(800)
    t0 = time.time(); r.click('#fullDemoBtn'); r.wait_for_selector('#joinBtn', timeout=10000)
    at = lambda s: r.wait_for_timeout(max(0, int((t0 + s - time.time()) * 1000)))
    shot(r, 'r-start', wait=600)  # (r-apel i r-meldunek-ack nie są używane w instrukcji)
    r.click('#joinBtn'); r.wait_for_timeout(1500); shot(r, 'r-czeka', wait=300)
    step('zatwierdzenie', lambda: r.wait_for_function("(localStorage.getItem('mesar.myApproval') || '').includes('4821')", timeout=25000))
    at(22); step('mapa', lambda: r.click('[data-go=mapa]')); shot(r, 'r-mapa')
    def znal():
        r.click('.ov-bottom [data-rep="3"]'); r.wait_for_selector('#sheet', timeout=5000); r.click('#sheet [data-ck="48"]'); r.fill('#clText', 'czapka')
    step('znalezisko', znal); shot(r, 'r-znalezisko', wait=400)
    step('znalezisko wyślij', lambda: (r.click('#clSend'), r.wait_for_timeout(2500)))
    step('meldunki', lambda: r.click('[data-go=meldunki]')); shot(r, 'r-meldunki', wait=500)
    def meld():
        r.click('[data-rep="6"]'); r.wait_for_selector('#confirm', timeout=5000)
    step('meldunek', meld); shot(r, 'r-potwierdz', wait=300)
    step('meldunek ok', lambda: (r.click('#confirm [data-ok]'), r.wait_for_timeout(2500))); shot(r, 'r-meldunek-ack', wait=300)
    step('raport', lambda: (r.locator('[data-debrief]').first.click(), r.wait_for_selector('#sheet', timeout=5000)))
    shot(r, 'r-raport-sektor', wait=400); close_sheet(r)
    step('prowadz', lambda: r.click('[data-go=punkt]')); shot(r, 'r-prowadz', wait=600)
    step('ustawienia', lambda: (r.locator('.tabbar [data-go], nav [data-go]').last.click(), r.wait_for_timeout(400), r.get_by_text('USTAWIENIA', exact=True).click())); shot(r, 'r-ustawienia', wait=500)
    at(64); step('mapa2', lambda: r.click('[data-go=mapa]')); shot(r, 'r-apel', wait=800)
    def sos():
        b_ = r.locator('#sosBtn').bounding_box(); r.mouse.move(b_['x'] + b_['width'] / 2, b_['y'] + b_['height'] / 2); r.mouse.down(); r.wait_for_timeout(2600); r.mouse.up(); r.wait_for_timeout(800)
    step('sos', sos); shot(r, 'r-sos', wait=600)
    ctx.close()


def kontrola(b):
    """Zrzuty kontrolne (nie do instrukcji): czy nakładki z usług publicznych i nasze warstwy naprawdę się rysują."""
    sets = [('kolej', 'osmm', ['plkLinie', 'plkPrzej', 'plkPkt'], 0), ('lotnictwo', 'osmm', ['pansa', 'pansaDss', 'pansaTwr', 'pansaObst'], -1), ('woda-pozar', 'osmm', ['powodz', 'bdlPoz', 'bdlZagr'], 0),
            ('adresy', 'ortom', ['adresy', 'esrinames', 'esriroads'], 1), ('las', 'osmm', ['bdlLow', 'szczyty', 'bdl'], -1), ('teren', 'osmm', ['aspect', 'doly'], 0), ('doly', 'ortom', ['doly'], 0), ('doly-blisko', 'osmm', ['doly'], 1),
            ('esri', 'esri', [], 0), ('cyclosm', 'cyclosm', [], 0), ('hot', 'hot', [], 0), ('esritopo', 'esritopo', [], 0)]
    for name, base, over, dz in sets:
        ctx = b.new_context(viewport={'width': 1100, 'height': 760}, locale='pl-PL', timezone_id='Europe/Warsaw')
        c = ctx.new_page(); bad = []
        c.on('response', lambda r: r.status >= 400 and not any(h in r.url for h in ('127.0.0.1', 'api.mesar.pl/tiles/mapa', 'api.mesar.pl/tiles/orto')) and bad.append(f'{r.status} {r.url.split("?")[0][:90]}'))
        ls = {'mesar.roleChosen': 'true', 'mesar.myId': '0', 'mesar.theme': '"dzien"', 'mesar.dtab': '"mapa"', 'mesar.mapcfg': json.dumps({'base': base, 'over': over})}
        c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear();" + ''.join(f"localStorage.setItem({json.dumps(k)}, {json.dumps(v)});" for k, v in ls.items()) + "}")
        c.goto(f'http://127.0.0.1:{PORT}/index.html'); c.wait_for_timeout(2500)
        box = c.locator('#map').bounding_box(); c.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
        for _ in range(abs(dz)): c.mouse.wheel(0, -120 if dz > 0 else 120); c.wait_for_timeout(900)
        shot(c, 'v-' + name, wait=6000)
        if bad: problems.append(f'v-{name}: ' + '; '.join(sorted(set(bad))[:6]))
        ctx.close()


def kontrola_cele(b):
    """Cele i trasy na prawdziwej sieci dróg z serwera: start przy zaporze, własny cel w dolinie, trasa po ścieżkach."""
    ctx = b.new_context(viewport={'width': 1180, 'height': 820}, locale='pl-PL', timezone_id='Europe/Warsaw')
    c = ctx.new_page(); bad = []
    c.on('response', lambda r: r.status >= 400 and 'tiles/osm' in r.url and bad.append(f'{r.status} {r.url.split("?")[0][-50:]}'))
    ls = {'mesar.roleChosen': 'true', 'mesar.myId': '0', 'mesar.dtab': '"cele"', 'mesar.mapcfg': json.dumps({'base': 'osmm', 'over': []}), 'mesar.theme': '"dzien"',
          'mesar.wywiad': json.dumps({'profile': 'demencja', 'lkp': {'lat': 49.7805, 'lon': 18.9752}}), 'mesar.celeOwn': json.dumps([{'id': 'own1', 'name': 'Wielka Łąka', 'lat': 49.7640, 'lon': 18.9760}])}
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear();" + ''.join(f"localStorage.setItem({json.dumps(k)}, {json.dumps(v)});" for k, v in ls.items()) + "}")
    c.goto(f'http://127.0.0.1:{PORT}/index.html'); c.wait_for_timeout(2500)
    step('cele: własny cel', lambda: (c.click('[data-celown="own1"]'), c.wait_for_selector('#celStrip', timeout=20000)))
    shot(c, 'v-cele-trasa', wait=4000)
    step('cele: miejsca OSM', lambda: (c.click('#celOsmGet'), c.wait_for_timeout(6000)))
    shot(c, 'v-cele-osm', wait=2000)
    if bad: problems.append('v-cele: ' + '; '.join(sorted(set(bad))[:6]))
    try: problems.append('v-cele panel: ' + c.inner_text('#side').replace('\n', ' | ')[:420]) if True else None
    except Exception: pass
    ctx.close()


with sync_playwright() as p:
    b = p.chromium.launch()
    if ONLY in ('', 'dowodca'): dowodca(b)
    if ONLY in ('', 'ratownik'): ratownik(b)
    if ONLY in ('', 'kontrola'): kontrola(b)
    if ONLY in ('', 'kontrola', 'cele'): kontrola_cele(b)
    b.close()
srv.shutdown()
print('zrzuty:', len(made), ' '.join(made))
if problems: print('PROBLEMY I UWAGI:\n  ' + '\n  '.join(problems))
