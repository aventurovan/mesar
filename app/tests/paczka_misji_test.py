"""Paczka misji i mapa wektorowa ratownika (offline-first, etapy 4–5).
Dowódca (demo akcji): Zespoły → „Paczka misji” pokazuje kod QR, w adresie nie ma klucza kanału.
Ratownik: otwiera adres z kodu → „Paczka misji” → pobiera mapę obszaru (kafelki BDOT + wysokość) do pamięci telefonu;
obszar w zbudowanym województwie → mapa wektorowa BDOT (MapLibre, płaska, bez przycisku 3D)."""
import http.server, threading, functools, os, io, json, re, base64
from PIL import Image
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www'); OUT = os.path.join(T, 'out')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8843), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
im = Image.new('RGB', (256, 256), (129, 144, 0)); b = io.BytesIO(); im.save(b, 'PNG'); PNG = b.getvalue()
MVT = open(os.path.join(T, 'dane', 'bdot_tile.pbf'), 'rb').read()
MAN = json.dumps({'woj': {'24': {'nazwa': 'śląskie', 'parts': [{'file': '24.pmtiles', 'bounds': [18.0, 49.3, 19.9, 50.9]}]}}})
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(T, 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
KEY = 'a1b2c3d4e5f60718293a4b5c6d7e8f90'
hits = {'bdot': 0, 'dem': 0}
def route(r):
    u = r.request.url
    if 'manifest.json' in u: return r.fulfill(status=200, body=MAN, headers={'content-type': 'application/json', 'access-control-allow-origin': '*'})
    if '/tiles/bdot/' in u: hits['bdot'] += 1; return r.fulfill(status=200, body=MVT, headers={'content-type': 'application/x-protobuf', 'access-control-allow-origin': '*'})
    if '/nmt/' in u or 'terrarium' in u: hits['dem'] += 1; return r.fulfill(status=200, body=PNG, headers={'content-type': 'image/png', 'access-control-allow-origin': '*'})
    return r.fulfill(status=200, body=PNG, headers={'content-type': 'image/png', 'access-control-allow-origin': '*'})
with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    # --- dowódca: kod QR paczki ---
    c = br.new_page(viewport={'width': 1440, 'height': 880}); c.on('pageerror', lambda e: errs.append('cmd ' + str(e))); c.on('dialog', lambda d: d.accept())
    c.route(re.compile(r'.*(tile|WMS|wms|terrarium|MapServer|tiles/).*'), route)
    c.add_init_script(INIT.replace("localStorage.clear();", "localStorage.clear(); localStorage.setItem('mesar.channel', JSON.stringify({name:'MeSAR-x', secret:'" + KEY + "'}));"))
    c.goto('http://127.0.0.1:8843/index.html'); c.wait_for_timeout(600); c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(7000)
    c.click('[data-go=zespoly]'); c.wait_for_timeout(800); c.click('#zTools'); c.click('.zmenu [data-ext=pak]'); c.wait_for_timeout(600)
    t = c.inner_text('body').lower(); assert 'paczka misji — przed wyjściem' in t and 'nie ma klucza kanału' in t, t[:400]
    assert c.locator('.card:has-text("Paczka misji — przed") svg').count() >= 1
    c.screenshot(path=f'{OUT}/paczka_dowodca.png')
    a = c.evaluate("import('./js/sar.js').then((s) => ({ id: s.A.action.id, lat: s.A.action.baseLat, lon: s.A.action.baseLon }))")
    c.close()
    # --- ratownik: adres z kodu ---
    pk = {'v': 1, 'a': a['id'], 'n': 'Ćwiczenie', 'c': [round(a['lat'], 5), round(a['lon'], 5)], 'r': 3}
    h = base64.urlsafe_b64encode(json.dumps(pk).encode()).decode().rstrip('=')
    assert KEY not in h
    r = br.new_page(viewport={'width': 390, 'height': 844}); r.on('pageerror', lambda e: errs.append('r ' + str(e)))
    r.route(re.compile(r'.*(tile|WMS|wms|terrarium|MapServer|tiles/).*'), route)
    r.add_init_script("if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t','1'); localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','2'); localStorage.setItem('mesar.netOn','false'); localStorage.setItem('mesar.theme','\"noc\"'); }")
    r.goto('http://127.0.0.1:8843/index.html#pm=' + h); r.wait_for_selector('text=Paczka misji', timeout=8000)
    assert r.evaluate('!!window.maplibregl'), 'ratownik bez MapLibre'
    assert '#pm=' not in r.url
    r.click('#pkGo'); r.wait_for_function("JSON.parse(localStorage.getItem('mesar.packDone') || 'null')", timeout=60000)
    assert hits['bdot'] > 10 and hits['dem'] > 3, hits
    assert r.evaluate("import('./js/maps.js').then((m) => m.rescVecOn())") is True
    r.click('[data-go=mapa]'); r.wait_for_timeout(2500)
    assert r.locator('#map .maplibregl-canvas').count() == 1, 'mapa ratownika nie jest wektorowa'
    assert r.locator('[data-d3]').count() == 0, 'ratownik nie może mieć 3D'
    r.screenshot(path=f'{OUT}/paczka_ratownik.png')
    # mapa dzienna: motyw dzienny → jasny BDOT (wariant A), nocny → ciemny (B)
    bg = "(() => { const g = window.mesarMap.gl, l = g.getStyle().layers.find((x) => x.type === 'background'); return l ? g.getPaintProperty(l.id, 'background-color') : null; })()"
    dark_bg = r.evaluate(bg)
    r.evaluate("localStorage.setItem('mesar.theme', JSON.stringify('dzien')); import('./js/util.js')"); r.reload(); r.wait_for_timeout(2500)
    r.click('[data-go=mapa]'); r.wait_for_timeout(3000)
    assert r.evaluate("document.documentElement.dataset.theme") == 'dzien'
    light_bg = r.evaluate(bg); assert r.evaluate("document.documentElement.dataset.basemap") == 'photo'
    assert light_bg and light_bg != dark_bg, (light_bg, dark_bg)
    r.screenshot(path=f'{OUT}/paczka_ratownik_dzien.png')
    # Course-Up: kierunek z kompasu obraca mapę; tryb kieszeniowy
    r.evaluate("import('./js/sar.js').then((s) => s.setMyPos({ lat: %f, lon: %f, acc: 5 }))" % (pk['c'][0], pk['c'][1]))
    r.click('#courseBtn'); r.wait_for_timeout(400)
    assert r.evaluate("JSON.parse(localStorage.getItem('mesar.orient'))") == 'course'
    r.evaluate("(() => { const e = new Event('deviceorientationabsolute'); Object.assign(e, { absolute: true, alpha: 270 }); window.dispatchEvent(e); })()"); r.wait_for_timeout(900)
    brg = r.evaluate("window.mesarMap.gl.getBearing()"); assert abs(((brg - 90) + 180) % 360 - 180) < 3, brg
    r.screenshot(path=f'{OUT}/course_up.png')
    r.evaluate("import('./js/sar.js').then((s) => { const p = s.pos, d = 0.002; s.A.sectors.set(7, { no: 7, points: [{ lat: p.lat - d, lon: p.lon - d }, { lat: p.lat - d, lon: p.lon + 0.0005 }, { lat: p.lat + d, lon: p.lon + 0.0005 }, { lat: p.lat + d, lon: p.lon - d }] }); s.A.mySector = 7; })")
    r.click('#pocketBtn'); r.wait_for_selector('#pocket'); r.wait_for_timeout(1200)
    assert r.inner_text('#pocket .pk-az') == '90°', r.inner_text('#pocket .pk-az')
    assert 'Wszystko wysłane' in r.inner_text('#pocket')
    t = r.inner_text('#pocket'); assert 'w sektorze S-07' in t and 'do krawędzi' in t and '36 m' in t, t
    assert r.evaluate("getComputedStyle(document.getElementById('map')).visibility") == 'hidden'
    r.screenshot(path=f'{OUT}/kieszen.png')
    box = r.locator('#pocket .pk-d').bounding_box(); r.mouse.move(box['x'] + 5, box['y'] + 5); r.mouse.down(); r.wait_for_timeout(1300); r.mouse.up(); r.wait_for_timeout(300)
    assert r.locator('#pocket').count() == 0, 'tryb kieszeniowy nie zamknął się'
    r.click('#courseBtn'); r.wait_for_timeout(600); assert abs(r.evaluate("window.mesarMap.gl.getBearing()")) < 1
    # ponownie: już w telefonie
    r.evaluate("location.hash = ''"); assert errs == [], errs
    print('PACZKA MISJI OK', hits)
