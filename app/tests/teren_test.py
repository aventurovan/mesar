"""Teren (etapy 2–4): szacunek czasu pracy w panelu sektorów, „Podziel obszar na sektory”, panel „Teren” — zagrożenia,
czas dojścia od wozu, widoczność z punktu, zasięg RPT z punktu (Copernicus, 8.12.2026). Model wysokości: podstawiony kafelek Terrarium (stok),
paczki MeSAR brak (manifest 404) — liczy się z samej wysokości. Na koniec lista „Wymaga uwagi” i brak błędów strony."""
import http.server, threading, functools, os, io, re
from PIL import Image
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www'); OUT = os.path.join(T, 'out')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8823), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
def tile():
    im = Image.new('RGB', (256, 256)); px = im.load()
    for y in range(256):
        for x in range(256):
            e = 400 + (x ** 1.5) * 0.6 + y * 0.2 + 32768
            px[x, y] = (int(e // 256), int(e % 256), int((e - int(e)) * 256))
    b = io.BytesIO(); im.save(b, 'PNG'); return b.getvalue()
PNG = tile()
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(T, 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 1600, 'height': 900}); c.on('pageerror', lambda e: errs.append(str(e))); c.on('dialog', lambda d: d.accept())
    c.route('**/terrarium/**', lambda r: r.fulfill(status=200, body=PNG, headers={'content-type': 'image/png', 'access-control-allow-origin': '*'}))
    c.route('**/tiles/teren/**', lambda r: r.fulfill(status=404, body='nie'))
    cop = []
    c.route('**/tiles/cop/**', lambda r: (cop.append(r.request.url), r.fulfill(status=200, body=PNG, headers={'content-type': 'image/png', 'access-control-allow-origin': '*'})))
    c.add_init_script(INIT)
    c.goto('http://127.0.0.1:8823/index.html'); c.wait_for_timeout(600)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
    # 2. szacunek czasu pracy przy sektorach
    c.click('.rail [data-go=sektory]'); c.wait_for_timeout(4000)
    txt = c.locator('#side').inner_text()
    assert re.search(r'≈ \d+ (min|h)', txt), txt[:400]
    # 4. podział obszaru
    if c.locator('#drCam button').count(): c.click('#drCam button')   # okno kamery drona z demo zasłania róg mapy
    c.click('#splitStart'); c.wait_for_timeout(400)
    m = c.locator('#map').bounding_box()
    for dx, dy in [(250, 200), (900, 220), (880, 700), (260, 680)]: c.mouse.click(m['x'] + dx, m['y'] + dy); c.wait_for_timeout(250)
    n0 = c.evaluate("import('./js/sar.js').then((s) => s.A.sectors.size)")
    c.fill('[data-splitopt=target]', '30'); c.locator('[data-splitopt=target]').dispatch_event('change'); c.wait_for_timeout(300)
    c.click('#splitCalc'); c.wait_for_function("document.querySelector('#splitMake')", timeout=30000)
    k = int(re.search(r'Utwórz (\d+)', c.locator('#splitMake').inner_text()).group(1))
    assert k >= 2, k
    c.screenshot(path=os.path.join(OUT, 'teren_podzial.png'))
    c.click('#splitMake'); c.wait_for_timeout(1500)
    n1 = c.evaluate("import('./js/sar.js').then((s) => [...s.A.sectors.values()].map((x) => x.points.length))")
    assert len(n1) == n0 + k and max(n1) <= 5, (n0, k, n1)
    # 3. Teren
    c.click('.rail [data-go=teren]'); c.wait_for_timeout(600)
    c.check('#terHaz'); c.wait_for_function("document.querySelectorAll('.terov').length >= 1", timeout=30000)
    c.click('[data-teriso=base]'); c.wait_for_function("document.querySelectorAll('.terov').length >= 2", timeout=30000)
    c.click('[data-terpick=vs]'); c.wait_for_timeout(200)
    m = c.locator('#map').bounding_box(); c.mouse.click(m['x'] + 90, m['y'] + m['height'] - 120)   # lewy dół mapy — z dala od znaczników i paska alarmów
    c.wait_for_function("/Widać/.test(document.querySelector('#tside').textContent)", timeout=30000)
    assert c.locator('[data-terpick=linkA]').count() == 0 and 'Łączność radiowa' not in c.locator('#tside').inner_text()   # stare łącze usunięte
    c.click('[data-terrpt="3"]'); c.wait_for_timeout(200)
    c.click('[data-terpick=cov]'); c.wait_for_timeout(200)
    c.mouse.click(m['x'] + 120, m['y'] + m['height'] - 90)
    c.wait_for_function("/Jest \\d+%/.test(document.querySelector('#tside').textContent)", timeout=30000)
    t = c.locator('#tside').inner_text()
    assert re.search(r'Jest \d+% · słabo \d+% · na granicy \d+% · brak \d+%', t) and '+ 3 m' in t, t
    assert cop and '/tiles/cop/12/' in cop[0], cop[:2]
    assert 'bez modelu Copernicus' not in t, t   # kafelki z naszego serwera
    assert c.locator('.terov').count() >= 3
    assert c.locator('#tside .bad').count() == 0, c.locator('#tside .bad').inner_text()
    c.screenshot(path=os.path.join(OUT, 'teren_panel.png'))
    # 1. Wymaga uwagi — na mapie zespołów
    c.click('.rail [data-go=mapa]'); c.wait_for_timeout(800)
    assert c.locator('#attn').count() == 1
    # bezruch: ratownik ze statusem „Szuka” stoi w miejscu, a pozycje dochodzą → pozycja na liście „Wymaga uwagi”
    nm = c.evaluate("""async () => { const s = await import('./js/sar.js'), P = await import('./js/sarproto.js');
      const m = [...s.A.members.values()].find((x) => x.id && x.lat != null && !x.sos); const lat = m.lat, lon = m.lon;
      m._anc = { lat, lon, at: Date.now() - 6 * 60e3 };
      setInterval(() => { m.lat = lat; m.lon = lon; m.status = P.REPORT.ST_SEARCHING; m.heard = m.posAt = Date.now(); }, 300);
      return m.id; }""")
    c.wait_for_function(f"import('./js/sar.js').then((s) => s.A.alarms.some((a) => a.kind === 'bezruch' && a.id === {nm}))", timeout=20000)
    c.wait_for_function("/nie rusza się/.test(document.querySelector('#attn').textContent)", timeout=10000)
    assert not errs, errs
    b.close()
srv.shutdown(); print('TEREN OK')
