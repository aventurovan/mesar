"""Zrzuty ekranu do instrukcji na mesar.pl — wymyślona akcja przy zaporze w Wapienicy (tryb „Demo akcji”).

Uruchamia aplikację z app/www w przeglądarce (Playwright), przechodzi przez ekrany dowódcy i ratownika
i zapisuje obrazy do site/public/instrukcja/img/. Mapy (ortofotomapa MeSAR, obiekty OSM) idą z internetu,
więc pełne zrzuty powstają w GitHub Actions („Zrzuty do instrukcji”); lokalnie bez internetu mapy będą puste.

  python3 tools/instrukcja/shots.py [dowodca|ratownik|osoba]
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
          'mesar.mapcfg': json.dumps({'base': 'orto', 'over': []}), 'mesar.screen': f'"{screen}"', 'mesar.dtab': f'"{screen}"', 'mesar.demoSilent': '100000'}
    sets = ''.join(f"localStorage.setItem({json.dumps(k)}, {json.dumps(v)});" for k, v in ls.items())
    return "if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear();" + sets + extra + "}"


def shot(page, name, sel=None, wait=1800, tiles=False):
    """Zrzut całego ekranu albo jednego elementu; czeka chwilę na kafelki mapy."""
    try:
        try: page.wait_for_load_state('networkidle', timeout=8000)
        except Exception: pass
        page.wait_for_timeout(wait)
        if tiles:
          try:   # kafelki podkładu (tylko wskazane zrzuty — dłuższe czekanie przesuwa oś czasu demo dla następnych)
              page.wait_for_function("""(() => { const m = window.mesarMap; if (m && m.gl) return m.gl.areTilesLoaded();
                return ![...document.querySelectorAll('img.leaflet-tile')].some((t) => !t.classList.contains('leaflet-tile-loaded') && t.offsetParent); })()""", timeout=20000, polling=500)
              page.wait_for_timeout(600)
          except Exception: pass
        path = os.path.join(OUT, name + '.png')
        try: (page.locator(sel).first if sel else page).screenshot(path=path)
        except Exception:   # mapa 3D na programowym GL w GitHubie bywa wolna — drugi raz z dłuższym czasem, bez animacji
            page.wait_for_timeout(3000); (page.locator(sel).first if sel else page).screenshot(path=path, timeout=90000, animations='disabled')
        made.append(name)
    except Exception as e:
        problems.append(f'{name}: {str(e).splitlines()[0]}')


def step(name, f):
    try: f()
    except Exception as e: problems.append(f'{name}: {str(e).splitlines()[0]}')


def close_sheet(page):
    if page.locator('#sheet [data-x]').count(): page.locator('#sheet [data-x]').first.click(); page.wait_for_timeout(300)


def go(c, tab):
    """Zakładka górnego menu albo panel z lewej szyny mapy (mapa, sektory, znaleziska, pokrycie, cele, teren)."""
    c.evaluate("t => { const e = [...document.querySelectorAll('[data-go]')].find(x => (x.dataset.go === t || x.dataset.go === '@' + t) && x.offsetParent); if (e) e.click(); }", tab)
    c.wait_for_timeout(700)


def tool(c, mt):
    c.locator(f'[data-mt="{mt}"]').first.click(); c.wait_for_timeout(300)


def tap(c, fx, fy):
    """Klik w mapę w pobliżu (fx, fy) — w wolnym miejscu: demo się rusza i na wybranym punkcie może stać znacznik, kadr drona albo etykieta."""
    box = c.locator('#map').bounding_box()
    x, y = c.evaluate("""([bx, by, bw, bh, fx, fy]) => {
      const free = (x, y) => { const e = document.elementFromPoint(x, y); if (!e) return false;
        if (e.closest('.leaflet-marker-icon, .leaflet-popup, .leaflet-tooltip, #drCam, .wxov, .sheetbox, button')) return false;
        return e.tagName === 'IMG' || e.tagName === 'CANVAS' || e.id === 'map' || /leaflet-(tile|pane|container)|maplibregl/.test(String(e.className && (e.className.baseVal ?? e.className))); };
      for (let r = 0; r <= 0.12; r += 0.02) for (const [dx, dy] of [[0,0],[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]) {
        const x = bx + bw * (fx + dx * r), y = by + bh * (fy + dy * r); if (free(x, y)) return [x, y]; }
      return [bx + bw * fx, by + bh * fy]; }""", [box['x'], box['y'], box['width'], box['height'], fx, fy])
    c.mouse.click(x, y)


def dowodca(b):
    ctx = b.new_context(viewport={'width': 1920, 'height': 1080}, device_scale_factor=1, locale='pl-PL', timezone_id='Europe/Warsaw')
    c = ctx.new_page(); c.add_init_script(init(0, 'ustawienia', "localStorage.setItem('mesar.rules', JSON.stringify({hazOn: false}));"))   # bez alarmów stoków na zrzutach
    c.on('dialog', lambda d: d.accept('Pan Jan') if d.type == 'prompt' else d.accept())
    c.goto(f'http://127.0.0.1:{PORT}/index.html'); c.wait_for_timeout(1500)
    t0 = time.time()
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()")
    c.wait_for_timeout(9000)
    at = lambda s: c.wait_for_timeout(max(0, int((t0 + s - time.time()) * 1000)))

    shot(c, 'd-mapa', wait=6000, tiles=True)
    def dron():
        go(c, 'mapa'); c.wait_for_selector('#drCam canvas', timeout=20000)
        c.evaluate("import('./js/drones.js').then((M) => { const d = M.DR.list.get('D1D0C3M4TD01'), m = window.mesarMap; if (d && m) m.setView([d.lat, d.lon], 17); })"); c.wait_for_timeout(1500)
    step('dron', dron); shot(c, 'd-dron', wait=7000)
    step('dron zamknij', lambda: c.click('#drCam button'))
    go(c, 'wywiad'); shot(c, 'd-wywiad', wait=2500)
    at(26); go(c, 'zespoly'); shot(c, 'd-zespoly')
    def lokalizator():   # nowy link: imię osoby i numer sztabu na SMS awaryjny (numer przykładowy)
        c.click('[data-ext=lok]'); c.wait_for_timeout(400); c.evaluate("window.__mesarRealDialog = true")
        try:
            c.click('#locNew'); c.wait_for_selector('.mdlgi', timeout=5000); c.fill('.mdlgi', 'Jan K.'); c.click('[data-yes]'); c.wait_for_timeout(400)
            c.wait_for_selector('.mdlgi', timeout=5000); c.fill('.mdlgi', '+48 600 000 000'); c.click('[data-yes]')
        finally: c.evaluate("window.__mesarRealDialog = false")
        c.wait_for_selector('#sheet', timeout=5000)
    step('lokalizator', lokalizator)
    shot(c, 'd-lokalizator-link', '#sheet .sheetbox', wait=600); close_sheet(c)
    step('goscie', lambda: (c.click('[data-ext=gos]'), c.wait_for_timeout(400), c.click('#gQr'))); shot(c, 'd-goscie-qr', '#sheet .sheetbox', wait=700); close_sheet(c)
    go(c, 'mapa'); go(c, 'sektory'); shot(c, 'd-sektory', wait=2500)
    def zad():
        go(c, 'zadania'); c.wait_for_timeout(500)
        c.click('[data-tdue="120"]'); c.fill('#tGoal', 'brzegi jeziora i ścieżka'); c.click('#tSend'); c.wait_for_timeout(3500)
    step('zadania', zad); shot(c, 'd-zadania')
    at(60)
    def trop():
        go(c, 'mapa'); go(c, 'znaleziska'); tool(c, 'znaleziska:tropBtn'); tap(c, 0.62, 0.38)
        c.wait_for_selector('#sheet', timeout=5000)
    step('trop', trop); shot(c, 'd-trop-nowy', '#sheet .sheetbox', wait=500)
    def trop2():
        if c.locator('#sheet textarea, #sheet input[type=text]').count(): c.locator('#sheet textarea, #sheet input[type=text]').first.fill('Starszy pan w czerwonej kurtce szedł w górę doliny')
        c.click('#trSave'); c.wait_for_timeout(800); c.locator('[data-csel]').first.click(); c.wait_for_timeout(400)
    step('trop zapis', trop2); shot(c, 'd-tropy', wait=2000)
    at(82); go(c, 'mapa'); shot(c, 'd-alarm-sos', wait=2000)
    def lok_sms():   # osoba bez internetu wysłała SMS z pozycją — dowódca wkleja go do lokalizatora (godzina +1 min: nowsza niż pozycje z demo)
        go(c, 'zespoly'); c.click('[data-ext=lok]'); c.wait_for_timeout(400); c.click('#locSms'); c.wait_for_selector('#smsIn', timeout=5000)
        hm = c.evaluate("(() => { const d = new Date(Date.now() + 60000); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); })()")
        c.fill('#smsIn', f"MESAR {BASE['lat'] - 0.0091:.5f} {BASE['lon'] - 0.0043:.5f} +-14m {hm} bat 31% NIE MOGĘ IŚĆ"); c.wait_for_timeout(300)
    step('lokalizator sms', lok_sms); shot(c, 'd-lokalizator-sms', '#sheet .sheetbox', wait=500)
    step('lokalizator2', lambda: (c.click('#smsOk'), c.wait_for_timeout(600), c.wait_for_selector('#sheet', timeout=5000)))
    shot(c, 'd-lokalizator', '#sheet .sheetbox', wait=600); close_sheet(c)
    at(100)
    go(c, 'mapa'); go(c, 'pokrycie'); shot(c, 'd-pokrycie', wait=2500)
    go(c, 'teren'); shot(c, 'd-teren', wait=4000)
    go(c, 'warunki'); shot(c, 'd-warunki', wait=3500)
    go(c, 'dziennik'); shot(c, 'd-dziennik', wait=1200)
    go(c, 'lacznosc'); shot(c, 'd-lacznosc', wait=1200)
    go(c, 'pulpit'); shot(c, 'd-pulpit', wait=2500)
    go(c, 'akcje'); shot(c, 'd-akcje', wait=1200)
    go(c, 'mapa'); go(c, 'mapa')
    step('czat', lambda: (c.locator('[data-chat]').first.click(), c.wait_for_timeout(800)))
    shot(c, 'd-czat', wait=600)
    step('czat zamknij', lambda: c.keyboard.press('Escape')); c.wait_for_timeout(400); go(c, 'mapa')
    step('warstwy', lambda: (c.locator('[data-layers]').first.click(), c.wait_for_timeout(900)))
    shot(c, 'd-warstwy', wait=800)
    step('warstwy zamknij', lambda: (c.keyboard.press('Escape'), close_sheet(c), c.locator('[data-layers]').first.click() if c.locator('.lypanel, .lyp').count() else None)); go(c, 'mapa')
    step('legenda', lambda: (c.locator('[data-ms="leg"]').first.click(), c.wait_for_timeout(700))); shot(c, 'd-legenda', wait=500)
    step('legenda zamknij', lambda: c.locator('[data-ms="leg"]').first.click())
    def punkt():
        tool(c, 'mapa:ptBtn'); tap(c, 0.72, 0.78); c.wait_for_selector('#sheet', timeout=5000)
    step('punkt', punkt); shot(c, 'd-punkt', '#sheet .sheetbox', wait=500); close_sheet(c)
    def osm():
        tool(c, 'mapa:osmBtn'); c.wait_for_selector('#sheet', timeout=5000); c.wait_for_timeout(400)
    step('osm', osm); shot(c, 'd-osm', '#sheet .sheetbox', wait=500)
    step('osm pobierz', lambda: (c.click('#osmGet'), c.wait_for_timeout(6000), close_sheet(c))); shot(c, 'd-osm-mapa', wait=2500)
    go(c, 'ustawienia'); shot(c, 'd-ustawienia', wait=1000)
    # planowanie (14.12.2026): wywiad z pytaniami i miejscami, model wędrówki — na końcu, bo wymaga przeładowania z wywiadem
    def plan_wywiad():
        t3 = time.localtime(time.time() - 3 * 3600); la, lo = BASE['lat'] - 0.004 * BASE.get('sy', -1) * -1, BASE['lon'] - 0.003
        c.evaluate(f"""() => {{ const w = JSON.parse(localStorage.getItem('mesar.wywiad') || '{{}}'); Object.assign(w, {{ lkp: {{ lat: {la}, lon: {lo} }}, kiedy: 'dziś {t3.tm_hour:02d}:{t3.tm_min:02d}', profile: 'demencja', plec: 'M', wiek: '78', transport: 'pieszo',
          odp: {{ okres: 'lata 70., praca w tartaku', cel: 'mówił, że idzie „do domu” (dawny dom przy potoku)' }}, miejsca: [{{ id: 'd1', typ: 'dawny', opis: 'dawny dom przy potoku (wymyślony)', lat: {la} - 0.006, lon: {lo} - 0.004 }}] }});
          localStorage.setItem('mesar.wywiad', JSON.stringify(w)); }}""")
        c.reload(); c.wait_for_timeout(7000)
    step('plan wywiad', plan_wywiad)
    go(c, 'wywiad'); step('wywiad pytania', lambda: c.evaluate("document.querySelector('#wywQ').scrollIntoView({ block: 'start' })")); shot(c, 'd-wywiad-pytania', wait=1200)
    def wedrowka():
        go(c, 'mapa'); c.click('.rail [data-go="plan"]'); c.wait_for_selector('#wedGo', timeout=10000); c.click('#wedGo')
        c.wait_for_selector('#wedCard .wedhs', timeout=90000)
        c.evaluate(f"(() => {{ const m = window.__mesarMap(); if (m) m.setView([{BASE['lat']} - 0.006, {BASE['lon']} - 0.005], 14); }})()"); c.wait_for_timeout(2500)
    step('wedrowka', wedrowka); shot(c, 'd-wedrowka', wait=2500, tiles=True)

    def dane_terenu():   # karta „Dane z terenu”: pomiar Rd, poszlaka, namiar BTS (maszt fikcyjny)
        if c.locator('[data-wedok="w"]').count(): c.click('[data-wedok="w"]'); c.wait_for_timeout(800)
        c.wait_for_selector('#fdCard', timeout=10000)
        c.fill('#rdIn', '25'); c.click('#rdOk'); c.wait_for_timeout(500)
        c.click('#clueAdd'); c.wait_for_selector('#clOk'); c.fill('#clT', 'czapka przy ścieżce'); c.click('#clOk'); c.wait_for_timeout(500)
        c.click('#btsAdd'); c.wait_for_selector('#btOk')
        c.fill('#btLL', f"{BASE['lat'] - 0.012:.5f} {BASE['lon'] + 0.02:.5f}"); c.select_option('#btOp', '260-03'); c.fill('#btLog', '21:35')
        c.fill('#btAz', '313'); c.fill('#btTA', '25'); c.fill('#btCid', '26193921'); c.fill('#btSrc', 'KPP (przykład)'); c.wait_for_timeout(300)
        shot(c, 'd-bts', '#sheet .sheetbox', wait=400)   # namiar BTS: operator, godzina, ID komórki (dane fikcyjne)
        c.click('#btOk')
        c.wait_for_function("!document.querySelector('#btOk')", timeout=60000); c.wait_for_timeout(500)
        c.evaluate(f"(() => {{ const m = window.__mesarMap(); if (m) m.setView([{BASE['lat']} - 0.006, {BASE['lon']} + 0.006], 13); }})()")
        c.evaluate("document.querySelector('#fdCard').scrollIntoView({ block: 'center' })"); c.wait_for_timeout(2500)
    step('dane_terenu', dane_terenu); shot(c, 'd-dane-terenu', wait=2500, tiles=True)
    ctx.close()


def ratownik(b):
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='pl-PL', timezone_id='Europe/Warsaw', is_mobile=True, has_touch=True)
    r = ctx.new_page(); r.add_init_script(init(37, 'start', "localStorage.setItem('mesar.roster', JSON.stringify({37: 'Ryś-3'}));"))
    r.on('dialog', lambda d: d.accept())
    r.goto(f'http://127.0.0.1:{PORT}/index.html'); r.wait_for_timeout(800)
    t0 = time.time(); r.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); r.wait_for_selector('#joinBtn', timeout=10000)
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
    step('wiadomosci', lambda: r.click('[data-go=wiad]')); shot(r, 'r-wiadomosci', wait=600)
    step('czat', lambda: (r.click('[data-go=mapa]'), r.wait_for_timeout(500), r.locator('[data-chat]').first.click(), r.wait_for_timeout(800))); shot(r, 'r-czat', wait=500)
    step('czat zamknij', lambda: (r.keyboard.press('Escape'), close_sheet(r)))
    step('ustawienia', lambda: (r.locator('.tabbar [data-go], nav [data-go]').last.click(), r.wait_for_timeout(400), r.get_by_text('USTAWIENIA', exact=True).click())); shot(r, 'r-ustawienia', wait=500)
    at(64); step('mapa2', lambda: r.click('[data-go=mapa]')); shot(r, 'r-apel', wait=800)
    def sos():
        b_ = r.locator('#sosBtn').bounding_box(); r.mouse.move(b_['x'] + b_['width'] / 2, b_['y'] + b_['height'] / 2); r.mouse.down(); r.wait_for_timeout(2600); r.mouse.up(); r.wait_for_timeout(800)
    step('sos', sos); shot(r, 'r-sos', wait=600)
    ctx.close()


def osoba(b):
    """Strona lokalizatora u osoby zaginionej, bez internetu: po dwóch nieudanych wysłaniach gotowy SMS z pozycją do sztabu."""
    site = os.path.join(ROOT, 'site', 'public'); port2 = PORT + 1
    s2 = http.server.ThreadingHTTPServer(('127.0.0.1', port2), functools.partial(Quiet, directory=site)); threading.Thread(target=s2.serve_forever, daemon=True).start()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='pl-PL', timezone_id='Europe/Warsaw', is_mobile=True, has_touch=True,
                        geolocation={'latitude': BASE['lat'] - 0.0091, 'longitude': BASE['lon'] - 0.0043, 'accuracy': 14}, permissions=['geolocation'])
    c = ctx.new_page(); c.add_init_script(f"window.MESAR_GUEST_API = 'http://127.0.0.1:{port2}/__api'")
    c.route('**/__api/**', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps({'tel': '+48600000000', 'msgs': []})) if r.request.method == 'GET' else r.abort())
    try:
        c.goto(f'http://127.0.0.1:{port2}/l/?k=ABCDEFGH&t={"0" * 32}'); c.wait_for_timeout(1200)
        step('osoba: start', lambda: (c.click('#go'), c.wait_for_timeout(1500), c.click('[data-s="nie_moge_isc"]')))
        step('osoba: sms', lambda: (c.wait_for_selector('#sms:not(.hidden)', timeout=20000), c.evaluate("document.querySelector('#sms').scrollIntoView({ block: 'center' })")))
        shot(c, 'o-lokalizator-sms', wait=800)
    finally:
        ctx.close(); s2.shutdown()


def kontrola(b):
    """Zrzuty kontrolne (nie do instrukcji): czy nakładki z usług publicznych i nasze warstwy naprawdę się rysują."""
    sets = [('kolej', 'osmm', ['plkLinie', 'plkPrzej', 'plkPkt'], 0), ('lotnictwo', 'osmm', ['pansa', 'pansaDss', 'pansaTwr', 'pansaObst'], -1), ('woda-pozar', 'osmm', ['powodz', 'bdlPoz', 'bdlZagr'], 0),
            ('adresy', 'orto', ['adresy', 'esrinames', 'esriroads'], 1), ('las', 'osmm', ['bdlLow', 'szczyty', 'bdl'], -1), ('teren', 'osmm', ['aspect', 'doly'], 0), ('doly', 'orto', ['doly'], 0), ('doly-blisko', 'osmm', ['doly'], 1),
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
    b = p.chromium.launch(args=['--lang=pl-PL', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    if ONLY in ('', 'dowodca'): dowodca(b)
    if ONLY in ('', 'ratownik'): ratownik(b)
    if ONLY in ('', 'osoba'): osoba(b)
    if ONLY == 'kontrola': kontrola(b)
    if ONLY in ('kontrola', 'cele'): kontrola_cele(b)
    b.close()
srv.shutdown()
print('zrzuty:', len(made), ' '.join(made))
if problems: print('PROBLEMY I UWAGI:\n  ' + '\n  '.join(problems))
