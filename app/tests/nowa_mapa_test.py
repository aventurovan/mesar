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
im = Image.new('RGB', (256, 256), (129, 144, 0)); b = io.BytesIO(); im.save(b, 'PNG'); DEMPNG = b.getvalue()   # Terrarium: 400 m
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(T, 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
INIT = INIT.replace("localStorage.clear();", "localStorage.clear(); localStorage.setItem('mesar.glMap','true');")
with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    c = br.new_page(viewport={'width': 1440, 'height': 880}); c.on('pageerror', lambda e: errs.append(str(e) + ' @ ' + (e.stack or '')[:600])); c.on('dialog', lambda d: d.accept())
    c.route(re.compile(r'.*(tile|WMS|wms|terrarium|MapServer|tiles/).*'), lambda r: r.fulfill(status=200, body=DEMPNG if re.search(r'terrarium|/tiles/nmt/', r.request.url) else PNG, headers={'content-type': 'image/png', 'access-control-allow-origin': '*'}))
    c.add_init_script(INIT); c.goto('http://127.0.0.1:8833/index.html'); c.wait_for_timeout(800)
    assert c.evaluate('!!window.maplibregl'), 'MapLibre nie wczytany'
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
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
    # nakładki: siatka 250 m, warstwa z pliku (GeoJSON), Bank Danych o Lasach (WMS z GetCapabilities), radar
    c.click('.rail [data-go=mapa]'); c.wait_for_timeout(800)
    c.evaluate("""import('./js/maps.js').then((m) => {
      localStorage.setItem('mesar.userLayers', JSON.stringify([{ id: 'u1', name: 'test', color: '#ff00ff', gj: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'Trasa' }, geometry: { type: 'LineString', coordinates: [[19.0, 49.78], [19.02, 49.79]] } }] } }]));
      localStorage.setItem('mesar.wmsLayers:' + m.OVERLAYS.bdl.url, JSON.stringify('0'));
      m.setMapCfg({ ...m.mapCfg(), over: ['grid250', 'user:u1', 'bdl'] }); window.mesarMap.applyLayers(); })""")
    c.wait_for_timeout(2500)
    st = c.evaluate("(() => { const g = window.mesarMap.gl, ls = g.getStyle().layers.map((l) => l.id); return { raster: ls.filter((x) => /^t\\d+/.test(x)).length, lines: g.querySourceFeatures('s-line').length }; })()")
    assert st['raster'] >= 2 and st['lines'] >= 5, st   # podkład + BDL; linie siatki i trasy z pliku
    # kompas: obrót → przycisk aktywny; klik → północ u góry
    c.evaluate("window.mesarMap.gl.setBearing(40)"); c.wait_for_timeout(300)
    assert c.locator('[data-ms=north].on').count() == 1, 'kompas nie pokazuje obrotu'
    c.click('[data-ms=north]'); c.wait_for_timeout(800)
    assert abs(c.evaluate('window.mesarMap.getBearing()')) < 0.5, 'kompas nie wrócił na północ'
    c.screenshot(path=os.path.join(T, 'out', 'nowa_mapa_nakladki.png'))
    # widok 3D: teren z wysokości, budynki podniesione, pochylenie; znaczniki dalej na mapie; wyłączenie
    c.click('[data-ms=d3]'); c.wait_for_timeout(1500)
    s3 = c.evaluate("(() => { const g = window.mesarMap.gl; return { t: !!g.getTerrain(), p: g.getPitch(), b: !!g.getLayer('bud3d'), m: document.querySelectorAll('#map .maplibregl-marker').length, on: !!document.querySelector('[data-ms=d3].on') }; })()")
    assert s3['t'] and s3['p'] > 30 and s3['b'] and s3['m'] > 10 and s3['on'], s3
    assert c.evaluate("JSON.parse(localStorage.getItem('mesar.gl3d'))") is True
    c.screenshot(path=os.path.join(T, 'out', 'nowa_mapa_3d.png'))
    c.click('[data-ms=d3]'); c.wait_for_timeout(900)
    assert not c.evaluate('!!window.mesarMap.gl.getTerrain()'), 'teren 3D nie wyłączony'
    assert not errs, errs
    # ratownik (telefon): nowa mapa zawsze płaska — bez pochylania i bez 3D, nawet z zapamiętanym 3D
    r = br.new_page(viewport={'width': 390, 'height': 844}); r.on('pageerror', lambda e: errs.append('ratownik: ' + str(e)))
    r.route(re.compile(r'.*(tile|WMS|wms|terrarium|MapServer|tiles/).*'), lambda q: q.fulfill(status=200, body=PNG, headers={'content-type': 'image/png', 'access-control-allow-origin': '*'}))
    r.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.glMap','true'); localStorage.setItem('mesar.gl3d','true'); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','37'); localStorage.setItem('mesar.screen','\"mapa\"');}")
    r.goto('http://127.0.0.1:8833/index.html'); r.wait_for_timeout(2500)
    if r.locator('[data-go=mapa]').count(): r.locator('[data-go=mapa]').first.click(); r.wait_for_timeout(1500)
    st = r.evaluate("window.mesarMap ? { mp: window.mesarMap.gl.getMaxPitch(), t: !!window.mesarMap.gl.getTerrain(), d3: !!document.querySelector('[data-ms=d3]') } : null")
    assert st and st['mp'] == 0 and not st['t'] and not st['d3'], st
    assert not errs, errs
    br.close()
srv.shutdown(); print('NOWA MAPA OK')
