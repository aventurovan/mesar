"""Jedna mapa dowódcy: listwa trybów (Ludzie, Sektory, Tropy, Pokrycie, Dziennik), panel z lewej, warstwy w prawym
górnym rogu, okienko po kliknięciu w sektor, dziennik z potwierdzaniem meldunków i licznikiem, komunikat pod menu."""
import http.server, threading, functools, os, re
from playwright.sync_api import sync_playwright
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8791), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(os.path.dirname(__file__), 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
X = "(s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }"
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 1440, 'height': 860}); c.on('pageerror', lambda e: errs.append(str(e)))
    c.on('dialog', lambda d: d.accept())
    c.add_init_script(INIT)
    c.goto('http://127.0.0.1:8791/index.html'); c.wait_for_timeout(600)
    c.click('#fullDemoBtn'); c.wait_for_timeout(9000)
    tabs = c.evaluate("[...document.querySelectorAll('.dtabs [data-go]')].map((b) => b.dataset.go)")
    assert '@mapa' in tabs and not {'sektory', 'znaleziska', 'pokrycie'} & set(tabs), tabs
    c.click('.dtabs [data-go="@mapa"]'); c.wait_for_timeout(800)
    rail = c.evaluate("[...document.querySelectorAll('.rail [data-go]')].map((b) => b.dataset.go)")
    assert rail == ['mapa', 'sektory', 'znaleziska', 'pokrycie', 'dziennik'], rail
    for mode in ['sektory', 'znaleziska', 'pokrycie', 'dziennik']:
        c.click(f'.rail [data-go={mode}]'); c.wait_for_timeout(900)
        assert c.locator('.rail button.on').get_attribute('data-go') == mode
        assert c.locator('.dtabs button.on').get_attribute('data-go') == '@mapa'
        m = c.evaluate(X, '.dmap'); pl = c.evaluate(X, '.dcol.r.pl'); ly = c.evaluate(X, '.dmap [data-layers]')
        assert pl[2] <= m[0] + 1, f'{mode}: panel nie jest z lewej strony mapy {pl} {m}'
        assert ly[2] > m[2] - 220 and ly[1] < m[1] + 80, f'{mode}: warstwy nie w prawym górnym rogu {ly} {m}'
    c.screenshot(path=os.path.join(OUT, 'jedna_mapa_dziennik.png'))
    # dziennik: meldunek od zespołu trzeba kliknąć
    c.evaluate("""async () => { const s = await import('./js/sar.js'); s.A.log.push({ ts: Date.now() - 5000, id: 5, kind: 'meldunek', text: 'Ślad buta przy potoku' }, { ts: Date.now() - 4000, id: 6, kind: 'raport', text: 'Raport z sektora 2: 60%' }); s.sar.emit('change'); }""")
    c.wait_for_timeout(600)
    n0 = int(c.locator('.rail [data-railb=dziennik]').inner_text()); assert n0 >= 2, n0
    c.locator('#dziennik [data-logack]').first.click(); c.wait_for_timeout(500)
    n1 = int(c.locator('.rail [data-railb=dziennik]').inner_text()); assert n1 == n0 - 1, (n0, n1)
    c.click('#logAckAll'); c.wait_for_timeout(500)
    assert c.locator('.rail [data-railb=dziennik]').is_hidden() and c.locator('#dziennik [data-logack]').count() == 0
    assert c.locator('#dziennik .lg.sys').count() > 0 and c.locator('#dziennik .lg:not(.sys)').count() > 0
    # okienko sektora po kliknięciu — w trybie Ludzie i Sektory
    for mode in ['mapa', 'sektory']:
        c.click(f'.rail [data-go={mode}]'); c.wait_for_timeout(1200)
        box = c.evaluate("""() => { const el = [...document.querySelectorAll('.leaflet-overlay-pane path.leaflet-interactive')].find((x) => x.getAttribute('fill-opacity') && x.getBBox().width > 40); if (!el) return null; const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }""")
        assert box, f'{mode}: brak sektora na mapie'
        c.mouse.click(box[0], box[1]); c.wait_for_timeout(700)
        assert c.locator('.secpop [data-sp]').count() == 6, f'{mode}: brak okienka sektora'
    c.screenshot(path=os.path.join(OUT, 'jedna_mapa_sektor.png'))
    c.click('.secpop [data-sp=pok]'); c.wait_for_timeout(900)
    assert c.locator('.rail button.on').get_attribute('data-go') == 'pokrycie'
    # komunikat pod menu, na mapie
    c.evaluate("async () => { const s = await import('./js/sar.js'); s.sar.emit('alert', 'Test komunikatu'); s.sar.emit('alert', 'Drugi'); }"); c.wait_for_timeout(300)
    t = c.evaluate(X, '#toast'); m = c.evaluate(X, '.dmap')
    assert t[1] >= m[1] and t[0] >= m[0] and t[2] <= m[2], f'komunikat poza mapą {t} {m}'
    assert c.locator('#toast .tn').inner_text() == '+1'
    assert not errs, errs
    b.close()
srv.shutdown(); print('JEDNA MAPA OK')
