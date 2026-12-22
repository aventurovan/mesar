"""Dowódca: Ctrl + klik zaznacza kilka sektorów (przydział zespołu, usuwanie), po usunięciu widok mapy zostaje;
okno potwierdzenia w stylu aplikacji (bez systemowego confirm); okienko ratownika po kliknięciu na mapie."""
import http.server, threading, functools, os, re
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8844), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(T, 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
SEC = """(no) => import('./js/sar.js').then(({ A }) => { const s = A.sectors.get(no); const la0 = s.points.reduce((a,p)=>a+p.lat,0)/s.points.length, lo0 = s.points.reduce((a,p)=>a+p.lon,0)/s.points.length, la = la0 * 0.6 + s.points[0].lat * 0.4, lo = lo0 * 0.6 + s.points[0].lon * 0.4;   // obok środka (tam bywają znaczniki ratowników)
  const p = window.mesarMap.latLngToContainerPoint([la, lo]), r = document.getElementById('map').getBoundingClientRect(); return [r.left + p.x, r.top + p.y]; })"""
with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    c = br.new_page(viewport={'width': 1920, 'height': 1080}); errs = []; sysdlg = []
    c.on('pageerror', lambda e: errs.append(str(e))); c.on('dialog', lambda d: (sysdlg.append(d.message), d.accept()))
    c.route(re.compile(r'.*(tile|WMS|wms|terrarium|MapServer|tiles/).*'), lambda r: r.fulfill(status=204))
    c.add_init_script((INIT.replace("localStorage.clear();", "localStorage.clear(); localStorage.setItem('mesar.glMap','true');") if os.environ.get('GL') else INIT) + "; window.__mesarRealDialog = true;"); c.goto('http://127.0.0.1:8844/index.html'); c.wait_for_timeout(800)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
    c.click('[data-go="@mapa"]'); c.wait_for_timeout(1200)
    nos = c.evaluate("import('./js/sar.js').then(({ A }) => [...A.sectors.keys()].sort((a,b)=>a-b))")
    assert len(nos) >= 2, nos
    # okienko ratownika
    mk = c.evaluate("""import('./js/sar.js').then(({ A }) => { const m = [...A.members.values()].find((x) => x.id > 0 && x.lat != null); const p = window.mesarMap.latLngToContainerPoint([m.lat, m.lon]); const r = document.getElementById('map').getBoundingClientRect(); return [m.id, r.left + p.x, r.top + p.y]; })""")
    bx = c.evaluate("(() => { const e = document.querySelector('#map [data-mid]'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()")
    assert bx, 'znaczniki ratowników nieklikalne'
    c.mouse.click(*bx); c.wait_for_timeout(500)
    txt = c.inner_text('.secpop'); assert 'Sektor' in txt and ('Łączność' in txt and 'Skład' in txt or 'Kontakt radio' in txt and 'Bateria' in txt), txt   # znacznik zespołu albo pojedynczego ratownika
    c.screenshot(path=os.path.join(T, 'out', 'ratownik_okienko' + ('_gl' if os.environ.get('GL') else '') + '.png'))
    bg = c.evaluate("(() => { const e = document.querySelector('.maplibregl-popup-content, .leaflet-popup-content-wrapper'); return getComputedStyle(e).backgroundColor; })()")
    assert bg not in ('rgb(255, 255, 255)',) or c.evaluate("document.documentElement.dataset.theme") == 'dzien', bg
    c.keyboard.press('Escape'); c.evaluate("window.mesarMap.closePopup()")
    # Ctrl + klik: dwa sektory
    for no in nos[:2]:
        xy = c.evaluate(SEC, no); c.keyboard.down('Control'); c.mouse.click(*xy); c.keyboard.up('Control'); c.wait_for_timeout(400)
    assert c.query_selector('#secMulti'), 'brak paska zaznaczenia'
    assert 'Zaznaczone:' in c.inner_text('#secMulti') and '2 sekt.' in c.inner_text('#secMulti'), (nos, c.inner_text('#secMulti'))
    c.screenshot(path=os.path.join(T, 'out', 'sektory_zaznaczone.png'))
    t = c.query_selector_all('#secMulti [data-smteam]')[0].get_attribute('data-smteam')
    c.click(f'#secMulti [data-smteam="{t}"]'); c.wait_for_timeout(500)
    assert c.evaluate(f"import('./js/sar.js').then(({{ A }}) => [{nos[0]}, {nos[1]}].every((n) => A.sectors.get(n).team === {t}))")
    # usuwanie z oknem w stylu aplikacji; widok zostaje
    c.evaluate("window.mesarMap.setView([49.79, 19.05], 16, { animate: false })"); c.wait_for_timeout(300)
    for no in nos[:2]:
        xy = c.evaluate(SEC, no); c.keyboard.down('Control'); c.mouse.click(*xy); c.keyboard.up('Control'); c.wait_for_timeout(300)
    v0 = c.evaluate("[window.mesarMap.getCenter().lat, window.mesarMap.getCenter().lng, window.mesarMap.getZoom()]")
    c.click('#secMulti [data-smdel]'); c.wait_for_timeout(300)
    assert c.query_selector('#mdlg'), 'brak okna potwierdzenia'
    c.screenshot(path=os.path.join(T, 'out', 'okno_potwierdzenia.png'))
    c.click('#mdlg [data-yes]'); c.wait_for_timeout(1500)
    left = c.evaluate("import('./js/sar.js').then(({ A }) => [...A.sectors.keys()])")
    assert nos[0] not in left and nos[1] not in left, left
    v1 = c.evaluate("[window.mesarMap.getCenter().lat, window.mesarMap.getCenter().lng, window.mesarMap.getZoom()]")
    assert abs(v0[0] - v1[0]) < 1e-6 and abs(v0[1] - v1[1]) < 1e-6 and v0[2] == v1[2], (v0, v1)
    # Esc w oknie = anuluj
    c.evaluate("import('./js/dialog.js').then((d) => { window.__r = 'x'; d.askConfirm('Usunąć coś?').then((v) => { window.__r = v; }); })"); c.wait_for_timeout(200)
    c.keyboard.press('Escape'); c.wait_for_timeout(200); assert c.evaluate("window.__r") is False
    assert not sysdlg, sysdlg
    assert not errs, errs
    print('OK zaznaczanie sektorów, okno potwierdzenia, okienko ratownika')
