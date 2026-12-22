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
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
    tabs = c.evaluate("[...document.querySelectorAll('.dtabs [data-go]')].map((b) => b.dataset.go)")
    assert '@mapa' in tabs and not {'sektory', 'znaleziska', 'pokrycie'} & set(tabs), tabs
    c.click('.dtabs [data-go="@mapa"]'); c.wait_for_timeout(800)
    rail = c.evaluate("[...document.querySelectorAll('.rail [data-go]')].map((b) => b.dataset.go)")
    assert rail == ['plan', 'mapa', 'sektory', 'znaleziska', 'pokrycie', 'cele', 'bsp', 'teren', 'pogoda'], rail
    assert 'cele' not in tabs and c.locator('#mtools [data-mt]').count() >= 6
    POS = "() => { const t = document.querySelector('.leaflet-map-pane'), r = document.querySelector('.dmap').getBoundingClientRect(); const m = window.__mapId = window.__mapId || Math.random(); document.querySelector('#map').dataset.same = document.querySelector('#map').dataset.same || m; return [document.querySelector('#map').dataset.same, t.style.transform, Math.round(r.left)]; }"
    first = c.evaluate(POS)
    for mode in ['sektory', 'znaleziska', 'pokrycie', 'cele', 'mapa', 'sektory']:
        c.click(f'.rail [data-go={mode}]'); c.wait_for_timeout(900)
        assert c.locator('.rail button.on').get_attribute('data-go') == mode
        assert c.locator('.dtabs button.on').get_attribute('data-go') == '@mapa'
        now = c.evaluate(POS); assert now == first, f'{mode}: mapa przebudowana albo przesunięta {first} -> {now}'
        m = c.evaluate(X, '.dmap'); pl = c.evaluate(X, '.dbody.onemap > .dcol.l, .dbody.onemap > .dcol.r.pl'); ly = c.evaluate(X, '.dmap [data-layers]')
        assert pl[2] <= m[0] + 1, f'{mode}: panel nie jest z lewej strony mapy {pl} {m}'
        assert ly[2] > m[2] - 220 and ly[1] < m[1] + 80, f'{mode}: warstwy nie w prawym górnym rogu {ly} {m}'
        assert c.locator('.leaflet-overlay-pane path.leaflet-interactive').count() > 0, f'{mode}: brak sektorów na mapie'
    # chowany panel: strzałka chowa, ikona otwiera; mapa zostaje
    c.click('#railHide'); c.wait_for_timeout(500); assert c.locator('.dbody.onemap > .dcol.r.pl').is_hidden()
    assert c.evaluate(POS)[0] == first[0]
    c.click('.rail [data-go=sektory]'); c.wait_for_timeout(500); assert c.locator('.dbody.onemap > .dcol.r.pl').is_visible()
    # pasek narzędzi: narzędzie z innego panelu samo go otwiera
    c.click('.rail [data-go=mapa]'); c.wait_for_timeout(600); c.click('#mtools [data-mt="sektory:drawBtn"]'); c.wait_for_timeout(700)
    assert c.locator('.rail button.on').get_attribute('data-go') == 'sektory' and 'Rysuję' in c.inner_text('#mtools')
    c.click('#mtools [data-mt="sektory:drawBtn"]'); c.wait_for_timeout(500); assert 'Nowy sektor' in c.inner_text('#mtools')
    assert c.locator('.seclab').count() > 0
    # ptaszek „na mapie” chowa sektory
    n_on = c.locator('.leaflet-overlay-pane path').count()
    c.uncheck('[data-visq=sektory]'); c.wait_for_timeout(1000); n_off = c.locator('.leaflet-overlay-pane path').count()
    assert n_off < n_on, (n_on, n_off)
    c.check('[data-visq=sektory]'); c.wait_for_timeout(300)
    # okienko sektora po kliknięciu — w trybie Ludzie i Sektory
    for mode in ['mapa', 'sektory']:
        c.click(f'.rail [data-go={mode}]'); c.wait_for_timeout(900)
        box = c.evaluate("""() => { const el = [...document.querySelectorAll('.leaflet-overlay-pane path.leaflet-interactive')].find((x) => x.getAttribute('fill-opacity') && x.getBBox().width > 40); if (!el) return null; const r = el.getBoundingClientRect(); return [r.left + r.width * 0.3, r.top + r.height * 0.8]; }""")   # środek zasłania podpis sektora
        assert box, f'{mode}: brak sektora na mapie'
        c.mouse.click(box[0], box[1]); c.wait_for_timeout(700)
        assert c.locator('.secpop [data-sp]').count() >= 8, f'{mode}: brak okienka sektora'
    c.screenshot(path=os.path.join(OUT, 'jedna_mapa_sektor.png'))
    c.click('.secpop [data-sp=pok]'); c.wait_for_timeout(900)
    assert c.locator('.rail button.on').get_attribute('data-go') == 'pokrycie'
    # komunikat pod menu, na mapie
    c.evaluate("async () => { const s = await import('./js/sar.js'); s.sar.emit('alert', 'Test komunikatu'); s.sar.emit('alert', 'Drugi'); }"); c.wait_for_timeout(300)
    t = c.evaluate(X, '#toast'); m = c.evaluate(X, '.dmap')
    assert t[1] >= m[1] and t[0] >= m[0] and t[2] <= m[2], f'komunikat poza mapą {t} {m}'
    assert c.locator('#toast .tn').inner_text().startswith('+')
    # Dziennik — osobna strona w górnym menu; meldunek od zespołu trzeba kliknąć
    c.evaluate("""async () => { const s = await import('./js/sar.js'); s.A.log.push({ ts: Date.now() - 5000, id: 5, kind: 'meldunek', text: 'Ślad buta przy potoku' }, { ts: Date.now() - 4000, id: 6, kind: 'raport', text: 'Raport z sektora 2: 60%' }); s.sar.emit('change'); }""")
    c.wait_for_timeout(600)
    n0 = int(c.locator('.dtabs [data-railb=dziennik]').inner_text()); assert n0 >= 2, n0
    c.click('.dtabs [data-go=dziennik]'); c.wait_for_timeout(700)
    n0 = c.locator('#logWait [data-logok]').count(); assert c.locator('#map').count() == 0 and n0 >= 2, n0
    c.locator('#logWait [data-logok]').first.click(); c.wait_for_timeout(500)
    assert c.locator('#logWait [data-logok]').count() == n0 - 1 and int(c.locator('.dtabs [data-railb=dziennik]').inner_text()) == n0 - 1
    c.locator('[data-lwho]').first.click(); c.wait_for_timeout(400)
    assert c.locator('#dziennik .lg.sys').count() == 0 and c.locator('#dziennik .lg').count() > 0
    c.click('[data-lf=all]'); c.wait_for_timeout(400); assert c.locator('#dziennik .lg.sys').count() > 0
    c.screenshot(path=os.path.join(OUT, 'dziennik.png'))
    c.click('#logAckAll'); c.wait_for_timeout(500)
    assert c.locator('.dtabs [data-railb=dziennik]').is_hidden() and c.locator('#logWait [data-logok]').count() == 0
    assert not errs, errs
    b.close()
srv.shutdown(); print('JEDNA MAPA OK')
