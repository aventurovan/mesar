"""Bezpieczeństwo: znaczniki HTML w nazwach i treściach z radia, internetu i formularzy nie mogą zadziałać w żadnym widoku dowódcy ani na ekranie TV (22.12.2026)."""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(HERE, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=WWW)); srv.daemon_threads = True; threading.Thread(target=srv.serve_forever, daemon=True).start()
U = f'http://127.0.0.1:{srv.server_address[1]}'
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    x = b.new_context(viewport={'width': 1920, 'height': 1080}); c = x.new_page(); c.on('pageerror', lambda e: errs.append(str(e)))
    x.add_init_script("window.__xss = []; new MutationObserver(() => document.querySelectorAll('xss').forEach((e) => { if (!e.__z) { e.__z = 1; window.__xss.push((e.parentElement ? e.parentElement.outerHTML : '').slice(0, 160)); } })).observe(document, { childList: true, subtree: true });")
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear();localStorage.setItem('mesar.roleChosen','true');localStorage.setItem('mesar.myId','0');}")
    c.goto(U + '/index.html'); c.wait_for_timeout(900)
    go = lambda k: c.evaluate("(k) => { const e = [...document.querySelectorAll('[data-go]')].filter((x) => x.dataset.go === k); const q = e.find((x) => x.offsetParent) || e[0]; if (q) q.click(); return !!q; }", k)
    go('ustawienia'); c.wait_for_timeout(300); c.evaluate("(document.querySelector('#fullDemoBtn') || document.querySelector('#demoBtn')).click()"); c.wait_for_timeout(9000)
    n = c.evaluate("""async () => { const S = await import('./js/sar.js'), P = await import('./js/sarproto.js'), G = await import('./js/guests.js'), D = await import('./js/drones.js'); const A = S.A, B = '"><xss>x</xss>'; let n = 0;
      const base = { lat: A.action.baseLat, lon: A.action.baseLon };
      S.onText(B, P.toText({ type: P.T.HELLO, id: 91, seq: 901, team: 0, flags: 2, tag: 391, name: '<xss>a' }, base));            // prawdziwą drogą z radia
      const zatruj = (o, gl = 0) => { if (!o || typeof o !== 'object' || gl > 4) return; for (const k of Object.keys(o)) { const v = o[k];
        if (typeof v === 'string' && /^(name|nm|text|txt|note|desc|label|goal|title|phone|unit|holder|by|who|model|info|opis|kto|task|team|msg|from|callsign)$/.test(k) && isNaN(+v || NaN)) { o[k] = v.slice(0, 20) + B; n++; } else if (v instanceof Map) v.forEach((w) => zatruj(w, gl + 1)); else if (typeof v === 'object') zatruj(v, gl + 1); } };
      for (const k of Object.keys(A)) { const v = A[k]; if (v instanceof Map) v.forEach((w) => zatruj(w)); else zatruj(v); } zatruj(G.GS); if (D.DR) zatruj(D.DR);
      const r = JSON.parse(localStorage.getItem('mesar.roster') || '{}'); for (const k in r) { if (typeof r[k] === 'string') r[k] = 'Jan' + B; else zatruj(r[k]); } localStorage.setItem('mesar.roster', JSON.stringify(r));
      const w = JSON.parse(localStorage.getItem('mesar.wywiad') || '{}'); return n; }""")
    assert n > 20, n
    for k in ['pulpit', 'wywiad', 'plan', '@mapa', 'mapa', 'sektory', 'znaleziska', 'pokrycie', 'cele', 'bsp', 'teren', 'pogoda', 'dziennik', 'zespoly', 'zadania', 'lacznosc', 'warunki', 'akcje', 'ustawienia']:
        if not go(k): go('@mapa'); c.wait_for_timeout(500); go(k)
        c.wait_for_timeout(900)
        z = c.evaluate("window.__xss"); assert not z, (k, z[:3])
    go('zespoly'); c.wait_for_timeout(900)
    for i in range(c.locator('.ztools .ztool').count()):
        c.evaluate("(i) => document.querySelectorAll('.ztools .ztool')[i]?.click()", i); c.wait_for_timeout(500); assert not c.evaluate("window.__xss"), ('narzędzie', i, c.evaluate("window.__xss")[:3])
    for i in range(c.locator('[data-zsel]').count()):
        c.evaluate("(i) => document.querySelectorAll('[data-zsel]')[i]?.click()", i); c.wait_for_timeout(500); assert not c.evaluate("window.__xss"), ('zespół', i, c.evaluate("window.__xss")[:3])
    c.evaluate("document.querySelectorAll('.sheet, #sheet').forEach((e) => e.remove())"); go('zespoly'); c.wait_for_timeout(800); c.evaluate("document.querySelector('.ztools [data-ext=ekr]')?.click()"); c.wait_for_timeout(400)
    with x.expect_page() as pi: c.evaluate("document.querySelector('[data-scrwin=\"podzial\"]').click()") if c.locator('[data-scrwin="podzial"]').count() else c.evaluate("document.querySelector('[data-scrwin]').click()")
    e = pi.value; e.wait_for_timeout(5000)
    for v in ('mapa', 'tablica', 'podzial', 'drony'):
        e.evaluate("(v) => { location.hash = location.hash.replace(/r=[a-z]+/, 'r=' + v); location.reload(); }", v); e.wait_for_timeout(4000); assert not e.evaluate("window.__xss"), ('ekran', v, e.evaluate("window.__xss")[:3])
    print('błędy JS:', errs[:3]); b.close()
print('XSS OK: pól z wstrzykniętym HTML', n)
