"""Mapa nie skacze przy zmianie zakładek: widok (środek, przybliżenie) zostaje po przejściu Mapa → Sektory → Zadania → Mapa."""
import http.server, threading, functools, os, re
from playwright.sync_api import sync_playwright
WWW = os.path.join(os.path.dirname(__file__), '..', 'www')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8781), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(os.path.dirname(__file__), 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
# środek mapy odczytany z kafelków/warstw nie jest dostępny z zewnątrz — porównujemy położenie etykiety sektora na ekranie
POS = "(()=>{const e=[...document.querySelectorAll('.leaflet-tooltip')].find(x=>x.textContent.startsWith('S-01'));if(!e)return null;const r=e.getBoundingClientRect();return [Math.round(r.x),Math.round(r.y)]})()"
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 1280, 'height': 800}); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script(INIT); c.goto('http://127.0.0.1:8781/index.html'); c.wait_for_timeout(600)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
    c.click('.dtabs [data-go="@mapa"]'); c.click('.rail [data-go=sektory]'); c.wait_for_timeout(1200)
    # przesuń i przybliż mapę ręcznie
    c.mouse.move(500, 450); c.mouse.down(); c.mouse.move(380, 380, steps=5); c.mouse.up(); c.wait_for_timeout(300)
    c.mouse.wheel(0, -300); c.wait_for_timeout(900)
    a = c.evaluate(POS); assert a, 'brak etykiety sektora'
    c.click('.dtabs [data-go=zadania]'); c.wait_for_timeout(500)
    c.click('.dtabs [data-go="@mapa"]'); c.click('.rail [data-go=sektory]')
    seen = []
    for _ in range(8): c.wait_for_timeout(120); seen.append(c.evaluate(POS))
    seen = [s for s in seen if s]
    assert seen, 'mapa nie wróciła'
    worst = max(abs(s[0] - a[0]) + abs(s[1] - a[1]) for s in seen)
    assert worst <= 6, f'mapa skoczyła o {worst} px: {a} -> {seen}'
    assert not errs, errs
srv.shutdown(); print('WIDOK MAPY OK')
