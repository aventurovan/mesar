"""Wydzielenia leśne (BDL) i strefy PANSA (8.12.2026, makieta docs/makiety/wydzielenia-pansa):
karta po kliknięciu w pustą mapę, linia „W tym miejscu” w karcie sektora, teren w sektorze na liście, szukanie „197d”,
adres leśny przy meldunku w dzienniku, pasek „Jesteś w” u ratownika. Kafelki lasów robione tu z GeoJSON (ogr2ogr → MVT),
odpowiedź PANSA — zapisana z prawdziwego serwera (pola: designator, type, geozone, start_time, end_time, lower/upper_limit, layer)."""
import http.server, threading, functools, os, re, json, subprocess, shutil, tempfile
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www'); OUT = os.path.join(T, 'out')
B = (49.7838, 19.0581)   # baza demo
# --- kafelki: siatka 4×4 wydzieleń oddziału 197/198 wokół bazy; 197d (młodnik, buk 14 lat) zawiera punkt na NE od bazy ---
tmp = tempfile.mkdtemp(); feats = []
letters = 'abcdefgh'
for i in range(4):
    for j in range(4):
        w, s = B[1] - 0.02 + j * 0.01, B[0] - 0.02 + i * 0.01
        young = (i, j) == (2, 2)
        feats.append({'type': 'Feature', 'properties': {'oddz': '197' if (j < 2 or young) else '198', 'wydz': 'd' if young else letters[(i * 4 + j) % 8], 'typ': 'D-STAN',
                      'gat': 'BK' if young else 'ŚW', 'wiek': 14 if young else 85, 'nadl': 'BIELSKO', 'pow': 4.6 if young else 7.9, 'les': '03',
                      'adr': '12-06-1-03-197 -d -00' if young else 'x'},
                      'geometry': {'type': 'Polygon', 'coordinates': [[[w, s], [w + 0.01, s], [w + 0.01, s + 0.01], [w, s + 0.01], [w, s]]]}})
json.dump({'type': 'FeatureCollection', 'features': feats}, open(os.path.join(tmp, 'l.geojson'), 'w'))
subprocess.run(['ogr2ogr', '-f', 'MVT', os.path.join(tmp, 't'), os.path.join(tmp, 'l.geojson'), '-nln', 'lasy', '-dsco', 'MINZOOM=12', '-dsco', 'MAXZOOM=15', '-dsco', 'COMPRESS=NO'], check=True, capture_output=True)
YOUNG = (B[0] + 0.005, B[1] + 0.005)
PANSA = json.dumps({'type': 'FeatureCollection', 'features': [
    {'type': 'Feature', 'properties': {'id': 'fir', 'type': 'FIR', 'designator': 'FIR Warszawa', 'surface_area': 3.5e11, 'layer': 'full-airspace'}},
    {'type': 'Feature', 'properties': {'id': 'atz', 'type': 'ATZ', 'geozone': 'DRA-R', 'designator': 'ATZ EPBA', 'parent': None, 'start_time': '2026-11-26T00:00:00Z', 'end_time': '2026-12-24T00:00:00Z', 'lower_limit': 0, 'upper_limit': 1981.2, 'is_h24': False, 'surface_area': 4.4e8, 'layer': 'full-airspace'}},
    {'type': 'Feature', 'properties': {'id': 'atz', 'type': 'ATZ', 'geozone': 'DRA-R', 'designator': 'ATZ EPBA', 'start_time': '2026-11-26T00:00:00Z', 'end_time': '2026-12-24T00:00:00Z', 'lower_limit': 0, 'upper_limit': 1981.2, 'surface_area': 4.4e8, 'layer': 'active-airspace'}},
    {'type': 'Feature', 'properties': {'id': 'tra', 'type': 'TRA', 'geozone': 'DRA-R', 'designator': 'EPTR3C', 'start_time': '2026-11-26T00:00:00Z', 'end_time': '2026-12-24T00:00:00Z', 'lower_limit': 1371.6, 'upper_limit': 2895.61, 'surface_area': 1.5e8, 'layer': 'full-airspace'}}]})

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8811), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(T, 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
def tiles(route):
    m = re.search(r'/bdot/(\d+)/(\d+)/(\d+)\.pbf', route.request.url); f = m and os.path.join(tmp, 't', *m.groups()) + '.pbf'
    if f and os.path.exists(f): route.fulfill(status=200, body=open(f, 'rb').read(), headers={'Content-Type': 'application/x-protobuf', 'Access-Control-Allow-Origin': '*'})
    else: route.fulfill(status=204, headers={'Access-Control-Allow-Origin': '*'})
pansa_calls = []
def pansa(route):
    if 'GetFeatureInfo' in route.request.url: pansa_calls.append(route.request.url); route.fulfill(status=200, body=PANSA, headers={'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'})
    else: route.fulfill(status=204)
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 1920, 'height': 1080}); c.on('pageerror', lambda e: errs.append(str(e))); c.on('dialog', lambda d: d.accept())
    c.route('**/bdot/*/*/*.pbf', tiles); c.route('**/utm/wms**', pansa); c.route('**/*tile*', lambda x: x.fulfill(status=204))
    c.add_init_script(INIT)
    c.goto('http://127.0.0.1:8811/index.html'); c.wait_for_timeout(600)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
    c.click('.dtabs [data-go="@mapa"]'); c.click('.rail [data-go=mapa]'); c.wait_for_timeout(1200)
    c.add_style_tag(content='#toast{display:none!important}')
    # 1. moduł: punkt w młodniku
    f = c.evaluate(f"import('./js/forest.js').then((M) => M.forestAt({YOUNG[0]}, {YOUNG[1]}))")
    assert f and f['label'] == '197d · Nadl. Bielsko' and f['young'] and f['short'] == 'młodnik, buk 14 lat' and f['pow'] == 4.6 and f['les'] == '3', f
    # 2. karta po kliknięciu w pustą mapę (punkt poza sektorami demo: wyłączamy sektory z widoku tylko dla trafienia — klik w samą mapę)
    c.evaluate("import('./js/maps.js').then((M) => M.setMapCfg({ ...M.mapCfg(), over: [...(M.mapCfg().over || []), 'pansa'] }))"); c.wait_for_timeout(300)
    c.evaluate(f"window.mesarMap.setView([{YOUNG[0]}, {YOUNG[1]}], 15)"); c.wait_for_timeout(800)
    c.evaluate("import('./js/sar.js').then((M) => { M.A.sectors.clear(); })"); c.evaluate("window.dispatchEvent(new Event('resize'))"); c.wait_for_timeout(400)
    pt = c.evaluate(f"(() => {{ const q = window.mesarMap.latLngToContainerPoint([{YOUNG[0]}, {YOUNG[1]}]); const r = document.getElementById('map').getBoundingClientRect(); return [r.left + q.x, r.top + q.y]; }})()")
    c.mouse.click(pt[0], pt[1]); c.wait_for_timeout(1500)
    pop = c.locator('.secpop .ipop'); assert pop.count() == 1, c.locator('.leaflet-popup').all_inner_texts()
    t = pop.inner_text()
    for need in ['197d', 'Nadleśnictwo Bielsko', 'leśnictwo nr 3', 'Młodnik', 'buk, 14 lat', '4,6 ha', 'ATZ EPBA', 'aktywna teraz', 'EPTR3C', 'teraz nieaktywna', '26.11.2026 – 24.12.2026', 'GND', '1981 m', 'DroneMap']:
        assert need in t, (need, t)
    assert 'FIR Warszawa' not in t and 'POD' not in t
    assert pansa_calls and 'query_layers=dats-airspace' in pansa_calls[-1]
    c.screenshot(path=os.path.join(OUT, 'wydzielenia_karta.png'))
    # 3. „Nowy sektor z wydzielenia” — kształt z granicy wydzielenia
    c.click('[data-ii=sec]'); c.wait_for_timeout(800)
    assert c.locator('.sheetbox').count() == 1
    c.keyboard.press('Escape'); c.wait_for_timeout(300)
    # 4. szukanie „197d”
    c.evaluate("window.mesarMap.setView([%f, %f], 13)" % B); c.wait_for_timeout(500)
    c.click('[data-ms=szuk]'); c.wait_for_timeout(300); c.fill('#msQ', '197d'); c.click('#msGo'); c.wait_for_timeout(2500)
    rt = c.locator('#msRes').inner_text(); assert '197d · Nadl. Bielsko' in rt and 'od bazy' in rt and 'młodnik' in rt, rt
    c.screenshot(path=os.path.join(OUT, 'wydzielenia_szukaj.png'))
    # 5. teren w sektorze na liście
    c.evaluate(f"import('./js/sar.js').then((M) => M.A.sectors.set(91, {{ no: 91, status: 0, team: 0, points: [{{lat:{B[0]-0.015},lon:{B[1]-0.015}}},{{lat:{B[0]-0.015},lon:{B[1]+0.015}}},{{lat:{B[0]+0.015},lon:{B[1]+0.015}}},{{lat:{B[0]+0.015},lon:{B[1]-0.015}}}] }}))")
    c.click('.rail [data-go=sektory]'); c.wait_for_timeout(2500)
    tags = c.locator('[data-selsec="91"] .ftags').inner_text(); assert 'młodniki' in tags and 'ha' in tags and 'świerk' in tags and '197' in tags, tags
    c.screenshot(path=os.path.join(OUT, 'wydzielenia_sektory.png'))
    # 6. adres leśny przy meldunku w dzienniku
    c.evaluate(f"Promise.all([import('./js/sar.js'), import('./js/sarproto.js')]).then(([M, P]) => M.onText('x', P.toText({{ type: P.T.REPORT, id: 12, seq: 7711, code: P.REPORT.CLUE, text: 'but', lat: {YOUNG[0]}, lon: {YOUNG[1]} }}, {{ lat: M.A.action.baseLat, lon: M.A.action.baseLon }}), {{ via: 'net' }}))")
    c.wait_for_timeout(1500)
    las = c.evaluate("import('./js/sar.js').then((M) => (M.A.log.find((e) => e.seq === 7711) || {}).las)"); assert las == '197d · Nadl. Bielsko', las
    assert not errs, errs
    c.close()
    # --- ratownik: pasek „Jesteś w” ---
    r = b.new_page(viewport={'width': 390, 'height': 844}); r.on('pageerror', lambda e: errs.append(str(e)))
    r.route('**/bdot/*/*/*.pbf', tiles); r.route('**/*tile*', lambda x: x.fulfill(status=204))
    r.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','37'); localStorage.setItem('mesar.screen','\"start\"');}")
    r.goto('http://127.0.0.1:8811/index.html'); r.wait_for_timeout(600)
    r.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); r.wait_for_selector('#joinBtn', timeout=8000); r.click('#joinBtn'); r.wait_for_timeout(2500)
    r.evaluate(f"import('./js/sar.js').then((M) => {{ setInterval(() => {{ M.pos.lat = {YOUNG[0]}; M.pos.lon = {YOUNG[1]}; M.pos.acc = 5; }}, 200); }})")
    r.wait_for_timeout(16500)
    bar = r.locator('#lasBar').inner_text(); assert 'JESTEŚ W' in bar and '197d · Nadl. Bielsko' in bar and 'młodnik, buk 14 lat' in bar, bar
    r.screenshot(path=os.path.join(OUT, 'wydzielenia_ratownik.png'))
    assert not errs, errs
    b.close()
srv.shutdown(); shutil.rmtree(tmp); print('OK')
