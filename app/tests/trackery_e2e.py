"""Trackery zewnętrzne (Traccar / OsmAnd) przez lokalny serwer (wrangler dev :8788): dowódca dodaje tracker w Zespołach,
„urządzenie” wysyła pozycję protokołem OsmAnd (GET z kodem), dowódca widzi ją na liście i na mapie; usunięcie kasuje kod
na serwerze (kolejna pozycja → 404). Do tego PUWG 1992 jako format współrzędnych."""
import http.server, threading, functools, os, urllib.request, urllib.error, time, re
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www'); OUT = os.path.join(T, 'out')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8772), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
KEY = os.urandom(16).hex()
INIT = ("if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t','1'); localStorage.clear(); localStorage.setItem('mesar.roleChosen','true');"
        "localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.netUrl','\"ws://127.0.0.1:8788\"'); localStorage.setItem('mesar.dtab','\"wywiad\"');"
        "localStorage.setItem('mesar.channel', JSON.stringify({name:'MeSAR-trk', secret:'" + KEY + "'})); }")
def osmand(t, lat, lon):
    try:
        with urllib.request.urlopen(f'http://127.0.0.1:8788/osmand?id={t}&lat={lat}&lon={lon}&timestamp={int(time.time())}&batt=81&speed=4', timeout=10) as r: return r.status
    except urllib.error.HTTPError as e: return e.code
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 1440, 'height': 900}); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script(INIT); c.goto('http://127.0.0.1:8772/index.html'); c.wait_for_selector('.chip.ok:has-text("Internet")', timeout=10000)
    c.fill('#acName', 'Test trackerów'); c.click('#startBtn'); c.wait_for_timeout(1500)
    lat, lon = c.evaluate("import('./js/sar.js').then((s) => [s.A.action.baseLat, s.A.action.baseLon])")
    c.click('[data-go=zespoly]'); c.wait_for_timeout(500); c.click('#zTools'); c.click('.zmenu [data-ext=trk]'); c.wait_for_selector('#extAddBtn')
    c.fill('#extN', 'Quad OSP'); c.click('#extAddBtn'); c.wait_for_timeout(1500)
    t = c.evaluate("JSON.parse(localStorage.getItem('mesar.extDev'))[0].t"); assert re.fullmatch(r'[0-9a-f]{16}', t), t
    assert t in c.inner_text('body')
    assert osmand(t, lat + 0.003, lon + 0.002) == 200
    c.evaluate("import('./js/ext.js').then((m) => m.extPoll())"); c.wait_for_timeout(800)
    txt = c.inner_text('body'); assert 'bateria 81%' in txt and '14 km/h' in txt, txt[-800:]
    c.screenshot(path=f'{OUT}/trackery_lista.png')
    c.click(f'[data-extgo="{t}"]'); c.wait_for_timeout(1200)
    assert c.locator('.leaflet-tooltip:has-text("Quad OSP")').count() >= 1, 'brak trackera na mapie'
    c.screenshot(path=f'{OUT}/trackery_mapa.png')
    # PUWG 1992 jako format współrzędnych + wpisanie punktu w PUWG
    c.evaluate("localStorage.setItem('mesar.coordFmt', JSON.stringify('puwg'))")
    assert c.evaluate("import('./js/maptools.js').then((m) => m.fmtLL(49.7805, 18.9752, 'puwg'))") == 'x 212572  y 498215'
    # usunięcie: serwer zapomina kod
    c.click('[data-go=zespoly]'); c.wait_for_timeout(500)
    if c.locator(f'[data-extdel="{t}"]').count() == 0: c.click('#zTools'); c.click('.zmenu [data-ext=trk]'); c.wait_for_timeout(400)
    c.click(f'[data-extdel="{t}"]'); c.wait_for_timeout(800)
    assert osmand(t, lat, lon) == 404
    assert not errs, errs
    print('TRACKERY OK')
