"""Rysowanie sektora (20.12.2026): gumka z odległością od ostatniego punktu do kursora, przeciąganie narożników przed zapisaniem,
kliknięcie w pierwszy narożnik zamyka sektor. Sprawdzane na zwykłej mapie i na mapie wektorowej (GL)."""
import http.server, threading, functools, os, re, sys
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www'); OUT = os.path.join(T, 'out')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8789), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(T, 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
with sync_playwright() as p:
    b = p.chromium.launch()
    for gl in (False, True):
        c = b.new_page(viewport={'width': 1600, 'height': 900}); errs = []; c.on('pageerror', lambda e: errs.append(str(e)))
        c.add_init_script(INIT); c.add_init_script("localStorage.setItem('mesar.snapOn','false'); localStorage.setItem('mesar.glMap','%s')" % ('true' if gl else 'false'))
        c.goto('http://127.0.0.1:8789/index.html'); c.wait_for_timeout(600)
        c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
        c.evaluate("document.querySelector('.dtabs [data-go=\"@mapa\"]').click()"); c.wait_for_timeout(1500)
        c.click('.rail [data-go=sektory]'); c.wait_for_timeout(900)
        c.click('#mtools [data-mt="sektory:drawBtn"]'); c.wait_for_timeout(600)
        pts = [(900, 300), (1150, 330), (1100, 560)]
        for x, y in pts: c.mouse.click(x, y); c.wait_for_timeout(350)
        assert 'Rysuję… 3/' in c.inner_text('#mtools'), c.inner_text('#mtools')
        c.mouse.move(1000, 600, steps=3); c.wait_for_timeout(250); c.mouse.move(960, 640, steps=3); c.wait_for_timeout(300)
        tip = c.inner_text('.rubtip'); assert re.search(r'\d+ m|\d,\d\d km', tip) and 'do pierwszego' in tip, tip
        c.screenshot(path=os.path.join(OUT, 'sektor_gumka_gl.png' if gl else 'sektor_gumka.png'))
        side0 = c.inner_text('#side')
        # przeciągnięcie drugiego narożnika: liczba punktów bez zmian, powierzchnia inna
        c.mouse.move(1150, 330); c.mouse.down(); c.mouse.move(1180, 300, steps=4); c.mouse.move(1260, 240, steps=6); c.mouse.up(); c.wait_for_timeout(700)
        assert 'Rysuję… 3/' in c.inner_text('#mtools'), 'przeciągnięcie nie dodaje punktu: ' + c.inner_text('#mtools')
        assert c.inner_text('#side') != side0, 'powierzchnia po przeciągnięciu narożnika'
        # klik w pierwszy narożnik zamyka sektor (okno zespołu i zadania)
        c.mouse.click(900, 300); c.wait_for_timeout(700)
        assert c.locator('#sheet').count() == 1, 'klik w pierwszy narożnik otwiera okno nowego sektora'
        assert not errs, errs
        c.close()
    print('RYSOWANIE SEKTORA OK'); b.close()
