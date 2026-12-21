"""25 ratowników zgłasza się naraz (dowódca, 1920×1080): ile kroków trzeba do przydziału, czy lista się mieści, czy nie ma błędów."""
import http.server, threading, functools, os, time
from playwright.sync_api import sync_playwright
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8791), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
NAMES = ['Żbik','Ryś','Borsuk','Wilk','Sokół','Orzeł','Lis','Jeż','Kruk','Dzik','Bóbr','Łoś','Jastrząb','Kos','Sowa','Puszczyk','Wydra','Kuna','Tchórz','Gronostaj','Sarna','Jeleń','Żubr','Bocian','Czapla']
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    page = b.new_page(viewport={'width': 1280, 'height': 800}); page.on('pageerror', lambda e: errs.append(str(e)))
    page.add_init_script("localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');")
    page.goto('http://127.0.0.1:8791/index.html'); page.wait_for_timeout(800); page.evaluate("document.querySelector('#demoBtn').click()")
    page.evaluate("document.querySelector('[data-go=wywiad]').click()"); page.wait_for_timeout(400)
    page.locator('#map').click(position={'x': 300, 'y': 200}); page.fill('#acName', 'Test 25 osób'); page.evaluate("document.querySelector('#startBtn').click()")
    page.wait_for_timeout(6000)
    page.set_viewport_size({'width': 1920, 'height': 1080}); page.wait_for_timeout(500)
    t0 = time.time()
    page.evaluate("""async (names) => { const m = await import('./js/sar.js'); const P = await import('./js/sarproto.js');
      const base = { lat: m.A.action.baseLat, lon: m.A.action.baseLon };
      names.forEach((n, i) => { const id = 40 + i; m.onText('x', P.toText({ type: P.T.HELLO, id, seq: 900 + id, team: 0, flags: 2, tag: 5000 + id, name: n }, base)); }); }""", NAMES)
    page.evaluate("document.querySelector('[data-go=zespoly]').click()"); page.wait_for_timeout(800)
    page.screenshot(path=f'{OUT}/duzo_zespoly.png')
    print('czeka (data-appr):', page.locator('[data-appr]').count(), 'chipów radio:', page.locator('[data-ext=zgl]').count())
    page.locator('[data-ext=zgl]').first.click(); page.wait_for_timeout(600)
    page.screenshot(path=f'{OUT}/duzo_zgloszenia.png', full_page=True)
    print('czas', round(time.time() - t0, 1), 'błędy', errs[:3])
srv.shutdown()
