"""Hydranty (Overpass) nie znikają przy przybliżaniu: jedno zapytanie o brakujące pola, punkty zostają między ruchami mapy (9.12.2026)."""
import http.server, threading, functools, os, re, json
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8842), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
calls = []
def overpass(route):
    q = route.request.url; calls.append(q)
    m = re.search(r'\((-?[\d.]+)%2C(-?[\d.]+)%2C(-?[\d.]+)%2C(-?[\d.]+)\)', q)
    s, w, n, e = map(float, m.groups())
    els = [{'type': 'node', 'id': i, 'lat': s + (n - s) * (i % 7 + .5) / 7, 'lon': w + (e - w) * (i // 7 + .5) / 7, 'tags': {'emergency': 'fire_hydrant'}} for i in range(49)]
    route.fulfill(status=200, body=json.dumps({'elements': els}), headers={'content-type': 'application/json', 'access-control-allow-origin': '*'})
with sync_playwright() as p:
    br = p.chromium.launch(); c = br.new_page(viewport={'width': 1600, 'height': 950}); errs = []; c.on('pageerror', lambda x: errs.append(str(x)))
    c.route(re.compile(r'.*overpass-api\.de.*'), overpass)
    c.route(re.compile(r'.*(arcgisonline|tile\.openstreetmap|/tiles/|terrarium|geoportal|mapy\.com).*'), lambda r: r.fulfill(status=404, body=''))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"mapa\"'); localStorage.setItem('mesar.mapcfg', JSON.stringify({ base: 'none', over: ['water'] }));}")
    c.goto('http://127.0.0.1:8842/index.html'); c.wait_for_timeout(1500)
    calls.clear(); c.evaluate("window.mesarMap.setView([49.80, 19.05], 13)"); c.wait_for_timeout(1500)
    n13 = c.locator('.leaflet-overlay-pane path.leaflet-interactive').count(); k13 = len(calls)
    assert n13 > 0 and k13 == 1, ('z13: jedno zapytanie o cały widok', n13, k13)
    for z in (14, 15, 16, 15, 14):
        c.evaluate(f"window.mesarMap.setZoom({z})"); c.wait_for_timeout(900)
        n = c.locator('.leaflet-overlay-pane path.leaflet-interactive').count(); assert n > 0, ('hydranty znikły na z', z)
    assert len(calls) == 1, ('przybliżanie w obrębie pobranych pól nie pyta ponownie', len(calls))
    c.evaluate("window.mesarMap.setZoom(11)"); c.wait_for_timeout(800); assert c.locator('.leaflet-overlay-pane path.leaflet-interactive').count() == 0, 'poniżej z12 ukryte'
    c.evaluate("window.mesarMap.setZoom(12)"); c.wait_for_timeout(1500); assert c.locator('.leaflet-overlay-pane path.leaflet-interactive').count() > n13, 'z12: więcej pól jednym zapytaniem'
    assert len(calls) == 2, len(calls)
    assert not errs, errs
    br.close()
srv.shutdown(); print('HYDRANTY OK')
