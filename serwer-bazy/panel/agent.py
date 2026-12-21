#!/usr/bin/python3 -I
"""Agent panelu serwera bazy (/admin). Działa jako użytkownik mesar-panel na 127.0.0.1:9100, za Caddy.

Caddy sprawdza hasło panelu i dokleja nagłówek X-Mesar-Panel z sekretem — bez niego agent nic nie zwraca
(runner GitHub na tym samym komputerze nie zna sekretu, więc nie zatwierdzi sam swojej prośby).
Wszystkie zmiany idą przez `sudo mesarctl` z listą dozwolonych poleceń (sudoers).
"""
import json, os, re, subprocess, time, hmac, urllib.error, urllib.request
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

WWW = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'www')
SECRET_FILE = '/etc/mesar/panel-sekret'
MESARCTL = '/opt/mesar/bin/mesarctl'
TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png'}
USLUGA = re.compile(r'^[a-z0-9_]{2,20}$')

try:
    SECRET = open(SECRET_FILE).read().strip()
except Exception:
    SECRET = ''

_cache = {'t': 0, 'v': None}


def ctl(*args, timeout=60):
    r = subprocess.run(['sudo', '-n', MESARCTL, *args], capture_output=True, text=True, timeout=timeout)
    return r.returncode, r.stdout, r.stderr


def radio(path, body=None, timeout=15):
    """Usługa mesar-radio na tym komputerze (zakładka Odbiornik Remote ID) → (kod, treść)"""
    req = urllib.request.Request('http://127.0.0.1:9103' + path, data=json.dumps(body).encode() if body is not None else None, headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()
    except OSError:
        return 503, json.dumps({'blad': 'Usługa mesar-radio nie odpowiada'}).encode()


def stan():
    if time.time() - _cache['t'] > 4 or _cache['v'] is None:
        rc, o, e = ctl('stan', '--json')
        if rc:
            raise RuntimeError(e.strip()[-300:] or 'mesarctl stan nie działa')
        _cache['v'] = o; _cache['t'] = time.time()
    return _cache['v']


class H(BaseHTTPRequestHandler):
    server_version = 'mesar-panel'

    def log_message(self, fmt, *a):
        pass

    def ok_secret(self):
        got = self.headers.get('X-Mesar-Panel', '')
        return bool(SECRET) and hmac.compare_digest(got, SECRET)

    def send(self, code, body, ctype='application/json; charset=utf-8'):
        if isinstance(body, str):
            body = body.encode()
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Frame-Options', 'DENY')
        self.end_headers()
        self.wfile.write(body)

    def err(self, code, msg):
        self.send(code, json.dumps({'blad': msg}, ensure_ascii=False))

    def do_GET(self):
        if not self.ok_secret():
            return self.err(403, 'brak dostępu')
        u = urlparse(self.path)
        p = u.path
        q = parse_qs(u.query)
        try:
            if p == '/admin/api/stan':
                return self.send(200, stan())
            if p == '/admin/api/logi':
                s = (q.get('u') or [''])[0]
                if not USLUGA.match(s):
                    return self.err(400, 'zła usługa')
                rc, o, e = ctl('logi', s, (q.get('n') or ['300'])[0], timeout=40)
                return self.send(200, json.dumps({'tekst': o or e}, ensure_ascii=False))
            if p == '/admin/api/dziennik':
                rc, o, e = ctl('dziennik', '400')
                return self.send(200, json.dumps({'tekst': o}, ensure_ascii=False))
            if p == '/admin/api/rid':
                return self.send(*radio('/wewn/rid'))
            if p == '/admin/api/rid-historia':
                return self.send(*radio('/wewn/rid-historia'))
            if p == '/admin/api/rid-csv':
                dz = (q.get('dzien') or [''])[0]
                if not re.fullmatch(r'\d{4}-\d\d-\d\d', dz):
                    return self.err(400, 'zły dzień')
                kod, t = radio('/wewn/rid-csv?dzien=' + dz)
                return self.send(200, json.loads(t)['csv'], 'text/csv; charset=utf-8') if kod == 200 else self.send(kod, t)
            m = re.fullmatch(r'/admin/api/kafel/(\d{1,2})/(\d{1,7})/(\d{1,7})\.png', p)
            if m:                                             # podkład mapy w panelu: kafle serwera (z dysku, a gdy jest internet — uzupełniane)
                try:
                    with urllib.request.urlopen('http://127.0.0.1:9102/tiles/mapa/%s/%s/%s.png' % m.groups(), timeout=20) as r:
                        return self.send(200, r.read(), 'image/png')
                except OSError:
                    return self.err(404, 'brak kafla')
            if p == '/admin/api/prosby':
                rc, o, e = ctl('prosby', '--wszystkie')
                return self.send(200, o or '[]')
        except Exception as ex:
            return self.err(500, str(ex))
        if p in ('/admin', '/admin/'):
            p = '/admin/index.html'
        if p.startswith('/admin/') and '..' not in p:
            f = os.path.join(WWW, p[len('/admin/'):])
            if os.path.isfile(f):
                return self.send(200, open(f, 'rb').read(), TYPES.get(os.path.splitext(f)[1], 'application/octet-stream'))
        return self.err(404, 'nie ma')

    def do_POST(self):
        # zapis tylko z naszej strony: nagłówek X-Mesar (formularz z obcej strony go nie doda)
        if not self.ok_secret() or self.headers.get('X-Mesar') != '1':
            return self.err(403, 'brak dostępu')
        n = int(self.headers.get('Content-Length') or 0)
        try:
            body = json.loads(self.rfile.read(min(n, 4096)) or b'{}')
        except Exception:
            return self.err(400, 'zły JSON')
        p = urlparse(self.path).path
        try:
            if p == '/admin/api/restart':
                s = str(body.get('u', ''))
                if not USLUGA.match(s):
                    return self.err(400, 'zła usługa')
                rc, o, e = ctl('restart', s, timeout=200)
            elif p == '/admin/api/decyzja':
                rc, o, e = ctl('decyzja', str(body.get('id', '')), 'tak' if body.get('tak') else 'nie')
            elif p == '/admin/api/akcja':
                rc, o, e = ctl('akcja', 'on' if body.get('on') else 'off')
            elif p == '/admin/api/kopia':
                rc, o, e = ctl('kopia', timeout=600)
            elif p == '/admin/api/radia':                     # odczyt radiów LoRa na USB (przekaźnik, companion)
                rc, o, e = ctl('radia', '--json', timeout=120)
            elif p == '/admin/api/fw-sprawdz':                # nowe firmware na GitHubie → kopia na serwerze
                rc, o, e = ctl('fw-sprawdz', '--json', timeout=180)
            elif p == '/admin/api/radio-wgraj':               # firmware MeSAR na RAK 11300 po USB
                rola, sn = str(body.get('rola', '')), str(body.get('sn', ''))
                if rola not in ('rpt', 'companion') or not re.fullmatch(r'[A-Za-z0-9_.:-]{4,80}', sn):
                    return self.err(400, 'Podaj rolę (rpt / companion) i numer seryjny radia')
                rc, o, e = ctl('radio-wgraj', rola, sn, timeout=300)
            elif p == '/admin/api/radio-ust':                 # zakładka LoRa: nazwa, advert, discovery, restart, zegar radia na USB
                sn, co, w = str(body.get('sn', '')), str(body.get('co', '')), str(body.get('wartosc', ''))[:64]
                if not re.fullmatch(r'[A-Za-z0-9]{4,40}', sn) or co not in ('nazwa', 'advert', 'discovery', 'restart', 'zegar'):
                    return self.err(400, 'Podaj numer seryjny radia i czynność')
                rc, o, e = ctl('radio-ust', sn, co, *([w] if co == 'nazwa' else []), timeout=60)
                if rc == 0:
                    _cache['t'] = 0
                    return self.send(200, json.dumps({'ok': True, 'wynik': o.strip().splitlines()[-1][:300] if o.strip() else ''}, ensure_ascii=False))
            elif p == '/admin/api/rid-ust':                   # nazwa drona, nasz / obcy
                return self.send(*radio('/wewn/rid-ust', {k: str(body.get(k, ''))[:40] for k in ('klucz', 'nazwa', 'czyj')}))
            elif p == '/admin/api/rid-szukaj':
                return self.send(*radio('/wewn/rid-szukaj', {}))
            elif p == '/admin/api/ekran':
                n = str(body.get('nazwa', ''))
                if not re.fullmatch(r'[a-z0-9-]{2,20}', n):
                    return self.err(400, 'Nazwa: małe litery, cyfry, myślnik (np. tv2)')
                rc, o, e = ctl('ekran-dodaj', n)
                if rc == 0:
                    _cache['t'] = 0
                    return self.send(200, o.strip())
            elif p == '/admin/api/ekran-usun':
                n = str(body.get('nazwa', ''))
                if not re.fullmatch(r'[a-z0-9-]{2,20}', n):
                    return self.err(400, 'zła nazwa')
                rc, o, e = ctl('ekran-usun', n)
            else:
                return self.err(404, 'nie ma')
        except Exception as ex:
            return self.err(500, str(ex))
        _cache['t'] = 0
        if rc:
            return self.err(409, (e or o).strip().splitlines()[-1][:300] if (e or o).strip() else 'błąd')
        return self.send(200, json.dumps({'ok': True}))


if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1', 9100), H).serve_forever()
