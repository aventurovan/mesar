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


# ---------- odbiornik Remote ID dronów (ESP32 z firmware MeSAR-RID) na USB serwera — 21.12.2026 ----------
# Odbiornik tylko mówi (linie JSON: hello, hb co 5 s, rid = dron); serwer nic do niego nie wysyła. Port rozpoznajemy po tym, co przychodzi:
# kandydat, który przez 20 s nie przyśle linii MeSAR-RID, jest pomijany do przepięcia albo „Szukaj ponownie” (otwarcie portu potrafi zrestartować płytkę).
RID_KAT = os.environ.get('MESAR_RID_KAT') or (os.environ.get('STATE_DIRECTORY', '').split(':')[0] or '/var/lib/mesar-rid')
RID_CZEKAJ = float(os.environ.get('MESAR_RID_CZEKAJ', '20'))
RID_DNI = 30                           # tyle dni trzymamy zapis przelotów
RID = {'fd': None, 'dev': None, 'od': 0, 'hb': None, 'hb_t': 0, 'linie': 0, 'blad': '', 'szuka': ''}
DRONY = {}                             # mac → ostatnie dane, ślad i skrajne wartości bieżącego przelotu
RID_POMIN = {}                         # port → znacznik urządzenia, które nie jest odbiornikiem
RL = threading.RLock()
RID_LICZBY = ('lat', 'lon', 'alt', 'h', 'spd', 'vs', 'dir', 'plat', 'plon', 'rssi', 'ua', 'st')
PRZERWA = 300                          # po tylu sekundach ciszy to już następny przelot


def rid_znane():
    try:
        with open(f'{RID_KAT}/znane.json') as f:
            d = json.load(f)
            return d if isinstance(d, dict) else {}
    except (OSError, ValueError):
        return {}


ZNANE = rid_znane()


def rid_klucz(d):
    return d.get('id') or d['mac']     # numer seryjny jest stały; adres MAC bywa losowy


def rid_opis(d):
    z = ZNANE.get(rid_klucz(d)) or {}
    return {'nazwa': z.get('nazwa', ''), 'czyj': z.get('czyj', '')}


def rid_porty():
    znane_sn = [r.get('sn') for r in radia() if r.get('sn')]
    out = []
    if os.environ.get('MESAR_RID_DEV'):
        out.append(os.environ['MESAR_RID_DEV'])
    for link in ['/dev/rid', *sorted(glob.glob(BYID + '/*'))]:
        n = os.path.basename(link)
        if link != '/dev/rid' and (not re.search(r'espressif|303a|cp210|1a86|ch34|ch91|wch', n, re.I) or any(sn in n for sn in znane_sn)):
            continue
        d = os.path.realpath(link)
        if os.path.exists(d) and d not in out and d != ST['dev']:
            out.append(d)
    return out


def rid_znacznik(dev):
    try:
        s = os.stat(dev)
        return (s.st_ino, s.st_ctime_ns if dev.startswith('/dev/tty') else 0)
    except OSError:
        return None


def rid_zapis(d, t):
    """Zapis do pliku dnia, najwyżej raz na 5 s na drona"""
    if t - d.get('_zapis', 0) < 5:
        return
    d['_zapis'] = t
    w = {'t': int(t), 'mac': d['mac'], **{k: d[k] for k in ('id', 'op', 'src', *RID_LICZBY) if d.get(k) not in (None, '')}}
    try:
        with open(f'{RID_KAT}/{time.strftime("%Y-%m-%d", time.localtime(t))}.jsonl', 'a') as f:
            f.write(json.dumps(w, ensure_ascii=False) + '\n')
    except OSError as e:
        RID['blad'] = 'nie mogę zapisać dziennika przelotów: ' + str(e)[:80]


def rid_linia(tekst):
    """Jedna linia z odbiornika → True, gdy to MeSAR-RID"""
    try:
        m = json.loads(tekst)
    except ValueError:
        return False
    if not isinstance(m, dict) or m.get('t') not in ('hello', 'hb', 'rid'):
        return False
    t = time.time()
    RID['linie'] += 1
    if m['t'] == 'hello':
        RID['hb'] = {**(RID['hb'] or {}), 'v': str(m.get('v', ''))[:20]}; RID['hb_t'] = t
        return True
    if m['t'] == 'hb':
        RID['hb'] = {'v': str(m.get('v', ''))[:20], **{k: m[k] for k in ('n', 'ch', 'up') if isinstance(m.get(k), (int, float))},
                     **{k: [x for x in m[k] if isinstance(x, (int, float))][:14] for k in ('w', 'fr') if isinstance(m.get(k), list)}}
        RID['hb_t'] = t
        return True
    mac = str(m.get('mac', ''))
    if not re.fullmatch(r'[0-9A-Fa-f]{12}', mac):
        return True
    la, lo = m.get('lat'), m.get('lon')
    poz = all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in (la, lo)) and abs(la) <= 90 and abs(lo) <= 180 and (la, lo) != (0, 0)
    if not poz:
        m.pop('lat', None); m.pop('lon', None)
    with RL:
        d = DRONY.get(mac)
        if d is None or t - d['ostatni'] > PRZERWA:
            d = DRONY[mac] = {'mac': mac, 'pierwszy': t, 'ile': 0, 'slad': [], 'maxh': None, 'maxspd': None, **({'id': d['id']} if d and d.get('id') else {})}
        for k, n in (('id', 20), ('op', 20), ('self', 24), ('src', 8)):
            if isinstance(m.get(k), str) and m[k]:
                d[k] = m[k][:n]
        for k in RID_LICZBY:
            v = m.get(k)
            if isinstance(v, (int, float)) and not isinstance(v, bool) and abs(v) < 1e7:
                d[k] = v
        d['ile'] += 1; d['ostatni'] = t
        if poz:
            d['poz_t'] = t
            s = d['slad']
            if not s or abs(s[-1][0] - d['lat']) + abs(s[-1][1] - d['lon']) > 0.00003:
                s.append([round(d['lat'], 6), round(d['lon'], 6), int(t), d.get('h')])
                del s[:-1500]
        for k, z in (('maxh', 'h'), ('maxspd', 'spd')):
            if d.get(z) is not None and (d[k] is None or d[z] > d[k]):
                d[k] = d[z]
        rid_zapis(d, t)
        for k in [k for k, x in DRONY.items() if t - x['ostatni'] > 6 * 3600]:
            del DRONY[k]
    return True


def rid_zamknij(powod=''):
    fd = RID['fd']
    RID.update(fd=None, dev=None, od=0, hb=None, hb_t=0, blad=powod)
    if fd is not None:
        try:
            os.close(fd)
        except OSError:
            pass


def rid_sluchaj(fd, dev, proba):
    """Czyta linie; proba=True: do pierwszej linii MeSAR-RID (→ True) albo do końca czasu (→ False). proba=False: aż port zniknie."""
    buf, start = b'', time.time()
    while True:
        if proba and time.time() - start > RID_CZEKAJ:
            return False, buf
        if not proba and RID['hb_t'] and time.time() - RID['hb_t'] > 60:
            raise OSError('odbiornik milczy od minuty')
        r, _, _ = select.select([fd], [], [], 0.5)
        if not r:
            continue
        try:
            d = os.read(fd, 4096)
        except BlockingIOError:
            continue
        if not d:
            raise OSError('port zamknięty')
        buf += d
        while b'\n' in buf:
            l, buf = buf.split(b'\n', 1)
            if rid_linia(l.decode('utf-8', 'replace').strip()) and proba:
                return True, buf
        if len(buf) > 8000:
            buf = b''


def rid_sprzataj():
    granica = time.strftime('%Y-%m-%d', time.localtime(time.time() - RID_DNI * 86400))
    for f in glob.glob(RID_KAT + '/20*.jsonl'):
        if os.path.basename(f)[:10] < granica:
            try:
                os.unlink(f)
            except OSError:
                pass


def petla_rid():
    sprz = 0
    while True:
        try:
            if time.time() - sprz > 6 * 3600:
                sprz = time.time(); rid_sprzataj()
            for dev in rid_porty():
                zn = rid_znacznik(dev)
                if zn is None or RID_POMIN.get(dev) == zn:
                    continue
                RID['szuka'] = dev
                try:
                    fd = otworz(dev)
                except OSError as e:
                    RID['blad'] = f'nie mogę otworzyć {dev}: {str(e)[:60]}'
                    continue
                try:
                    jest, reszta = rid_sluchaj(fd, dev, True)
                except (OSError, ValueError):
                    jest = None
                if not jest:
                    os.close(fd)
                    if jest is False:
                        RID_POMIN[dev] = zn
                    continue
                RID.update(fd=fd, dev=dev, od=time.time(), blad='', szuka='')
                try:
                    rid_sluchaj(fd, dev, False)
                except (OSError, ValueError) as e:
                    rid_zamknij('odbiornik odłączony: ' + str(e)[:60])
                break
            RID['szuka'] = ''
        except Exception as e:
            RID['blad'] = 'błąd: ' + str(e)[:80]
        time.sleep(3)


def rid_skrot():
    t = time.time()
    with RL:
        n = sum(1 for d in DRONY.values() if t - d['ostatni'] < 60)
        o = sum(1 for d in DRONY.values() if t - d['ostatni'] < 60 and rid_opis(d)['czyj'] != 'nasz')
    return {'jest': RID['fd'] is not None, 'fw': (RID['hb'] or {}).get('v', ''), 'n': n, 'obce': o, 'blad': RID['blad']}


def rid_dla_aplikacji():
    """Drony słyszane w ostatnich 90 s, w tym samym układzie co linia z odbiornika (app/www/js/drones.js)"""
    t = time.time()
    with RL:
        l = [{'t': 'rid', 'wiek': round(t - d['ostatni'], 1), **{k: d[k] for k in ('mac', 'id', 'op', 'src', *RID_LICZBY) if d.get(k) not in (None, '')}, **rid_opis(d)}
             for d in DRONY.values() if t - d['ostatni'] < 90 and d.get('lat') is not None]
    return {'jest': RID['fd'] is not None, 'hb': RID['hb'], 'drony': l}


def rid_pelny():
    t = time.time()
    with RL:
        l = [{**{k: v for k, v in d.items() if not k.startswith('_') and k != 'slad'}, 'slad': d['slad'][-600:], 'wiek': round(t - d['ostatni'], 1),
              'poz_wiek': round(t - d['poz_t'], 1) if d.get('poz_t') else None, 'klucz': rid_klucz(d), **rid_opis(d)} for d in DRONY.values()]
    g = RPT.get('gps') or {}
    return {'czas': int(t), 'jest': RID['fd'] is not None, 'dev': RID['dev'], 'od': int(RID['od']), 'hb': RID['hb'], 'hb_wiek': round(t - RID['hb_t'], 1) if RID['hb_t'] else None,
            'linie': RID['linie'], 'blad': RID['blad'], 'szuka': RID['szuka'], 'pominiete': [d for d, z in RID_POMIN.items() if rid_znacznik(d) == z],
            'woz': {'lat': g['lat'], 'lon': g['lon']} if g.get('fix') else None, 'drony': l, 'dni': rid_dni()}


def rid_dni():
    return sorted((os.path.basename(f)[:10] for f in glob.glob(RID_KAT + '/20*.jsonl')), reverse=True)


def rid_wiersze(dzien):
    try:
        with open(f'{RID_KAT}/{dzien}.jsonl') as f:
            for l in f:
                try:
                    yield json.loads(l)
                except ValueError:
                    pass
    except OSError:
        return


def rid_historia(dni=7):
    """Przeloty z zapisu: ten sam dron bez przerwy dłuższej niż 5 min"""
    out, otw = [], {}
    for dz in sorted(rid_dni()[:dni]):
        for w in rid_wiersze(dz):
            k = w.get('id') or w['mac']
            p = otw.get(k)
            if p is None or w['t'] - p['koniec'] > PRZERWA:
                p = otw[k] = {'klucz': k, 'mac': w['mac'], 'start': w['t'], 'koniec': w['t'], 'maxh': None, 'maxspd': None, 'rssi': None}
                out.append(p)
            p['koniec'] = w['t']
            for a, b in (('maxh', 'h'), ('maxspd', 'spd'), ('rssi', 'rssi')):
                if w.get(b) is not None and (p[a] is None or w[b] > p[a]):
                    p[a] = w[b]
            for a in ('op', 'plat', 'plon', 'lat', 'lon'):
                if w.get(a) not in (None, ''):
                    p[a] = w[a]
    for p in out:
        p.update(rid_opis({'id': p['klucz'], 'mac': p['mac']}))
    return out[::-1][:200]


def rid_csv(dzien):
    kol = ['czas', 'nazwa', 'czyj', 'id', 'mac', 'op', 'lat', 'lon', 'h', 'alt', 'spd', 'dir', 'plat', 'plon', 'rssi', 'src']
    out = [';'.join(kol)]
    for w in rid_wiersze(dzien):
        w = {**w, **rid_opis(w), 'czas': time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(w['t']))}
        # tekst z eteru: bez średników i bez znaków, od których arkusz zaczyna formułę
        out.append(';'.join(str(w[k]).replace('.', ',') if isinstance(w.get(k), float) else re.sub(r'^[=+@-]+', '', re.sub(r'[;\r\n"]', ' ', str(w.get(k, '')))) if isinstance(w.get(k), str) else str(w.get(k, '')) for k in kol))
    return '\ufeff' + '\r\n'.join(out) + '\r\n'


def rid_ustaw(b):
    k, n, c = str(b.get('klucz', ''))[:20], re.sub(r'[\x00-\x1f]', '', str(b.get('nazwa', ''))).strip()[:24], b.get('czyj', '')
    if not k or c not in ('', 'nasz', 'obcy'):
        raise ValueError('zły dron albo oznaczenie')
    with RL:
        if n or c:
            ZNANE[k] = {'nazwa': n, 'czyj': c}
        else:
            ZNANE.pop(k, None)
        tmp = f'{RID_KAT}/.znane.tmp'
        with open(tmp, 'w') as f:
            json.dump(ZNANE, f, ensure_ascii=False)
        os.replace(tmp, f'{RID_KAT}/znane.json')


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
    d['rid'] = rid_skrot()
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
        if u.path == '/radio/rid':         # drony z odbiornika Remote ID dla aplikacji dowódcy
            return self.send(200, rid_dla_aplikacji())
        if u.path == '/wewn/rid' and self.lokalny():
            return self.send(200, rid_pelny())
        if u.path == '/wewn/rid-historia' and self.lokalny():
            return self.send(200, rid_historia())
        if u.path == '/wewn/rid-csv' and self.lokalny():
            dz = (q.get('dzien') or [''])[0]
            if not re.fullmatch(r'\d{4}-\d\d-\d\d', dz):
                return self.send(400, {'blad': 'zły dzień'})
            return self.send(200, {'csv': rid_csv(dz)})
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
        if u.path == '/wewn/rid-ust':      # nazwa drona i oznaczenie nasz / obcy
            try:
                rid_ustaw(b)
            except (ValueError, OSError) as e:
                return self.send(400, {'blad': str(e)[:120]})
            return self.send(200, {'ok': True})
        if u.path == '/wewn/rid-szukaj':   # sprawdź jeszcze raz porty, które wcześniej nie okazały się odbiornikiem
            RID_POMIN.clear()
            return self.send(200, {'ok': True})
        if u.path == '/wewn/odswiez':      # po zmianie w przekaźniku — odczytaj go od razu
            threading.Thread(target=rpt_raz, daemon=True).start()
            return self.send(200, {'ok': True})
        return self.send(404, {'blad': 'nie ma takiego adresu'})


def main():
    threading.Thread(target=petla_companion, daemon=True).start()
    threading.Thread(target=petla_nadawania, daemon=True).start()
    threading.Thread(target=petla_rpt, daemon=True).start()
    threading.Thread(target=petla_rid, daemon=True).start()
    s = ThreadingHTTPServer(('127.0.0.1', PORT), H)
    s.daemon_threads = True
    s.serve_forever()


if __name__ == '__main__':
    main()
