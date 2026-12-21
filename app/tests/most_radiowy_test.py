"""Most radiowy serwera bazy (serwer-bazy/radio/radio.py) + zarządzanie radiem z mesarctl: udawany companion i przekaźnik na pty."""
import base64, importlib.machinery, importlib.util, json, os, pty, struct, sys, tempfile, threading, time, tty, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); SB = os.path.join(HERE, '..', '..', 'serwer-bazy')
T = tempfile.mkdtemp(); PORT = 19103
os.environ.update(MESAR_DATA=T, MESAR_BYID=T + '/brak', MESAR_RADIO_PORT=str(PORT), MESAR_RPT_CO='1')
def para():
    m, s = pty.openpty(); tty.setraw(m); tty.setraw(s); return m, os.ttyname(s)
NAZWY = {'rpt': 'RPT-WOZ', 'comp': 'Dowódca wóz'}; ZDARZ = []
def rpt(m):
    buf = b''
    while True:
        try: d = os.read(m, 256)
        except OSError: return
        buf += d
        while b'\r' in buf:
            line, buf = buf.split(b'\r', 1); c = line.decode().strip()
            if not c: continue
            if c.startswith('set name '): NAZWY['rpt'] = c[9:]; o = 'OK'
            elif c == 'get name': o = '> ' + NAZWY['rpt']
            elif c == 'ver': o = 'v1.19.0 (Build: 3 Dec 2026)'
            elif c == 'sar': o = 'MeSAR 0.5.2: akcja nie (auto), preset SF6, kanal klucz, tryb osp, budzet 2% (zuzyte 0 ms/h), SAR 4, odrzucone 0'
            elif c == 'sar heard 0': o = 'H 4|Paweł;3;-18;-97;12;40|Sylwia;7;22;-71;3;8|Dowódca wóz;0;40;-45;1;120'
            elif c == 'sar heard 1': o = 'H 4|Gość 1;255;-40;-118;600;2'
            elif c == 'sar gps': o = 'GPS: fix TAK, 49.819800,18.990040, wys 359 m, sat 5, wiek 0 s, zdania 9, bledy 0, czas 1797785700'
            elif c == 'neighbors': o = 'A1B2C3D4:120:8'
            elif c == 'advert': o = 'OK - Advert sent'
            elif c == 'discover.neighbors': o = 'OK - Discover sent'
            elif c.startswith('time '): o = 'OK - clock set: 17:10 - 20/12/2026 UTC'
            elif c == 'clock': o = time.strftime('%H:%M - %d/%m/%Y UTC', time.gmtime(time.time() + ZEG['rpt']))
            elif c == 'reboot': ZDARZ.append('rpt-reboot'); continue
            else: o = 'Unknown command'
            os.write(m, (c + '\n  -> ' + o + '\n').encode())
ZEG = {'rpt': 0, 'comp': 0}
def comp(m):
    buf = b''
    def wyslij(p): os.write(m, b'>' + struct.pack('<H', len(p)) + p)
    comp.wyslij = wyslij
    while True:
        try: d = os.read(m, 256)
        except OSError: return
        buf += d
        while True:
            i = buf.find(b'<')
            if i < 0 or len(buf) < i + 3: break
            n = struct.unpack('<H', buf[i + 1:i + 3])[0]
            if len(buf) < i + 3 + n: break
            p, buf = buf[i + 3:i + 3 + n], buf[i + 3 + n:]
            if p[0] == 31: time.sleep(0.03); wyslij(bytes([18, p[1]]) + bytes(48)); continue      # odczyt kanału: odpowiedź po 30 ms (jak prawdziwe radio pod obciążeniem)
            if p[0] == 22: wyslij(bytes([13, 9, 50, 8]) + struct.pack('<I', 123456) + b'20 Dec 2026\0' + b'RAK 11310'.ljust(40, b'\0') + b'v1.19.0-sar0.15.1'.ljust(20, b'\0') + bytes([0, 0]))
            elif p[0] == 1: wyslij(bytes([5, 1, 22, 22]) + bytes(range(32)) + struct.pack('<ii', 0, 0) + bytes([0, 0, 0, 0]) + struct.pack('<II', 869618, 62500) + bytes([6, 5]) + NAZWY['comp'].encode())
            elif p[0] == 20: wyslij(bytes([12]) + struct.pack('<HII', 4200, 120, 1400))
            elif p[0] == 8: NAZWY['comp'] = p[1:].decode(); wyslij(bytes([0]))
            elif p[0] == 5: wyslij(bytes([9]) + struct.pack('<I', int(time.time()) + ZEG['comp']))
            elif p[0] == 7: ZDARZ.append('advert'); wyslij(bytes([0]))
            elif p[0] == 6: ZDARZ.append('czas'); wyslij(bytes([0]))
            elif p[0] == 19: ZDARZ.append('comp-reboot')
m1, d1 = para(); m2, d2 = para()
threading.Thread(target=rpt, args=(m1,), daemon=True).start(); threading.Thread(target=comp, args=(m2,), daemon=True).start()
RA = {'czas': int(time.time()), 'radia': [{'dev': d1, 'sn': 'E66AAAA1', 'vid': '2e8a', 'rola': 'przekaźnik', 'nazwa': 'RPT-WOZ', 'fw_mesar': '0.5.2', 'uklad': 'RP2040'},
                                          {'dev': d2, 'sn': 'E66BBBB2', 'vid': '2e8a', 'rola': 'companion', 'nazwa': 'Dowódca wóz', 'fw_mesar': '0.15.1', 'uklad': 'RP2040'}]}
json.dump(RA, open(T + '/radia.json', 'w')); open(T + '/radia.lock', 'w').close()
spec = importlib.util.spec_from_file_location('radio', os.path.join(SB, 'radio', 'radio.py')); R = importlib.util.module_from_spec(spec); spec.loader.exec_module(R)
threading.Thread(target=R.main, daemon=True).start()
U = f'http://127.0.0.1:{PORT}'
def get(p): return json.load(urllib.request.urlopen(U + p, timeout=5))
def post(p, b): return json.load(urllib.request.urlopen(urllib.request.Request(U + p, data=json.dumps(b).encode(), headers={'Content-Type': 'application/json'}), timeout=8))
def czekaj(f, s=8, co=''):
    t = time.time()
    while time.time() - t < s:
        try:
            if f(): return
        except Exception: pass
        time.sleep(0.1)
    raise AssertionError('nie doczekałem: ' + co)
czekaj(lambda: get('/radio/stan')['companion']['jest'], co='companion otwarty')
# --- dwa urządzenia dowódcy na strumieniu ---
ODEBR = {'devA1': [], 'devB2': []}
def sluchaj(c):
    r = urllib.request.urlopen(U + '/radio/strumien?c=' + c, timeout=60)
    for l in r:
        l = l.decode().strip()
        if l.startswith('data: ') and not l.startswith('data: {'): ODEBR[c].append(base64.b64decode(l[6:]))
for c in ODEBR: threading.Thread(target=sluchaj, args=(c,), daemon=True).start()
czekaj(lambda: get('/radio/stan')['companion']['klienci'] == 2, co='dwóch klientów')
tx = lambda c, p: post('/radio/tx?c=' + c, {'f': [base64.b64encode(p).decode()]})
tx('devA1', bytes([22, 3]))
czekaj(lambda: any(f[0] == 13 for f in ODEBR['devA1']), co='odpowiedź dla A')
time.sleep(0.3); assert not ODEBR['devB2'], 'odpowiedź na polecenie A nie idzie do B'
tx('devB2', bytes([1, 1]) + b'\0' * 6 + b'mesar')
czekaj(lambda: any(f[0] == 5 for f in ODEBR['devB2']), co='odpowiedź dla B'); assert not any(f[0] == 5 for f in ODEBR['devA1'])
comp.wyslij(bytes([0x83])); comp.wyslij(bytes([17, 0, 0, 0]) + b'wiadomosc')            # powiadomienie i wiadomość kanałowa → do wszystkich
czekaj(lambda: all(any(f[0] == 0x83 for f in v) and any(f[0] == 17 for f in v) for v in ODEBR.values()), co='wiadomości do wszystkich')
assert get('/radio/stan')['companion']['self']['sf'] == 6
# kilka urządzeń pyta radio jednocześnie: każde dostaje tylko swoje odpowiedzi (polecenia idą do radia pojedynczo)
ODEBR['devA1'].clear(); ODEBR['devB2'].clear()
def pytaj(c, od):
    for i in range(od, od + 25): tx(c, bytes([31, i]))
ta = threading.Thread(target=pytaj, args=('devA1', 0)); tb = threading.Thread(target=pytaj, args=('devB2', 100)); ta.start(); tb.start(); ta.join(); tb.join()
czekaj(lambda: sum(1 for f in ODEBR['devA1'] if f[0] == 18) + sum(1 for f in ODEBR['devB2'] if f[0] == 18) == 50, s=15, co='50 odpowiedzi')
a = sorted(f[1] for f in ODEBR['devA1'] if f[0] == 18); bb = sorted(f[1] for f in ODEBR['devB2'] if f[0] == 18)
assert a == list(range(25)) and bb == list(range(100, 125)), (a, bb)
print('MOST: ODPOWIEDZI DO WŁAŚCIWEGO URZĄDZENIA OK')
# przeładowanie strony: to samo urządzenie łączy się drugi raz — stare połączenie nie może zabierać ramek
STARE = []
def stary():
    r = urllib.request.urlopen(U + '/radio/strumien?c=devR9', timeout=60)
    for l in r:
        l = l.decode().strip()
        if l.startswith('data: ') and not l.startswith('data: {'): STARE.append(1)
threading.Thread(target=stary, daemon=True).start(); time.sleep(0.6)
ODEBR['devR9'] = []; threading.Thread(target=sluchaj, args=('devR9',), daemon=True).start(); time.sleep(0.6)
for i in range(8):
    tx('devR9', bytes([20])); time.sleep(0.15)
czekaj(lambda: sum(1 for f in ODEBR['devR9'] if f[0] == 12) == 8, co='wszystkie odpowiedzi do nowego połączenia'); assert not STARE, STARE
czekaj(lambda: get('/radio/stan')['companion']['klienci'] == 3, co='jedno urządzenie = jeden wpis')
print('MOST: STRUMIEŃ I NADAWANIE OK')
# --- polecenie wewnętrzne (mesarctl) nie trafia do urządzeń dowódcy ---
nA = len(ODEBR['devA1']); nB = len(ODEBR['devB2'])
o = post('/wewn/ramka', {'hex': bytes([20]).hex()}); assert bytes.fromhex(o['hex'])[0] == 12
time.sleep(0.3); assert len(ODEBR['devA1']) == nA and len(ODEBR['devB2']) == nB
# --- przekaźnik: kogo słyszy, GPS ---
czekaj(lambda: len(get('/radio/stan')['rpt']['slyszy']) == 4, co='lista słyszanych')
S = get('/radio/stan')['rpt']; h = {x['nazwa']: x for x in S['slyszy']}
assert h['Paweł'] == {'nazwa': 'Paweł', 'nr': 3, 'snr': -4.5, 'rssi': -97, 'wiek': 12, 'ile': 40, 'klucz': None} and h['Gość 1']['nr'] is None and h['Dowódca wóz']['snr'] == 10, h
assert S['gps']['fix'] and S['gps']['sat'] == 5 and abs(S['gps']['lat'] - 49.8198) < 1e-6 and S['sasiedzi'] == 'A1B2C3D4:120:8' and not S['blad'], S
assert 'dev' not in get('/radio/stan')['companion']
print('MOST: PRZEKAŹNIK SŁYSZY OK')
# --- mesarctl: odczyt companiona przez most i zarządzanie ---
L = importlib.machinery.SourceFileLoader('mesarctl', os.path.join(SB, 'bin', 'mesarctl')); sp = importlib.util.spec_from_loader('mesarctl', L); M = importlib.util.module_from_spec(sp); L.exec_module(M)
M.MOST = U; M.RADIA = T + '/radia.json'; M.RADIA_LOCK = T + '/radia.lock'; M.log = lambda *a: None
USB = [{'dev': d1, 'id': 'a', 'vid': '2e8a', 'pid': '', 'sn': 'E66AAAA1', 'model': '', 'uklad': 'RP2040'}, {'dev': d2, 'id': 'b', 'vid': '2e8a', 'pid': '', 'sn': 'E66BBBB2', 'model': '', 'uklad': 'RP2040'}]
M.radio_usb = lambda: USB
assert M.most_trzyma() == 'E66BBBB2'
c = M.radio_czytaj(USB[1]); assert c['rola'] == 'companion' and c['most'] and c['nazwa'] == 'Dowódca wóz' and c['fw_mesar'] == '0.15.1' and c['bateria_mv'] == 4200, c
w = M.radio_ust('BBBB2', 'nazwa', 'Dowódca GPR'); assert NAZWY['comp'] == 'Dowódca GPR' and 'zmieniona' in w, w
M.radio_ust('BBBB2', 'advert'); M.radio_ust('BBBB2', 'zegar'); assert ZDARZ[-2:] == ['advert', 'czas'], ZDARZ
M.radio_ust('AAAA1', 'nazwa', 'RPT Stare Bielsko'); assert NAZWY['rpt'] == 'RPT Stare Bielsko'
assert 'Advert' in M.radio_ust('AAAA1', 'advert') and 'czas polski' in M.radio_ust('AAAA1', 'zegar')
for kto, sn in (('rpt', 'AAAA1'), ('comp', 'BBBB2')):          # zegar do przodu: radio go nie cofnie, panel mówi, co zrobić
    ZEG[kto] = 3700
    try: M.radio_ust(sn, 'zegar'); assert 0, 'miało odmówić'
    except SystemExit: pass
    ZEG[kto] = 0
M.time.sleep = (lambda f: (lambda s: f(min(s, 0.2))))(time.sleep)
assert 'sąsiednie przekaźniki: 1' in M.radio_ust('AAAA1', 'discovery')
M.radio_ust('AAAA1', 'restart'); czekaj(lambda: 'rpt-reboot' in ZDARZ, co='restart przekaźnika')
d = json.load(open(T + '/radia.json')); assert {r['nazwa'] for r in d['radia']} == {'RPT Stare Bielsko', 'Dowódca GPR'}, d
for zle in (('BBBB2', 'nazwa', ''), ('BBBB2', 'nazwa', 'x' * 40), ('BBBB2', 'kasuj', '')):
    try: M.radio_ust(*zle); raise AssertionError('powinno odrzucić ' + str(zle))
    except SystemExit: pass
print('MESARCTL: ZARZĄDZANIE RADIEM OK')
# --- restart companiona i oddanie portu (wgrywanie): most zamyka port i sam otwiera ponownie ---
M.radio_ust('BBBB2', 'restart'); czekaj(lambda: 'comp-reboot' in ZDARZ, co='restart companiona')
post('/wewn/zwolnij', {'s': 2}); assert not get('/radio/stan')['companion']['jest'] and get('/radio/stan')['companion']['wstrzymany'] > 0
try: tx('devA1', bytes([20])); raise AssertionError('bez portu powinien być błąd')
except urllib.error.HTTPError as e: assert e.code == 503
czekaj(lambda: get('/radio/stan')['companion']['jest'], s=10, co='port otwarty ponownie')
tx('devA1', bytes([20])); czekaj(lambda: any(f[0] == 12 for f in ODEBR['devA1']), co='radio działa po przerwie')
print('MOST: ODDANIE PORTU I POWRÓT OK'); print('MOST RADIOWY OK')
os._exit(0)
