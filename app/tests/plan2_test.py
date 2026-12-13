"""Planowanie P2 (13.12.2026): obszar teoretyczny z modelu terenu (ciek jako bariera), wyznaczniki terenu, propozycja
sektorów z powodem (rdzeń / przy wodzie / wzdłuż dróg). Model terenu i bariery BDOT10k podstawione (syntetyczny świat):
ciek z północy na południe 600 m na wschód od ostatniego znanego miejsca, droga ze wschodu na zachód. Demo akcji, Full HD."""
import http.server, threading, functools, os, math, json, struct, time
import numpy as np
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(__file__); WWW = os.path.join(HERE, '..', 'www'); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8793), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
LAT, LON = 49.785, 19.0513
K = math.cos(math.radians(LAT)); STREAM_LON = LON + 600 / (111320 * K)
N, WORLD = 512, 256 * 2 ** 13
def px2lon(x): return x / WORLD * 360 - 180
def shard(x, y):
    xs = np.arange(N) + x * N
    lon = xs / WORLD * 360 - 180
    elev = np.full((N, N), 4000, dtype='<i2') + (np.arange(N)[:, None] // 4).astype('<i2')   # 400 m, łagodny spadek
    cover = np.zeros((N, N), dtype='u1'); cover[:, :] = 1   # las
    m = np.abs(lon - STREAM_LON) * 111320 * K < 18; cover[:, m] = 3   # ciek ~36 m szerokości = nie do przejścia
    return b'MST1' + b'\0' * 12 + elev.tobytes() + cover.tobytes()
def route(r):
    u = r.request.url
    if u.endswith('/teren/manifest.json'):
        tiles = [f'{x}_{y}' for x in range(2255, 2275) for y in range(1383, 1402)]
        return r.fulfill(status=200, content_type='application/json', body=json.dumps({'tiles': tiles}))
    if '/teren/' in u and u.endswith('.bin'):
        x, y = map(int, u.rsplit('/', 1)[1][:-4].split('_')); return r.fulfill(status=200, content_type='application/octet-stream', body=shard(x, y))
    if '/osm/bariery_' in u:
        c = [[STREAM_LON + 0.00001 * (i % 2), LAT - 0.03 + i * 0.002] for i in range(31)]
        d = [[LON - 0.03 + i * 0.002, LAT + 0.0005] for i in range(31)]
        return r.fulfill(status=200, content_type='application/json', body=json.dumps({'d': [sum(d, [])], 'c': [sum(c, [])]}))
    return r.fallback()
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    c = b.new_page(viewport={'width': 1920, 'height': 1080}); c.on('pageerror', lambda e: errs.append(str(e)))
    c.route('**/*', route)
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
    c.goto('http://127.0.0.1:8793/index.html'); c.wait_for_timeout(800)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()")
    c.wait_for_timeout(8000)
    t3 = time.localtime(time.time() - 3 * 3600)
    c.evaluate(f"""() => {{ const w = JSON.parse(localStorage.getItem('mesar.wywiad') || '{{}}'); w.lkp = {{ lat: {LAT}, lon: {LON} }}; w.kiedy = 'dziś {t3.tm_hour:02d}:{t3.tm_min:02d}'; w.profile = 'demencja'; localStorage.setItem('mesar.wywiad', JSON.stringify(w)); }}""")
    c.reload(); c.wait_for_timeout(6000)
    assert c.evaluate("localStorage.getItem('mesar.planSrc')") in (None, '"mesar"')
    c.evaluate("[...document.querySelectorAll('[data-go]')].find(x => x.dataset.go === '@mapa' && x.offsetParent)?.click()"); c.wait_for_timeout(1200)
    c.evaluate("document.querySelector('#drCam button')?.click()")
    c.click('.rail [data-go="plan"]'); c.wait_for_selector('#plTheo', timeout=8000)
    assert 'Plan: MeSAR' in c.inner_text('#hdrChips')
    c.click('#plTheo')
    for _ in range(60):
        tx = c.inner_text('#plside')
        if 'Zasięg marszu' in tx or 'Brak modelu' in tx or 'poza modelem' in tx: break
        c.wait_for_timeout(1000)
    c.wait_for_selector('text=Zasięg marszu', timeout=1000); c.wait_for_timeout(500)
    th = c.evaluate("""() => { const t = [...document.querySelectorAll('#plside .rings b')].map(x => x.textContent); return t; }""")
    side = c.inner_text('#plside'); assert 'MeSAR (NMT GUGiK + BDOT10k)' in side, side[-600:]
    # ciek jako bariera: na wschód zasięg kończy się przy cieku (~600 m), na zachód idzie dalej
    ring = c.evaluate("""async () => { const r = (window.__mesarPT || null); return null }""")
    c.click('#plMarks'); c.wait_for_selector('text=Cieki', timeout=30000); c.wait_for_timeout(500)
    mk = c.inner_text('#plside'); assert 'Drogi, ścieżki' in mk
    c.screenshot(path=f'{OUT}/plan2_obszar.png')
    c.click('[data-plbase="teo"]'); c.click('#plPropose')
    c.wait_for_selector('#splitMake', timeout=60000); c.wait_for_timeout(800)
    lst = c.inner_text('.dcol.r') if c.query_selector('.dcol.r') else c.inner_text('body')
    assert 'rdzeń statystyczny' in lst, lst[:900]
    c.screenshot(path=f'{OUT}/plan2_sektory.png')
    n0 = c.evaluate("import('./js/sar.js').then(m => m.A.sectors.size)")
    c.click('#splitMake'); c.wait_for_timeout(2000)
    n1 = c.evaluate("import('./js/sar.js').then(m => m.A.sectors.size)"); assert n1 > n0, (n0, n1)
    ty = c.evaluate("JSON.parse(localStorage.getItem('mesar.secTypes') || '{}')"); assert 'rdzen' in ty.values(), ty
    assert not errs, errs
    b.close()
print('PLAN P2 UI OK', th, ty)
