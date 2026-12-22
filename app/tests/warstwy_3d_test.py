"""Kolejność warstw w 3D: podkład na dole, sektory i ślady (s-*) nad nim, bryły budynków (bud3d) NAD śladami —
inaczej przy terenie 3D bryły zasłaniają ślad całkowicie, nawet przy 90% przezroczystości. Dawniej: pomiar płynności mapy 3D (dowódca, demo Bielska): klatki na sekundę podczas obrotu kamery, długie zadania JS,
liczba tworzonych elementów strony (znaczniki). Uruchom przed i po zmianie: python3 tests/perf_3d.py [etykieta]"""
import http.server, threading, functools, os, re, sys, json
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8847), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(T, 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
INIT = INIT.replace("localStorage.clear();", "localStorage.clear(); localStorage.setItem('mesar.glMap','true'); localStorage.setItem('mesar.theme', '\"noc\"'); ")
with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    c = br.new_page(viewport={'width': 1920, 'height': 1080}); errs = []
    c.on('pageerror', lambda e: errs.append(str(e) + ' ' + (e.stack or '')[:600]))
    c.route(re.compile(r'.*(tile|WMS|wms|terrarium|MapServer|tiles/).*'), lambda r: r.fulfill(status=204))
    c.add_init_script(INIT); c.goto('http://127.0.0.1:8847/index.html'); c.wait_for_timeout(800)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
    c.click('[data-go="@mapa"]'); c.wait_for_timeout(1500)
    c.evaluate("window.mesarMap.set3D(true)"); c.wait_for_timeout(2500)
    c.evaluate("import('./js/mapstyle.js').then(m=>{m.setStyleOpts({bld3dOp:90}); })"); c.wait_for_timeout(300)
    c.evaluate("window.mesarMap.set3D(false)"); c.wait_for_timeout(500); c.evaluate("window.mesarMap.set3D(true)"); c.wait_for_timeout(1500)
    ids = c.evaluate("window.mesarMap.gl.getStyle().layers.map((l) => l.id)")
    assert [i for i in ids if not i.startswith('dr-')][-1] == 'bud3d', ids   # nad budynkami tylko drony
    assert ids.index('s-fill') > max(i for i, x in enumerate(ids) if x.startswith('t')), ids
    assert c.evaluate("window.mesarMap.gl.getPaintProperty('bud3d', 'fill-extrusion-opacity')") < 0.2
    assert not errs, errs
    print('OK warstwy 3D', ids)
