"""Cele i trasy na atrapie SARIA (umowa 0.4): cele z wagą i kolejnością, punkty blokad, trasa po drogach OSM, pas wzdłuż trasy, meldunki do skrzynki."""
import http.server, threading, functools, os, subprocess, time, json, urllib.request, math
from playwright.sync_api import sync_playwright
ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
WWW = os.path.join(ROOT, 'app', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out'); os.makedirs(OUT, exist_ok=True)
mock = subprocess.Popen(['node', os.path.join(ROOT, 'tools', 'saria-mock', 'server.mjs'), '8797'], stdout=subprocess.PIPE)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8798), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
time.sleep(0.8)
get = lambda path: json.load(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8797' + path, headers={'Authorization': 'Bearer test-key-mesar'})))
plan = get('/api/mesar/v1/actions/act_TEST_BESKIDY/plan')
pls = next(f for f in plan['features'] if f['properties']['kind'] == 'pls')['geometry']['coordinates']
cel = next(f for f in plan['features'] if f['properties'].get('task_id') == 'cel0')['geometry']['coordinates']
assert sum(1 for f in plan['features'] if f['properties']['kind'] == 'post') == 3, 'atrapa: posty'
# sieć dróg: ścieżka z PLS na wschód, potem na północ do celu (łamana), plus ślepa odnoga
E6 = lambda v: round(v * 1e6)
mid = [cel[0], pls[1]]
ways = [[1, 'path', [E6(pls[0]), E6(pls[1]), E6((pls[0] + mid[0]) / 2), E6(pls[1]), E6(mid[0]), E6(mid[1])]], [2, 'track', [E6(mid[0]), E6(mid[1]), E6(cel[0]), E6(cel[1])]], [3, 'path', [E6(mid[0]), E6(mid[1]), E6(mid[0] + 0.01), E6(mid[1] - 0.01)]]]
overpass = {'elements': [{'type': 'way', 'id': w[0], 'tags': {'highway': w[1]}, 'geometry': [{'lon': w[2][i] / 1e6, 'lat': w[2][i + 1] / 1e6} for i in range(0, len(w[2]), 2)]} for w in ways]}
overpass['elements'].append({'type': 'node', 'id': 99, 'lat': pls[1] + 0.003, 'lon': pls[0] + 0.002, 'tags': {'amenity': 'shelter', 'name': 'Wiata testowa'}})
errors = []
try:
    with sync_playwright() as p:
        br = p.chromium.launch(); pg = br.new_page(viewport={'width': 1280, 'height': 900})
        pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('dialog', lambda d: d.accept())
        pg.route('**/tiles/osm/**', lambda r: r.fulfill(status=404, body=''))
        pg.route('https://overpass-api.de/**', lambda r: r.fulfill(json=overpass, headers={'access-control-allow-origin': '*'}))
        pg.add_init_script("""if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','"wywiad"');
          localStorage.setItem('mesar.saria', JSON.stringify({mode:'direct', url:'http://127.0.0.1:8797/api/mesar/v1', key:'test-key-mesar', token:'', actionId:'act_TEST_BESKIDY', show:true, auto:true}));}""")
        pg.goto('http://127.0.0.1:8798/index.html'); pg.wait_for_timeout(1800)
        if 'cel0' not in pg.inner_text('#app'): pg.click('#srList'); pg.wait_for_timeout(600); pg.click('[data-sract="act_TEST_BESKIDY"]'); pg.wait_for_timeout(1200)
        t = pg.inner_text('#app'); assert 'cel0' in t and 'cel1' in t, t[-600:]
        pg.click('.dtabs [data-go="@mapa"]'); pg.click('.rail [data-go=cele]'); pg.wait_for_timeout(1200)
        side = pg.inner_text('#side')
        assert 'Start: miejsce ostatniego widzenia (SARIA)' in side, side[:300]
        assert 'niezwalidowane na polskich danych' in side and 'waga 36%' in side and 'waga 12%' in side, 'cele z wagą i zastrzeżeniem'
        assert side.index('Dawne miejsce pracy') < side.index('Działka nad potokiem'), 'kolejność wg priority'
        assert 'P1' in side and 'gardło' in side and 'korytarz' in side and 'MeSAR ich nie liczy' in side, 'posty SARIA'
        assert 'bez kolejności' in side.lower() and 'nie jest ranking' in side, 'OSM oddzielone od celów SARIA'
        assert pg.locator('.postmk').count() == 3 and pg.locator('.celmk').count() == 2, 'znaczniki na mapie'
        # miejsca z mapy pod profil (Overpass w atrapie zwraca drogi — jako „obiekty” wystarczą do sprawdzenia listy)
        pg.click('#celOsmGet'); pg.wait_for_timeout(1500)
        assert pg.locator('[data-celosm]').count() >= 1, 'miejsca OSM na liście'
        # cel SARIA → trasa po drogach
        pg.click('[data-celsaria="pt-cel-0"]'); pg.wait_for_selector('#celStrip', timeout=8000)
        side = pg.inner_text('#side'); straight = math.hypot((cel[0] - pls[0]) * 111320 * math.cos(math.radians(pls[1])), (cel[1] - pls[1]) * 111320)
        assert 'Trasa po drogach' in side and 'Overpass' in side and 'nie prawdopodobieństwo' in side, side[:500]
        pg.screenshot(path=f'{OUT}/cele_trasa.png')
        # meldunki do SARIA: w toku, trasa przebyta
        pg.click('[data-celrep="w_toku"]'); pg.wait_for_timeout(700); pg.click('[data-celrep="trasa"]'); pg.wait_for_timeout(700)
        ib = get('/_inbox'); ts = [m for m in ib['task_status'] if m['task_id'] == 'cel0']
        assert [m['status'] for m in ts] == ['w_toku', 'zakonczone'] and 'trasa cel→PLS przebyta' in ts[1]['note'] and 'pod_pct' not in ts[1], ts
        # post → obsadzony
        pg.click('[data-celpost="post-P1"]'); pg.wait_for_timeout(400)
        assert 'Zalecenie SARIA' in pg.inner_text('#side') and pg.locator('#celStrip').count() == 0
        pg.click('[data-celrep="post"]'); pg.wait_for_timeout(700)
        ob = get('/_inbox')['observations']; assert ob and ob[-1]['type'] == 'post_obsadzony' and ob[-1]['post_id'] == 'P1' and isinstance(ob[-1]['plan_version'], int), ob
        # własny cel z mapy
        pg.click('[data-mt="cele:celAddBtn"]'); pg.wait_for_timeout(300); box = pg.locator('#map').bounding_box(); pg.mouse.click(box['x'] + box['width'] * 0.3, box['y'] + box['height'] * 0.7); pg.wait_for_timeout(1200)
        assert 'własne cele' in pg.inner_text('#side').lower() and pg.locator('#celDel').count() == 1 and pg.inner_text('[data-mt="cele:celAddBtn"]') == 'Cel'
        # pas wzdłuż trasy → Sektory
        pg.click('[data-celsaria="pt-cel-0"]'); pg.wait_for_selector('#celStrip', timeout=8000); pg.click('#celStrip'); pg.wait_for_timeout(1200)
        st = pg.inner_text('#side').lower(); assert 'pas wzdłuż linii' in st and 'sektorów' in st, st[:300]
        n = int(pg.locator('#lineGo').inner_text().split()[1]); assert n >= 2, n
        pg.screenshot(path=f'{OUT}/cele_pas.png')
        assert not errors, errors
    print('CELE I TRASY OK')
finally:
    mock.terminate(); srv.shutdown()
