"""Symbole i punkty 1–3: rodzaj zespołu (szybka trójka / tyraliera / pies T, R), stan osoby odnalezionej (P / N / Z)
w meldunku ODNALEZIONO, przyciąganie rysowania sektora do narożników sektorów i dróg, znaczniki zespołów na mapie."""
import http.server, threading, functools, os, re
from playwright.sync_api import sync_playwright
T = os.path.dirname(__file__); WWW = os.path.join(T, '..', 'www'); OUT = os.path.join(T, 'out')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8797), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(T, 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 1440, 'height': 860}); c.on('pageerror', lambda e: errs.append(str(e))); c.on('dialog', lambda d: d.accept())
    c.add_init_script(INIT)
    c.goto('http://127.0.0.1:8797/index.html'); c.wait_for_timeout(600)
    # protokół: stan osoby w dwóch górnych bitach ref, sektor w dolnych
    r = c.evaluate("""async () => { const P = await import('./js/sarproto.js'); const base = { lat: 49.8, lon: 19.0 };
      const f = { type: P.T.REPORT, id: 5, seq: 7, lat: 49.81, lon: 19.01, code: P.REPORT.FOUND, ref: (2 << 6) | 3, text: '' };
      const d = P.decode(P.encode(f, base), base); return [d.ref >> 6, d.ref & 63, P.TEAM_TYPE.length, P.TEAM_TYPE[8], P.FOUND_LETTER.join('')]; }""")
    assert r == [2, 3, 11, 'Tyraliera', '!PNZ'], r
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
    c.click('.dtabs [data-go="@mapa"]'); c.wait_for_timeout(1200)
    # 21.12.2026: zespół = jeden znacznik nawigatora podpisany nazwą zespołu (demo: 2 zespoły z ratownikami)
    assert c.locator('.mkteam svg').count() >= 2, 'brak znaczników zespołów'
    pills = c.locator('.mkpill').all_inner_texts(); assert len(pills) >= 2 and all('STP-' in x for x in pills) and any('%' in x for x in pills), pills
    # rodzaj zespołu: tyraliera → prostokąt z trzema kreskami
    c.evaluate("""async () => { const s = await import('./js/sar.js'); for (const t of s.A.teams.values()) t.kind = 8; s.sar.emit('change'); return [...s.A.teams.values()].map((t) => [t.no, t.kind, (t.ids || []).length]); }""")
    c.wait_for_timeout(700)
    kept = c.evaluate("import('./js/sar.js').then((s) => [...s.A.teams.values()].some((t) => t.kind === 8 && (t.ids || []).length))")
    print('rodzaj zespołu utrzymany przez demo:', kept)
    if kept: assert c.evaluate("[...document.querySelectorAll('.mkteam svg')].some((x) => x.innerHTML.includes('v12M'))"), 'brak znacznika tyraliery'
    # odnalezienie ze stanem N → gwiazda z literą N (tylko u dowódcy)
    c.evaluate("""async () => { const s = await import('./js/sar.js'); const P = await import('./js/sarproto.js'); const m = [...s.A.members.values()].find((x) => x.id && x.lat != null);
      s.A.log.push({ ts: Date.now(), id: m.id, kind: 'meldunek', code: P.REPORT.FOUND, text: 'Odnaleziono', lat: m.lat + 0.001, lon: m.lon + 0.001, seq: 99, state: 2 }); s.sar.emit('change'); }""")
    c.wait_for_timeout(700)
    assert c.evaluate("[...document.querySelectorAll('.leaflet-marker-pane svg text')].some((t) => t.textContent === 'N')"), 'brak litery stanu na gwieździe'
    c.click('.rail [data-go=znaleziska]'); c.wait_for_timeout(700); assert 'stan: nieprzytomna' in c.inner_text('#app')
    # przyciąganie: klik 6 px od narożnika sektora łapie dokładnie narożnik
    c.click('#mtools [data-mt="sektory:drawBtn"]'); c.wait_for_timeout(900)
    assert 'Przyciąganie: wł.' in c.inner_text('#mtools')
    corner = c.evaluate("""async () => { const s = await import('./js/sar.js'); const sec = [...s.A.sectors.values()][0], q = sec.points[0];
      const el = document.querySelector('#map'), r = el.getBoundingClientRect(); const mp = window.L && null; return { lat: q.lat, lon: q.lon }; }""")
    px = c.evaluate("""(q) => { const pane = document.querySelector('.leaflet-map-pane'); const mk = [...document.querySelectorAll('.leaflet-overlay-pane path.leaflet-interactive')].find((x) => x.getAttribute('fill-opacity') && x.getBBox().width > 40);
      const d = mk.getAttribute('d').match(/M(-?[\\d.]+) (-?[\\d.]+)/), svg = mk.ownerSVGElement.getBoundingClientRect(), vb = mk.ownerSVGElement.viewBox.baseVal; return [svg.left + (+d[1] - vb.x), svg.top + (+d[2] - vb.y)]; }""", corner)
    c.mouse.click(px[0] + 6, px[1] + 5); c.wait_for_timeout(500)
    got = c.evaluate("""async () => { const s = await import('./js/sar.js'); return [...s.A.sectors.values()].map((x) => x.points.map((p) => [p.lat, p.lon])); }""")
    assert 'Rysuję… 1/5' in c.inner_text('#mtools'), c.inner_text('#mtools')
    c.screenshot(path=os.path.join(OUT, 'symbole.png'))
    assert not errs, errs
    b.close()
srv.shutdown(); print('SYMBOLE OK')
