"""Obiekty OSM u dowódcy: arkusz kategorii → pobranie (Overpass podstawiony) → znaczniki → szczegóły (PLK) → wysłanie jako punkt."""
import http.server, threading, functools, os, json
from playwright.sync_api import sync_playwright
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8773), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
seen = []
def overpass(route):
    seen.append(route.request.url)
    import re, urllib.parse
    m = re.search(r'\(([\d.]+),([\d.]+),([\d.]+),([\d.]+)\)', urllib.parse.unquote(route.request.url))
    lat, lon = (float(m[1]) + float(m[3])) / 2, (float(m[2]) + float(m[4])) / 2
    els = [
        {'type': 'node', 'id': 1, 'lat': lat + .002, 'lon': lon, 'tags': {'railway': 'level_crossing', 'ref': '139 080 7', 'crossing:barrier': 'full'}},
        {'type': 'node', 'id': 2, 'lat': lat, 'lon': lon + .003, 'tags': {'man_made': 'mast', 'height': '42', 'material': 'steel', 'operator': 'Orange'}},
        {'type': 'way', 'id': 3, 'center': {'lat': lat - .002, 'lon': lon}, 'tags': {'historic': 'ruins', 'name': 'Stary młyn'}},
        {'type': 'node', 'id': 4, 'lat': lat - .001, 'lon': lon - .003, 'tags': {'amenity': 'fuel', 'brand': 'Orlen', 'phone': '+48 33 123 45 67'}},
        {'type': 'node', 'id': 5, 'lat': lat + .001, 'lon': lon - .002, 'tags': {'natural': 'cave_entrance'}},
    ]
    route.fulfill(status=200, content_type='application/json', body=json.dumps({'elements': els}))
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    page = b.new_page(viewport={'width': 1280, 'height': 800}); page.on('pageerror', lambda e: errs.append(str(e)))
    page.route('**/overpass-api.de/**', overpass)
    page.route('**/tiles/osm/manifest.json', lambda r: r.fulfill(status=404, body='{}'))
    page.add_init_script("localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');")
    page.goto('http://127.0.0.1:8773/index.html'); page.evaluate("document.querySelector('#demoBtn').click()")
    page.click('[data-go=wywiad]'); page.wait_for_timeout(400)
    page.locator('#map').click(position={'x': 150, 'y': 120}); page.fill('#acName', 'Test OSM'); page.click('#startBtn')
    page.wait_for_timeout(1500)
    page.click('[data-go$=mapa]'); page.wait_for_timeout(500)
    page.evaluate("async () => { const L = window.L; }")
    page.click('[data-mt="mapa:osmBtn"]'); page.wait_for_timeout(300)
    page.click('[data-pre=zagrozenia]'); page.click('[data-oc=paliwo]')
    page.screenshot(path=f'{OUT}/osm_arkusz.png')
    # przybliż widok, żeby obszar był mały
    page.evaluate("() => { document.getElementById('sheet') && 0; }")
    page.click('#osmGet'); page.wait_for_timeout(1200)
    if page.locator('#sheet').count():  # za mały zoom → przybliż i ponów
        page.locator('#sheet [data-x]').click()
        page.evaluate("() => { const m = document.querySelector('#map')._leaflet_map; }")
    assert seen, 'nie było zapytania Overpass: ' + page.inner_text('#app')[:200]
    q = seen[0]; assert 'level_crossing' in q and 'fuel' in q and 'bench' not in q, q[:300]
    n = page.locator('.osmk').count(); assert n == 5, n
    assert 'Obiekty OSM · 5' in page.inner_text('[data-mt="mapa:osmBtn"]')
    page.screenshot(path=f'{OUT}/osm_mapa.png')
    # przejazd: szczegóły
    page.locator('.osmk').first.dispatch_event('click'); page.wait_for_timeout(300)
    t = page.inner_text('#sheet')
    assert '139 080 7' in t and '112' in t, t
    page.screenshot(path=f'{OUT}/osm_przejazd.png')
    page.click('#osmSend'); page.wait_for_timeout(300)
    assert page.input_value('#ptName').startswith('Przejazd'), page.input_value('#ptName')
    page.click('#ptSave'); page.wait_for_timeout(800)
    assert page.evaluate("JSON.parse(localStorage.getItem('mesar.osmSent'))") == ['n1']
    assert page.locator('.osmk.sent').count() == 1
    # stacja: telefon
    page.evaluate("() => {}")
    assert not errs, errs
    # --- źródło lokalne (serwer MeSAR) ---
    p2 = b.new_page(viewport={'width': 1280, 'height': 800}); p2.on('pageerror', lambda e: errs.append(str(e)))
    local = []
    def tiles(route):
        name = route.request.url.rsplit('/', 1)[1]; local.append(name)
        if name == 'manifest.json': return route.fulfill(status=200, content_type='application/json', body=json.dumps({'bbox': [-180, -85, 180, 85], 'date': '2026-12-01'}))
        rows = [{'type': 'node', 'id': 77, 'lat': 0, 'lon': 0, 'tags': {'railway': 'level_crossing', 'ref': 'LOK 1'}}] if name == 'kolej.json' else []
        route.fulfill(status=200, content_type='application/json', body=json.dumps(rows))
    p2.route('**/tiles/osm/*.json', tiles)
    over2 = []; p2.route('**/overpass-api.de/**', lambda r: (over2.append(1), r.abort()))
    p2.add_init_script("localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');")
    p2.goto('http://127.0.0.1:8773/index.html'); p2.evaluate("document.querySelector('#demoBtn').click()"); p2.click('[data-go=wywiad]'); p2.wait_for_timeout(400)
    p2.locator('#map').click(position={'x': 150, 'y': 120}); p2.fill('#acName', 'Test OSM 2'); p2.click('#startBtn'); p2.wait_for_timeout(1200)
    p2.click('[data-go$=mapa]'); p2.wait_for_timeout(400)
    # obiekt w środku widoku
    p2.evaluate("async () => { const m = await import('./js/osm.js'); }")
    def center_rows(route):
        name = route.request.url.rsplit('/', 1)[1]; local.append(name)
        if name == 'manifest.json': return route.fulfill(status=200, content_type='application/json', body=json.dumps({'bbox': [-180, -85, 180, 85], 'date': '2026-12-01'}))
        c = p2_center[0]
        rows = [{'type': 'node', 'id': 77, 'lat': c[0], 'lon': c[1], 'tags': {'railway': 'level_crossing', 'ref': 'LOK 1'}}] if name == 'kolej.json' else []
        route.fulfill(status=200, content_type='application/json', body=json.dumps(rows))
    p2.unroute('**/tiles/osm/*.json'); p2.route('**/tiles/osm/*.json', center_rows)
    p2_center = [p2.evaluate("(() => { const a = JSON.parse(localStorage.getItem('mesar.action') || 'null'); return null; })()")]
    p2_center[0] = p2.evaluate("async () => { const s = await import('./js/sar.js'); return [s.A.action.baseLat, s.A.action.baseLon]; }")
    p2.click('[data-mt="mapa:osmBtn"]'); p2.click('[data-pre=zagrozenia]'); p2.click('#osmGet'); p2.wait_for_timeout(1200)
    assert not over2, 'poszło do Overpass mimo danych na serwerze'
    assert 'kolej.json' in local and 'manifest.json' in local, local
    n2 = p2.locator('.osmk').count(); assert n2 == 1, n2
    p2.click('[data-mt="mapa:osmBtn"]'); t2 = p2.inner_text('#sheet'); assert 'serwer MeSAR' in t2, t2
    p2.screenshot(path=f'{OUT}/osm_lokalnie.png')
    assert not errs, errs
srv.shutdown(); print('OSM OK')
