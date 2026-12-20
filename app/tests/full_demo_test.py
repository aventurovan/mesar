"""Demo akcji (wszystko naraz) — dowódca i ratownik, bez radia i internetu."""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8776), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    # --- dowódca ---
    c = b.new_page(viewport={'width': 1280, 'height': 800}); c.on('pageerror', lambda e: errs.append('cmd ' + str(e)))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
    c.goto('http://127.0.0.1:8776/index.html'); c.wait_for_timeout(600)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
    assert c.evaluate("JSON.parse(localStorage.getItem('mesar.action')).name").startswith('DEMO'), 'brak akcji demo'
    assert c.evaluate("JSON.parse(localStorage.getItem('mesar.points')).length") == 3
    c.screenshot(path=f'{OUT}/demo_akcji_mapa.png')
    c.click('[data-go=zespoly]'); c.wait_for_timeout(16000)
    c.click('#zTools'); c.click('.zmenu [data-ext=gos]'); c.wait_for_timeout(400)
    txt = c.inner_text('#app').lower()
    assert 'kuna' in txt and 'czeka' in txt, 'brak zgłoszeń do zatwierdzenia'
    assert 'anna kowal' in txt, 'brak gościa demo'
    c.screenshot(path=f'{OUT}/demo_akcji_zespoly.png')
    c.click('[data-gok="901"]'); c.wait_for_timeout(500)
    assert c.locator('[data-gok]').count() == 0, 'gość demo nie zatwierdzony'
    c.click('[data-go$=mapa]'); c.wait_for_selector('.ditem.sos', timeout=70000)
    c.screenshot(path=f'{OUT}/demo_akcji_sos.png')
    c.click('[data-go=ustawienia]') if c.locator('.dhead [data-go=ustawienia]').count() == 0 else c.click('.dhead [data-go=ustawienia]')
    c.wait_for_timeout(500); c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(800)
    assert c.evaluate("localStorage.getItem('mesar.action')") == 'null', 'demo nie wyczyściło akcji'
    # --- ratownik ---
    r = b.new_page(viewport={'width': 390, 'height': 844}); r.on('pageerror', lambda e: errs.append('r ' + str(e)))
    r.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','37'); localStorage.setItem('mesar.screen','\"start\"');}")
    r.goto('http://127.0.0.1:8776/index.html'); r.wait_for_timeout(600)
    r.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); r.wait_for_selector('#joinBtn', timeout=8000); r.click('#joinBtn')
    r.wait_for_function("(localStorage.getItem('mesar.myApproval') || '').includes('4821')", timeout=25000)
    r.wait_for_timeout(1500); r.screenshot(path=f'{OUT}/demo_akcji_ratownik.png')
    assert r.evaluate("JSON.parse(localStorage.getItem('mesar.points')).length") == 3, 'brak punktów u ratownika'
    assert not [e for e in errs], errs
srv.shutdown(); print('DEMO AKCJI OK')
