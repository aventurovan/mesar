"""Skróty klawiszowe dowódcy: lista „?”, G+litera, 1–9, Shift+S, A, W, H, T, P, N, Esc; brak działania przy pisaniu i po wyłączeniu."""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8787), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 1920, 'height': 945}); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
    c.goto('http://127.0.0.1:8787/index.html'); c.wait_for_timeout(600); c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(12000)
    dtab = lambda: c.evaluate("JSON.parse(localStorage.getItem('mesar.dtab'))")
    c.keyboard.press('g'); c.keyboard.press('z'); c.wait_for_timeout(400); assert dtab() == 'zespoly', dtab()
    c.keyboard.press('g'); c.keyboard.press('l'); c.wait_for_timeout(400); assert dtab() == 'lacznosc', dtab()
    c.keyboard.press('?'); c.wait_for_selector('#sheet kbd'); c.screenshot(path=f'{OUT}/skroty_lista.png'); c.keyboard.press('Escape'); c.wait_for_timeout(200)
    assert c.locator('#sheet').count() == 0
    c.keyboard.press('1'); c.wait_for_timeout(800); assert dtab() == 'mapa', dtab()
    z1 = c.evaluate("1"); 
    c.keyboard.press('w'); c.wait_for_selector('#sheet [data-lytab]'); c.click('#sheet [data-lytab=akcja]')   # 9.12.2026: warstwy akcji na karcie „Akcja”
    c.wait_for_selector('[data-vis]'); c.keyboard.press('Escape'); c.wait_for_timeout(200)
    c.keyboard.press('h'); c.wait_for_timeout(300); assert c.evaluate("JSON.parse(localStorage.getItem('mesar.mapVis')).podpisy") is False
    c.keyboard.press('h'); c.keyboard.press('t'); c.wait_for_timeout(200); assert c.evaluate("JSON.parse(localStorage.getItem('mesar.trackMin'))") == 15
    c.keyboard.press('p'); c.wait_for_timeout(300); assert c.locator('#measBox:not(.hidden)').count() == 1
    c.keyboard.press('Escape'); c.wait_for_timeout(300); assert c.locator('#measBox:not(.hidden)').count() == 0
    c.keyboard.press('n'); c.wait_for_timeout(500); assert dtab() == 'sektory' and 'Rysuję' in c.inner_text('[data-mt="sektory:drawBtn"]')
    c.keyboard.press('Escape'); c.wait_for_timeout(300)
    # edycja skrótów: kolizje i własne przypisanie
    c.keyboard.press('?'); c.wait_for_selector('[data-kset="fit"]')
    c.click('[data-kset="fit"]'); c.keyboard.press('a'); c.wait_for_timeout(1300)
    assert 'Ten skrót ma już' in c.inner_text('#sheet'), c.inner_text('#sheet')[:300]
    c.click('[data-kset="fit"]'); c.keyboard.press('g'); c.wait_for_timeout(1300)
    assert 'zaczyna skróty dwuklawiszowe' in c.inner_text('#sheet')
    c.click('[data-kset="fit"]'); c.keyboard.press('5'); c.wait_for_timeout(1300)
    assert 'Cyfry 1–9' in c.inner_text('#sheet')
    c.click('[data-kset="car"]'); c.keyboard.press('k'); c.wait_for_timeout(1300)
    assert c.evaluate("JSON.parse(localStorage.getItem('mesar.keyMap')).car") == 'K'
    c.click('[data-kset="go:lacznosc"]'); c.keyboard.press('x'); c.keyboard.press('l'); c.wait_for_timeout(300)
    assert c.evaluate("JSON.parse(localStorage.getItem('mesar.keyMap'))['go:lacznosc']") == 'X L'
    c.screenshot(path=f'{OUT}/skroty_edycja.png')
    c.keyboard.press('Escape'); c.wait_for_timeout(200); c.keyboard.press('Escape'); c.wait_for_timeout(200)
    c.keyboard.press('x'); c.keyboard.press('l'); c.wait_for_timeout(400); assert dtab() == 'lacznosc', dtab()
    c.keyboard.press('k'); c.wait_for_timeout(500); assert dtab() == 'mapa', dtab()
    c.keyboard.press('?'); c.wait_for_selector('#keyReset'); c.click('#keyReset'); c.keyboard.press('Escape'); c.wait_for_timeout(200)
    # pisanie w polu nie uruchamia skrótów
    c.keyboard.press('g'); c.keyboard.press('w'); c.wait_for_timeout(400); assert dtab() == 'wywiad'
    c.click('#acName') if c.locator('#acName').count() else c.locator('input').first.click()
    c.keyboard.type('gz'); c.wait_for_timeout(300); assert dtab() == 'wywiad'
    c.keyboard.press('Escape')
    # SOS w demo → Shift+S
    c.wait_for_function("[...document.querySelectorAll('#alarmBar, .ditem.sos, .banner')].length >= 0", timeout=1000)
    c.evaluate("document.activeElement && document.activeElement.blur()")
    c.keyboard.press('g'); c.keyboard.press('m'); c.wait_for_selector('.ditem.sos', timeout=90000)
    c.keyboard.press('g'); c.keyboard.press('z'); c.wait_for_timeout(400)
    c.keyboard.press('Shift+S'); c.wait_for_timeout(800); assert dtab() == 'mapa', dtab()
    c.keyboard.press('a'); c.wait_for_timeout(500)
    # wyłączenie
    c.evaluate("localStorage.setItem('mesar.keysOn','false')"); c.keyboard.press('g'); c.keyboard.press('z'); c.wait_for_timeout(300); assert dtab() == 'mapa'
    assert not errs, errs
    b.close()
srv.shutdown(); print('SKRÓTY OK')
