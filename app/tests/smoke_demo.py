"""Test dymny MeSAR w trybie demo (Playwright, bez radia): ratownik i dowódca.
Uruchom: python3 app/tests/smoke_demo.py  (serwuje app/www na porcie 8765)"""
import http.server, threading, functools, os, sys, time
from playwright.sync_api import sync_playwright

WWW = os.path.join(os.path.dirname(__file__), '..', 'www')
OUT = os.path.join(os.path.dirname(__file__), 'out')
os.makedirs(OUT, exist_ok=True)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8765), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []

def run(page, role, theme):
    page.on('pageerror', lambda e: errors.append(f'{role}: {e}'))
    page.on('console', lambda m: m.type == 'error' and 'tile.openstreetmap' not in m.text and 'Failed to load resource' not in m.text and errors.append(f'{role} console: {m.text}'))
    page.add_init_script(f"localStorage.clear(); localStorage.setItem('mesar.myId', '{0 if role == 'dowodca' else 1}'); localStorage.setItem('mesar.theme', '\"{theme}\"'); localStorage.setItem('mesar.screen', '\"menu\"');")
    page.goto('http://127.0.0.1:8765/index.html')
    page.click('#demoBtn')
    if role == 'dowodca':
        page.fill('#acName', 'Ćwiczenie Beskidy')
        page.click('#startBtn')
    else:
        page.wait_for_selector('#joinBtn', timeout=5000)
        page.click('#joinBtn')
    page.wait_for_timeout(7000)
    page.screenshot(path=f'{OUT}/{role}_mapa_{theme}.png')
    if role == 'dowodca':
        page.click('#apelBtn'); page.wait_for_timeout(5000)
        page.click('[data-go=zespol]'); page.wait_for_timeout(500); page.screenshot(path=f'{OUT}/{role}_zespol_{theme}.png')
        page.click('[data-go=dziennik]'); page.wait_for_timeout(500); page.screenshot(path=f'{OUT}/{role}_dziennik_{theme}.png')
        txt = page.inner_text('#app')
        assert 'Apel nr 1' in txt, 'brak wpisu apelu'
    else:
        page.click('[data-go=meldunki]'); page.fill('#repText', 'but 42')
        page.click(f'[data-rep="3"]'); page.wait_for_timeout(2500)
        page.screenshot(path=f'{OUT}/{role}_meldunki_{theme}.png')
        assert 'Dowódca ✓' in page.inner_text('#app'), 'meldunek bez potwierdzenia'
        page.click('[data-go=punkt]'); page.wait_for_timeout(500); page.screenshot(path=f'{OUT}/{role}_punkt_{theme}.png')
        page.click('[data-go=mapa]'); page.wait_for_timeout(300)
        b = page.locator('#sosBtn').bounding_box()
        page.mouse.move(b['x'] + 20, b['y'] + 20); page.mouse.down(); page.wait_for_timeout(2300); page.mouse.up()
        page.wait_for_timeout(7000)
        page.screenshot(path=f'{OUT}/{role}_sos_{theme}.png')
        assert 'Dowódca przyjął' in page.inner_text('#sosScreen'), 'SOS bez potwierdzenia'

with sync_playwright() as p:
    br = p.chromium.launch()
    for role, size in (('ratownik', {'width': 390, 'height': 844}), ('dowodca', {'width': 1194, 'height': 834})):
        for theme in ('noc', 'dzien'):
            ctx = br.new_context(viewport=size, geolocation=None)
            run(ctx.new_page(), role, theme)
            ctx.close()
    br.close()
srv.shutdown()
if errors:
    print('BŁĘDY:'); print('\n'.join(errors)); sys.exit(1)
print('smoke OK, zrzuty w', OUT)
