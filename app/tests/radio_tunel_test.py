"""Radio bazy z app.mesar.pl przez tunel serwera bazy (21.12.2026): aplikacja bierze z chmury jeden bilet i łączy się z mostem radiowym
serwera bazy pod innym adresem (radio.mesar.pl) — ramki nie przechodzą przez Workera. Tu tunel + Caddy udaje mały pośrednik:
nagłówki CORS, sprawdzenie biletu w mesar-auth (/auth/bilet), strumień do mesar-radio.
Lokalna chmura: wrangler dev :8788 z DEBUG_LINKS=1, ADMIN_EMAIL=boss@mesar.pl, BAZA_SYNC_TOKEN=<TOKEN>, BAZA_RADIO_URL=http://127.0.0.1:8862."""
import functools, http.server, importlib.util, json, os, pty, struct, subprocess, sys, tempfile, threading, time, tty, urllib.request, urllib.error
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(HERE, '..', 'www'); SB = os.path.join(HERE, '..', '..', 'serwer-bazy')
API = 'http://localhost:8788'; TOKEN = 'test-token-lustra-bazy-0123456789abcdef'; LOG = os.environ.get('WRANGLER_LOG', '/tmp/wr-noc.log')
T = tempfile.mkdtemp(); RP = 19133; AP = 19134
os.environ.update(MESAR_DATA=T, MESAR_BYID=T + '/brak', MESAR_RADIO_PORT=str(RP), MESAR_RPT_CO='1', MESAR_RADIO_URL=f'http://127.0.0.1:{RP}')
def call(path, body=None, tok=None):
    h = {'Content-Type': 'application/json'}
    if tok: h['Authorization'] = 'Bearer ' + tok
    try: return json.loads(urllib.request.urlopen(urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None, headers=h, method='POST' if body is not None else 'GET')).read())
    except urllib.error.HTTPError as e: return {'http': e.code, **json.loads(e.read() or b'{}')}
link = call('/auth/forgot', {'email': 'boss@mesar.pl'})['link']
TK = call('/auth/reset', {'token': link.split('=')[1], 'password': 'dlugiehaslo123'})['token']
user = call('/auth/me', tok=TK)['user']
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
sys.path.insert(0, os.path.join(SB, 'auth'))
sa = importlib.util.spec_from_file_location('auth', os.path.join(SB, 'auth', 'auth.py')); A = importlib.util.module_from_spec(sa); sa.loader.exec_module(A)
open(T + '/tok', 'w').write(TOKEN); A.TOKEN_FILE = T + '/tok'; A.api_base = lambda: API
asrv = http.server.ThreadingHTTPServer(('127.0.0.1', AP), A.H); asrv.daemon_threads = True; threading.Thread(target=asrv.serve_forever, daemon=True).start()
# chmura: bez sesji 401; zanim serwer bazy się zgłosi — „brak” (konto bez serwera bazy)
assert call('/auth/radio/bilet').get('http') == 401
assert call('/auth/radio/bilet', tok=TK).get('brak') is True
threading.Thread(target=A.radio_petla, daemon=True).start()
t0 = time.time(); bl = {}
while time.time() - t0 < 15 and not bl.get('bilet'): time.sleep(0.5); bl = call('/auth/radio/bilet', tok=TK)
assert bl.get('bilet') and bl['url'] == 'http://127.0.0.1:8862', bl
def bramka(uri):
    try: return urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{AP}/auth/bilet', headers={'X-Forwarded-Uri': uri})).status
    except urllib.error.HTTPError as e: return e.code
exp, uid, sig = bl['bilet'].split('.')
assert bramka('/radio/stan?b=' + bl['bilet']) == 204
assert bramka('/radio/stan') == 403 and bramka('/radio/stan?b=' + bl['bilet'][:-1] + ('0' if sig[-1] != '0' else '1')) == 403        # brak / zły podpis
assert bramka(f'/radio/stan?b={int(exp) + 1}.{uid}.{sig}') == 403 and bramka(f'/radio/stan?b={exp}.inny.{sig}') == 403               # zmieniony termin / użytkownik
import hmac, hashlib
stary = str(int(time.time() * 1000) - 1000); assert bramka(f'/radio/stan?b={stary}.{uid}.' + hmac.new(TOKEN.encode(), f'radio-bilet:{stary}.{uid}'.encode(), hashlib.sha256).hexdigest()) == 403   # po terminie
print('BILET OK')
# „tunel”: inny adres niż aplikacja, CORS, bilet sprawdzany w mesar-auth, strumień do mostu radiowego
class Tun(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.0'
    def log_message(self, *a): pass
    def cors(self): self.send_header('Access-Control-Allow-Origin', 'http://localhost:8787'); self.send_header('Access-Control-Allow-Headers', 'Content-Type')
    def do_OPTIONS(self): self.send_response(204); self.cors(); self.end_headers()
    def idz(self, body=None):
        if not self.path.startswith('/radio/'): self.send_response(404); self.cors(); self.end_headers(); return
        k = bramka(self.path)
        if k != 204: self.send_response(k); self.cors(); self.end_headers(); return
        try: r = urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{RP}{self.path}', data=body, headers={'Content-Type': 'application/json'} if body else {}), timeout=120)
        except urllib.error.HTTPError as e: r = e
        self.send_response(r.status if hasattr(r, 'status') else r.code); self.send_header('Content-Type', r.headers.get('Content-Type', 'application/json')); self.cors(); self.end_headers()
        try:
            while True:
                d = r.read1(4096) if hasattr(r, 'read1') else r.read()
                if not d: break
                self.wfile.write(d); self.wfile.flush()
        except OSError: pass
    def do_GET(self): self.idz()
    def do_POST(self): self.idz(self.rfile.read(int(self.headers.get('Content-Length') or 0)))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
for port, H in ((8787, functools.partial(Q, directory=WWW)), (8862, Tun)):
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), H); srv.daemon_threads = True; threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = ("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear();" +
    f"localStorage.setItem('mesar.authApi', JSON.stringify('{API}/auth')); localStorage.setItem('mesar.authToken', JSON.stringify('{TK}'));" +
    "localStorage.setItem('mesar.netOn', 'false');" +
    f"localStorage.setItem('mesar.account', JSON.stringify({json.dumps(user)})); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"lacznosc\"');" + "}")
ile = lambda co: int(subprocess.check_output(f"grep -c '{co}' {LOG} || true", shell=True).split()[0])
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 1920, 'height': 1080}); c.on('pageerror', lambda e: errs.append(str(e))); c.add_init_script(INIT)
    n0 = ile('auth/radio'); CMDS.clear()
    c.goto('http://localhost:8787/index.html')
    if c.locator('#phSave').count(): c.fill('#phIn', '600100200'); c.click('#phSave')
    c.wait_for_function("document.body.innerText.includes('przez internet · ')", timeout=40000)
    t0 = time.time()
    while time.time() - t0 < 15 and not (1 in CMDS and 22 in CMDS): time.sleep(0.2)
    assert 1 in CMDS and 22 in CMDS, CMDS                       # aplikacja rozmawia z companionem przez „tunel”
    t = c.locator('.dgrid').inner_text(); assert 'RPT Wóz' in t and 'Paweł' in t and 'Sylwia' in t, t[:600]
    assert c.evaluate("(async () => { const b = await import('./js/ble.js'); return b.ble.device && b.ble.device.zdalna && b.ble.state; })()") == 'on'
    c.wait_for_timeout(25000)                                    # pół minuty pracy: stan, ramki, powitanie — do chmury tylko bilet
    n1 = ile('auth/radio'); ib = ile('auth/radio/bilet')
    assert c.evaluate("(async () => { const b = await import('./js/ble.js'); return b.ble.state; })()") == 'on'
    print('zapytania do chmury o radio z aplikacji w 40 s:', n1 - n0)
    assert n1 - n0 <= 2, ('radio nie może iść przez chmurę', n1 - n0)
    # przeładowanie strony: bilet z pamięci przeglądarki, zero nowych zapytań o bilet
    c.reload(); c.wait_for_function("document.body.innerText.includes('przez internet · ')", timeout=40000)
    assert ile('auth/radio/bilet') == ib, 'bilet miał zostać w pamięci przeglądarki'
    assert not errs, errs
    print('RADIO BAZY PRZEZ TUNEL OK')
os._exit(0)
