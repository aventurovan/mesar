"""Sektory przed startem akcji (planowanie): zapis bez błędu (wcześniej „Cannot read properties of null (reading 'lon')”),
sektor zostaje w aplikacji jako plan, a po rozpoczęciu akcji idzie radiem (po ramce AKCJA)."""
import http.server, threading, functools, os, json
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8817), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = ("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0');"
        "localStorage.setItem('mesar.dtab','\"sektory\"'); localStorage.setItem('mesar.mapcfg', JSON.stringify({base:'osm'}));}")
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 1600, 'height': 900}); c.on('pageerror', lambda e: errs.append(str(e))); c.on('dialog', lambda d: d.accept())
    c.add_init_script(INIT); c.goto('http://127.0.0.1:8817/index.html'); c.wait_for_timeout(1200)
    assert c.evaluate("!JSON.parse(localStorage.getItem('mesar.action'))")
    m = c.locator('#map').bounding_box()
    # wielokąt
    c.click('[data-mt="sektory:drawBtn"]') if c.locator('[data-mt="sektory:drawBtn"]').count() else c.click('#drawBtn'); c.wait_for_timeout(400)
    for dx, dy in [(500, 300), (700, 320), (650, 520)]: c.mouse.click(m['x'] + dx, m['y'] + dy); c.wait_for_timeout(250)
    assert c.inner_text('#secSend') == 'Zapisz sektor' and 'po rozpoczęciu akcji' in c.inner_text('#app')
    c.click('#secSend'); c.wait_for_timeout(600)
    t = c.locator('#toast').inner_text() if c.locator('#toast').count() else ''
    assert "reading 'lon'" not in t and 'po rozpoczęciu akcji' in t, t
    # pas wzdłuż linii
    c.click('[data-mt="sektory:lineBtn"]'); c.wait_for_timeout(400)
    for dx, dy in [(300, 650), (600, 600), (900, 560)]: c.mouse.click(m['x'] + dx, m['y'] + dy); c.wait_for_timeout(250)
    c.click('#lineGo'); c.wait_for_timeout(800)
    t = c.locator('#toast').inner_text() if c.locator('#toast').count() else ''
    assert "reading 'lon'" not in t and 'Utworzono' in t, t
    secs = json.loads(c.evaluate("localStorage.getItem('mesar.sectors')"))
    n = len(secs); assert n >= 3 and all(s[1].get('planned') for s in secs), secs
    # start akcji z udawanym łączem: najpierw ramka AKCJA, potem zaplanowane sektory; plan znika, sektory zostają
    sent = c.evaluate("""async () => {
      const sar = await import('./js/sar.js'), proto = await import('./js/sarproto.js'), out = [];
      sar.setTransport({ send: async (t) => { out.push(t); } });
      await sar.startAction({ name: 'Test planu', lat: 49.8, lon: 19.05, interval: 60 });
      await new Promise((r) => setTimeout(r, 2000 * (sar.A.sectors.size + 1) + 500));
      return { types: out.map((t) => { try { return proto.fromText(t).type; } catch (e) { return -1; } }), left: [...sar.A.sectors.values()].filter((s) => s.planned).length, n: sar.A.sectors.size };
    }""")
    assert sent['n'] == n and sent['left'] == 0, sent
    assert sent['types'][0] == 0x0a and sent['types'].count(0x08) == n, sent
    assert not errs, errs
    b.close()
srv.shutdown(); print('SEKTORY PLAN OK')
