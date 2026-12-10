"""Reguły akcji i alarmy (Ustawienia dowódcy): karta w grupie „Akcja i alarmy”, zapis progów, alarm wyjścia poza sektor
(geofencing), alarm słabej baterii, próg „sektor pokryty”."""
import http.server, threading, functools, os, re
from playwright.sync_api import sync_playwright
T = os.path.dirname(__file__); WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8801), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(T, 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 1440, 'height': 860}); c.on('pageerror', lambda e: errs.append(str(e))); c.on('dialog', lambda d: d.accept())
    c.add_init_script(INIT)
    c.goto('http://127.0.0.1:8801/index.html'); c.wait_for_timeout(600)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
    c.click('.dhead [data-go=ustawienia]'); c.wait_for_timeout(900)
    c.click('[data-setcat=akcja]'); c.wait_for_timeout(300)
    assert c.locator('.setpane:not([hidden])').count() == 1 and not c.locator('#rcCard').is_visible()   # zakładki: widać tylko wybraną kategorię
    grp = c.evaluate("(() => { const card = [...document.querySelectorAll('.setgrp .card')].find((x) => /Reguły akcji/.test(x.textContent)); return card ? card.closest('.setpane').getAttribute('aria-label') : null; })()")
    assert grp == 'Akcja i alarmy', grp
    assert c.locator('[data-rule]').count() == 10 and c.locator('[data-rulec]').count() == 5
    c.fill('[data-rule=lowBat]', '95'); c.locator('[data-rule=lowBat]').dispatch_event('change'); c.wait_for_timeout(700)
    c.evaluate("(() => { const i = document.querySelector('[data-rule=geoN]'); i.value = '1'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); })()")
    c.check('[data-rulec=geoOn]'); c.wait_for_timeout(300)
    r = c.evaluate("JSON.parse(localStorage.getItem('mesar.rules'))")
    assert r['lowBat'] == 50 and r['geoN'] == 1 and r['geoOn'] is True, r   # 95 przycięte do maksimum 50
    # sektory zespołów odsuwamy o kilka km → wszyscy są „poza sektorem”
    c.evaluate("""async () => { const s = await import('./js/sar.js'); for (const x of s.A.sectors.values()) x.points = x.points.map((q) => ({ lat: q.lat + 0.05, lon: q.lon + 0.05 })); }""")
    c.wait_for_timeout(8000)
    kinds = c.evaluate("import('./js/sar.js').then((s) => s.A.alarms.map((a) => a.kind))")
    assert 'geo' in kinds, kinds
    c.click('#rulesReset'); c.wait_for_timeout(400)
    assert c.evaluate("JSON.parse(localStorage.getItem('mesar.rules'))") == {}
    assert not errs, errs
    b.close()
srv.shutdown(); print('REGUŁY OK')
