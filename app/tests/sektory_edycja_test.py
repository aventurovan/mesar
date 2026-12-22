"""Edycja sektorów u dowódcy (demo akcji): podział, przesunięcie narożnika, połączenie, usunięcie.
MESAR_GL=1 — to samo na „Nowej mapie (test)” (MapLibre, js/glmap.js)."""
import http.server, threading, functools, os, re
from playwright.sync_api import sync_playwright
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8779), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(os.path.dirname(__file__), 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
GL = os.environ.get('MESAR_GL') == '1'
if GL: INIT = INIT.replace('localStorage.clear();', "localStorage.clear(); localStorage.setItem('mesar.glMap','true');")
secs = "JSON.parse(localStorage.getItem('mesar.sectors')||'[]')"
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] if GL else []); errs = []
    c = b.new_page(viewport={'width': 1280, 'height': 800}); c.on('pageerror', lambda e: errs.append(str(e)))
    c.on('dialog', lambda d: d.accept())
    c.add_init_script(INIT)
    c.goto('http://127.0.0.1:8779/index.html'); c.wait_for_timeout(600)
    if GL: assert c.evaluate('!!window.maplibregl'), 'nowa mapa nie wczytana'
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
    c.click('.dtabs [data-go="@mapa"]'); c.click('.rail [data-go=sektory]'); c.wait_for_timeout(800)
    n0 = c.evaluate(secs + '.length'); assert n0 >= 2, f'demo ma za mało sektorów: {n0}'
    first = c.evaluate(secs + '[0][0]')
    def sel():
        if c.locator(f'[data-selsec="{first}"]').count(): c.click(f'[data-selsec="{first}"]')
        c.wait_for_timeout(500)
    # podział
    sel()
    assert c.locator('#secDel').count() == 1 and c.locator('[data-split]').count() == 2, 'brak przycisków edycji'
    a0 = c.evaluate(f"(()=>{{const s={secs}.find(x=>x[0]=={first})[1];return s.points.length}})()")
    c.click('[data-split="ns"]'); c.wait_for_timeout(900)
    n1 = c.evaluate(secs + '.length'); assert n1 == n0 + 1, f'podział: {n0} -> {n1}'
    pts = c.evaluate(f"{secs}.map(x=>x[1].points.length)"); assert all(3 <= k <= 5 for k in pts), pts
    c.screenshot(path=f'{OUT}/sektory_podzial.png')
    # narożnik: przeciągnięcie pierwszego kółka
    sel()
    if c.locator('#shapeOn').count(): c.click('#shapeOn'); c.wait_for_timeout(700)   # od 21.12.2026 narożniki dopiero po „Edytuj kształt”
    mk = c.locator('.leaflet-marker-draggable').first; box = mk.bounding_box()
    before = c.evaluate(f"JSON.stringify({secs}.find(x=>x[0]=={first})[1].points)")
    c.mouse.move(box['x'] + 12, box['y'] + 12); c.mouse.down(); c.mouse.move(box['x'] + 40, box['y'] + 30, steps=6); c.mouse.up(); c.wait_for_timeout(400)
    assert 'czeka' in c.inner_text('#app'), 'brak informacji o niezapisanej zmianie kształtu'
    # napis przycisku zależy od przydziału: bez zespołu „Zapisz sektor”, z zespołem „Zapisz i wyślij do …”
    c.click('[data-edteam="0"]'); c.wait_for_timeout(200); assert c.inner_text('#secSend') == 'Zapisz sektor', c.inner_text('#secSend')
    tb = c.locator('[data-edteam]:not([data-edteam="0"])').first; nm = tb.inner_text(); tb.click(); c.wait_for_timeout(200)
    assert c.inner_text('#secSend') == 'Zapisz i wyślij do ' + nm, c.inner_text('#secSend')
    c.click('#secSend'); c.wait_for_timeout(800)
    after = c.evaluate(f"JSON.stringify({secs}.find(x=>x[0]=={first})[1].points)"); assert after != before, 'narożnik się nie przesunął'
    # połączenie z nowo powstałym
    new = c.evaluate(f"Math.max(...{secs}.map(x=>x[0]))")
    sel()
    c.click(f'[data-merge="{new}"]'); c.wait_for_timeout(900)
    n2 = c.evaluate(secs + '.length'); assert n2 == n0, f'połączenie: {n1} -> {n2}'
    # usunięcie
    sel()
    c.click('#secDel'); c.wait_for_timeout(800)
    n3 = c.evaluate(secs + '.length'); assert n3 == n0 - 1, f'usunięcie: {n2} -> {n3}'
    c.screenshot(path=f'{OUT}/sektory_po_edycji.png')
    assert not errs, errs
srv.shutdown(); print('SEKTORY EDYCJA OK')
