"""Karta zadania zespołu do druku: przycisk w oknie zespołu, plik HTML z zadaniem, składem, szkicem sektorów i meldunkiem."""
import http.server, threading, functools, os, re
from playwright.sync_api import sync_playwright
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8793), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(os.path.dirname(__file__), 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 1440, 'height': 860}); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script(INIT)
    c.goto('http://127.0.0.1:8793/index.html'); c.wait_for_timeout(600)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
    html = c.evaluate("""async () => { const s = await import('./js/sar.js'); const e = await import('./js/export.js');
      const t = [...s.A.teams.values()].find((x) => s.teamSectors(x.no).length) || [...s.A.teams.values()][0]; let out = '';
      const orig = URL.createObjectURL; URL.createObjectURL = (b) => { b.text().then((x) => { window.__card = x; }); return orig(b); };
      await e.exportTeamCard({ team: t, secName: (n) => 'S-' + String(n).padStart(2, '0'), area: () => 12.34, lkp: null, unit: 'Jednostka testowa' });
      await new Promise((r) => setTimeout(r, 300)); return window.__card || ''; }""")
    assert 'karta zespołu' in html and 'Kto idzie' in html and '<svg' in html and 'Po powrocie' in html, html[:300]
    assert 'Osoba zaginiona' not in html and 'rysopis' not in html.lower()
    c.click('.dtabs [data-go=zespoly]'); c.wait_for_timeout(600)
    pg = b.new_page(viewport={'width': 900, 'height': 1250}); pg.set_content(html); pg.wait_for_timeout(300); pg.screenshot(path=os.path.join(OUT, 'karta_zespolu.png'), full_page=True)
    assert not errs, errs
    b.close()
srv.shutdown(); print('KARTA ZESPOŁU OK')
