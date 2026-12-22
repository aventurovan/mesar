"""Łącze internetowe bez radia: dowódca i ratownik w dwóch przeglądarkach przez lokalny serwer (wrangler dev :8788).
Dowódca zakłada akcję → ratownik dostaje ofertę, dołącza, wysyła meldunek → dowódca potwierdza → u ratownika „✓ Dowódca”."""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8769), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
KEY = os.urandom(16).hex()
def init(id_, extra=''):
    return ("localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.theme','\"noc\"');"
            f"localStorage.setItem('mesar.myId','{id_}'); localStorage.setItem('mesar.netUrl','\"ws://127.0.0.1:8788\"');"
            "localStorage.setItem('mesar.channel', JSON.stringify({name:'MeSAR-nettest', secret:'" + KEY + "'}));" + extra)
with sync_playwright() as p:
    b = p.chromium.launch()
    errs = []
    cmd = b.new_context(viewport={'width': 1194, 'height': 834}).new_page(); cmd.on('pageerror', lambda e: errs.append('cmd ' + str(e)))
    cmd.add_init_script(init(0, "localStorage.setItem('mesar.dtab','\"wywiad\"');"))
    cmd.goto('http://127.0.0.1:8769/index.html'); cmd.wait_for_timeout(500)
    cmd.wait_for_selector('.chip.ok:has-text("Internet"), .lkdots .lk.ok:has-text("Internet")', timeout=10000)
    cmd.fill('#acName', 'Test internet'); cmd.click('#startBtn'); cmd.wait_for_timeout(1500)
    r = b.new_context(viewport={'width': 390, 'height': 844}).new_page(); r.on('pageerror', lambda e: errs.append('r ' + str(e)))
    r.add_init_script(init(2, "localStorage.setItem('mesar.screen','\"start\"');"))
    r.goto('http://127.0.0.1:8769/index.html')
    r.wait_for_selector('#joinBtn', timeout=10000)   # oferta akcji z historii pokoju
    r.fill('#navFull', 'Jan Borsuk'); r.fill('#navPhone', '600100200'); r.click('#joinBtn'); r.wait_for_timeout(500)
    r.click('[data-go=meldunki]'); r.fill('#repText', 'czapka')
    r.click('[data-rep="3"]'); r.wait_for_selector('#clSend'); r.click('#clSend')
    r.wait_for_selector('text=✓ Dowódca', timeout=10000)
    r.screenshot(path=f'{OUT}/net_ratownik.png')
    cmd.click('[data-go$=mapa]'); cmd.wait_for_timeout(800)
    cmd.click('.dtabs [data-go=dziennik]'); cmd.wait_for_timeout(500)
    assert 'czapka' in cmd.inner_text('#dziennik'), 'dowódca nie widzi meldunku'
    cmd.screenshot(path=f'{OUT}/net_dowodca.png')
    assert not errs, errs
    b.close()
srv.shutdown(); print('NET OK')
