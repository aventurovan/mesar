"""Radio bazy przez internet: aplikacja (app.mesar.pl) ↔ chmura (/auth/radio/tx, /rx) ↔ pompa w mesar-auth ↔ mesar-radio ↔ companion.
Lokalny serwer chmury: wrangler dev :8788 z DEBUG_LINKS=1, ADMIN_EMAIL=boss@mesar.pl, BAZA_SYNC_TOKEN=<TOKEN>. Companion udawany na pty."""
import base64, importlib.util, json, os, pty, struct, tempfile, threading, time, tty, urllib.request, urllib.error
HERE = os.path.dirname(os.path.abspath(__file__)); SB = os.path.join(HERE, '..', '..', 'serwer-bazy')
API = 'http://localhost:8788'; TOKEN = 'test-token-lustra-bazy-0123456789abcdef'
T = tempfile.mkdtemp(); RP = 19123
os.environ.update(MESAR_DATA=T, MESAR_BYID=T + '/brak', MESAR_RADIO_PORT=str(RP), MESAR_RPT_CO='60', MESAR_RADIO_URL=f'http://127.0.0.1:{RP}')
def call(path, body=None, tok=None, extra=None):
    h = {'Content-Type': 'application/json', **(extra or {})}
    if tok: h['Authorization'] = 'Bearer ' + tok
    try: return json.loads(urllib.request.urlopen(urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None, headers=h, method='POST' if body is not None else 'GET')).read())
    except urllib.error.HTTPError as e: return {'http': e.code, **json.loads(e.read() or b'{}')}
link = call('/auth/forgot', {'email': 'boss@mesar.pl'})['link']
TK = call('/auth/reset', {'token': link.split('=')[1], 'password': 'dlugiehaslo123'})['token']
m, s = pty.openpty(); tty.setraw(m); tty.setraw(s); dev = os.ttyname(s)
def wyslij(p): os.write(m, b'>' + struct.pack('<H', len(p)) + p)
def comp():
    buf = b''
    while True:
        buf += os.read(m, 256)
        while True:
            i = buf.find(b'<')
            if i < 0 or len(buf) < i + 3: break
            n = struct.unpack('<H', buf[i + 1:i + 3])[0]
            if len(buf) < i + 3 + n: break
            p, buf = buf[i + 3:i + 3 + n], buf[i + 3 + n:]
            wyslij(bytes([13]) + b'info' if p[0] == 22 else bytes([12, 1, 2]) if p[0] == 20 else bytes([0]))
threading.Thread(target=comp, daemon=True).start()
json.dump({'czas': int(time.time()), 'radia': [{'dev': dev, 'sn': 'E66BBBB2', 'rola': 'companion', 'nazwa': 'Baza'}]}, open(T + '/radia.json', 'w')); open(T + '/radia.lock', 'w').close()
sp = importlib.util.spec_from_file_location('radio', os.path.join(SB, 'radio', 'radio.py')); R = importlib.util.module_from_spec(sp); sp.loader.exec_module(R)
threading.Thread(target=R.main, daemon=True).start()
import sys; sys.path.insert(0, os.path.join(SB, 'auth'))
sa = importlib.util.spec_from_file_location('auth', os.path.join(SB, 'auth', 'auth.py')); A = importlib.util.module_from_spec(sa); sa.loader.exec_module(A)
open(T + '/tok', 'w').write(TOKEN); A.TOKEN_FILE = T + '/tok'; A.api_base = lambda: API
# bez tokenu / bez sesji
assert call('/auth/radio/most', {'rx': []}).get('http') == 403 and call('/auth/radio/rx?c=tablet1').get('http') == 401 and call('/auth/radio/tx', {'c': 'tablet1', 'f': []}).get('http') == 401
r = call('/auth/radio/tx', {'c': 'tablet1', 'f': ['AA==']}, TK); assert r.get('http') == 503, r        # serwer bazy jeszcze się nie zgłosił
threading.Thread(target=A.radio_petla, daemon=True).start()
rx = lambda c, w=0: call('/auth/radio/rx?c=' + c + (f'&czekaj={w}' if w else ''), tok=TK)
def czekaj(f, s=35, co=''):
    t = time.time()
    while time.time() - t < s:
        v = f()
        if v: return time.time() - t
        time.sleep(0.25)
    raise AssertionError('nie doczekałem: ' + co)
t = czekaj(lambda: (lambda r: r.get('jest') and r.get('szybka'))(rx('tablet1')), co='serwer bazy pompuje szybko'); print('gotowość po', round(t, 1), 's')
got = {'tablet1': [], 'tablet2': []}
def zbierz(c, w=0): got[c] += [base64.b64decode(f) for f in rx(c, w).get('f', [])]; return got[c]
zbierz('tablet2')
t0 = time.time(); assert call('/auth/radio/tx', {'c': 'tablet1', 'f': [base64.b64encode(bytes([22, 3])).decode()]}, TK).get('ok')
czekaj(lambda: any(f[0] == 13 for f in zbierz('tablet1', 2500)), co='odpowiedź radia przez internet'); print('polecenie → odpowiedź:', round(time.time() - t0, 2), 's')
time.sleep(1.2); assert not any(f[0] == 13 for f in zbierz('tablet2')), 'odpowiedź tylko do pytającego'
t0 = time.time(); wyslij(bytes([17, 0, 0]) + b'wiadomosc z eteru')
czekaj(lambda: all(any(f[0] == 17 for f in zbierz(c)) for c in got), co='wiadomość z eteru do obu'); print('ramka z eteru → oba urządzenia:', round(time.time() - t0, 2), 's')
st = call('/auth/radio', tok=TK); assert st['stan']['companion']['jest'], st
# companion odłączony od serwera → aplikacja dostaje „nie ma radia”, nadawanie odrzucone
urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{RP}/wewn/zwolnij', data=b'{"s": 60}', headers={'Content-Type': 'application/json'}))
czekaj(lambda: rx('tablet1').get('jest') is False, co='brak radia widoczny w aplikacji')
assert call('/auth/radio/tx', {'c': 'tablet1', 'f': ['AA==']}, TK).get('http') == 503
print('RADIO BAZY PRZEZ INTERNET OK'); os._exit(0)
