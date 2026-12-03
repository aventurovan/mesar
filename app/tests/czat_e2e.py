"""Czat akcji tylko przez internet (wrangler dev :8788): dowódca → wszyscy, ratownik → dowódca, odczyt, kolejka bez internetu."""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8770), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
KEY = os.urandom(16).hex()
def init(id_, extra=''):
    return ("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.theme','\"noc\"');"
            f"localStorage.setItem('mesar.myId','{id_}'); localStorage.setItem('mesar.netUrl','\"ws://127.0.0.1:8788\"');"
            "localStorage.setItem('mesar.channel', JSON.stringify({name:'MeSAR-czat', secret:'" + KEY + "'}));" + extra + "}")
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    cctx = b.new_context(viewport={'width': 1920, 'height': 945}); cmd = cctx.new_page(); cmd.on('pageerror', lambda e: errs.append('cmd ' + str(e)))
    cmd.add_init_script(init(0, "localStorage.setItem('mesar.dtab','\"wywiad\"');"))
    cmd.goto('http://127.0.0.1:8770/index.html'); cmd.wait_for_selector('.chip.ok:has-text("Internet")', timeout=10000)
    cmd.fill('#acName', 'Test czatu'); cmd.click('#startBtn'); cmd.wait_for_timeout(1500)
    rctx = b.new_context(viewport={'width': 390, 'height': 844}); r = rctx.new_page(); r.on('pageerror', lambda e: errs.append('r ' + str(e)))
    r.add_init_script(init(2, "localStorage.setItem('mesar.screen','\"start\"');"))
    r.goto('http://127.0.0.1:8770/index.html'); r.wait_for_selector('#joinBtn', timeout=10000); r.click('#joinBtn'); r.wait_for_timeout(800)
    # dowódca → wszyscy
    cmd.click('.dhead [data-chat]'); cmd.wait_for_selector('#chatIn'); cmd.fill('#chatIn', 'Zbiórka przy wozie o 15:00, weźcie czołówki'); cmd.keyboard.press('Enter')
    cmd.wait_for_selector('.cmsg.mine'); cmd.wait_for_timeout(1500)
    assert 'czeka na internet' not in cmd.inner_text('#chatPanel')
    # ratownik: plakietka + treść
    r.go_back() if False else None
    r.wait_for_selector('[data-chat] .badge', timeout=10000)
    r.click('[data-chat]'); r.wait_for_selector('[data-conv="all"]'); r.click('[data-conv="all"]')
    assert 'czołówki' in r.inner_text('#chatPanel')
    r.click('[data-conv="cmd"]'); r.fill('#chatIn', 'Przyjąłem, Borsuk'); r.click('#chatSend'); r.wait_for_timeout(1200)
    r.screenshot(path=f'{OUT}/czat_ratownik.png')
    # dowódca: wiadomość w rozmowie z R2, odczyt „all”
    cmd.wait_for_selector('[data-conv="r2"]', timeout=10000); cmd.click('[data-conv="r2"]')
    assert 'Przyjąłem' in cmd.inner_text('#chatPanel')
    cmd.click('[data-conv="all"]'); cmd.wait_for_function("document.querySelector('#chatPanel').innerText.includes('przeczytało 1')", timeout=10000)
    cmd.screenshot(path=f'{OUT}/czat_dowodca.png')
    # bez internetu → kolejka → po powrocie wysłane
    rctx.set_offline(True); r.wait_for_timeout(1500)
    r.click('[data-conv="cmd"]'); r.fill('#chatIn', 'Wiadomość bez sieci'); r.click('#chatSend'); r.wait_for_timeout(500)
    assert 'czeka na internet' in r.inner_text('#chatPanel'), r.inner_text('#chatPanel')
    rctx.set_offline(False); r.wait_for_function("!document.querySelector('#chatPanel').innerText.includes('czeka na internet')", timeout=40000)
    cmd.wait_for_function("document.querySelector('#chatPanel').innerText.includes('Wiadomość bez sieci') || document.querySelector('[data-conv=\"r2\"] .badge')", timeout=15000)
    # skrót C zamyka czat
    cmd.click('#chatList'); cmd.keyboard.press('c'); cmd.wait_for_timeout(300); assert cmd.locator('#chatPanel').count() == 0
    assert not errs, errs
    b.close()
srv.shutdown(); print('CZAT OK')
