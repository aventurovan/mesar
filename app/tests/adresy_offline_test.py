"""Wyszukiwarka adresów i nazw bez internetu (10.12.2026): adresy PRG (kafle z10) i nazwy OSM z serwera MeSAR (tu podstawione),
zapis z wyprzedzeniem, wyszukiwanie przy wyłączonym internecie (Wywiad i „Szukaj na mapie”), obiekty OSM w kaflach (cała Polska).
Dane testowe buduje tools/geo/adresy.py i tools/osm/names.py / export.py --grid z małych plików (bez sieci)."""
import http.server, threading, functools, os, gzip, subprocess, tempfile, json, re
from playwright.sync_api import sync_playwright
ROOT = os.path.join(os.path.dirname(__file__), '..', '..'); WWW = os.path.join(ROOT, 'app', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
T = tempfile.mkdtemp(); D = os.path.join(T, 'osm'); os.makedirs(D)
# --- dane: adresy (SHP w PUWG 1992 jak w PRG), nazwy i obiekty OSM ---
rows = ['MIEJSCOWOSC,ULICA,NUMER,lon,lat'] + [f'Bielsko-Biała,Tartaczna,{i + 1},{19.00 + i * 0.00002},49.80' for i in range(300)] + ['Jaworze,,123,18.95,49.79', 'Kraków,Floriańska,12,19.94,50.06']
open(os.path.join(T, 'a.csv'), 'w').write('\n'.join(rows))
os.makedirs(os.path.join(T, 'prg'))
subprocess.run(['ogr2ogr', '-f', 'ESRI Shapefile', os.path.join(T, 'prg', 'PRG_PunktyAdresowe_POLSKA.shp'), os.path.join(T, 'a.csv'), '-oo', 'X_POSSIBLE_NAMES=lon', '-oo', 'Y_POSSIBLE_NAMES=lat',
                '-oo', 'KEEP_GEOM_COLUMNS=NO', '-s_srs', 'EPSG:4326', '-t_srs', 'EPSG:2180', '-lco', 'ENCODING=UTF-8'], check=True, capture_output=True)
subprocess.run(['python3', os.path.join(ROOT, 'tools', 'geo', 'adresy.py'), '--src', os.path.join(T, 'prg'), '--out', D, '--min', '1'], check=True, capture_output=True)
import osmium
pbf = os.path.join(T, 't.osm.pbf'); w = osmium.SimpleWriter(pbf); Nd = osmium.osm.mutable.Node; Wy = osmium.osm.mutable.Way
for i, x, y, t in [(1, 18.98, 49.78, {'name': 'Wapienica', 'place': 'suburb'}), (2, 18.95, 49.75, {'name': 'Błatnia', 'natural': 'peak', 'ele': '917'}),
                   (3, 19.01, 49.801, {'amenity': 'bench'}), (4, 19.012, 49.802, {'highway': 'bus_stop', 'name': 'Tartaczna'}), (5, 18.94, 49.74, {}), (6, 18.93, 49.70, {}), (7, 21.0, 52.2, {'amenity': 'bench'})]:
    w.add_node(Nd(id=i, location=(x, y), tags=t))
w.add_way(Wy(id=10, nodes=[5, 6], tags={'name': 'Wapienica', 'waterway': 'stream'})); w.close()
for s in (['names.py', '--pbf', pbf, '--out', D], ['export.py', '--bbox', '14.07,48.99,24.16,54.84', '--grid', '9', '--out', D, '--pbf', pbf]):
    subprocess.run(['python3', os.path.join(ROOT, 'tools', 'osm', s[0])] + s[1:], check=True, capture_output=True)
asked = []
def tiles(route):
    nm = re.search(r'/tiles/osm/([a-z0-9_]+)\.json', route.request.url)[1]; asked.append(nm)
    f = os.path.join(D, nm + '.json.gz')
    if not os.path.exists(f): return route.fulfill(status=404, body='{}')
    route.fulfill(status=200, content_type='application/json', body=gzip.open(f).read())
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8879), functools.partial(Q, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []; ctx = b.new_context(viewport={'width': 1600, 'height': 900})
    c = ctx.new_page(); c.on('pageerror', lambda e: errs.append(str(e)))
    c.route('**/tiles/osm/*.json', tiles)
    c.route('**/nominatim.openstreetmap.org/**', lambda r: r.fulfill(status=200, content_type='application/json', body='[]'))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"wywiad\"');}")
    c.goto('http://127.0.0.1:8879/index.html'); c.wait_for_timeout(1200)
    # zapis z wyprzedzeniem (jak po starcie dowódcy / ustawieniu miejsca)
    c.evaluate("import('./js/geosearch.js').then((G) => G.prefetchGeo({ lat: 49.80, lon: 19.00 }))"); c.wait_for_timeout(800)
    assert 'nazwy' in asked and 'adr' in asked and any(a.startswith('adr_') for a in asked), asked
    ctx.set_offline(True)
    c.fill('#lkpQ', 'tartaczna 12 bielsko'); c.wait_for_timeout(900)   # podpowiedzi w trakcie pisania — bez klikania
    t = c.inner_text('#lkpRes'); assert 'Tartaczna 12, Bielsko-Biała' in t and 'PRG' in t, t
    c.screenshot(path=f'{OUT}/adresy_offline_wywiad.png')
    c.locator('#lkpRes [data-i]').first.click(); c.wait_for_timeout(400); assert 'Wybrano' in c.inner_text('#wyPickInfo'); c.click('#lkpGo'); c.wait_for_timeout(600)   # trafienie → „Ostatnie znane miejsce”
    lkp = c.evaluate("JSON.parse(localStorage.getItem('mesar.wywiad')).lkp"); assert abs(lkp['lat'] - 49.80) < 0.001 and abs(lkp['lon'] - 19.00022) < 0.001, lkp
    c.fill('#lkpQ', 'blatnia'); c.wait_for_timeout(900)
    t = c.inner_text('#lkpRes'); assert 'Błatnia' in t and 'szczyt' in t, t
    c.fill('#lkpQ', 'Jaworze 123'); c.wait_for_timeout(900)
    assert '123, Jaworze' in c.inner_text('#lkpRes'), c.inner_text('#lkpRes')
    c.fill('#lkpQ', 'Floriańska 12'); c.wait_for_timeout(900)   # Kraków — poza pobraną okolicą
    assert 'Floriańska' not in c.inner_text('#lkpRes'), c.inner_text('#lkpRes')
    ctx.set_offline(False)
    # obiekty OSM w kaflach (cała Polska): ten sam kod co „Obiekty OSM” na mapie
    n = c.evaluate("import('./js/osm.js').then(async (O) => { O.setOsmCats(['odpoczynek', 'przystanek']); return O.loadOsm({ s: 49.79, w: 18.99, n: 49.81, e: 19.03 }); })")
    assert n == 2, n
    assert any(a.startswith('odpoczynek_') for a in asked) and not any(a == 'odpoczynek' for a in asked), asked
    assert not errs, errs
    b.close()
srv.shutdown(); print('ADRESY OFFLINE OK')
