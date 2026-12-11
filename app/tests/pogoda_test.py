"""Pogoda na mapie w stylu Windy: panel Pogoda, pole i cząstki wiatru, warstwy, oś czasu, ostrzeżenia, meteogram. Open-Meteo podstawione (route)."""
import http.server, threading, functools, os, json, math, time, re
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out'); os.makedirs(OUT, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8783), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
def fake(route):
    q = parse_qs(urlparse(route.request.url).query); la = q['latitude'][0].split(','); lo = q['longitude'][0].split(',')
    t0 = int(time.time()) // 3600 * 3600 - 6 * 3600; T = [t0 + i * 3600 for i in range(54)]; res = []
    for a, b in zip(la, lo):
        a, b = float(a), float(b); f = lambda i: (b - 18.4) * 2 - (i - 14) * 0.08   # front od zachodu, nad akcją po ok. 8 h
        band = [math.exp(-(f(i) / 0.25) ** 2) for i in range(54)]
        res.append({'latitude': a, 'longitude': b, 'hourly': {'time': T,
            'wind_speed_10m': [5 + 8 * band[i] + (a - 49.7) * 10 for i in range(54)], 'wind_direction_10m': [230 + 50 * (f(i) < 0) for i in range(54)],
            'wind_gusts_10m': [8 + 12 * band[i] for i in range(54)], 'precipitation': [round(5 * band[i], 1) for i in range(54)],
            'temperature_2m': [6 - 7 * (f(i) < 0) for i in range(54)], 'cloud_cover': [40 + 60 * band[i] for i in range(54)], 'cape': [200 + 700 * band[i] for i in range(54)]}})
    NPTS.append(len(la))
    route.fulfill(status=200, content_type='application/json', body=json.dumps(res if len(la) > 1 else res[0]))
NPTS = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    c = b.new_page(viewport={'width': 1920, 'height': 1080}); c.on('pageerror', lambda e: errs.append(str(e)))
    c.route(re.compile(r'https://api\.open-meteo\.com/.*'), fake)
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.glMap','true'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
    c.goto('http://127.0.0.1:8783/index.html'); c.wait_for_timeout(800)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()")
    c.wait_for_timeout(8000)
    c.evaluate("[...document.querySelectorAll('[data-go]')].find(x => x.dataset.go === '@mapa' && x.offsetParent).click()"); c.wait_for_timeout(1000)
    c.click('.rail [data-go="pogoda"]'); c.wait_for_selector('.wxfld canvas.wxf', timeout=8000); c.wait_for_timeout(3000)
    side = c.inner_text('#wside')
    assert 'Teraz' in side and '+12 h' in side, side[:300]
    assert 'Opady nad akcją' in side or 'Porywy' in side, 'brak ostrzeżeń: ' + side
    a = c.evaluate("(() => { const cv = document.querySelector('.wxfld canvas.wxf'), x = cv.getContext('2d').getImageData(cv.width / 2, cv.height / 2, 1, 1).data; return x[3]; })()")
    assert a > 0, 'puste pole pogody'
    assert 'Wiatr' in c.inner_text('.wxleg')
    assert c.evaluate("""(() => { const c = document.querySelector('.wxfld .wxp'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 0) n++; return n; })()""") > 0, 'brak smug wiatru'
    c.click('.wxlyr [data-wxl="rain"]'); c.wait_for_timeout(600); assert 'Opady' in c.inner_text('.wxleg')
    assert c.evaluate("""(() => { const c = document.querySelector('.wxfld .wxp'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 0) n++; return n; })()""") == 0, 'smugi wiatru przy opadach'
    c.click('.wxlyr [data-wxl="wind"]'); c.wait_for_timeout(600)
    assert c.evaluate("""(() => { const c = document.querySelector('.wxfld .wxp'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 0) n++; return n; })()""") > 0, 'smugi nie wróciły'
    k1 = c.inner_text('.wxknob'); box = c.locator('.wxtr').bounding_box(); c.mouse.click(box['x'] + box['width'] * 0.6, box['y'] + 30); c.wait_for_timeout(400)
    assert c.inner_text('.wxknob') != k1 and '+' in c.inner_text('.wxknob'), 'oś czasu'
    m = c.locator('#map').bounding_box(); c.mouse.click(m['x'] + m['width'] * 0.3, m['y'] + m['height'] * 0.22); c.wait_for_timeout(1500); c.screenshot(path=f'{OUT}/pogoda_dbg.png'); c.wait_for_selector('.wxpop canvas', timeout=4000)
    assert 'porywy max' in c.inner_text('.wxpop')
    c.wait_for_timeout(1200); c.screenshot(path=f'{OUT}/pogoda.png')
    # oddalenie mapy: rzadsza siatka na cały widok, pole aż do rogów
    c.keyboard.press('Escape'); c.mouse.move(m['x'] + m['width'] / 2, m['y'] + m['height'] / 2)
    for _ in range(10): c.mouse.wheel(0, 500); c.wait_for_timeout(250)
    c.wait_for_timeout(3000)
    c.screenshot(path=f'{OUT}/pogoda_region.png'); assert 108 in NPTS, f'brak siatki regionu {NPTS}'
    corner = c.evaluate("(() => { const cv = document.querySelector('.wxfld canvas.wxf'); return cv.getContext('2d').getImageData(cv.width * 0.06, cv.height * 0.08, 1, 1).data[3]; })()")
    assert corner > 0, 'pole nie sięga rogów oddalonej mapy'
    assert 'poza akcją' in c.inner_text('.wxmd'), c.inner_text('.wxmd')
    c.screenshot(path=f'{OUT}/pogoda_region.png')
    c.click('.rail [data-go="mapa"]'); c.wait_for_timeout(1600)
    assert c.locator('.wxov').count() == 0 and c.locator('.wxfld').count() == 0, 'nakładka pogody została po wyjściu z panelu'
    # „Wymaga uwagi”: front przesunięty na teraz → ostrzeżenie pogodowe z przyciskami Pogoda / Wiem
    c.evaluate("import('./js/wxmap.js').then(m => { m.WX.g.t = m.WX.g.t.map((t) => t - 23 * 3600e3); })"); c.wait_for_timeout(2500)
    if c.locator('#attn').count() == 0: c.evaluate("[...document.querySelectorAll('[data-go]')].find(x => x.dataset.go === 'mapa' && x.offsetParent).click()"); c.wait_for_timeout(1500)
    at = c.inner_text('#attn'); assert 'Pogoda:' in at, at[:400]
    n0 = c.locator('#attn [data-wxack]').count(); c.locator('#attn [data-wxack]').first.click(); c.wait_for_timeout(800)
    assert c.locator('#attn [data-wxack]').count() == n0 - 1, 'Wiem nie zdjęło ostrzeżenia'
    c.locator('#attn [data-wxgo]').first.click(); c.wait_for_timeout(1200); assert c.locator('#wside').count() == 1, 'Pogoda z Wymaga uwagi'
    assert not errs, errs
srv.shutdown(); print('POGODA OK')
