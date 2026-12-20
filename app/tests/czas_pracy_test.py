"""Czas pracy zespołów: kolumna w Zespołach, ostrzeżenie zmęczenia w pasku alarmów, „Odnotuj”, notka na Tablicy (ekran sztabowy)."""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8771), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    ctx = b.new_context(viewport={'width': 1920, 'height': 945}); c = ctx.new_page(); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
    c.goto('http://127.0.0.1:8771/index.html'); c.wait_for_timeout(600); c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(12000)
    c.click('[data-go=zespoly]'); c.wait_for_timeout(800)
    if c.locator('#zBack').count(): c.click('#zBack'); c.wait_for_timeout(300)   # czekające zgłoszenia otwierają się same
    assert 'Czas pracy' in c.inner_text('.ztiles'), 'brak kafla czasu pracy'
    c.wait_for_function("[...document.querySelectorAll('.zl .zw')].some((e) => /^\\d+:\\d\\d$/.test(e.innerText.trim()))", timeout=90000)
    # progi w minutach do testu: ostrzeżenie po 0 min (zespół w terenie od kilku sekund)
    c.evaluate("localStorage.setItem('mesar.wtCfg', JSON.stringify({warn: 0, alarm: 600, total: 900, minBreak: 20}))")
    c.wait_for_timeout(61000)
    bar = c.inner_text('#alarmBar'); assert 'bez przerwy' in bar, bar
    c.screenshot(path=f'{OUT}/czas_pracy.png')
    n0 = c.locator('[data-wtack]').count(); c.locator('[data-wtack]').first.click(); c.wait_for_timeout(300)
    assert c.locator('[data-wtack]').count() == n0 - 1
    c.click('#zTools'); c.click('.zmenu [data-ext=ekr]'); c.wait_for_timeout(300)
    with ctx.expect_page() as pi: c.click('[data-scrwin="tablica"]')
    e = pi.value; e.set_viewport_size({'width': 1920, 'height': 1080}); e.wait_for_selector('.tile', timeout=20000); e.wait_for_timeout(2500)
    assert 'bez przerwy' in e.inner_text('#root'), e.inner_text('#root')[:500]
    e.screenshot(path=f'{OUT}/czas_pracy_tablica.png')
    assert not errs, errs
    b.close()
srv.shutdown(); print('CZAS PRACY OK')
