"""Test (19.12.2026): sektory z wędrówki po granicach w terenie — grzbiet z modelu terenu, ciek i droga. Kopia ustawień wedrowka_test; model na „wirtualnych osobach” (14.12.2026). Prawdziwa aplikacja (demo akcji, syntetyczny teren
jak w plan2_test: ciek 600 m na wschód = bariera, droga wschód–zachód), na niej narysowana mapa cieplna, przykładowe trasy,
legenda i karta „Model wędrówki” w panelu Plan. Wartości pokazowe — modelu jeszcze nie ma. Full HD, dzień i noc."""
import http.server, threading, functools, os, math, json, time
import numpy as np
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(HERE, '..', 'www'); OUT = os.path.join(HERE, 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8799), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
REAL = bool(os.environ.get('REAL'))   # REAL=1: prawdziwy teren i sieć z api.mesar.pl (workflow „Sektory — prawdziwy teren”), PLS przy zaporze w Wapienicy
LAT, LON = (49.77335, 18.97189) if REAL else (49.785, 19.0513)
K = math.cos(math.radians(LAT)); STREAM_LON = LON + 600 / (111320 * K)
N, WORLD = 512, 256 * 2 ** 13
def shard(x, y):
    xs = np.arange(N) + x * N; lon = xs / WORLD * 360 - 180
    RIDGE_LON = LON - 700 / (111320 * K); dx = np.abs(lon - RIDGE_LON) * 111320 * K
    ridge = np.clip(900 - dx * 1.2, 0, None).astype('<i2')   # grzbiet N–S 700 m na zachód: do 90 m wyżej, stoki ok. 7°
    elev = np.full((N, N), 4000, dtype='<i2') + ridge[None, :] + np.zeros((N, 1), dtype='<i2')   # bez nachylenia N–S: w wedrowka_test rośnie per paczka i daje fałszywy grzbiet na styku paczek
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
    c = b.new_page(viewport={'width': 1920, 'height': 1080}); (None if REAL else c.route('**/*', route)); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
    c.goto('http://127.0.0.1:8799/index.html'); c.wait_for_timeout(800)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()")
    c.wait_for_timeout(8000)
    t3 = time.localtime(time.time() - 4.58 * 3600)
    c.evaluate(f"""() => {{ const w = JSON.parse(localStorage.getItem('mesar.wywiad') || '{{}}'); w.lkp = {{ lat: {LAT}, lon: {LON} }}; w.kiedy = 'dziś {t3.tm_hour:02d}:{t3.tm_min:02d}'; w.profile = 'demencja'; w.plec = 'M'; w.transport = 'pieszo'; localStorage.setItem('mesar.wywiad', JSON.stringify(w)); }}""")
    c.reload(); c.wait_for_timeout(6000)
    c.evaluate("[...document.querySelectorAll('[data-go]')].find(x => x.dataset.go === '@mapa' && x.offsetParent)?.click()"); c.wait_for_timeout(1200)
    c.click('.rail [data-go="plan"]'); c.wait_for_selector('#wedGo', timeout=8000)
    c.click('#wedGo'); c.wait_for_selector('text=Gdzie najwięcej osób', timeout=90000); c.wait_for_timeout(800)
    c.evaluate("document.querySelector('[data-plstep=\"4\"]')?.click()"); c.wait_for_timeout(500)
    c.evaluate("document.querySelector('[data-plbase=\"wed\"]')?.click()"); c.wait_for_timeout(300)
    c.click('#plPropose'); c.wait_for_selector('#splitMake', timeout=90000); c.wait_for_timeout(1500)
    side = c.inner_text('#side') if c.query_selector('#side') else c.inner_text('body')
    print([l for l in side.split('\n') if 'granice' in l or 'grzbiety' in l][:12])
    assert REAL or ('granice: ' in side and ('grzbiet' in side or 'ciek' in side)), side[:2000]
    c.screenshot(path=f'{OUT}/sektory_granice.png', timeout=120000)
    if REAL:
        import base64
        c.evaluate("document.querySelector('.rail')?.scrollIntoView()")
        print('LISTA', [l.split('granice: ')[1] for l in side.split('\n') if 'granice: ' in l]); print('ZRODLO', c.evaluate("document.body.innerText.match(/grzbiety: \\d+/)?.[0] || 'brak napisu o grzbietach'"))
        print('ZRZUT-START sektory-real.jpg'); print(base64.b64encode(c.screenshot(type='jpeg', quality=80, timeout=120000)).decode()); print('ZRZUT-KONIEC')
    if not REAL:
        # 20.12.2026: ręczna poprawka propozycji — przeciągnięcie narożnika na brzegu i podział boku na pół
        c.evaluate("localStorage.setItem('mesar.snapOn', 'false')")
        nc = c.evaluate("[...document.querySelectorAll('.leaflet-marker-draggable')].filter(e => e.title === 'Przeciągnij narożnik').length")
        nm = c.evaluate("[...document.querySelectorAll('.leaflet-marker-draggable')].filter(e => e.title.startsWith('Przeciągnij, żeby podzielić')).length")
        assert nc >= 4 and nm >= 3, (nc, nm)
        t0 = c.inner_text('#side')
        bb = c.evaluate("(() => { const m = [...document.querySelectorAll('.leaflet-marker-draggable')].filter(e => e.title === 'Przeciągnij narożnik'); const W = innerWidth, H = innerHeight; const e = m.map(x => x.getBoundingClientRect()).find(r => r.x > 500 && r.x < W - 120 && r.y > 140 && r.y < H - 140); return e ? [e.x + e.width / 2, e.y + e.height / 2] : null; })()")
        assert bb, 'brak narożnika w widoku'
        c.mouse.move(bb[0], bb[1]); c.mouse.down(); c.mouse.move(bb[0] + 20, bb[1] - 15, steps=4); c.mouse.move(bb[0] + 55, bb[1] - 40, steps=6); c.mouse.up(); c.wait_for_timeout(900)
        assert 'Są ręczne poprawki' in c.inner_text('#splitEditHint'), c.inner_text('#splitEditHint')
        assert c.inner_text('#side') != t0, 'czas albo powierzchnia sektora po przesunięciu narożnika'
        n1 = c.evaluate("[...document.querySelectorAll('.leaflet-marker-draggable')].filter(e => e.title === 'Przeciągnij narożnik').length")
        mb = c.evaluate("(() => { const m = [...document.querySelectorAll('.leaflet-marker-draggable')].filter(e => e.title.startsWith('Przeciągnij, żeby podzielić')); const W = innerWidth, H = innerHeight; const e = m.map(x => x.getBoundingClientRect()).find(r => r.x > 500 && r.x < W - 120 && r.y > 140 && r.y < H - 140); return e ? [e.x + e.width / 2, e.y + e.height / 2] : null; })()")
        assert mb, 'brak uchwytu podziału boku w widoku'
        c.mouse.move(mb[0], mb[1]); c.mouse.down(); c.mouse.move(mb[0] - 15, mb[1] + 12, steps=4); c.mouse.move(mb[0] - 40, mb[1] + 30, steps=6); c.mouse.up(); c.wait_for_timeout(900)
        n2 = c.evaluate("[...document.querySelectorAll('.leaflet-marker-draggable')].filter(e => e.title === 'Przeciągnij narożnik').length")
        assert n2 == n1 + 1, ('podział boku dodaje narożnik', n1, n2)
        c.screenshot(path=f'{OUT}/sektory_propozycja_edycja.png', timeout=120000)
    print('GRANICE OK', errs[:3]); assert not errs, errs
    b.close()
srv.shutdown()
