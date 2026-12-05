"""Zrzuty makiety stylu mapy wektorowej (3 warianty × miejsca). Uruchamia: workflow „Makieta stylu mapy”.
Wymaga: npm i maplibre-gl (w katalogu repozytorium), playwright. Wynik: $OUT/<miejsce>_<wariant>.png"""
import http.server, threading, functools, os, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); OUT = os.environ.get('OUT', 'makieta'); os.makedirs(OUT, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8840), functools.partial(Q, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
import json
PLACES0 = [('stare-bielsko', 49.8040, 18.9900, 14.5), ('szyndzielnia-las', 49.7720, 19.0270, 14.5), ('sciezki-z16', 49.7790, 19.0150, 15.8),
          ('beskidy-z12', 49.7600, 19.0300, 12), ('katowice-z13', 50.2600, 19.0200, 13), ('jezioro-goczalkowice', 49.9300, 18.8500, 13)]
PLACES = [tuple(x) for x in json.loads(os.environ['PLACES'])] if os.environ.get('PLACES') else PLACES0
import urllib.request, urllib.parse
def geo(q):   # miejsce podane nazwą: [nazwa, "?zapytanie", null, z] → współrzędne z Nominatim (OSM)
    r = urllib.request.Request('https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + urllib.parse.quote(q), headers={'User-Agent': 'MeSAR-makieta/1.0 (mesar.pl)'})
    j = json.load(urllib.request.urlopen(r, timeout=30)); print('geo', q, j[:1], flush=True); return float(j[0]['lat']), float(j[0]['lon'])
PLACES = [(n, *geo(la[1:]), z) if isinstance(la, str) and la.startswith('?') else (n, la, lo, z) for n, la, lo, z in PLACES]
VARS = os.environ.get('VARS', 'A,B,C').split(',')
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for name, lat, lon, z in PLACES:
        for vv in VARS:
            v, h = vv[0], '1' if vv.endswith('h') else '0'
            c = b.new_page(viewport={'width': 1200, 'height': 800})
            c.goto(f'http://127.0.0.1:8840/tools/mapstyle/makieta.html?v={v}&h={h}&lat={lat}&lon={lon}&z={z}')
            try: c.wait_for_function('window.__idle === true', timeout=60000)
            except Exception: print('bez idle:', name, v, file=sys.stderr)
            c.wait_for_timeout(1500)
            cnt = c.evaluate("(() => { const o = {}; for (const f of window.__map.queryRenderedFeatures()) { const k = f.sourceLayer || f.layer.id; o[k] = (o[k] || 0) + 1; } return o; })()")
            print('warstwy', name, vv, 'z', z, cnt, flush=True)
            kk = c.evaluate("(() => { const o = {}; for (const f of window.__map.queryRenderedFeatures().filter((f) => f.sourceLayer === 'komunikacja')) { const k = f.properties.k + '|' + (f.properties.kat || '') + '|' + (f.properties.rodzaj || ''); o[k] = (o[k] || 0) + 1; } return o; })()")
            print('drogi', name, vv, kk, flush=True)
            sm = c.evaluate("(() => { const o = {}; for (const f of window.__map.querySourceFeatures('bdot', { sourceLayer: 'komunikacja' })) { const k = f.properties.k + '|' + (f.properties.klasa || '') + '|' + (f.properties.naw || ''); o[k] = (o[k] || 0) + 1; } return o; })()")
            print('klasy', name, vv, sm, flush=True)
            ex = c.evaluate("(() => { const o = {}; for (const f of window.__map.querySourceFeatures('bdot', { sourceLayer: 'komunikacja' })) if (!o[f.properties.k]) o[f.properties.k] = f.properties; return o; })()")
            print('przyklad', name, vv, ex, flush=True)
            err = c.evaluate('window.__err || []')
            if err: print(name, v, 'błędy:', err[:3], file=sys.stderr)
            c.screenshot(path=os.path.join(OUT, f'{name}_{vv}.png')); c.close()
            print('ok', name, v, flush=True)
    b.close()
srv.shutdown()
