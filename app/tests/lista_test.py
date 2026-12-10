"""Otwarta lista rozwijana w Zespołach (przydział zespołu przy zgłoszeniu do akcji) nie może znikać przy odświeżaniu danych."""
import http.server, threading, functools, os, re
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8812), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(T, 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 1600, 'height': 900}); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script(INIT); c.goto('http://127.0.0.1:8812/index.html'); c.wait_for_timeout(600)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000); c.click('.dtabs [data-go=zespoly]'); c.wait_for_timeout(800)
    r = c.evaluate("() => { const s = [...document.querySelectorAll('#app select')].filter((x) => x.offsetParent)[0]; if (!s) return 'brak'; s.focus(); return new Promise((res) => setTimeout(() => res(s.isConnected ? 'ok' : 'zniknęła'), 7000)); }")
    assert r == 'ok', r
    # ustawienia w trakcie demo nie migają: strona nie jest przebudowywana przy każdym pakiecie
    c.click('.dhead [data-go=ustawienia]'); c.wait_for_timeout(5000)   # pierwsze odświeżenie listy dronów w ustawieniach jest dozwolone
    c.evaluate("document.querySelector('#app .card').dataset.mark = '1'; window.__n = 0; new MutationObserver((m) => { window.__n += m.length; }).observe(document.querySelector('.setbody') || document.querySelector('#app .pad'), { childList: true, subtree: true })")
    c.wait_for_timeout(7000)
    assert c.evaluate("document.querySelector('#app .card').dataset.mark") == '1' and c.evaluate("window.__n") == 0, c.evaluate("window.__n")
    assert not errs, errs
    b.close()
srv.shutdown(); print('LISTA OK')
