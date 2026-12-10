"""Dron z pełną telemetrią (DJI przez serwer bazy, w demo symulowany): etykieta, kadr kamery, obszar obejrzany, pokrycie,
okno obrazu z kamery, punkt z obrazu i dron w 3D. Demo akcji na laptopie Full HD."""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out'); os.makedirs(OUT, exist_ok=True)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8781), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    c = b.new_page(viewport={'width': 1920, 'height': 1080}); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.glMap','true'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
    c.goto('http://127.0.0.1:8781/index.html'); c.wait_for_timeout(800)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()")
    c.wait_for_timeout(9000)
    c.evaluate("[...document.querySelectorAll('[data-go]')].find(x => x.dataset.go === '@mapa' && x.offsetParent).click()")
    c.wait_for_selector('#drCam canvas', timeout=30000)
    c.wait_for_timeout(6000)
    st = c.evaluate("""async () => { const m = await import('./js/drones.js'); const d = m.DR.list.get('D1D0C3M4TD01');
      return d ? { agl: d.agl, gp: d.gp, cov: (d.cov || []).length, bat: d.bat } : null; }""")
    assert st and st['agl'] == 120 and st['cov'] >= 2, f'brak telemetrii DJI albo obszaru obejrzanego: {st}'
    lbl = c.inner_text('.drlbl.dji')
    assert '▽ 120 m' in lbl and '%' in lbl, 'etykieta drona: ' + lbl
    side = c.inner_text('#app').lower()
    assert 'termowizja' in side, 'brak opisu kamery w panelu'
    has = c.evaluate("(() => { const g = window.mesarMap && window.mesarMap.gl; return !!(g && g.getLayer('dr-fp') && g.getSource('dr-fp').serialize().data.features.length); })()")
    assert has, 'brak kadru kamery na mapie MapLibre'
    # punkt ciepła w środku kadru → widać go w obrazie, klik w obraz otwiera nowy punkt
    c.evaluate("""async () => { const v = await import('./js/dronview.js'), m = await import('./js/drones.js'); const d = m.DR.list.get('D1D0C3M4TD01');
      const g = v.groundAt(d, 0, -0.2); v.camState.heat = [{ lat: g[0], lon: g[1] }]; }""")
    c.wait_for_function("window.__drv = import('./js/dronview.js'), true")
    h = c.wait_for_function("(() => { const e = document.querySelector('#drCam .box'); return e && e.style.display === 'block' && { x: parseFloat(e.style.left) + 17, y: parseFloat(e.style.top) + 17 - document.querySelector('#drCam canvas').offsetTop }; })()", timeout=8000).json_value()
    c.screenshot(path=f'{OUT}/dron_kamera.png')
    box = c.locator('#drCam canvas').bounding_box()
    c.mouse.click(box['x'] + h['x'], box['y'] + h['y']); c.wait_for_selector('#ptSave', timeout=5000)
    c.click('#ptSave'); c.wait_for_timeout(800)
    assert c.evaluate("JSON.parse(localStorage.getItem('mesar.points')).some(([, p]) => p.kind === 7)"), 'punkt z kamery nie zapisany'
    # 3D: bryła drona nad terenem
    c.evaluate("window.mesarMap.set3D(true)"); c.wait_for_timeout(3500)
    n3 = c.evaluate("window.mesarMap.gl.getSource('dr-3d').serialize().data.features.length")
    assert n3 == 8, f'brak drona w 3D: {n3}'
    c.screenshot(path=f'{OUT}/dron_3d.png')
    assert not errs, errs
srv.shutdown(); print('DRON OK')
