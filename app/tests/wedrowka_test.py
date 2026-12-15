"""Test: model wędrówki na „wirtualnych osobach” (14.12.2026). Prawdziwa aplikacja (demo akcji, syntetyczny teren
jak w plan2_test: ciek 600 m na wschód = bariera, droga wschód–zachód), na niej narysowana mapa cieplna, przykładowe trasy,
legenda i karta „Model wędrówki” w panelu Plan. Wartości pokazowe — modelu jeszcze nie ma. Full HD, dzień i noc."""
import http.server, threading, functools, os, math, json, time
import numpy as np
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(HERE, '..', 'www'); OUT = os.path.join(HERE, 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8798), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
LAT, LON = 49.785, 19.0513
K = math.cos(math.radians(LAT)); STREAM_LON = LON + 600 / (111320 * K)
N, WORLD = 512, 256 * 2 ** 13
def shard(x, y):
    xs = np.arange(N) + x * N; lon = xs / WORLD * 360 - 180
    elev = np.full((N, N), 4000, dtype='<i2') + (np.arange(N)[:, None] // 4).astype('<i2')
    cover = np.ones((N, N), dtype='u1'); m = np.abs(lon - STREAM_LON) * 111320 * K < 18; cover[:, m] = 3
    return b'MST1' + b'\0' * 12 + elev.tobytes() + cover.tobytes()
def route(r):
    u = r.request.url
    if u.endswith('/teren/manifest.json'):
        return r.fulfill(status=200, content_type='application/json', body=json.dumps({'tiles': [f'{x}_{y}' for x in range(2255, 2275) for y in range(1383, 1402)]}))
    if '/teren/' in u and u.endswith('.bin'):
        x, y = map(int, u.rsplit('/', 1)[1][:-4].split('_')); return r.fulfill(status=200, content_type='application/octet-stream', body=shard(x, y))
    if '/osm/bariery_' in u:
        c = [[STREAM_LON + 0.00001 * (i % 2), LAT - 0.03 + i * 0.002] for i in range(31)]
        d = [[LON - 0.03 + i * 0.002, LAT + 0.0005] for i in range(31)]
        return r.fulfill(status=200, content_type='application/json', body=json.dumps({'d': [sum(d, [])], 'c': [sum(c, [])]}))
    return r.fallback()


with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    c = b.new_page(viewport={'width': 1920, 'height': 1080}); c.route('**/*', route); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
    c.goto('http://127.0.0.1:8798/index.html'); c.wait_for_timeout(800)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()")
    c.wait_for_timeout(8000)
    t3 = time.localtime(time.time() - 4.58 * 3600)
    c.evaluate(f"""() => {{ const w = JSON.parse(localStorage.getItem('mesar.wywiad') || '{{}}'); w.lkp = {{ lat: {LAT}, lon: {LON} }}; w.kiedy = 'dziś {t3.tm_hour:02d}:{t3.tm_min:02d}'; w.profile = 'demencja'; w.plec = 'M'; w.transport = 'pieszo'; localStorage.setItem('mesar.wywiad', JSON.stringify(w)); }}""")
    c.reload(); c.wait_for_timeout(6000)
    c.evaluate("[...document.querySelectorAll('[data-go]')].find(x => x.dataset.go === '@mapa' && x.offsetParent)?.click()"); c.wait_for_timeout(1200)
    c.evaluate("document.querySelector('#drCam button')?.click()")
    c.click('.rail [data-go="plan"]'); c.wait_for_selector('#wedGo', timeout=8000)
    c.click('#wedGo')
    c.wait_for_selector('text=Gdzie najwięcej osób', timeout=90000); c.wait_for_timeout(800)
    t = c.inner_text('#wedCard')
    assert 'Droga lub ścieżka na zachód' in t and 'mężczyzna' in t and 'POA z wędrówki' in t, t
    assert c.query_selector('#wedLeg') and 'Model wędrówki' in c.inner_text('#wedLeg')
    assert c.evaluate("document.querySelectorAll('.wedlab').length") >= 2
    c.evaluate(f"window.__mesarMap().setView({{lat:{LAT}+0.001,lng:{LON}-0.004}}, 14)"); c.wait_for_timeout(1200)
    c.screenshot(path=f'{OUT}/wedrowka.png')
    # udziały zachowań: zmiana i przeliczenie
    PLS = "(() => { const t = [...document.querySelectorAll('#wedCard .wedhs span')].findIndex(x => /Przy miejscu/.test(x.textContent)); return t < 0 ? 0 : parseInt(document.querySelectorAll('#wedCard .wedhs b')[2 * t + 1].textContent); })()"
    p0 = c.evaluate(PLS)
    c.click('#wedMix'); c.wait_for_selector('#wmOk'); c.fill('#wm_zostaje', '60'); c.click('#wmOk')
    c.wait_for_function("/zmienione przez dowódcę/i.test(document.querySelector('#wedCard')?.textContent || '')", timeout=90000); c.wait_for_timeout(500)
    try: c.wait_for_function(f'{PLS} > {p0}', timeout=60000)   # przeliczenie w tle
    except Exception: pass
    p1 = c.evaluate(PLS); assert p1 > p0, (p0, p1)
    # POA: użyj jako POA
    c.click('[data-wedok="w"]'); c.wait_for_timeout(800)
    side = c.inner_text('#plside'); assert 'Zatwierdzone: model wędrówki' in side, side[:1500]
    c.click('[data-poatab="wedrowka"]'); c.wait_for_timeout(400); assert 'Zatwierdź wędrówkę' in c.inner_text('#plside')
    # legenda: wyłączenie mapy cieplnej
    n0 = c.evaluate("document.querySelectorAll('.leaflet-image-layer, .terov').length")
    c.click('[data-wedl="heat"]'); c.wait_for_timeout(500)
    # inna zakładka — legenda znika
    c.click('.dtabs [data-go="@mapa"]'); c.wait_for_timeout(600); c.evaluate("[...document.querySelectorAll('.rail [data-go]')].find(x => x.dataset.go === 'cele').click()"); c.wait_for_timeout(800)
    assert not c.query_selector('#wedLeg'), 'legenda została'
    print('WĘDRÓWKA UI OK', errs[:3]); assert not errs, errs
    b.close()
srv.shutdown()
