"""iPad (1180×820, poziomo): podtytuł nagłówka nie wchodzi pod przyciski; chowanie panelu nie przesuwa mapy;
żółte granice sektorów w trybie nocnym; widoczne kręgi w trybie dziennym (13.12.2026). Demo akcji."""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(__file__); WWW = os.path.join(HERE, '..', 'www'); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8790), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    c = b.new_page(viewport={'width': 1180, 'height': 820}, device_scale_factor=1); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
    c.goto('http://127.0.0.1:8790/index.html'); c.wait_for_timeout(800)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()")
    c.wait_for_timeout(8000)
    c.evaluate("[...document.querySelectorAll('[data-go]')].find(x => x.dataset.go === 'lacznosc' && x.offsetParent).click()"); c.wait_for_timeout(1000)
    ov = c.evaluate("""() => { const h = document.querySelector('.dhead:not(.lk)'); if (!h) return 'brak'; const sub = h.querySelector('.row:first-child > .muted'), r = h.querySelector('.row:last-child');
      const a = sub.getBoundingClientRect(), q = r.getBoundingClientRect(); return { subR: a.right, rowL: q.left, clip: sub.scrollWidth > sub.clientWidth } }""")
    assert ov != 'brak' and ov['subR'] <= ov['rowL'] + 1, ov
    c.screenshot(path=f'{OUT}/ipad_lacznosc.png', clip={'x': 0, 'y': 0, 'width': 1180, 'height': 160})
    c.evaluate("[...document.querySelectorAll('[data-go]')].find(x => x.dataset.go === '@mapa' && x.offsetParent).click()"); c.wait_for_timeout(2500)
    # punkt mapy pod stałym miejscem ekranu (prawa część) przed i po schowaniu panelu
    probe = "() => { const el = document.querySelector('.leaflet-marker-icon .mkbase, .leaflet-marker-icon'); const all=[...document.querySelectorAll('.seclab')]; const t = all[0]; const r = t.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)] }"
    W = "() => document.getElementById('map').getBoundingClientRect().width"
    w0 = c.evaluate(W)
    before = c.evaluate(probe)
    c.click('#railHide'); c.wait_for_timeout(1200); after = c.evaluate(probe); w1 = c.evaluate(W)
    assert w1 > w0 + 100, (w0, w1)
    c.click('#railHide'); c.wait_for_timeout(1200); back = c.evaluate(probe)
    assert abs(before[0] - after[0]) <= 3 and abs(before[1] - after[1]) <= 3, (before, after)
    assert abs(before[0] - back[0]) <= 3, (before, back)
    c.screenshot(path=f'{OUT}/ipad_dzien.png')
    th0 = c.evaluate("document.documentElement.dataset.theme")
    c.click('.dhead [data-themetg]'); c.wait_for_timeout(2500)
    assert c.evaluate("document.documentElement.dataset.theme") != th0   # przełączenie trybu (start zależy od pory dnia)
    c.screenshot(path=f'{OUT}/ipad_noc.png')
    assert not errs, errs
    b.close()
print('IPAD OK', before, after, back, w0, w1)
