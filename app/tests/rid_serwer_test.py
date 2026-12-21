"""Odbiornik Remote ID na serwerze bazy: udawany ESP32 na pty → radio.py → agent panelu → zakładka w przeglądarce → aplikacja dowódcy."""
import http.server, importlib.util, json, os, pty, sys, tempfile, threading, time, tty, urllib.request, urllib.error
HERE = os.path.dirname(os.path.abspath(__file__)); SB = os.path.join(HERE, '..', '..', 'serwer-bazy'); OUT = os.path.join(HERE, 'out')
T = tempfile.mkdtemp(); PORT = 19203
m, s = pty.openpty(); tty.setraw(m); tty.setraw(s)
m2, s2 = pty.openpty(); tty.setraw(m2); tty.setraw(s2)      # drugie urządzenie: nie jest odbiornikiem
os.makedirs(T + '/by-id'); os.symlink(os.ttyname(s2), T + '/by-id/usb-1a86_USB_Serial-if00-port0'); os.symlink(os.ttyname(s), T + '/by-id/usb-Espressif_USB_JTAG_serial_debug_unit_AA-if00')
os.environ.update(MESAR_DATA=T, MESAR_BYID=T + '/by-id', MESAR_RADIO_PORT=str(PORT), MESAR_RID_KAT=T, MESAR_RID_CZEKAJ='2', MESAR_RPT_CO='9999')
def mod(n, p):
    sp = importlib.util.spec_from_file_location(n, p); x = importlib.util.module_from_spec(sp); sp.loader.exec_module(x); return x
R = mod('radio', SB + '/radio/radio.py'); threading.Thread(target=R.main, daemon=True).start()
def j(p, b=None):
    q = urllib.request.Request(f'http://127.0.0.1:{PORT}{p}', data=json.dumps(b).encode() if b is not None else None)
    with urllib.request.urlopen(q, timeout=5) as r: return json.load(r)
time.sleep(0.5); R.RPT['gps'] = {'fix': True, 'lat': 49.8198, 'lon': 18.99, 'wys': 359, 'sat': 8, 'wiek': 0}
run = [True]; h = [80]
def esp():
    t = 0
    while run[0]:
        t += 1; L = []
        if t % 3 == 1: L.append({'t': 'hb', 'n': 2, 'ch': 6, 'up': t, 'w': [14, 3, 5, 2, 4, 31, 6, 2, 9, 3, 22, 4, 2], 'fr': [t * 2, t, 3], 'v': '0.2.0'})
        L.append({'t': 'rid', 'mac': 'A1B2C3D4E5F6', 'id': '1581F5FKD23A0012', 'op': 'POL12345', 'src': 'wifi', 'rssi': -61, 'lat': 49.8235 + t * 1e-4, 'lon': 18.985, 'alt': 440, 'h': h[0], 'spd': 6.5, 'dir': 10, 'plat': 49.8215, 'plon': 18.984})
        L.append({'t': 'rid', 'mac': '0A0B0C0D0E0F', 'id': '<img src=x onerror=alert(1)>'[:20], 'src': 'ble', 'rssi': -88})
        for x in L: os.write(m, (json.dumps(x) + '\r\n').encode())
        os.write(m, b'smieci {\n{"t":"rid","mac":"zly"}\n{"t":"rid","mac":"FFFFFFFFFFFF","lat":1e999,"lon":"x"}\n')
        time.sleep(0.4)
threading.Thread(target=esp, daemon=True).start()
for _ in range(60):
    d = j('/wewn/rid')
    if d['jest'] and len(d['drony']) >= 2: break
    time.sleep(0.3)
assert d['jest'] and d['hb']['v'] == '0.2.0' and os.path.realpath(d['dev']) == os.ttyname(s), d
assert j('/radio/stan')['rid']['jest']
ap = j('/radio/rid'); assert [x['mac'] for x in ap['drony']] == ['A1B2C3D4E5F6'], ap      # bez pozycji nie idzie do aplikacji
j('/wewn/rid-ust', {'klucz': '1581F5FKD23A0012', 'nazwa': 'BSP-1 Mavic', 'czyj': 'nasz'})
assert j('/radio/rid')['drony'][0]['nazwa'] == 'BSP-1 Mavic'
try: j('/wewn/rid-ust', {'klucz': 'x', 'czyj': 'zly'}); raise SystemExit('przyjął złe oznaczenie')
except urllib.error.HTTPError as e: assert e.code == 400
hi = j('/wewn/rid-historia'); assert any(p['nazwa'] == 'BSP-1 Mavic' for p in hi), hi
csv = j('/wewn/rid-csv?dzien=' + d['dni'][0] if d['dni'] else '/wewn/rid-csv?dzien=' + time.strftime('%Y-%m-%d'))['csv']; assert '1581F5FKD23A0012' in csv
print('SERWER RID OK')

# panel: prawdziwy agent z podstawionym mesarctl (udawany stan)
A = mod('agent', SB + '/panel/agent.py'); A.SECRET = 'x'
STAN = {'host': 'test', 'nazwa': 'Serwer bazy', 'czas': int(time.time()), 'uptime_s': 9, 'cpu': 3, 'load': .1, 'rdzenie': 4, 'temp': 40, 'ram': {'razem': 8e9, 'uzyte': 2e9}, 'dyski': [{'razem': 1e11, 'uzyte': 1e10}], 'uslugi': [],
        'urzadzenia': [{'nazwa': 'rid', 'opis': 'Odbiornik Remote ID', 'jest': False, 'cel': ''}], 'usb': [], 'gps': {}, 'kafle': None, 'ups': {}, 'siec': {'adresy': ['10.10.0.10'], 'internet_ms': 20}, 'runner': {}, 'tunel': False, 'tls': None, 'akcja': False,
        'wersja': {'sha': 'abc', 'kiedy': ''}, 'prosby': [], 'kopie': [], 'ekrany': [], 'konta': {}, 'radia': {}, 'radia_log': [], 'fw': {'pliki': {}, 'wgrane': {}}}
A.stan = lambda: json.dumps({**STAN, 'most': R.stan(True)})
_r = A.radio
def radio(path, body=None, timeout=15):
    q = urllib.request.Request(f'http://127.0.0.1:{PORT}' + path, data=json.dumps(body).encode() if body is not None else None)
    try:
        with urllib.request.urlopen(q, timeout=5) as r: return r.status, r.read()
    except urllib.error.HTTPError as e: return e.code, e.read()
A.radio = radio
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 19204), A.H); srv.daemon_threads = True; threading.Thread(target=srv.serve_forever, daemon=True).start()
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_context(viewport={'width': 1920, 'height': 1080}, extra_http_headers={'X-Mesar-Panel': 'x'}); g = c.new_page()
    g.on('pageerror', lambda e: errs.append(str(e))); g.on('dialog', lambda x: errs.append('okno: ' + x.message))
    g.goto('http://127.0.0.1:19204/admin/#Odbiornik%20Remote%20ID'); g.wait_for_selector('#ridTab table', timeout=15000)
    t = g.inner_text('#ridRoot'); assert '1581F5FKD23A0012' in t and 'brak pozycji GPS bazy' not in t and 'bez pozycji' in t and 'W powietrzu 3' in t, t[:900]
    assert 'Odbiornik dronów' in g.locator('#schIn .on').inner_text()
    mapa = g.evaluate("() => { window.__m = document.querySelector('#ridMap'); return !!window.__m._leaflet_id; }"); assert mapa
    h[0] = 131; g.wait_for_function("document.querySelector('#ridAlert').innerText.includes('Powyżej 120 m')", timeout=9000)
    g.select_option('[data-rc="1581F5FKD23A0012"]', 'obcy'); g.wait_for_timeout(2500)
    assert j('/radio/rid')['drony'][0]['czyj'] == 'obcy' and j('/radio/rid')['drony'][0]['nazwa'] == 'BSP-1 Mavic'
    g.wait_for_timeout(5500); assert g.evaluate("window.__m === document.querySelector('#ridMap')"), 'mapa przebudowana'
    g.screenshot(path=OUT + '/rid_panel.png', full_page=False)
    g.click('#ridSym'); g.wait_for_timeout(2500); assert 'SYMULACJA' in g.inner_text('#ridAlert'); g.screenshot(path=OUT + '/rid_sym.png'); g.click('#ridSym')
    assert len(j('/wewn/rid')['drony']) == 3, 'symulacja trafiła na serwer'
    g.evaluate("location.hash = 'Urządzenia'"); g.wait_for_timeout(800); assert 'MeSAR-RID 0.2.0' in g.inner_text('#view')
    g.evaluate("location.hash = 'Odbiornik Remote ID'"); g.wait_for_selector('#ridMap .leaflet-pane', state='attached')
    g.set_viewport_size({'width': 390, 'height': 844}); g.wait_for_timeout(2500); g.screenshot(path=OUT + '/rid_tel.png')
    assert g.evaluate("document.documentElement.scrollWidth <= innerWidth"), 'telefon: strona szersza niż ekran'
    # aplikacja dowódcy: ten sam kod co na serwerze bazy, /radio/* z prawdziwego radio.py
    www = os.path.join(HERE, '..', 'www')
    class W(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k): super().__init__(*a, directory=www, **k)
        def log_message(self, *a): pass
        def handle_error(self, *a): pass
        def do_GET(self):
            if self.path.startswith('/radio/') and 'strumien' not in self.path:
                k, x = radio(self.path); self.send_response(k); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(x))); self.end_headers(); self.wfile.write(x); return
            super().do_GET()
    w = http.server.ThreadingHTTPServer(('127.0.0.1', 19205), W); w.daemon_threads = True; threading.Thread(target=w.serve_forever, daemon=True).start()
    a = b.new_page(viewport={'width': 1920, 'height': 1080}); a.on('pageerror', lambda e: errs.append('app ' + str(e)))
    a.add_init_script("localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');")
    a.goto('http://127.0.0.1:19205/index.html')
    def czekaj(js, sek):
        for _ in range(sek * 2):
            if a.evaluate(js): return
            a.wait_for_timeout(500)
        raise AssertionError('nie doczekałem: ' + js)
    czekaj("async () => { const d = await import('./js/drones.js'); return d.DR.via === 'serwer' && d.activeDrones().length === 1 && d.droneName([...d.DR.list.values()][0]) === 'BSP-1 Mavic'; }", 40)
    a.wait_for_timeout(1500); assert 'Otwórz panel serwera — odbiornik dronów' in a.inner_text('#app')
    a.screenshot(path=OUT + "/rid_app.png")
    a.get_by_text('Mapa', exact=True).first.click(); a.wait_for_timeout(4000); a.screenshot(path=OUT + '/rid_app_mapa.png')
    assert 'BSP-1 Mavic · obcy' in a.inner_text('#map'), a.inner_text('#map')[:300]
    g.evaluate("location.hash = 'Przegląd'"); g.wait_for_timeout(700); assert 'GPS bazy' in g.inner_text('#hDots'), g.inner_text('#hDots')
    run[0] = False; os.close(m)                          # odłączony odbiornik
    czekaj("async () => (await import('./js/drones.js')).DR.state === 'off'", 30)
    assert not errs, errs
print('PANEL I APLIKACJA RID OK')
os._exit(0)
