"""Kształt sektora (21.12.2026): po wybraniu sektora narożniki NIE są od razu do przeciągania — dopiero po „Edytuj kształt”.
W trybie edycji kropka na środku boku dodaje narożnik (przeciągnięcie), do limitu SEC_MAX (20) — przy limicie kropek nie ma."""
import functools, http.server, os, re, threading
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www'); OUT = os.path.join(T, 'out'); os.makedirs(OUT, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8799), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(T, 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
DRAG = "document.querySelectorAll('#map .leaflet-marker-draggable').length"
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 1920, 'height': 1080}); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script(INIT); c.goto('http://127.0.0.1:8799/index.html'); c.wait_for_timeout(600)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
    c.click('.dtabs [data-go="@mapa"]'); c.wait_for_timeout(1200); c.click('.rail [data-go="sektory"]'); c.wait_for_timeout(1200)
    c.locator('#side [data-selsec]').first.click(); c.wait_for_timeout(1200)
    no = c.evaluate("import('./js/sar.js').then((s) => [...s.A.sectors.values()][0].no)")
    n0 = c.evaluate(f"import('./js/sar.js').then((s) => s.A.sectors.get({no}).points.length)")
    assert c.evaluate(DRAG) == 0, 'po wybraniu sektora narożniki nie mogą być od razu do przeciągania'
    c.click('#shapeOn'); c.wait_for_timeout(800)
    assert c.evaluate(DRAG) == 2 * n0, ('narożniki + środki boków', c.evaluate(DRAG), n0)
    mids = c.locator('#map .leaflet-marker-draggable[title], #map .leaflet-marker-draggable:has(div[title])')
    m = c.locator('#map .leaflet-marker-draggable:has(div[title="Dodaj narożnik"])').first; bb = m.bounding_box()
    c.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); c.mouse.down(); c.mouse.move(bb['x'] + 40, bb['y'] + 30, steps=8); c.mouse.up(); c.wait_for_timeout(800)
    assert f'{n0 + 1}/20' in c.inner_text('#side'), c.inner_text('#side')[:500]
    c.screenshot(path=f'{OUT}/ksztalt_sektora.png')
    c.click('#secSend'); c.wait_for_timeout(1500)
    n1 = c.evaluate(f"import('./js/sar.js').then((s) => s.A.sectors.get({no}).points.length)"); assert n1 == n0 + 1, (n0, n1)
    # limit: sektor z 20 narożnikami nie ma kropek „dodaj”
    c.evaluate(f"""import('./js/sar.js').then(async (s) => {{ const x = s.A.sectors.get({no}), c0 = x.points.reduce((o, p) => ({{ lat: o.lat + p.lat / x.points.length, lon: o.lon + p.lon / x.points.length }}), {{ lat: 0, lon: 0 }});
      const pts = Array.from({{ length: 20 }}, (_, i) => ({{ lat: c0.lat + 0.002 * Math.cos(i * Math.PI / 10), lon: c0.lon + 0.003 * Math.sin(i * Math.PI / 10) }})); await s.sendSector({{ ...x, points: pts }}); }})""")
    c.wait_for_timeout(800); c.locator(f'#side [data-selsec="{no}"]').click() if c.locator(f'#side [data-selsec="{no}"]').count() else None; c.wait_for_timeout(800)
    if c.locator('#shapeOn').count(): c.click('#shapeOn'); c.wait_for_timeout(800)
    assert c.evaluate(DRAG) == 20 and '20/20' in c.inner_text('#side') and 'limit radia' in c.inner_text('#side'), (c.evaluate(DRAG), c.inner_text('#side')[:300])
    assert not errs, errs
    print('KSZTAŁT SEKTORA OK', n0, n1)
os._exit(0)
