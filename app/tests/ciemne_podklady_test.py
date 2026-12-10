"""Podkłady mapy: w motywie ciemnym każdy podkład poza zdjęciami (w jasnym — jasne, od 9.12.2026) (orto, Esri) jest ściemniony — na starej mapie (Leaflet, klasa
.basedark) i na nowej (MapLibre, jasność odwrócona w farbie warstwy rastrowej); nakładki (cieniowanie) nie są odwracane;
zdjęcia lotnicze zostają bez odwrócenia; stare warianty BDOT (dzień, kontrast) przechodzą na ciemny."""
import http.server, threading, functools, os, io, re, json
from PIL import Image
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8841), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
im = Image.new('RGB', (256, 256), (240, 240, 230)); b = io.BytesIO(); im.save(b, 'PNG'); PNG = b.getvalue()
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(T, 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)

def page(br, gl, cfg):
    init = INIT.replace("localStorage.clear();", "localStorage.clear(); " + ("localStorage.setItem('mesar.glMap','true'); " if gl else '') + "localStorage.setItem('mesar.theme', '\"noc\"'); localStorage.setItem('mesar.mapcfg', " + json.dumps(json.dumps(cfg)) + "); ")
    c = br.new_page(viewport={'width': 1440, 'height': 880}); errs = []
    c.on('pageerror', lambda e: errs.append(str(e))); c.on('dialog', lambda d: d.accept())
    c.route(re.compile(r'.*(tile|WMS|wms|terrarium|MapServer|tiles/).*'), lambda r: r.fulfill(status=200, body=PNG, headers={'content-type': 'image/png', 'access-control-allow-origin': '*'}))
    c.add_init_script(init); c.goto('http://127.0.0.1:8841/index.html'); c.wait_for_timeout(800)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(7000)
    return c, errs

with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    # stara mapa: topo MeSAR + cieniowanie
    c, errs = page(br, False, {'base': 'topom', 'over': ['relief']})
    r = c.evaluate("""({ dark: document.querySelectorAll('#map .leaflet-layer.basedark').length, ovl: document.querySelectorAll('#map .leaflet-layer.ovlblend').length,
        ovlDark: document.querySelectorAll('#map .leaflet-layer.ovlblend.basedark').length, bm: document.documentElement.dataset.basemap,
        f: getComputedStyle(document.querySelector('#map .leaflet-layer.basedark')).filter, pane: getComputedStyle(document.querySelector('#map .leaflet-tile-pane')).filter })""")
    assert r['dark'] == 1 and r['ovl'] == 1 and r['ovlDark'] == 0, r
    assert r['bm'] == 'dark' and 'invert(1)' in r['f'] and r['pane'] == 'none', r
    c.screenshot(path=os.path.join(T, 'out', 'ciemne_leaflet.png')); assert not errs, errs; c.close()
    # stara mapa: ortofotomapa bez odwrócenia
    c, errs = page(br, False, {'base': 'orto', 'over': []})
    assert c.evaluate("document.querySelectorAll('#map .leaflet-layer.basedark').length") == 0
    assert c.evaluate("document.documentElement.dataset.basemap") == 'photo'; c.close()
    # nowa mapa: warstwa rastrowa podkładu z odwróconą jasnością, BDOT „dzień” → ciemny
    c, errs = page(br, True, {'base': 'osmm', 'over': []})
    r = c.evaluate("""(() => { const g = window.mesarMap.gl; const l = g.getStyle().layers.filter((x) => x.type === 'raster');
        return l.map((x) => [g.getPaintProperty(x.id, 'raster-brightness-min'), g.getPaintProperty(x.id, 'raster-brightness-max')]); })()""")
    assert r and r[0][0] > 0.5 and r[0][1] == 0, r
    c.screenshot(path=os.path.join(T, 'out', 'ciemne_gl.png'))
    assert c.evaluate("import('./js/maps.js').then((m) => { localStorage.setItem('mesar.mapcfg', JSON.stringify({ base: 'bdotc', over: [] })); return m.mapCfg().base; })") == 'bdot'
    assert c.evaluate("import('./js/maps.js').then((m) => m.BASES.bdot.variant)") == 'B'
    assert not errs, errs; c.close()
    # podkład pamiętany dla motywu: jasny BDOT w dzień → w nocy ciemny, z powrotem jasny
    c, errs = page(br, True, {'base': 'osmm', 'over': []})
    c.evaluate("localStorage.setItem('mesar.theme', JSON.stringify('dzien'))"); c.click('[data-themetg]') if c.evaluate("document.documentElement.dataset.theme") != 'dzien' else None
    c.wait_for_timeout(500)
    c.evaluate("import('./js/maps.js').then((m) => m.setMapCfg({ ...m.mapCfg(), base: 'bdotd' }))")
    c.click('[data-themetg]'); c.wait_for_timeout(800)
    assert c.evaluate("document.documentElement.dataset.theme") == 'noc'
    assert c.evaluate("import('./js/maps.js').then((m) => m.mapCfg().base)") == 'bdot'
    c.click('[data-themetg]'); c.wait_for_timeout(800)
    assert c.evaluate("import('./js/maps.js').then((m) => m.mapCfg().base)") == 'bdotd'
    assert not errs, errs; c.close()
    # wszystkie mapy rastrowe (od 9.12.2026, nie tylko OSM): w trybie jasnym jasne (bez odwrócenia), w ciemnym ciemne
    for gl, bk in ((False, 'osmm'), (True, 'osmm'), (False, 'topom'), (False, 'otm')):
        c, errs = page(br, gl, {'base': bk, 'over': []})
        if c.evaluate("document.documentElement.dataset.theme") != 'dzien': c.click('[data-themetg]'); c.wait_for_timeout(900)
        assert c.evaluate("document.documentElement.dataset.basemap") == 'photo'
        if gl: assert c.evaluate("(() => { const g = window.mesarMap.gl; const l = g.getStyle().layers.find((x) => x.type === 'raster'); return g.getPaintProperty(l.id, 'raster-brightness-max'); })()") in (None, 1)
        else: assert c.evaluate("document.querySelectorAll('#map .leaflet-layer.basedark').length") == 0
        c.click('[data-themetg]'); c.wait_for_timeout(900)
        assert c.evaluate("document.documentElement.dataset.theme") == 'noc' and c.evaluate("document.documentElement.dataset.basemap") == 'dark'
        if not gl: assert c.evaluate("document.querySelectorAll('#map .leaflet-layer.basedark').length") == 1
        assert not errs, errs; c.close()
    # Styl mapy BDOT10k: gotowy styl „Jak OSM”, suwak, warstwa; osobno dla motywu; „Przywróć domyślne”
    c, errs = page(br, True, {'base': 'bdot', 'over': []})
    if c.evaluate("document.documentElement.dataset.theme") != 'noc': c.click('[data-themetg]'); c.wait_for_timeout(900)
    bg = "(() => { const g = window.mesarMap.gl; const l = g.getStyle().layers.find((x) => x.type === 'background'); return l && g.getPaintProperty(l.id, 'background-color'); })()"
    c.click('[data-layers]'); c.wait_for_timeout(300); c.click('#lyStyle'); c.wait_for_timeout(300)
    assert 'Styl mapy BDOT10k' in c.inner_text('#sheet')
    assert c.query_selector('#stPrev')
    c.click('[data-preset="osm"]'); c.wait_for_timeout(900)
    st = json.loads(c.evaluate("localStorage.getItem('mesar.bdotSt')"))
    assert st['noc']['preset'] == 'osm', st
    b1 = c.evaluate(bg); assert b1, b1
    c.click('[data-stt="budynki"]'); c.wait_for_timeout(900)
    assert not c.evaluate("window.mesarMap.gl.getStyle().layers.some((x) => /budynki$/.test(x.id))")
    c.screenshot(path=os.path.join(T, 'out', 'styl_bdot.png'))
    c.click('#stReset'); c.wait_for_timeout(900)
    assert c.evaluate("window.mesarMap.gl.getStyle().layers.some((x) => /budynki$/.test(x.id))")
    c.click('#stDone'); c.wait_for_timeout(200); assert c.query_selector('#lyStyle')
    assert c.query_selector('#stPrev') is None
    c.click('#lyLegBtn'); c.wait_for_timeout(300)
    lg = c.inner_text('#mapLegend'); assert 'Autostrada' in lg and 'Las' in lg, lg
    c.screenshot(path=os.path.join(T, 'out', 'legenda.png'))
    c.click('[data-legx]'); c.wait_for_timeout(200); assert c.query_selector('#mapLegend') is None
    assert not errs, errs; c.close()
    print('OK ciemne podkłady')
