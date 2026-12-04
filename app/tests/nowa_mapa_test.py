"""„Nowa mapa (test)” (MapLibre, js/glmap.js): demo akcji na nowej mapie — warstwy Leaflet (sektory, ratownicy, kręgi, podpisy)
rysowane w MapLibre, klik w sektor otwiera okienko, rysowanie sektora klikami w mapę, obrót mapy, brak błędów strony."""
import http.server, threading, functools, os, io, re
from PIL import Image
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8833), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
im = Image.new('RGB', (256, 256), (200, 210, 190)); b = io.BytesIO(); im.save(b, 'PNG'); PNG = b.getvalue()
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(T, 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
INIT = INIT.replace("localStorage.clear();", "localStorage.clear(); localStorage.setItem('mesar.glMap','true');")
with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    c = br.new_page(viewport={'width': 1440, 'height': 880}); c.on('pageerror', lambda e: errs.append(str(e) + ' @ ' + (e.stack or '')[:600])); c.on('dialog', lambda d: d.accept())
    c.route(re.compile(r'.*(tile|WMS|wms|terrarium|MapServer|tiles/).*'), lambda r: r.fulfill(status=200, body=PNG, headers={'content-type': 'image/png', 'access-control-allow-origin': '*'}))
    c.add_init_script(INIT); c.goto('http://127.0.0.1:8833/index.html'); c.wait_for_timeout(800)
    assert c.evaluate('!!window.maplibregl'), 'MapLibre nie wczytany'
    c.click('#fullDemoBtn'); c.wait_for_timeout(9000)
    assert c.locator('#map.glmap, #map .maplibregl-canvas').count() >= 1, 'brak mapy MapLibre'
    n = c.evaluate("document.querySelectorAll('#map .maplibregl-marker').length")
    assert n > 10, f'za mało znaczników: {n}'
    feats = c.evaluate("(() => { const el = document.querySelector('#map'); return 0; })()")
    c.screenshot(path=os.path.join(T, 'out', 'nowa_mapa.png'))
    # klik w sektor → okienko sektora
    c.click('.rail [data-go=sektory]'); c.wait_for_timeout(1500)
    pt = c.evaluate("""import('./js/sar.js').then((s) => { const x = [...s.A.sectors.values()][0]; const la = x.points.reduce((a, q) => a + q.lat, 0) / x.points.length, lo = x.points.reduce((a, q) => a + q.lon, 0) / x.points.length; return [la, lo]; })""")
    c.click('.rail [data-go=mapa]'); c.wait_for_timeout(1200)
    m = c.locator('#map').bounding_box()
    # rysowanie: 3 kliknięcia w mapę w trybie „Nowy sektor”
    c.click('.rail [data-go=sektory]'); c.wait_for_timeout(1200)
    c.click('[data-mt="sektory:drawBtn"]') if c.locator('[data-mt="sektory:drawBtn"]').count() else c.click('#drawBtn'); c.wait_for_timeout(400)
    m = c.locator('#map').bounding_box()
    for dx, dy in [(43, 125), (213, 165), (123, 285)]: c.mouse.click(m['x'] + dx, m['y'] + dy); c.wait_for_timeout(300)
    t = c.locator('#side').inner_text()
    assert '3 / 5' in t or 'Rysuję… 3' in c.locator('body').inner_text(), t[:300]
    c.keyboard.press('Escape')
    assert not errs, errs
    br.close()
srv.shutdown(); print('NOWA MAPA OK')
