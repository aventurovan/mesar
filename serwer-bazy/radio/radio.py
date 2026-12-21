#!/usr/bin/python3 -I
"""MeSAR — most radiowy serwera bazy (usługa mesar-radio, 127.0.0.1:9103, za Caddy pod /radio/*). 20.12.2026

Companion i przekaźnik są wpięte po USB do serwera, nie do laptopa dowódcy. Ta usługa:
- trzyma port companiona i podaje jego ramki aplikacji dowódcy (każde urządzenie dowódcy zalogowane na serwerze bazy):
    GET  /radio/strumien?c=<id>   ramki z radia (Server-Sent Events, base64)
    POST /radio/tx?c=<id>         ramki do radia {"f": ["<base64>", …]}
    GET  /radio/stan              co jest podłączone, kogo słyszy przekaźnik
  Odpowiedzi na polecenia idą do urządzenia, które wysłało ostatnie polecenie; wiadomości i powiadomienia radia — do wszystkich.
- co 30 s pyta przekaźnik po USB („sar heard”, „sar gps”, „neighbors”) — to widzi dowódca w zakładce Łączność,
- dla mesarctl (panel serwera, tylko z tego komputera): POST /wewn/ramka (polecenie do companiona), POST /wewn/zwolnij (oddaj port na czas wgrywania).

Który port jest companionem, a który przekaźnikiem, rozpoznaje `mesarctl radia` (plik radia.json); port szukamy po numerze seryjnym.
Dostęp z sieci sprawdza Caddy + mesar-auth (/auth/gate: tylko dowódca); adresy /wewn/* nie są wystawione przez Caddy.
"""
import base64, fcntl, glob, json, os, queue, re, select, struct, sys, termios, threading, time
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

DATA = os.environ.get('MESAR_DATA', '/opt/mesar/data')
RADIA = f'{DATA}/radia.json'
LOCK = f'{DATA}/radia.lock'            # ta sama blokada, której używa mesarctl przy rozmowie z przekaźnikiem
BYID = os.environ.get('MESAR_BYID', '/dev/serial/by-id')
PORT = int(os.environ.get('MESAR_RADIO_PORT', '9103'))
RPT_CO = float(os.environ.get('MESAR_RPT_CO', '30'))
DO_WSZYSTKICH = {7, 8, 16, 17}         # odebrane wiadomości (prywatne i kanałowe) — każde urządzenie dowódcy musi je zobaczyć

ST = {'fd': None, 'dev': None, 'sn': None, 'od': 0, 'pauza': 0, 'ostatni': None, 'rx': 0, 'tx': 0, 'ostatnia_rx': 0, 'blad': '', 'self': None}
KLIENCI = {}                           # id → {'q': Queue, 't': ostatni kontakt, 'ip': …}
WEWN = queue.Queue()                   # odpowiedzi dla /wewn/ramka
RPT = {'czas': 0, 'sn': None, 'slyszy': [], 'gps': None, 'sasiedzi': '', 'blad': '', 'nazwa': ''}
L = threading.RLock()
WL = threading.Lock()                  # zapis do portu
WEWN_L = threading.Lock()              # jedno polecenie wewnętrzne naraz


def radia():
    try:
        with open(RADIA) as f:
            return json.load(f).get('radia', [])
    except Exception:
        return []


def port_dla(r):
    """Aktualna ścieżka portu radia o danym numerze seryjnym (po przepięciu ttyACM potrafi się zmienić)"""
    sn = r.get('sn') or ''
    if sn:
        for link in sorted(glob.glob(BYID + '/*')):
            if sn in os.path.basename(link) and link.endswith(('if00', sn)):
                return os.path.realpath(link)
        for link in sorted(glob.glob(BYID + '/*')):
            if sn in os.path.basename(link):
                return os.path.realpath(link)
    return r.get('dev') if r.get('dev') and os.path.exists(r['dev']) else None


def otworz(dev):
    fd = os.open(dev, os.O_RDWR | os.O_NOCTTY | os.O_NONBLOCK)
    try:
        a = termios.tcgetattr(fd)
        a[0] = 0; a[1] = 0; a[2] = termios.CS8 | termios.CREAD | termios.CLOCAL; a[3] = 0; a[4] = termios.B115200; a[5] = termios.B115200
        a[6][termios.VMIN] = 0; a[6][termios.VTIME] = 0
        termios.tcsetattr(fd, termios.TCSANOW, a)
    except termios.error:
        pass
    return fd


def zamknij(powod=''):
    with L:
        fd = ST['fd']
        ST.update(fd=None, dev=None, od=0, self=None)
        CUR['kto'] = None
        while not CQ.empty():
            try:
                CQ.get_nowait()
            except queue.Empty:
                break
        if powod:
            ST['blad'] = powod
    if fd is not None:
        try:
            os.close(fd)
        except OSError:
            pass


def rozdaj(p):
    """Ramka z companiona → właściwi odbiorcy"""
    ST['rx'] += 1; ST['ostatnia_rx'] = time.time()
    kod = p[0] if p else 0
    if kod == 5 and len(p) >= 58:      # SELF_INFO — zapamiętujemy nazwę i ustawienia do /radio/stan
        f, bw = struct.unpack('<II', p[48:56])
        ST['self'] = {'nazwa': p[58:].decode('utf-8', 'replace'), 'moc': p[2], 'freq': f / 1000, 'bw': bw / 1000, 'sf': p[56], 'cr': p[57]}
    wszyscy = kod >= 0x80 or kod in DO_WSZYSTKICH
    if kod < 0x80:                      # odpowiedź na bieżące polecenie (także wiadomość pobrana poleceniem) — patrz petla_nadawania
        CUR['resp'] += 1; CUR['last'] = time.time()
    kto = ST['ostatni']
    if kto == 'wewn' and not wszyscy:
        WEWN.put(p)
        return
    b = base64.b64encode(p).decode()
    with L:
        cele = list(KLIENCI.items()) if wszyscy or kto not in KLIENCI else [(kto, KLIENCI[kto])]
    for _, k in cele:
        try:
            k['q'].put_nowait(b)
        except queue.Full:
            pass


# Kolejka poleceń do companiona (20.12.2026, noc). Companion odpowiada na polecenia po kolei, ale nie mówi, na które — dlatego polecenia
# różnych urządzeń dowódcy idą do radia POJEDYNCZO: następne dopiero, gdy poprzednie dostało odpowiedź (i przez 50 ms nic więcej nie przyszło)
# albo minęło 1,2 s bez odpowiedzi. Wcześniej odpowiedź szła do tego, kto pisał ostatni, i przy kilku urządzeniach trafiała do złego.
CQ = queue.Queue(maxsize=400)
CUR = {'kto': None, 't': 0.0, 'resp': 0, 'last': 0.0}


def nadaj(payload, kto):
    if ST['fd'] is None:
        raise OSError('companion nie jest podłączony do serwera')
    try:
        CQ.put_nowait((payload, kto))
    except queue.Full:
        raise OSError('kolejka poleceń do radia jest pełna')


def petla_nadawania():
    while True:
        payload, kto = CQ.get()
        while True:                      # czekamy, aż poprzednie polecenie się rozliczy
            now = time.time()
            if CUR['kto'] is None or (CUR['resp'] and now - CUR['last'] > 0.05) or (not CUR['resp'] and now - CUR['t'] > 1.2) or now - CUR['t'] > 4:
                break
            time.sleep(0.004)
        fd = ST['fd']
        if fd is None:
            continue
        with WL:
            CUR.update(kto=kto, t=time.time(), resp=0, last=0.0)
            ST['ostatni'] = kto
            d = b'<' + struct.pack('<H', len(payload)) + payload
            try:
                while d:
                    try:
                        n = os.write(fd, d)
                        d = d[n:]
                    except BlockingIOError:
                        select.select([], [fd], [], 0.5)
                ST['tx'] += 1
            except OSError:
                CUR['kto'] = None


def petla_companion():
    buf = b''
    while True:
        fd = ST['fd']
        if fd is None:
            buf = b''
            if time.time() < ST['pauza']:
                time.sleep(0.5); continue
            c = next((r for r in radia() if r.get('rola') == 'companion' and not r.get('blad')), None)
            dev = port_dla(c) if c else None
            if not dev:
                time.sleep(3); continue
            try:
                fd = otworz(dev)
            except OSError as e:
                ST['blad'] = 'nie mogę otworzyć portu companiona: ' + str(e)[:80]
                time.sleep(3); continue
            with L:
                ST.update(fd=fd, dev=dev, sn=c.get('sn'), od=time.time(), blad='')
            continue
        try:
            r, _, _ = select.select([fd], [], [], 0.5)
            if not r:
                continue
            d = os.read(fd, 4096)
            if not d:                   # port zniknął (odłączone radio, restart po wgraniu)
                raise OSError('port zamknięty')
        except BlockingIOError:
            continue
        except (OSError, ValueError) as e:
            if ST['fd'] == fd:
                zamknij('companion odłączony: ' + str(e)[:60])
            time.sleep(1)
            continue
        buf += d
        while True:
            i = buf.find(b'>')
            if i < 0:
                buf = b''; break
            if i:
                buf = buf[i:]
            if len(buf) < 3:
                break
            n = struct.unpack('<H', buf[1:3])[0]
            if n == 0 or n > 512:
                buf = buf[1:]; continue
            if len(buf) < 3 + n:
                break
            p, buf = buf[3:3 + n], buf[3 + n:]
            try:
                rozdaj(p)
            except Exception:
                pass


# ---------- przekaźnik: krótki odczyt co 30 s (port nie jest trzymany — korzysta z niego też mesarctl) ----------
def czytaj(fd, sekundy):
    out = b''
    koniec = time.time() + sekundy
    while time.time() < koniec:
        r, _, _ = select.select([fd], [], [], max(0.01, min(0.15, koniec - time.time())))
        if r:
            try:
                d = os.read(fd, 4096)
            except BlockingIOError:
                d = b''
            if d:
                out += d
            elif out:
                break
    return out


def pytaj(fd, cmd, sekundy=1.5):
    os.write(fd, (cmd + '\r').encode())
    buf = b''
    koniec = time.time() + sekundy
    while time.time() < koniec:
        d = czytaj(fd, 0.2)
        if d:
            buf += d
        elif b'-> ' in buf:
            break
    m = re.search(r'->[ \t]*(.*)', buf.decode('utf-8', 'replace'), re.S)
    return m.group(1).strip() if m else None


def slyszy_parsuj(strony):
    """„H 5|Paweł;3;-18;-97;12;40;AB12|…” → [{nazwa, nr, snr, rssi, wiek, ile, klucz}] (klucz od przekaźnika 0.5.8)"""
    out = []
    for s in strony:
        for w in (s or '').split('|')[1:]:
            p = w.split(';')
            if len(p) >= 6:
                try:
                    out.append({'nazwa': p[0].strip(), 'nr': None if p[1] == '255' else int(p[1]), 'snr': int(p[2]) / 4, 'rssi': int(p[3]), 'wiek': int(p[4]), 'ile': int(p[5]), 'klucz': (p[6].strip().upper() if len(p) > 6 and p[6].strip() else None)})   # 0.5.8: 2 bajty klucza
                except ValueError:
                    pass
    return out


def rpt_raz():
    r = next((x for x in radia() if x.get('rola') == 'przekaźnik' and not x.get('blad')), None)
    dev = port_dla(r) if r else None
    if not dev:
        RPT.update(czas=int(time.time()), sn=None, blad='przekaźnik nie jest podłączony do serwera', slyszy=[], gps=None)
        return
    lf = None
    for tryb in ('a', 'r'):             # blokada działa też na pliku otwartym tylko do odczytu
        try:
            lf = open(LOCK, tryb); break
        except OSError:
            pass
    try:
        if lf:
            try:
                fcntl.flock(lf, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except OSError:
                return                  # mesarctl właśnie czyta albo wgrywa — spróbujemy za chwilę
        fd = otworz(dev)
        try:
            czytaj(fd, 0.2); os.write(fd, b'\r'); czytaj(fd, 0.2)
            strony = []
            h = pytaj(fd, 'sar heard 0')
            if h is None:
                RPT.update(czas=int(time.time()), sn=r.get('sn'), blad='przekaźnik nie odpowiada po USB')
                return
            stare = not h.startswith('H ')
            if not stare:
                strony.append(h)
                m = re.match(r'H (\d+)', h)
                for i in range(1, min(6, (int(m[1]) + 2) // 3 if m else 0)):
                    strony.append(pytaj(fd, f'sar heard {i}') or '')
            diag = pytaj(fd, 'sar heard diag') or ''
            RPT['diag'] = diag[2:].strip()[:160] if diag.startswith('D ') else ''
            g = pytaj(fd, 'sar gps') or ''
            m = re.match(r'GPS: fix (TAK|nie), (-?[\d.]+),(-?[\d.]+), wys (-?\d+) m, sat (\d+), wiek (\d+) s', g)
            gps = {'fix': m[1] == 'TAK', 'lat': float(m[2]), 'lon': float(m[3]), 'wys': int(m[4]), 'sat': int(m[5]), 'wiek': int(m[6])} if m else ({'fix': False, 'opis': g[4:].strip()[:120]} if g.startswith('GPS:') else None)
            ns = pytaj(fd, 'neighbors') or ''
            RPT.update(czas=int(time.time()), sn=r.get('sn'), nazwa=r.get('nazwa', ''), slyszy=slyszy_parsuj(strony), gps=gps, sasiedzi='' if ns == '-none-' else ns[:600],
                       blad='firmware przekaźnika starsze niż MeSAR 0.5.2 — nie podaje, kogo słyszy' if stare else '')
        finally:
            os.close(fd)
    except OSError as e:
        RPT.update(czas=int(time.time()), blad='błąd odczytu przekaźnika: ' + str(e)[:80])
    finally:
        if lf:
            lf.close()


def petla_rpt():
    while True:
        try:
            rpt_raz()
        except Exception as e:
            RPT['blad'] = 'błąd: ' + str(e)[:80]
        time.sleep(RPT_CO)


def stan(pelny=False):
    now = time.time()
    with L:
        for k in [k for k, v in KLIENCI.items() if now - v['t'] > 60]:
            del KLIENCI[k]
        kl = len(KLIENCI)
    rr = radia()
    c = next((r for r in rr if r.get('rola') == 'companion'), None) or {}
    p = next((r for r in rr if r.get('rola') == 'przekaźnik'), None) or {}
    pole = lambda r, *ks: {k: r.get(k) for k in ks if r.get(k) not in (None, '')}
    d = {'czas': int(now),
         'companion': {'jest': ST['fd'] is not None, 'od': int(ST['od']), 'klienci': kl, 'rx': ST['rx'], 'tx': ST['tx'], 'ostatnia_rx': int(ST['ostatnia_rx']), 'blad': ST['blad'],
                       'wstrzymany': max(0, int(ST['pauza'] - now)), **pole(c, 'sn', 'nazwa', 'wersja', 'fw_mesar', 'freq', 'bw', 'sf', 'cr', 'moc', 'bateria_mv', 'plytka'), **({'self': ST['self']} if ST['self'] else {})},
         'rpt': {'jest': bool(p) and not p.get('blad'), 'odczyt': RPT['czas'], 'blad': RPT['blad'] or p.get('blad', ''), 'slyszy': RPT['slyszy'], 'diag': RPT.get('diag', ''), 'gps': RPT['gps'] or p.get('gps'), 'sasiedzi': RPT['sasiedzi'] or '',
                 **pole(p, 'sn', 'nazwa', 'wersja', 'fw_mesar', 'freq', 'bw', 'sf', 'cr', 'moc', 'zegar', 'sar', 'stat', 'plytka')}}
    if pelny:
        d['companion']['dev'] = ST['dev']
    return d


class H(BaseHTTPRequestHandler):
    server_version = 'mesar-radio'
    protocol_version = 'HTTP/1.1'

    def log_message(self, fmt, *a):
        pass

    def send(self, code, obj):
        b = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(b)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(b)

    def body(self):
        n = int(self.headers.get('Content-Length') or 0)
        if n > 200000:
            return None
        try:
            return json.loads(self.rfile.read(n) or b'{}')
        except ValueError:
            return None

    def lokalny(self):
        return self.client_address[0] in ('127.0.0.1', '::1') and not self.headers.get('X-Forwarded-For')

    def klient(self, q):
        c = (q.get('c') or [''])[0]
        return c if re.fullmatch(r'[A-Za-z0-9_-]{4,40}', c) else None

    def do_GET(self):
        u = urlparse(self.path); q = parse_qs(u.query)
        if u.path == '/radio/stan':
            return self.send(200, stan())
        if u.path == '/wewn/stan' and self.lokalny():
            return self.send(200, stan(True))
        if u.path == '/radio/strumien':
            c = self.klient(q)
            if not c:
                return self.send(400, {'blad': 'brak identyfikatora urządzenia'})
            # Każde połączenie strumienia dostaje WŁASNĄ kolejkę i zastępuje poprzednie połączenie tego samego urządzenia (20.12.2026 wieczór):
            # po przeładowaniu strony przeglądarka łączy się z tym samym identyfikatorem, a stary wątek potrafił jeszcze żyć i zabierać
            # ramki ze wspólnej kolejki — aplikacja nie dostawała odpowiedzi radia („kanał nieustawiony w radiu”, brak szumu, brak ramek).
            with L:
                k = KLIENCI[c] = {'q': queue.Queue(maxsize=600), 't': time.time()}
            self.send_response(200)
            self.send_header('Content-Type', 'text/event-stream')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('X-Accel-Buffering', 'no')
            self.send_header('Connection', 'close')
            self.end_headers()
            self.close_connection = True
            try:
                self.wfile.write(('event: stan\ndata: ' + json.dumps({'jest': ST['fd'] is not None}) + '\n\n').encode()); self.wfile.flush()
                jest = ST['fd'] is not None
                while True:
                    if KLIENCI.get(c) is not k:          # nowsze połączenie tego urządzenia (albo wpis wygasł) — to kończy pracę
                        return
                    try:
                        b = k['q'].get(timeout=2)
                        self.wfile.write(f'data: {b}\n\n'.encode())
                    except queue.Empty:
                        teraz = ST['fd'] is not None
                        if teraz != jest:
                            jest = teraz
                            self.wfile.write(('event: stan\ndata: ' + json.dumps({'jest': jest}) + '\n\n').encode())
                        else:
                            self.wfile.write(b': .\n\n')
                    self.wfile.flush()
                    k['t'] = time.time()
            except (BrokenPipeError, ConnectionResetError, OSError):
                return
        return self.send(404, {'blad': 'nie ma takiego adresu'})

    def do_POST(self):
        u = urlparse(self.path); q = parse_qs(u.query)
        b = self.body()
        if b is None:
            return self.send(400, {'blad': 'zła treść'})
        if u.path == '/radio/tx':
            c = self.klient(q)
            if not c:
                return self.send(400, {'blad': 'brak identyfikatora urządzenia'})
            with L:
                if c in KLIENCI:
                    KLIENCI[c]['t'] = time.time()
            try:
                for f in (b.get('f') or [])[:20]:
                    p = base64.b64decode(f)
                    if 0 < len(p) <= 512:
                        nadaj(p, c)
            except (OSError, ValueError) as e:
                return self.send(503, {'blad': str(e)[:120]})
            return self.send(200, {'ok': True})
        if not self.lokalny():
            return self.send(404, {'blad': 'nie ma takiego adresu'})
        if u.path == '/wewn/ramka':        # polecenie do companiona od mesarctl → pierwsza odpowiedź
            try:
                p = bytes.fromhex(b.get('hex', ''))
            except ValueError:
                return self.send(400, {'blad': 'zła ramka'})
            with WEWN_L:
                while not WEWN.empty():
                    WEWN.get_nowait()
                try:
                    nadaj(p, 'wewn')
                except OSError as e:
                    return self.send(503, {'blad': str(e)[:120]})
                try:
                    o = WEWN.get(timeout=min(5, float(b.get('s', 1.5))))
                except queue.Empty:
                    o = None
                if ST['ostatni'] == 'wewn':
                    ST['ostatni'] = None
            return self.send(200, {'hex': o.hex() if o is not None else None})
        if u.path == '/wewn/zwolnij':      # oddaj port companiona (wgrywanie firmware, restart radia)
            ST['pauza'] = time.time() + min(300, max(0, float(b.get('s', 120))))
            zamknij('port oddany na czas wgrywania firmware' if b.get('s', 120) else '')
            return self.send(200, {'ok': True})
        if u.path == '/wewn/zdalny':       # urządzenia dowódcy przez internet (app.mesar.pl): pompuje mesar-auth — tx do radia, rx z radia; {tx: [{c, f}], klienci: [c]} → {rx: [{c, f}], jest}
            teraz = time.time()
            with L:
                for c in (b.get('klienci') or [])[:30]:
                    if isinstance(c, str) and re.fullmatch(r'[A-Za-z0-9_-]{4,40}', c):
                        k = KLIENCI.get('z:' + c)
                        if not k:
                            k = KLIENCI['z:' + c] = {'q': queue.Queue(maxsize=600), 't': teraz, 'zdalny': True}
                        k['t'] = teraz
            wyslane = 0
            for x in (b.get('tx') or [])[:40]:
                try:
                    p = base64.b64decode(x.get('f', ''))
                    if 0 < len(p) <= 512 and isinstance(x.get('c'), str):
                        nadaj(p, 'z:' + x['c']); wyslane += 1
                except (OSError, ValueError):
                    pass
            koniec = time.time() + (0.35 if wyslane else float(b.get('czekaj', 0)))   # po nadaniu chwila na odpowiedź radia; bez nadawania — czekamy na ramki z eteru
            rx = []
            while True:
                with L:
                    zd = [(c, k) for c, k in KLIENCI.items() if k.get('zdalny')]
                for c, k in zd:
                    while True:
                        try:
                            rx.append({'c': c[2:], 'f': k['q'].get_nowait()})
                        except queue.Empty:
                            break
                if rx or time.time() >= koniec:
                    break
                time.sleep(0.05)
            return self.send(200, {'rx': rx, 'jest': ST['fd'] is not None})
        if u.path == '/wewn/odswiez':      # po zmianie w przekaźniku — odczytaj go od razu
            threading.Thread(target=rpt_raz, daemon=True).start()
            return self.send(200, {'ok': True})
        return self.send(404, {'blad': 'nie ma takiego adresu'})


def main():
    threading.Thread(target=petla_companion, daemon=True).start()
    threading.Thread(target=petla_nadawania, daemon=True).start()
    threading.Thread(target=petla_rpt, daemon=True).start()
    s = ThreadingHTTPServer(('127.0.0.1', PORT), H)
    s.daemon_threads = True
    s.serve_forever()


if __name__ == '__main__':
    main()
