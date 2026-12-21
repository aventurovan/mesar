"""Aplikacja dowódcy na serwerze bazy: radio przez most radiowy (bez USB i Bluetooth), Łączność = informacje o companionie i przekaźniku,
lista „przekaźnik słyszy”. Poza serwerem bazy (brak /radio/stan) — stary układ z przyciskami łączenia."""
import functools, http.server, importlib.util, json, os, pty, struct, tempfile, threading, time, tty, urllib.request
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(HERE, '..', 'www'); SB = os.path.join(HERE, '..', '..', 'serwer-bazy')
T = tempfile.mkdtemp(); RP = 19113
os.environ.update(MESAR_DATA=T, MESAR_BYID=T + '/brak', MESAR_RADIO_PORT=str(RP), MESAR_RPT_CO='1')
def para():
    m, s = pty.openpty(); tty.setraw(m); tty.setraw(s); return m, os.ttyname(s)
ODP = {'sar heard 0': 'H 2|Paweł;3;-18;-97;12;40|Sylwia;7;22;-71;3;8', 'sar gps': 'GPS: fix TAK, 49.819800,18.990040, wys 359 m, sat 5, wiek 0 s, zdania 9, bledy 0, czas 1797785700', 'neighbors': 'A1B2C3D4:120:8'}
def rpt(m):
    buf = b''
    while True:
        try: d = os.read(m, 256)
        except OSError: return
        buf += d
        while b'\r' in buf:
            line, buf = buf.split(b'\r', 1); c = line.decode().strip()
            if c: os.write(m, (c + '\n  -> ' + ODP.get(c, 'Unknown command') + '\n').encode())
CMDS = []
def comp(m):
    buf = b''
    def wyslij(p): os.write(m, b'>' + struct.pack('<H', len(p)) + p)
    while True:
        try: d = os.read(m, 256)
        except OSError: return
        buf += d
        while True:
            i = buf.find(b'<')
            if i < 0 or len(buf) < i + 3: break
            n = struct.unpack('<H', buf[i + 1:i + 3])[0]
            if len(buf) < i + 3 + n: break
            p, buf = buf[i + 3:i + 3 + n], buf[i + 3 + n:]; CMDS.append(p[0])
            if p[0] == 22: wyslij(bytes([13, 9, 50, 8]) + struct.pack('<I', 123456) + b'20 Dec 2026\0' + b'RAK 11310'.ljust(40, b'\0') + b'v1.19.0-sar0.15.1'.ljust(20, b'\0') + bytes([0, 0]))
            elif p[0] == 1: wyslij(bytes([5, 1, 22, 22]) + bytes(range(32)) + struct.pack('<ii', 0, 0) + bytes([0, 0, 0, 0]) + struct.pack('<II', 869618, 62500) + bytes([6, 5]) + 'Baza GPR'.encode())
            elif p[0] == 20: wyslij(bytes([12]) + struct.pack('<HII', 4200, 120, 1400))
            else: wyslij(bytes([1, 2]))       # reszta: ERR (nieobsługiwane w symulatorze)
m1, d1 = para(); m2, d2 = para()
threading.Thread(target=rpt, args=(m1,), daemon=True).start(); threading.Thread(target=comp, args=(m2,), daemon=True).start()
json.dump({'czas': int(time.time()), 'radia': [
    {'dev': d1, 'sn': 'E66AAAA1', 'rola': 'przekaźnik', 'nazwa': 'RPT Wóz', 'fw_mesar': '0.5.2', 'wersja': 'v1.19.0', 'freq': '869.618', 'bw': '62.5', 'sf': '6', 'cr': '5', 'moc': '22 dBm', 'zegar': '17:10 - 20/12/2026 UTC', 'stat': {'noise_floor': -112, 'last_rssi': -71, 'last_snr': 5.5, 'recv': 10, 'sent': 4}},
    {'dev': d2, 'sn': 'E66BBBB2', 'rola': 'companion', 'nazwa': 'Baza GPR', 'fw_mesar': '0.15.1', 'wersja': 'v1.19.0-sar0.15.1', 'freq': '869.618', 'bw': '62.5', 'sf': '6'}]}, open(T + '/radia.json', 'w'))
open(T + '/radia.lock', 'w').close()
spec = importlib.util.spec_from_file_location('radio', os.path.join(SB, 'radio', 'radio.py')); R = importlib.util.module_from_spec(spec); spec.loader.exec_module(R)
threading.Thread(target=R.main, daemon=True).start()
class Q(http.server.SimpleHTTPRequestHandler):
    most = True
    protocol_version = 'HTTP/1.0'
    def log_message(self, *a): pass
    def fwd(self, body=None):
        try:
            r = urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{RP}{self.path}', data=body, headers={'Content-Type': 'application/json'} if body else {}), timeout=120)
        except urllib.error.HTTPError as e: r = e
        self.send_response(r.status if hasattr(r, 'status') else r.code); self.send_header('Content-Type', r.headers.get('Content-Type', 'application/json')); self.end_headers()
        try:
            while True:
                d = r.read1(4096) if hasattr(r, 'read1') else r.read()
                if not d: break
                self.wfile.write(d); self.wfile.flush()
        except OSError: pass
    def do_GET(self):
        if self.path.startswith('/radio/'):
            return self.fwd() if self.most else self.send_error(404)
        return super().do_GET()
    def do_POST(self):
        if self.path.startswith('/radio/') and self.most:
            return self.fwd(self.rfile.read(int(self.headers.get('Content-Length') or 0)))
        self.send_error(404)
class Q2(Q): most = False
for port, H in ((8851, Q), (8852, Q2)):
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(H, directory=WWW)); srv.daemon_threads = True; threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = "if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"lacznosc\"');}"
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 1920, 'height': 1080}); c.on('pageerror', lambda e: errs.append(str(e))); c.add_init_script(INIT)
    c.goto('http://127.0.0.1:8851/index.html')
    c.wait_for_function("document.body.innerText.toLowerCase().includes('companion bazy · na serwerze')", timeout=20000)
    c.wait_for_function("document.body.innerText.includes('przez serwer · ')", timeout=20000)
    c.wait_for_function("document.body.innerText.includes('Paweł') && document.body.innerText.includes('Sylwia')", timeout=20000)
    t = c.locator('.dgrid').inner_text(); tl = t.lower()
    assert 'przekaźnik bazy · na serwerze' in tl and 'RPT Wóz' in t and 'MeSAR 0.5.2' in t and '49.81980, 18.99004 · 5 sat.' in t and 'przekaźnik słyszy bezpośrednio · 2' in tl, t
    assert '−4,5 dB' in t and '−97 dBm' in t and 'A1B2C3D4' in t and 'radio dowódcy (meshcore)' not in tl and 'Połącz radio' not in t, t
    assert c.evaluate("document.querySelector('.dtabs') ? 1 : 0") == 1
    t0 = time.time()
    while time.time() - t0 < 12 and not (1 in CMDS and 22 in CMDS): time.sleep(0.2)
    assert 1 in CMDS and 22 in CMDS, CMDS                       # aplikacja naprawdę rozmawia z companionem przez most
    st = json.load(urllib.request.urlopen(f'http://127.0.0.1:{RP}/radio/stan')); assert st['companion']['klienci'] >= 1 and st['companion']['tx'] >= 2, st
    assert c.locator('#pingRadia').count() == 1 and c.locator('#pingRadia').is_enabled()      # ping radiów bez akcji
    c.click('#pingRadia'); c.wait_for_timeout(1500); assert 'ping radiów' in c.locator('.dgrid').inner_text().lower()
    assert c.evaluate("(() => { const m = JSON.parse(localStorage.getItem('mesar.members') || 'null'); return true; })()")
    c.screenshot(path='/tmp/mk/lacznosc_baza.png')
    # ustawienia: bez przycisków łączenia, zarządzanie odsyła do panelu serwera
    c.click('[data-go=ustawienia]'); c.wait_for_timeout(800)
    u = c.inner_text('body'); assert 'połączone przez serwer' in u and c.locator('#usbBtn').count() == 0 and c.locator('#connBtn').count() == 0 and c.locator('#discBtn').count() == 0, u[:400]
    assert c.locator('a[href="/admin/#Przekaźnik"]').count() >= 1
    # companion znika z serwera (wgrywanie firmware) → aplikacja pokazuje przerwę i sama wraca
    urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{RP}/wewn/zwolnij', data=b'{"s": 4}', headers={'Content-Type': 'application/json'}))
    c.click('.dtabs [data-go=lacznosc]')
    c.wait_for_function("!document.body.innerText.includes('przez serwer · ')", timeout=15000)
    c.wait_for_function("document.body.innerText.includes('przez serwer · ')", timeout=40000)
    assert not errs, errs
    print('RADIO BAZY W APLIKACJI OK')
    # poza serwerem bazy: stary układ
    d = b.new_page(viewport={'width': 1920, 'height': 1080}); d.add_init_script(INIT); d.goto('http://127.0.0.1:8852/index.html'); d.wait_for_timeout(5000)
    t2 = d.locator('.dgrid').inner_text().lower(); assert 'radio dowódcy (meshcore)' in t2 and 'na serwerze' not in t2, t2[:300]
    print('POZA BAZĄ BEZ ZMIAN OK')
os._exit(0)
