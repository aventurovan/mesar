"""Przekazanie zmiany: raport zmiany, zaszyfrowany plik akcji, przejęcie na drugim urządzeniu (złe hasło → błąd, dobre → akcja i zespoły)."""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8774), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = "if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}"
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_context(viewport={'width': 1920, 'height': 945}, accept_downloads=True).new_page(); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script(INIT); c.goto('http://127.0.0.1:8774/index.html'); c.wait_for_timeout(600); c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(20000)
    c.click('[data-go$=mapa]'); c.wait_for_timeout(600); c.click('[data-handover]'); c.wait_for_selector('#hoText')
    c.fill('#hoNote', 'Rodzina dzwoni o 18:00'); c.wait_for_timeout(200)
    t = c.inner_text('#hoText'); assert 'ZESPOŁY' in t and 'STP-01' in t and 'Rodzina dzwoni' in t, t[:300]
    c.screenshot(path=f'{OUT}/zmiana_raport.png')
    c.fill('#hoPass', 'abc'); c.click('#hoFile'); c.wait_for_timeout(300); assert 'co najmniej 6' in c.inner_text('#hoErr')
    c.fill('#hoPass', 'tajne-haslo-1')
    with c.expect_download() as di: c.click('#hoFile')
    path = f'{OUT}/przekazanie.mesar'; di.value.save_as(path)
    raw = open(path).read(); assert 'Wilk' not in raw and 'DEMO' not in raw and '"mesar": "przekazanie"' in raw.replace('":"', '": "'), raw[:200]
    # drugie urządzenie
    d = b.new_context(viewport={'width': 1920, 'height': 945}).new_page(); d.on('pageerror', lambda e: errs.append('d ' + str(e)))
    d.add_init_script(INIT); d.goto('http://127.0.0.1:8774/index.html'); d.wait_for_timeout(800)
    d.click('[data-setcat=akcja]'); d.wait_for_timeout(200); d.click('#takeOver'); d.set_input_files('#toFile', path); d.fill('#toPass', 'zle-haslo'); d.click('#toGo'); d.wait_for_timeout(1500)
    assert 'Złe hasło' in d.inner_text('#toErr'), d.inner_text('#toErr')
    d.fill('#toPass', 'tajne-haslo-1'); d.click('#toGo'); d.wait_for_timeout(3000)
    d.click('[data-go=zespoly]'); d.wait_for_timeout(800)
    tx = d.inner_text('#app'); assert 'DEMO' in tx and 'STP-01' in tx, tx[:300]
    seq0 = int(c.evaluate("localStorage.getItem('mesar.seq')") or 0); seq1 = int(d.evaluate("localStorage.getItem('mesar.seq')"))
    assert (seq1 - seq0) % 65536 >= 900, (seq0, seq1)
    d.screenshot(path=f'{OUT}/zmiana_przejeta.png')
    assert not errs, errs
    b.close()
srv.shutdown(); print('ZMIANA OK')
