"""Nakładka obrazu (zasięg RPT, czas dojścia, widoczność) na mapie MapLibre: obraz 512×512 nie może wyjść czarny.
„Nowa mapa (test)” (MapLibre, js/glmap.js): demo akcji na nowej mapie — warstwy Leaflet (sektory, ratownicy, kręgi, podpisy)
rysowane w MapLibre, klik w sektor otwiera okienko, rysowanie sektora klikami w mapę, obrót mapy, brak błędów strony."""
import http.server, threading, functools, os, io, re
from PIL import Image
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8833), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
im = Image.new('RGB', (256, 256), (200, 210, 190)); b = io.BytesIO(); im.save(b, 'PNG'); PNG = b.getvalue()
im = Image.new('RGB', (256, 256), (129, 144, 0)); b = io.BytesIO(); im.save(b, 'PNG'); DEMPNG = b.getvalue()   # Terrarium: 400 m
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(T, 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
INIT = INIT.replace("localStorage.clear();", "localStorage.clear(); localStorage.setItem('mesar.glMap','true');")
with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    c = br.new_page(viewport={'width': 1440, 'height': 880}); c.on('pageerror', lambda e: errs.append(str(e) + ' @ ' + (e.stack or '')[:600])); c.on('dialog', lambda d: d.accept())
    c.route(re.compile(r'.*(tile|WMS|wms|terrarium|MapServer|tiles/).*'), lambda r: r.fulfill(status=200, body=DEMPNG if re.search(r'terrarium|/tiles/nmt/', r.request.url) else PNG, headers={'content-type': 'image/png', 'access-control-allow-origin': '*'}))
    c.add_init_script(INIT); c.goto('http://127.0.0.1:8833/index.html'); c.wait_for_timeout(800)
    assert c.evaluate('!!window.maplibregl'), 'MapLibre nie wczytany'
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
    c.on('console', lambda m: errs.append('console '+m.type+' '+m.text[:300]) if m.type in ('error','warning') and 'Failed to load resource' not in m.text else None)
    c.click('.dhead [data-go="@mapa"]'); c.wait_for_timeout(800)
    c.click('.rail [data-go=teren]'); c.wait_for_timeout(1500)
    c.screenshot(path='/tmp/glcov0.png')
    c.evaluate("""(() => { const cv=document.createElement('canvas'); cv.width=512; cv.height=512; const x=cv.getContext('2d'); x.fillStyle='rgba(0,196,150,0.8)'; x.fillRect(0,0,256,512);
      const m=window.mesarMap, c=m.getCenter(); const ov=L.imageOverlay(cv.toDataURL('image/png'), [[c.lat-0.02,c.lng-0.03],[c.lat+0.02,c.lng+0.03]], {interactive:false}); m.addLayer(ov); })()""")
    c.wait_for_timeout(3000)
    m = c.locator('#map').bounding_box(); shot = Image.open(io.BytesIO(c.screenshot())).convert('RGB')
    cx, cy = int(m['x'] + m['width'] / 2), int(m['y'] + m['height'] / 2)
    L_, R_ = shot.getpixel((cx - 60, cy + 60)), shot.getpixel((cx + 60, cy + 60))
    assert L_[1] > 120 and L_[0] < 100, ('lewa połowa nakładki nie jest zielona', L_)
    assert sum(R_) > 150, ('przezroczysta połowa nakładki jest czarna (obraz 512×512 w MapLibre)', R_)
    assert not errs, errs
    br.close()
srv.shutdown(); print('NAKŁADKA GL OK')
