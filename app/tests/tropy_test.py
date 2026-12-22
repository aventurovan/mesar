"""Tablica tropów: trop dowódcy z mapy (osoba widziana, godzina, kierunek) → oś czasu, status, wiarygodność, LKP, punkt."""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8778), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    pg = b.new_page(viewport={'width': 1280, 'height': 800}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script("localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');")
    pg.goto('http://127.0.0.1:8778/index.html'); pg.evaluate("document.querySelector('#demoBtn').click()")
    pg.click('[data-go=wywiad]'); pg.wait_for_timeout(400)
    pg.locator('#map').click(position={'x': 150, 'y': 120}); pg.fill('#acName', 'Test tropów'); pg.click('#startBtn'); pg.wait_for_timeout(1500)
    pg.click('.dtabs [data-go="@mapa"]'); pg.click('.rail [data-go=znaleziska]'); pg.wait_for_timeout(600)
    for i, (x, y, t, d) in enumerate([(300, 300, '14:10', '90'), (500, 260, '14:40', '45')]):
        if i: pg.screenshot(path=f'{OUT}/tropy_dbg.png')
        pg.click('[data-mt="znaleziska:tropBtn"]', timeout=5000); pg.locator('#map').click(position={'x': x, 'y': y}); pg.wait_for_selector('#trSave')
        pg.fill('#tr_time', t); pg.fill('#tr_src', 'sąsiadka'); pg.fill('#tr_text', 'szara kurtka'); pg.click(f'[data-td="{d}"]'); pg.click('#trSave'); pg.wait_for_timeout(500)
    txt = pg.inner_text('#app'); assert 'tropy · 2' in txt.lower() and 'Osoba widziana' in txt and 'kierunek NE' in txt, txt[-600:]
    # oś czasu: 14:40 nad 14:10
    assert txt.index('14:40') < txt.index('14:10'), 'zła kolejność osi czasu'
    pg.locator('[data-rate$=":2"]').first.click(); pg.wait_for_timeout(300)
    pg.locator('[data-cred$=":1"]').first.click(); pg.wait_for_timeout(300)
    t2 = pg.inner_text('#app'); assert 'Potwierdzony' in t2 and 'wiarygodność: pewna' in t2 and 'potwierdzone 1' in t2.lower(), t2[-500:]
    assert pg.evaluate("document.querySelectorAll('#map path[stroke=\"#ff4fa3\"]').length") >= 2, 'brak trasy obserwacji'
    pg.screenshot(path=f'{OUT}/tropy.png')
    pg.locator('[data-tlkp]').first.click(); pg.wait_for_timeout(400)
    lkp = pg.evaluate("JSON.parse(localStorage.getItem('mesar.wywiad')).lkp"); assert lkp and lkp['lat'], lkp
    pg.locator('[data-csel]').first.click(); pg.wait_for_timeout(200)
    if not pg.locator('[data-tpt]').count(): pg.locator('[data-csel]').first.click(); pg.wait_for_timeout(200)
    pg.locator('[data-tpt]').first.click(); pg.wait_for_selector('#ptSave'); assert pg.input_value('#ptName').startswith('Trop')
    assert not errs, errs
srv.shutdown(); print('tropy OK')
