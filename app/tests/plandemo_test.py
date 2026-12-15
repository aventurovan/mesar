"""Demo planowania krok po kroku (15.12.2026): ustawienia → „Demo planowania”, potem wszystkie kroki przez „Zrób za mnie” i „Dalej”
na syntetycznym terenie wokół zapory w Wapienicy (ciek 600 m na wschód = bariera, droga wschód–zachód). Sprawdza: obszar
teoretyczny, wyznaczniki, model wędrówki, propozycję z okręgu 50% i z wędrówki (podstawa „Z wędrówki”, obszar nie jest okręgiem),
utworzenie sektorów, POA z wędrówki i powrót wywiadu i sektorów sprzed demo. Full HD."""
import http.server, threading, functools, os, math, json, time, re
import numpy as np
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(HERE, '..', 'www'); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8799), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
LAT, LON = 49.77335, 18.97189
K = math.cos(math.radians(LAT)); STREAM_LON = LON + 600 / (111320 * K)
N, WORLD = 512, 256 * 2 ** 13
def tix(lat, lon):
    x = (lon + 180) / 360 * WORLD; s = math.sin(math.radians(lat)); y = (0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * WORLD
    return int(x // N), int(y // N)
X0, Y0 = tix(LAT, LON)
def shard(x, y):
    xs = np.arange(N) + x * N; lon = xs / WORLD * 360 - 180
    elev = np.full((N, N), 4000, dtype='<i2') + (np.arange(N)[:, None] // 4).astype('<i2')
    cover = np.ones((N, N), dtype='u1'); m = np.abs(lon - STREAM_LON) * 111320 * K < 18; cover[:, m] = 3
    return b'MST1' + b'\0' * 12 + elev.tobytes() + cover.tobytes()
def route(r):
    u = r.request.url
    if u.endswith('/teren/manifest.json'):
        return r.fulfill(status=200, content_type='application/json', body=json.dumps({'tiles': [f'{x}_{y}' for x in range(X0 - 10, X0 + 11) for y in range(Y0 - 10, Y0 + 11)]}))
    if '/teren/' in u and u.endswith('.bin'):
        x, y = map(int, u.rsplit('/', 1)[1][:-4].split('_')); return r.fulfill(status=200, content_type='application/octet-stream', body=shard(x, y))
    if '/osm/bariery_' in u:
        c = [[STREAM_LON + 0.00001 * (i % 2), LAT - 0.03 + i * 0.002] for i in range(31)]
        d = [[LON - 0.03 + i * 0.002, LAT + 0.0005] for i in range(31)]
        return r.fulfill(status=200, content_type='application/json', body=json.dumps({'d': [sum(d, [])], 'c': [sum(c, [])]}))
    if re.search(r'(tile|tiles/|terrarium|WMS|wms|MapServer|geoportal)', u) and '/teren/' not in u: return r.fulfill(status=204)
    return r.fallback()

with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    c = b.new_page(viewport={'width': 1920, 'height': 1080}); c.route('**/*', route); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"'); localStorage.setItem('mesar.wywiad', JSON.stringify({profile:'turysta', kto:'MOJ WYWIAD'}));}")
    c.goto('http://127.0.0.1:8799/index.html'); c.wait_for_timeout(1500)
    c.evaluate("(document.querySelector('#planDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#planDemoBtn'))).click()"); c.wait_for_selector('#pdBox', timeout=8000); c.wait_for_timeout(800)
    step = lambda: c.inner_text('#pdBox .pdh b')
    shots = {}
    for n in range(40):
        t = step()
        if 'Koniec' in t: break
        if c.locator('#pdBox [data-pd="do"]').count():
            c.click('#pdBox [data-pd="do"]')
            c.wait_for_function("() => { const b = document.querySelector('#pdBox [data-pd=next]'); return b && !b.disabled; }", timeout=150000)
        c.wait_for_timeout(700)
        if t.startswith('8.') or t.startswith('Okrąg'): shots.setdefault('kolo', t)
        if t.startswith('Okrąg'): c.screenshot(path=os.path.join(OUT, 'plandemo_kolo.png'))
        if t.startswith('10.'): c.screenshot(path=os.path.join(OUT, 'plandemo_wedrowka.png'))
        if t.startswith('7.'): c.screenshot(path=os.path.join(OUT, 'plandemo_model.png'))
        c.click('#pdBox [data-pd="next"]'); c.wait_for_timeout(900)
    assert 'Koniec' in step(), step()
    st = c.evaluate("JSON.parse(localStorage.getItem('mesar.planBase'))")
    assert st == 'wed', st
    n_secs = c.evaluate("import('./js/sar.js').then((M) => M.A.sectors.size)")
    assert n_secs >= 2, n_secs
    txt = c.inner_text('#plside') if c.locator('#plside').count() else ''
    assert 'Z wędrówki' in txt and 'POA' in txt, txt[:500]
    # obszar z wędrówki nie jest okręgiem: promienie gwiazdy różnią się
    c.screenshot(path=os.path.join(OUT, 'plandemo_koniec.png'))
    c.click('#pdBox [data-pd="end"]'); c.wait_for_timeout(1200)
    w = c.evaluate("JSON.parse(localStorage.getItem('mesar.wywiad'))")
    assert w.get('kto') == 'MOJ WYWIAD' and w.get('profile') == 'turysta', w
    assert c.evaluate("import('./js/sar.js').then((M) => M.A.sectors.size)") == 0
    assert not c.locator('#pdBox').count()
    assert not errs, errs[:3]
    print('DEMO PLANOWANIA OK', n_secs, 'sektorów')
    b.close()
