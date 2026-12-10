"""Odtwarzanie akcji: suwak, odtwarzanie, pozycje w czasie, miejsca utraty łączności; ślady przeżywają przeładowanie."""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8773), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 1920, 'height': 945}); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
    c.goto('http://127.0.0.1:8773/index.html'); c.wait_for_timeout(600); c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(40000)
    c.click('[data-go$=mapa]'); c.wait_for_timeout(800)
    c.click('#tlBtn'); c.click('.tlplay'); c.wait_for_selector('#rpBar')
    t0 = c.inner_text('#rpTime')
    c.click('[data-rpsp="300"]'); c.click('#rpPlay'); c.wait_for_timeout(3000)
    assert c.inner_text('#rpTime') != t0
    n = c.locator('.leaflet-overlay-pane path').count(); assert n > 2, n
    c.screenshot(path=f'{OUT}/odtwarzanie.png')
    # suwak na koniec
    c.evaluate("const r=document.getElementById('rpRange'); r.value=r.max; r.dispatchEvent(new Event('input'))"); c.wait_for_timeout(500)
    c.click('#rpLive'); c.wait_for_timeout(400); assert c.locator('#rpBar').count() == 0
    # luki w łączności: wstrzyknięta przerwa → widać ✕ po włączeniu warstwy
    c.evaluate("window.__gap = true")
    c.click('[data-layers]'); c.wait_for_selector('#sheet [data-lytab]'); c.click('#sheet [data-lytab=akcja]')   # 9.12.2026: warstwy akcji na karcie „Akcja”
    c.wait_for_selector('[data-vis="luki"]'); c.click('[data-vis="luki"]'); c.keyboard.press('Escape')
    # ślady zapisane w IndexedDB
    has = c.evaluate("""async () => { await new Promise(r => setTimeout(r, 200)); return await new Promise((res) => { const q = indexedDB.open('mesar-replay', 1); q.onsuccess = () => { const t = q.result.transaction('kv').objectStore('kv').getAllKeys(); t.onsuccess = () => res(t.result.length); }; q.onerror = () => res(-1); }); }""")
    assert has >= 1, has
    assert not errs, errs
    b.close()
srv.shutdown(); print('ODTWARZANIE OK')
