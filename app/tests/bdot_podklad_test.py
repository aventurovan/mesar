"""Podkład „BDOT10k wektor (test)”: MapLibre jako warstwa Leaflet — biblioteki wczytane na żądanie, styl bez błędów,
kafelki z /tiles/bdot (tu udawane: kafelek z pliku testowego), cieniowanie z Terrarium. Bez błędów strony."""
import http.server, threading, functools, os, io, json, re
from PIL import Image
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8831), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
im = Image.new('RGB', (256, 256), (129, 144, 0)); b = io.BytesIO(); im.save(b, 'PNG'); PNG = b.getvalue()
MVT = open(os.path.join(T, 'dane', 'bdot_tile.pbf'), 'rb').read()
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(T, 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
hits = {'bdot': 0, 'dem': 0}
def bdot(route):
    hits['bdot'] += 1; route.fulfill(status=200, body=MVT, headers={'content-type': 'application/x-protobuf', 'access-control-allow-origin': '*'})
def dem(route):
    hits['dem'] += 1; route.fulfill(status=200, body=PNG, headers={'content-type': 'image/png', 'access-control-allow-origin': '*'})
with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    c = br.new_page(viewport={'width': 1400, 'height': 850}); c.on('pageerror', lambda e: errs.append(str(e))); c.on('dialog', lambda d: d.accept())
    warn = []; c.on('console', lambda m: warn.append(m.text) if 'mapa wektorowa' in m.text or 'Error' in m.text else None)
    c.route('**/tiles/bdot/**', bdot); c.route('**/terrarium/**', dem); c.route('**/font/**', lambda r: r.fulfill(status=404, body=''))
    c.add_init_script(INIT); c.goto('http://127.0.0.1:8831/index.html'); c.wait_for_timeout(600)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(8000)
    c.evaluate("import('./js/maps.js').then((m) => { m.setMapCfg({ ...m.mapCfg(), base: 'bdot' }); })"); c.wait_for_timeout(300)
    c.click('.dhead [data-go=ustawienia]'); c.wait_for_timeout(500); c.click('[data-go="@mapa"]')
    c.wait_for_function('!!window.maplibregl && !!document.querySelector(".leaflet-gl-layer, .maplibregl-canvas")', timeout=20000)
    c.wait_for_timeout(4000)
    assert hits['bdot'] > 0 and hits['dem'] > 0, hits
    # obejrzane kafelki są w pamięci offline; „Pobierz obszar” dla bdot pobiera kafelki wektorowe i wysokości
    n0 = c.evaluate("import('./js/maps.js').then((m) => m.tileCount())")
    res = c.evaluate("import('./js/maps.js').then((m) => m.downloadArea({ lat: 49.78, lon: 19.0 }, 1, ['bdot']))")
    assert res['ok'] > 20 and res['fail'] == 0, res
    n1 = c.evaluate("import('./js/maps.js').then((m) => m.tileCount())")
    assert n1 > n0, (n0, n1)
    glyph = c.evaluate("fetch('vendor/glyphs/Noto Sans Medium/256-511.pbf').then((r) => r.status)")
    assert glyph == 200, glyph
    c.screenshot(path=os.path.join(T, 'out', 'bdot_podklad.png'))
    assert not errs, errs
    assert not [w for w in warn if 'mapa wektorowa' in w], warn
    br.close()
srv.shutdown(); print('BDOT PODKŁAD OK', hits)
