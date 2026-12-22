"""Warstwy z modelu wysokości (nachylenie, poziomice) na podstawionym kafelku Terrarium + własna warstwa KML + punkt dowódcy."""
import http.server, threading, functools, os, io
from PIL import Image
from playwright.sync_api import sync_playwright
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8767), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
# stok: wysokość rośnie z x (stromo po prawej), łagodnie w y
def tile():
    im = Image.new('RGB', (256, 256))
    px = im.load()
    for y in range(256):
        for x in range(256):
            e = 400 + (x ** 1.6) * 0.9 + y * 0.3 + 32768
            r = int(e // 256); g = int(e % 256); b = int((e - int(e)) * 256)
            px[x, y] = (r, g, b)
    b = io.BytesIO(); im.save(b, 'PNG'); return b.getvalue()
PNG = tile()
KML = '<?xml version="1.0"?><kml><Document><Placemark><name>DRA-R test</name><Polygon><outerBoundaryIs><LinearRing><coordinates>19.040,49.795 19.075,49.795 19.075,49.775 19.040,49.775 19.040,49.795</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Document></kml>'
errors = []
with sync_playwright() as p:
    br = p.chromium.launch(); pg = br.new_page(viewport={'width': 1194, 'height': 834})
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.route('https://s3.amazonaws.com/elevation-tiles-prod/**', lambda r: r.fulfill(status=200, content_type='image/png', body=PNG, headers={'Access-Control-Allow-Origin': '*'}))
    pg.route('https://tile.openstreetmap.org/**', lambda r: r.fulfill(status=404, body=''))
    pg.add_init_script("localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"'); localStorage.setItem('mesar.mapcfg', JSON.stringify({base:'none', over:['slope','contour']}));")
    pg.goto('http://127.0.0.1:8767/index.html'); pg.wait_for_timeout(600)
    pg.set_input_files('#ulFile', files=[{'name': 'strefy.kml', 'mimeType': 'application/vnd.google-earth.kml+xml', 'buffer': KML.encode()}])
    pg.wait_for_timeout(500)
    pg.click('[data-setcat=mapy]'); pg.wait_for_timeout(200)
    assert 'strefy · 1 obiektów' in pg.inner_text('#app'), 'brak własnej warstwy'
    pg.click('[data-setcat=radio]'); pg.evaluate("document.querySelector('#demoBtn').click()"); pg.click('[data-go=wywiad]'); pg.fill('#acName', 'Test warstw'); pg.click('#startBtn'); pg.wait_for_timeout(2500)
    pg.click('[data-mt="mapa:ptBtn"]'); pg.locator('#map').click(position={'x': 300, 'y': 300}); pg.wait_for_selector('#sheet')
    pg.click('#sheet [data-pk="2"]'); pg.fill('#ptName', 'Pustostan'); pg.click('#sheet [data-pr="100"]'); pg.click('#ptSave'); pg.wait_for_timeout(800)
    assert 'Pustostan' in pg.inner_text('#droneList'), 'brak punktu na liście'
    n = pg.evaluate("[...document.querySelectorAll('.leaflet-tile-container canvas')].length")
    painted = pg.evaluate("[...document.querySelectorAll('.leaflet-tile-container canvas')].some(c => { const d = c.getContext('2d').getImageData(0,0,256,256).data; for (let i=3;i<d.length;i+=4) if (d[i]) return true; return false; })")
    pg.screenshot(path=f'{OUT}/dowodca_warstwy_dem.png')
    assert n > 0 and painted, f'warstwy DEM nie narysowane ({n})'
    br.close()
srv.shutdown()
print('BŁĘDY', errors) if errors else print('dem OK')
