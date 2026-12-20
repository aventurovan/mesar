"""Przeniesienie wywiadu i planu na inne urządzenie przed startem akcji (20.12.2026): plik z hasłem z Ustawień → „Przejmij akcję z pliku” w innej przeglądarce."""
import http.server, threading, functools, os, json
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8788), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = "localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');"
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    a = b.new_context(viewport={'width': 1500, 'height': 900}, accept_downloads=True).new_page(); a.on('pageerror', lambda e: errs.append(str(e)))
    a.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear();" + BASE + "localStorage.setItem('mesar.wywiad', JSON.stringify({ lkp: { lat: 49.7712, lon: 18.9705 }, profile: 'demencja', kiedy: '20.12.2026 08:30', opis: 'plan z telefonu' }));}")
    a.goto('http://127.0.0.1:8788/index.html'); a.wait_for_timeout(1200)
    assert a.locator('[data-handover]').count() == 1 and 'Przenieś plan' in a.inner_text('[data-handover]'), 'przycisk jest także bez akcji'
    a.evaluate("document.querySelector('[data-handover]').click()"); a.fill('#hoPass', 'tajne123')
    with a.expect_download() as d: a.click('#hoFile')
    path = d.value.path(); assert d.value.suggested_filename.endswith('.mesar') and 'plan z telefonu' not in open(path, encoding='utf-8').read(), 'plik jest zaszyfrowany'
    c = b.new_context(viewport={'width': 1500, 'height': 900}).new_page(); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear();" + BASE + "}")
    c.goto('http://127.0.0.1:8788/index.html'); c.wait_for_timeout(1200)
    c.evaluate("document.querySelector('#takeOver').click()"); c.set_input_files('#toFile', path); c.fill('#toPass', 'tajne123'); c.click('#toGo'); c.wait_for_timeout(2500)
    w = json.loads(c.evaluate("localStorage.getItem('mesar.wywiad')") or '{}'); assert w.get('opis') == 'plan z telefonu' and abs(w['lkp']['lat'] - 49.7712) < 1e-6, w
    assert not errs, errs
    print('PRZENIESIENIE PLANU OK'); b.close()
srv.shutdown()
