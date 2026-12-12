"""Wtyczka MeSAR do DJI Pilot 2 (etap 1): dowódca paruje aparaturę w panelu BSP (kod), „wtyczka” wysyła na serwer
telemetrię, punkt z dalmierza i samolot ADS-B → dron na mapie i w zapisie lotu, krzyżyk celu, samolot i alarm w „Wymaga uwagi”.
Serwer: lokalny `wrangler dev` (port 8787, uruchamiany przez test). Demo akcji, Full HD."""
import http.server, threading, functools, os, subprocess, time, json, urllib.request, tempfile, secrets
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(__file__); WWW = os.path.join(HERE, '..', 'www'); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
SRV = os.path.join(HERE, '..', '..', 'server'); API = 'http://127.0.0.1:8787'
wd = subprocess.Popen(['npx', 'wrangler', 'dev', '--port', '8787', '--ip', '127.0.0.1', '--persist-to', tempfile.mkdtemp()], cwd=SRV, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(90):
    try: urllib.request.urlopen(API + '/', timeout=1); break
    except Exception: time.sleep(1)
def req(path, body=None):
    r = urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None, headers={'content-type': 'application/json'}, method='POST' if body is not None else 'GET')
    try:
        with urllib.request.urlopen(r, timeout=10) as x: return x.status, x.read().decode()
    except urllib.error.HTTPError as e: return e.code, e.read().decode()
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8789), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
ROOM = 'ab' * 32
try:
    assert req('/plug?t=' + secrets.token_hex(8))[0] == 404, 'niesparowany kod powinien dać 404'
    assert req('/plug?t=xyz')[0] == 400
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
        c = b.new_page(viewport={'width': 1920, 'height': 1080}); c.on('pageerror', lambda e: errs.append(str(e)))
        c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); indexedDB.deleteDatabase('mesar-bsp'); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
        c.goto('http://127.0.0.1:8789/index.html'); c.wait_for_timeout(800)
        c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()")
        c.wait_for_timeout(8000)
        # łącze internetowe „włączone” na lokalny serwer (w demo nie ma prawdziwego pokoju, a odpytywanie trackerów jest wyłączone)
        c.evaluate("""async () => { const n = await import('./js/net.js'), u = await import('./js/util.js'); u.store.set('netUrl', '%s'); n.NS.state = 'on'; n.NS.room = '%s'; n.net.emit('change'); (await import('./js/ext.js')).setExtCmd(() => true); }""" % (API.replace('http', 'ws'), ROOM))
        c.evaluate("[...document.querySelectorAll('[data-go]')].find(x => x.dataset.go === '@mapa' && x.offsetParent).click()"); c.wait_for_timeout(1200)
        c.click('.rail [data-go="bsp"]'); c.wait_for_selector('#bside .bsptabs', timeout=8000)
        c.click('[data-btab="mapa"]'); c.wait_for_selector('#plAdd:not([disabled])', timeout=8000)
        c.fill('#plN', 'RC Plus 2 · BSP-2'); c.click('#plAdd'); c.wait_for_timeout(1500)
        code = c.evaluate("import('./js/plugin.js').then(m => (m.plugDevs()[0] || {}).t || '')")
        assert len(code) == 16, code
        assert 'czeka na wtyczkę' in c.inner_text('#bside')
        assert req('/plug?t=' + code) == (200, '{"ok":true}')
        # „wtyczka”: pozycja drona 300 m od bazy demo, punkt z dalmierza, samolot ADS-B z ostrzeżeniem
        base = c.evaluate("import('./js/sar.js').then(m => ({ lat: m.A.action.baseLat, lon: m.A.action.baseLon }))")
        lat, lon = base['lat'] + 0.0027, base['lon'] + 0.002
        pk = {'t': code.upper(), 'tel': {'lat': lat, 'lon': lon, 'alt': 640, 'h': 80, 'agl': 78, 'spd': 6.2, 'dir': 45, 'bat': 81, 'rcbat': 64, 'gp': -60, 'gy': 45, 'hfov': 61, 'vfov': 48, 'cam': 'ir', 'model': 'M4T', 'sn': '1581F6Q8X24B0001', 'fly': True, 'plat': base['lat'], 'plon': base['lon'], 'v': '0.1.0', 'evil': '<script>'},
              'laser': {'lat': lat + 0.001, 'lon': lon + 0.0005, 'alt': 560, 'dist': 140},
              'adsb': [{'icao': '48AE21', 'cs': 'SP-HXB', 'lat': lat + 0.01, 'lon': lon - 0.01, 'alt': 450, 'hd': 120, 'lvl': 3, 'dist': 1400, 'ralt': -190}]}
        st, tx = req('/plug', pk); assert st == 200, (st, tx)
        assert req('/plug', {'t': code, 'tel': 'x' * 9000})[0] == 413
        for _ in range(30):
            if c.evaluate("import('./js/drones.js').then(m => [...m.DR.list.values()].some(d => d.mac.startsWith('PLG') && d.src === 'dji'))"): break
            c.wait_for_timeout(500)
        else: raise AssertionError('dron z wtyczki nie dotarł ' + json.dumps(c.evaluate("Promise.all([import('./js/ext.js'), import('./js/net.js')]).then(([e, n]) => ({ l: [...e.EXT.list.values()], err: e.EXT.err, at: e.EXT.at, st: n.NS.state, h: n.netHttp() }))")))
        d = c.evaluate("import('./js/drones.js').then(m => { const d = [...m.DR.list.values()].find(d => d.mac.startsWith('PLG')); return { id: d.id, bat: d.bat, cam: d.cam, model: d.model, agl: d.agl, hfov: d.hfov } })")
        assert d == {'id': 'RC Plus 2 · BSP-2', 'bat': 81, 'cam': 'ir', 'model': 'M4T', 'agl': 78, 'hfov': 61}, d
        c.wait_for_timeout(3500)
        side = c.inner_text('#bside')
        assert 'dron w powietrzu' in side and 'aparatura 64%' in side and 'dalmierz:' in side and 'wtyczka 0.1.0' in side, side[-800:]
        att = c.evaluate("import('./js/plugin.js').then(m => m.adsbAlerts().map(a => a.cs))"); assert att == ['SP-HXB'], att
        c.screenshot(path=f'{OUT}/wtyczka_bsp.png')
        # „Wymaga uwagi” na mapie głównej: samolot na górze listy
        c.evaluate("[...document.querySelectorAll('[data-go]')].find(x => x.dataset.go === '@mapa' && x.offsetParent).click()"); c.wait_for_timeout(1500)
        c.evaluate("[...document.querySelectorAll('.rail [data-go]')].find(x => x.dataset.go === 'mapa' || x.dataset.go === 'ludzie')?.click()"); c.wait_for_timeout(1200)
        first = c.evaluate("(document.querySelector('#attn .attn b') || {}).textContent || ''")
        assert 'Samolot blisko drona RC Plus 2' in first, first
        c.screenshot(path=f'{OUT}/wtyczka_uwaga.png')
        c.click('#attn [data-adack]'); c.wait_for_timeout(500)
        assert 'Samolot blisko' not in c.inner_text('#attn')
        # usunięcie aparatury → serwer zapomina kod
        c.click('.rail [data-go="bsp"]'); c.wait_for_selector('[data-pldel]', timeout=5000); c.click('[data-pldel]')
        try: c.wait_for_selector('.mdlgb [data-yes]', timeout=1500); c.click('.mdlgb [data-yes]')
        except Exception: pass
        c.wait_for_timeout(1500)
        assert req('/plug?t=' + code)[0] == 404, 'kod po usunięciu nadal działa'
        assert not errs, errs
        b.close()
    print('OK wtyczka')
finally:
    wd.terminate()
