"""Po zakończeniu pokazu i demo akcji Wywiad jest pusty (bez „Pana Jana”), a stara pozostałość czyści się przy starcie (10.12.2026)."""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright
WWW = os.path.join(os.path.dirname(__file__), '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8881), functools.partial(Q, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 1600, 'height': 900}); c.on('pageerror', lambda e: errs.append(str(e)))
    c.on('dialog', lambda d: d.accept())
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
    c.goto('http://127.0.0.1:8881/index.html'); c.wait_for_timeout(800)
    wyw = lambda: c.evaluate("JSON.parse(localStorage.getItem('mesar.wywiad') || '{}')")
    def yes():
        for btn in c.locator('#confirm button, .confbox button').all():
            if any(w in btn.inner_text() for w in ('Tak', 'Dalej', 'OK', 'Zakończ')): btn.click(); return
    # pokaz → zakończ
    c.evaluate("document.querySelector('#showBtn').click()"); c.wait_for_timeout(600); yes(); c.wait_for_timeout(2500)
    assert wyw().get('kto') == 'Pan Jan (POKAZ)', wyw()
    c.evaluate("document.querySelector('#showStop').click()"); c.wait_for_timeout(600); yes(); c.wait_for_timeout(1500)
    w = wyw(); assert not w.get('kto') and not w.get('nazwa') and not w.get('ubior'), w
    # demo akcji → zakończ
    c.click('[data-go=ustawienia]'); c.wait_for_timeout(500)
    c.evaluate("document.querySelector('#fullDemoBtn').click()"); c.wait_for_timeout(600); yes(); c.wait_for_timeout(6000)
    assert wyw().get('kto') == 'Pan Jan (DEMO)', wyw()
    c.click('[data-go=ustawienia]'); c.wait_for_timeout(500)
    c.evaluate("document.querySelector('#fullDemoBtn').click()"); c.wait_for_timeout(600); yes(); c.wait_for_timeout(2000)
    w = wyw(); assert not w.get('kto') and not w.get('nazwa'), w
    # stara pozostałość po pokazie (sprzed poprawki) — czyści się przy starcie
    c.evaluate("localStorage.setItem('mesar.wywiad', JSON.stringify({ profile: 'demencja', kto: 'Pan Jan (POKAZ)', wiek: '78', nazwa: 'POKAZ — poszukiwania' }))")
    c.reload(); c.wait_for_timeout(1200)
    w = wyw(); assert not w.get('kto') and w.get('profile') == 'demencja', w
    assert not errs, errs
    b.close()
srv.shutdown(); print('WYWIAD PO POKAZIE OK')
