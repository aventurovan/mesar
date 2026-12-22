"""Meldunek głosem (wrangler dev :8788): atrapa rozpoznawania mowy → rozpoznany rodzaj → radio/internet: dziennik dowódcy + pełny tekst w czacie."""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8775), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
KEY = os.urandom(16).hex()
FAKE_SR = """window.SpeechRecognition = window.webkitSpeechRecognition = class { start() { setTimeout(() => { this.onresult && this.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'znaleźliśmy czapkę przy potoku idziemy dalej w górę' }], { isFinal: true })] }); }, 300); }
  stop() { setTimeout(() => this.onend && this.onend(), 50); } };"""
def init(id_, extra=''):
    return ("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.theme','\"noc\"');"
            f"localStorage.setItem('mesar.myId','{id_}'); localStorage.setItem('mesar.netUrl','\"ws://127.0.0.1:8788\"');"
            "localStorage.setItem('mesar.channel', JSON.stringify({name:'MeSAR-glos', secret:'" + KEY + "'}));" + extra + "}")
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    cmd = b.new_context(viewport={'width': 1920, 'height': 945}).new_page(); cmd.on('pageerror', lambda e: errs.append('cmd ' + str(e)))
    cmd.add_init_script(init(0, "localStorage.setItem('mesar.dtab','\"wywiad\"');"))
    cmd.goto('http://127.0.0.1:8775/index.html'); cmd.wait_for_selector('.chip.ok:has-text("Internet"), .lkdots .lk.ok:has-text("Internet")', timeout=10000)
    cmd.fill('#acName', 'Test głosu'); cmd.click('#startBtn'); cmd.wait_for_timeout(1500)
    r = b.new_context(viewport={'width': 390, 'height': 844}).new_page(); r.on('pageerror', lambda e: errs.append('r ' + str(e)))
    r.add_init_script(FAKE_SR); r.add_init_script(init(3, "localStorage.setItem('mesar.screen','\"start\"');"))
    r.goto('http://127.0.0.1:8775/index.html'); r.wait_for_selector('#joinBtn', timeout=10000); r.fill('#navFull', 'Jan Borsuk'); r.fill('#navPhone', '600100200'); r.click('#joinBtn'); r.wait_for_timeout(800)
    r.click('[data-go=meldunki]'); r.click('#voiceBtn'); r.click('#vRec'); r.wait_for_timeout(800)
    assert 'czapkę' in r.input_value('#vText'), r.input_value('#vText')
    r.click('#vRec'); r.wait_for_timeout(300)
    assert 'Znalezisko' in r.inner_text('#vSend'), r.inner_text('#vSend')
    r.screenshot(path=f'{OUT}/glos_ratownik.png')
    r.click('#vSend'); r.wait_for_timeout(300)
    if r.locator('#confirm').count(): r.locator('#confirm .acc, #confirm [data-ok]').first.click()
    r.wait_for_timeout(2000)
    cmd.click('[data-go$=mapa]'); cmd.wait_for_timeout(800)
    cmd.click('.dtabs [data-go=dziennik]'); cmd.wait_for_timeout(500)
    assert 'znaleźliśm' in cmd.inner_text('#dziennik').lower() or 'ślad' in cmd.inner_text('#dziennik').lower(), cmd.inner_text('#dziennik')[:300]
    cmd.click('.dhead [data-chat]'); cmd.wait_for_selector('[data-conv="r3"]', timeout=10000); cmd.click('[data-conv="r3"]')
    assert 'idziemy dalej w górę' in cmd.inner_text('#chatPanel')
    cmd.screenshot(path=f'{OUT}/glos_dowodca.png')
    assert not errs, errs
    b.close()
srv.shutdown(); print('GŁOS OK')
