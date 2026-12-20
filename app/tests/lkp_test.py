import http.server, threading, functools
from playwright.sync_api import sync_playwright
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8795), functools.partial(http.server.SimpleHTTPRequestHandler, directory=__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), '..', 'www'))); threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(); errs=[]
    c = b.new_page(viewport={'width': 1280, 'height': 800}); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"wywiad\"');}")
    c.route('**/nominatim.openstreetmap.org/**', lambda r: r.fulfill(json=[{'display_name': 'Tartaczna, Wapienica, Bielsko-Biała', 'lat': '49.7850', 'lon': '18.9760'}]))
    c.goto('http://127.0.0.1:8795/index.html'); c.wait_for_timeout(1200)
    c.fill('#lkpQ', "49°46.830' N 18°58.512' E"); c.click('#lkpGo'); c.wait_for_timeout(500)
    l1 = c.evaluate("JSON.parse(localStorage.getItem('mesar.wywiad')).lkp"); assert abs(l1['lat'] - 49.7805) < 1e-3 and abs(l1['lon'] - 18.9752) < 1e-3, l1
    c.fill('#lkpQ', 'Tartaczna Bielsko'); c.wait_for_selector('#lkpRes [data-i]', timeout=8000); c.screenshot(path='/tmp/lkp1.png'); c.press('#lkpQ', 'Enter'); c.wait_for_timeout(300); c.click('#lkpGo'); c.wait_for_timeout(500)   # podpowiedź (po chwili także z internetu) → Enter wybiera → „Ostatnie znane miejsce”
    l2 = c.evaluate("JSON.parse(localStorage.getItem('mesar.wywiad')).lkp"); assert abs(l2['lat'] - 49.785) < 1e-6, l2
    c.click('#lkpFull'); c.wait_for_timeout(500)
    box = c.locator('#lkpBox').bounding_box(); assert box['width'] == 1280 and box['height'] == 800, box
    c.mouse.click(900, 600); c.wait_for_timeout(400)
    l3 = c.evaluate("JSON.parse(localStorage.getItem('mesar.wywiad')).lkp"); assert l3 != l2, 'klik na pełnym ekranie nie ustawił punktu'
    assert c.locator('#lkpBox.full').count() == 1, 'pełny ekran zniknął po kliknięciu'
    c.screenshot(path='/tmp/lkp2.png'); print('hint:', c.inner_text('#lkpHint'))
    c.click('#lkpFull'); c.wait_for_timeout(400); assert c.locator('#lkpBox.full').count() == 0
    assert not errs, errs
print('LKP OK')
