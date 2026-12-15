"""Test PIN-u dowódcy: pierwsze wejście ustala PIN (bez domyślnego 7896 od 15.12.2026), błędny PIN nie zmienia roli, właściwy przełącza."""
import http.server, threading, functools, os, sys
from playwright.sync_api import sync_playwright
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8766), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
def pin(page, code):
    for k in code: page.click(f'#pinScreen [data-k="{k}"]')
    page.wait_for_timeout(400)
with sync_playwright() as p:
    page = p.chromium.launch().new_page(viewport={'width': 390, 'height': 844})
    errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
    page.add_init_script("localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','1'); localStorage.setItem('mesar.screen','\"ustawienia\"'); localStorage.setItem('mesar.theme','\"noc\"');")
    page.goto('http://127.0.0.1:8766/index.html')
    page.select_option('#myRole', 'cmd'); page.wait_for_selector('#pinScreen')
    page.screenshot(path=f'{OUT}/pin_noc.png')
    assert 'Ustal PIN' in page.inner_text('#pinScreen'), page.inner_text('#pinScreen')
    pin(page, '2468'); pin(page, '2468'); page.wait_for_timeout(500)
    assert page.locator('.dhead').count() == 1, 'po ustaleniu PIN-u powinien być widok dowódcy'
    page.evaluate("[...document.querySelectorAll('[data-go=ustawienia]')].find(x => x.offsetParent)?.click() || document.querySelector('[data-go=ustawienia]').click()"); page.wait_for_timeout(300); page.select_option('#myRole', 'r'); page.wait_for_timeout(300)
    page.select_option('#myRole', 'cmd'); page.wait_for_selector('#pinScreen')
    pin(page, '7896'); assert page.locator('#pinScreen').count() == 1, 'stary domyślny PIN 7896 nie może działać'
    assert 'Błędny PIN' in page.inner_text('#pinScreen')
    pin(page, '2468'); page.wait_for_timeout(500)
    assert page.locator('#pinScreen').count() == 0
    assert page.evaluate("localStorage.getItem('mesar.myId')") == '0', 'nie przełączono na dowódcę'
    assert page.locator('.dhead').count() == 1, 'brak widoku dowódcy'
    # anulowanie przy ponownej próbie: ratownik → dowódca, Anuluj
    page.evaluate("[...document.querySelectorAll('[data-go=ustawienia]')].find(x => x.offsetParent)?.click() || document.querySelector('[data-go=ustawienia]').click()"); page.wait_for_timeout(300); page.screenshot(path=f'{OUT}/pin_dowodca_ust.png')
    page.select_option('#myRole', 'r'); page.wait_for_timeout(300)
    assert page.evaluate("localStorage.getItem('mesar.myId')") == '1', 'powrót do ratownika powinien przywrócić numer 1'
    page.select_option('#myRole', 'cmd'); page.wait_for_selector('#pinScreen'); page.click('#pinScreen [data-k="x"]'); page.wait_for_timeout(300)
    assert page.evaluate("localStorage.getItem('mesar.myId')") == '1', 'anulowanie zmieniło rolę'
    assert page.input_value('#myRole') == 'r'
    assert not errs, errs
srv.shutdown(); print('PIN OK')
