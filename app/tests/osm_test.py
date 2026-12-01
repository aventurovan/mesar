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
    page.add_init_script("localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');")
    page.goto('http://127.0.0.1:8773/index.html'); page.click('#demoBtn')
    page.click('[data-go=wywiad]'); page.wait_for_timeout(400)
    page.locator('#map').click(position={'x': 150, 'y': 120}); page.fill('#acName', 'Test OSM'); page.click('#startBtn')
    page.wait_for_timeout(1500)
    page.click('[data-go=mapa]'); page.wait_for_timeout(500)
    page.evaluate("async () => { const L = window.L; }")
    page.click('#osmBtn'); page.wait_for_timeout(300)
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
    assert 'Obiekty OSM · 5' in page.inner_text('#osmBtn')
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
srv.shutdown(); print('OSM OK')
