"""Zespoły na mapie dowódcy (21.12.2026, makieta): lista zespołów w kolorach zespołów, od najpilniejszych; znacznik zespołu w kolorze
zespołu z nazwą zespołu; klik znacznika → karta zespołu, która NIE znika po puszczeniu przycisku; klik wiersza listy → ta sama karta."""
import functools, http.server, os, re, threading
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www'); OUT = os.path.join(T, 'out'); os.makedirs(OUT, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8798), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(T, 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 1920, 'height': 1080}); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script(INIT); c.goto('http://127.0.0.1:8798/index.html'); c.wait_for_timeout(600)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
    c.click('.dtabs [data-go="@mapa"]'); c.wait_for_timeout(1500)
    if c.locator('.rail [data-go="mapa"]').count(): c.click('.rail [data-go="mapa"]'); c.wait_for_timeout(1200)
    cards = c.locator('#obsada [data-tmcard]'); assert cards.count() >= 2, c.inner_text('#obsada')[:400]
    names = cards.all_inner_texts(); assert all('radio' in x and 'internet' in x for x in names), names
    tc = c.evaluate("[...document.querySelectorAll('#obsada [data-tmcard]')].map((x) => getComputedStyle(x).getPropertyValue('--tc').trim())")
    assert len(set(tc)) == len(tc) and all(x.startswith('#') for x in tc), ('każdy zespół swój kolor', tc)
    fills = c.evaluate("[...document.querySelectorAll('#map [data-tno] svg rect, #map [data-tno] svg circle')].map((x) => x.getAttribute('fill')).filter((f) => f && f.startsWith('#'))")
    assert any(f.upper() in [x.upper() for x in tc] for f in fills), ('znacznik w kolorze zespołu', fills, tc)
    c.screenshot(path=f'{OUT}/zespoly_mapa.png')
    # klik znacznika zespołu → karta zespołu zostaje
    el = c.locator('#map [data-tno]').first; bb = el.bounding_box(); c.mouse.click(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2)
    c.wait_for_timeout(1500)
    pop = c.locator('.leaflet-popup .secpop-in, .maplibregl-popup .secpop-in')
    assert pop.count() == 1 and 'Skład' in pop.inner_text() and 'Łączność' in pop.inner_text(), c.inner_text('body')[:300]
    c.screenshot(path=f'{OUT}/zespoly_karta.png')
    c.click('[data-tpgo]'); c.wait_for_timeout(1200); assert c.evaluate("document.querySelector('.dtabs .on')?.textContent || ''").startswith('Zespo'), 'przejście do Zespołów'
    # klik wiersza listy → karta
    c.click('.dtabs [data-go="@mapa"]'); c.wait_for_timeout(1500)
    if c.locator('.rail [data-go="mapa"]').count(): c.click('.rail [data-go="mapa"]'); c.wait_for_timeout(1000)
    c.locator('#obsada [data-tmcard]').first.click(); c.wait_for_timeout(1500)
    assert c.locator('.secpop-in [data-tpcall]').count() == 1, 'karta po kliknięciu wiersza'
    assert not errs, errs
    print('ZESPOŁY NA MAPIE OK', tc)
os._exit(0)
