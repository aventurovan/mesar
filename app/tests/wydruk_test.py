"""Wydruk mapy A4/A3: okienko opcji → podgląd strony (mapa, sektory, siatka UTM, legenda, tabela, skala) → PDF."""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8772), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 1920, 'height': 945}); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
    c.goto('http://127.0.0.1:8772/index.html'); c.wait_for_timeout(600); c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(15000)
    c.click('[data-go$=mapa]'); c.wait_for_timeout(800)
    for fmt, orient in [('A4', 'l'), ('A3', 'p')]:
        c.click('[data-mt="mapa:printBtn"]'); c.wait_for_selector('#printGo')
        c.click(f'[data-po="fmt:{fmt}"]'); c.click(f'[data-po="orient:{orient}"]'); c.click('#printGo')
        c.wait_for_selector('#pvMap .leaflet-tooltip.psec', timeout=10000); c.wait_for_timeout(9000)
        t = c.inner_text('#printView')
        assert 'S-01' in t and 'Legenda' in t and 'skala ok. 1:' in t and 'Siatka UTM strefa 34N' in t, t[:500]
        assert c.locator('#pvMap .pgrid').count() > 2, 'brak opisów siatki'
        c.screenshot(path=f'{OUT}/wydruk_{fmt}_{orient}.png')
        c.emulate_media(media='print'); c.pdf(path=f'{OUT}/wydruk_{fmt}_{orient}.pdf', prefer_css_page_size=True, print_background=True); c.emulate_media(media='screen')
        c.click('#pvClose'); c.wait_for_timeout(300); assert c.locator('#printView').count() == 0
    assert not errs, errs
    b.close()
srv.shutdown(); print('WYDRUK OK')
