"""Na mapie (dowódca): ukrywanie warstw akcji, filtr śladów czasem, podpisy tylko po najechaniu, przycisk „Ukryte · pokaż”."""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8786), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 1920, 'height': 945}); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
    c.goto('http://127.0.0.1:8786/index.html'); c.wait_for_timeout(600); c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(15000)
    c.click('[data-go$=mapa]'); c.wait_for_timeout(1200)
    n0 = c.locator('.leaflet-overlay-pane path').count(); t0 = c.locator('.leaflet-tooltip').count()
    c.click('[data-layers]'); c.wait_for_selector('#sheet [data-lytab]'); c.click('#sheet [data-lytab=akcja]')   # 9.12.2026: warstwy akcji na karcie „Akcja”
    c.wait_for_selector('[data-vis="sektory"]')
    c.click('[data-vis="sektory"]'); c.click('[data-vis="slady"]'); c.wait_for_timeout(500)
    n1 = c.locator('.leaflet-overlay-pane path').count(); assert n1 < n0, (n0, n1)
    c.click('[data-vis="podpisy"]'); c.wait_for_timeout(500)
    t1 = c.locator('.leaflet-tooltip').count(); assert t1 < t0, (t0, t1)
    c.click('[data-tmin="15"]'); c.wait_for_timeout(300)
    c.screenshot(path=f'{OUT}/widocznosc_panel.png')
    c.click('#sheet [data-x]'); c.wait_for_timeout(300)
    assert 'Ukryte: 3' in c.inner_text('#lyQuick'), c.inner_text('#lyQuick')
    c.click('#lyVisAll'); c.wait_for_timeout(800)
    assert c.locator('#lyVisAll').count() == 0
    assert c.locator('.leaflet-overlay-pane path').count() >= n0 - 2
    assert not errs, errs
    b.close()
srv.shutdown(); print('WIDOCZNOŚĆ OK')
