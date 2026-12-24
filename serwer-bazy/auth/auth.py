#!/usr/bin/python3 -I
"""Logowanie do aplikacji MeSAR na serwerze bazy (local.mesar.pl), także bez internetu.

Użytkownik mesar-auth, 127.0.0.1:9101, za Caddy.
- Co 5 min pobiera z api.mesar.pl/auth/sync kopię kont (skróty haseł PBKDF2, PIN-y dowódców, kanał grupy)
  do /opt/mesar/data/auth/konta.json. Token synchronizacji: /etc/mesar/sync-token.
- Logowanie: z internetem — przez serwer w chmurze (on decyduje), bez internetu — z kopii kont.
- Sesja 30 dni (od ostatniego użycia): ciasteczko mesar_l + ten sam token w aplikacji (nagłówek Authorization).
- Bramka (Caddy forward_auth → /auth/gate): bez sesji przekierowanie na /logowanie.
- Małe ekrany 3,5" (firmware/ekran35): kod z panelu → stały klucz w nagłówku X-Mesar-Ekran, wpuszcza tylko do /ekrany/maly.
- Ekrany TV: stały klucz (/etc/mesar/ekrany.json, tylko skróty), wpuszcza wyłącznie do widoku ekranu.
- Wspólna edycja akcji (POST /auth/rec): własna kopia rekordów stanu w rekordy.db + lustro z chmurą (rekordy.py) — działa bez internetu.
"""
import hashlib, hmac, json, os, re, secrets, socket, sys, threading, time, urllib.request, urllib.error
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs, quote

DIR = '/opt/mesar/data/auth'
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # uruchamiane z -I: katalog skryptu nie jest na ścieżce
try:
    import rekordy
except Exception:      # bez modułu zostaje logowanie; /auth/rec idzie wtedy do chmury
    rekordy = None
import ekrany as ekr
REKORDY = f'{DIR}/rekordy.db'
KONTA = f'{DIR}/konta.json'
SESJE = f'{DIR}/sesje.json'
STAN = f'{DIR}/stan.json'
EKRANY = '/etc/mesar/ekrany.json'
TOKEN_FILE = '/etc/mesar/sync-token'
RADIO_URL = os.environ.get('MESAR_RADIO_URL', 'http://127.0.0.1:9103')   # usługa mesar-radio (most radiowy)
WWW = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'www')
DNI = 30
ITER = 100000
TV_OK = ('/ekran.html', '/js/', '/vendor/', '/css/', '/tiles/', '/icon', '/apple-touch-icon', '/favicon', '/manifest.webmanifest', '/fonts/')
PUBLIC = ('/icon-192.png', '/icon-512.png', '/apple-touch-icon.png', '/apple-touch-icon-precomposed.png', '/favicon.ico', '/manifest.webmanifest')


def ust():
    try:
        return json.load(open('/etc/mesar/ustawienia.json'))
    except Exception:
        return {}


def api_base():
    s = ust()
    if s.get('api_url'):
        return s['api_url'].rstrip('/')
    net = s.get('net_url', 'wss://api.mesar.pl')
    return 'https://' + net.split('://', 1)[-1].split('/')[0]


def sha(s):
    return hashlib.sha256(s.encode()).hexdigest()


def pbkdf2(pw, salt):
    return hashlib.pbkdf2_hmac('sha256', pw.encode(), salt.encode(), ITER).hex()


def zapisz(path, obj):
    tmp = path + '.tmp'
    with open(tmp, 'w') as f:
        json.dump(obj, f)
    os.chmod(tmp, 0o600)
    os.replace(tmp, path)


def wczytaj(path, d):
    try:
        return json.load(open(path))
    except Exception:
        return d


LOCK = threading.Lock()
TRIES = {}


def limit(*keys):
    win = int(time.time() // 900)
    bad = False
    for k in keys:
        w, n = TRIES.get(k, (win, 0))
        n = n + 1 if w == win else 1
        TRIES[k] = (win, n)
        bad = bad or n > 10
    return bad


# ---------- kopia kont ----------

def sync_raz():
    st = wczytaj(STAN, {})
    try:
        tok = open(TOKEN_FILE).read().strip()
    except Exception:
        st.update({'blad': 'brak tokenu synchronizacji (zadanie „konta” w GitHub)', 'proba': int(time.time())})
        zapisz(STAN, st); os.chmod(STAN, 0o644)
        return
    try:
        req = urllib.request.Request(api_base() + '/auth/sync', headers={'x-baza-token': tok, 'User-Agent': 'mesar-baza'})
        with urllib.request.urlopen(req, timeout=20) as r:
            d = json.load(r)
        if not isinstance(d.get('users'), list):
            raise ValueError('zła odpowiedź')
        with LOCK:
            zapisz(KONTA, d)
        st = {'ok': int(time.time()), 'konta': sum(1 for u in d['users'] if u.get('active') and u.get('kind') != 'device'), 'proba': int(time.time())}
    except urllib.error.HTTPError as e:
        st.update({'blad': f'serwer odpowiedział {e.code}', 'proba': int(time.time())})
    except Exception as e:
        st.update({'blad': 'brak połączenia z serwerem kont', 'proba': int(time.time())})
    zapisz(STAN, st); os.chmod(STAN, 0o644)


def radio_petla():
    """Radio bazy przez internet (20.12.2026): stan radiów LoRa do chmury co 20 s + pompa ramek między chmurą a usługą mesar-radio,
    żeby dowódca na app.mesar.pl (tablet poza siecią wozu) nadawał i odbierał companionem wpiętym w serwer.
    Chmura: POST /auth/radio/most {stan?, rx} → {tx, aktywni}; lokalnie: POST 127.0.0.1:9103/wewn/zdalny {tx, klienci, czekaj} → {rx, jest}."""
    def post(url, body, headers=None, timeout=8):
        req = urllib.request.Request(url, data=json.dumps(body).encode(), method='POST', headers={'Content-Type': 'application/json', 'User-Agent': 'mesar-baza', **(headers or {})})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.load(r)
    # 21.12.2026 (wieczór): ramki radia NIE idą już przez chmurę — aplikacja z app.mesar.pl łączy się z mostem radiowym prosto przez tunel
    # (radio.mesar.pl, bilet sprawdza /auth/bilet). Do chmury zostaje tylko znak „serwer bazy jest” co 10 minut (144 zapytania na dobę),
    # po którym api.mesar.pl wie, że może wydawać bilety.
    while True:
        try:
            with urllib.request.urlopen(RADIO_URL + '/radio/stan', timeout=4) as r:
                stan = json.load(r)
            post(api_base() + '/auth/radio', {'stan': stan}, {'x-baza-token': open(TOKEN_FILE).read().strip()})
        except Exception:
            pass
        time.sleep(600)


NET = {'ok': False}
RADIO = {'lora': False, 'gps': False, 'poz': None}      # stan radia i GPS bazy dla małych ekranów


def net_petla():
    """Czy baza ma internet (dla małych ekranów): samo połączenie TCP, bez zapytań do naszej chmury"""
    while True:
        ok = False
        for h in ('1.1.1.1', '8.8.8.8'):
            try:
                socket.create_connection((h, 443), timeout=4).close()
                ok = True
                break
            except OSError:
                pass
        NET['ok'] = ok
        time.sleep(20)


def radio_stan_petla():
    """Małe ekrany: czy radio LoRa bazy działa (companion podłączony, bez błędu) i czy GPS bazy ma pozycję (przekaźnik) — z usługi mesar-radio"""
    while True:
        try:
            with urllib.request.urlopen(RADIO_URL + '/radio/stan', timeout=5) as r:
                RADIO.update(radio_skrot(json.loads(r.read())))
        except Exception:
            RADIO.update(lora=False, gps=False)
        time.sleep(5)


def radio_skrot(d):
    c, r = d.get('companion') or {}, d.get('rpt') or {}
    g = r.get('gps') or {}
    fix = bool(r.get('jest') and g.get('fix')) and (d.get('czas') or 0) - (r.get('odczyt') or 0) < 180
    return {'lora': bool(c.get('jest') and not c.get('blad')), 'gps': fix, **({'poz': [g['lat'], g['lon']]} if fix and 'lat' in g else {})}


def sync_petla():
    while True:
        sync_raz()
        time.sleep(300)


def konta():
    return wczytaj(KONTA, {'users': [], 'channel': None})


def uzytkownik(uid=None, email=None):
    for u in konta()['users']:
        if (uid is not None and u.get('id') == uid) or (email is not None and (u.get('email') or '').lower() == email):
            return u
    return None


def publiczny(u):
    return {k: v for k, v in u.items() if k not in ('salt', 'hash')}


# ---------- sesje ----------

def nowa_sesja(token, uid, typ):
    with LOCK:
        s = wczytaj(SESJE, {})
        now = time.time()
        s = {k: v for k, v in s.items() if v['exp'] > now}
        s[sha(token)] = {'uid': uid, 'exp': now + DNI * 86400, 'typ': typ}
        zapisz(SESJE, s)


def sesja(token):
    """→ (sesja, użytkownik) albo (None, None). Odnawia sesję przy użyciu."""
    if not token or len(token) > 128:
        return None, None
    h = sha(token)
    with LOCK:
        s = wczytaj(SESJE, {})
        x = s.get(h)
        if not x or x['exp'] < time.time():
            return None, None
        u = uzytkownik(uid=x['uid'])
        if konta()['users'] and (not u or not u.get('active')):
            return None, None          # konto wyłączone w panelu admina (po synchronizacji)
        if x['exp'] - time.time() < (DNI - 1) * 86400:
            x['exp'] = time.time() + DNI * 86400
            zapisz(SESJE, s)
    return x, u or {'id': x['uid']}


def usun_sesje(token):
    with LOCK:
        s = wczytaj(SESJE, {})
        s.pop(sha(token or ''), None)
        zapisz(SESJE, s)


def ekrany():
    return wczytaj(EKRANY, {})


EK = ekr.Ekrany(f'{DIR}/ekrany-ust.json', lambda: ekrany())     # co pokazują telewizory w bazie (22.12.2026)


# ---------- chmura ----------

def chmura(method, path, token=None, body=None, timeout=6):
    """→ (status, json) albo (None, None) gdy brak połączenia."""
    h = {'Content-Type': 'application/json', 'User-Agent': 'mesar-baza'}
    if token:
        h['Authorization'] = 'Bearer ' + token
    data = json.dumps(body).encode() if body is not None else None
    try:
        with urllib.request.urlopen(urllib.request.Request(api_base() + path, data=data, headers=h, method=method), timeout=timeout) as r:
            return r.status, json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b'{}')
        except Exception:
            return e.code, {}
    except Exception:
        return None, None


class H(BaseHTTPRequestHandler):
    server_version = 'mesar-auth'

    def log_message(self, fmt, *a):
        pass

    # --- pomocnicze ---
    def https(self):
        return self.headers.get('X-Forwarded-Proto') == 'https'

    def cookie(self, name):
        for part in (self.headers.get('Cookie') or '').split(';'):
            k, _, v = part.strip().partition('=')
            if k == name:
                return v
        return ''

    def token(self):
        a = self.headers.get('Authorization') or ''
        return a[7:].strip() if a.startswith('Bearer ') else self.cookie('mesar_l')

    def ip(self):
        return (self.headers.get('X-Forwarded-For') or '').split(',')[0].strip()

    def send(self, code, obj=None, headers=None, ctype='application/json; charset=utf-8', raw=None):
        body = raw if raw is not None else (json.dumps(obj, ensure_ascii=False).encode() if obj is not None else b'')
        self.send_response(code)
        for k, v in (headers or []):
            self.send_header(k, v)
        if body or obj is not None:
            self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def set_cookie(self, name, val, age):
        sec = '; Secure' if self.https() else ''
        return ('Set-Cookie', f'{name}={val}; Path=/; HttpOnly; SameSite=Lax; Max-Age={age}{sec}')

    def body(self, limit=65536):
        n = int(self.headers.get('Content-Length') or 0)
        if n > limit:
            return None
        try:
            return json.loads(self.rfile.read(n) or b'{}')
        except Exception:
            return None

    # --- GET ---
    def do_GET(self):
        u = urlparse(self.path)
        p = u.path
        if p == '/auth/bilet':      # radio.mesar.pl (tunel): bilet z chmury zamiast sesji — 21.12.2026
            return self.bilet()
        if p == '/auth/gate':
            return self.gate()
        if p == '/wewn/ekrany':     # dla panelu serwera; Caddy tej ścieżki tu nie kieruje
            return self.send(200, EK.krotko())
        if p == '/ekrany/moj':      # telewizor z kluczem
            n = self.ekran_tv()
            q = parse_qs(u.query)
            nr = (q.get('nr') or ['0'])[0]
            return self.send(200, EK.moj(n, (q.get('w') or [''])[0], int(nr) if nr.isdigit() else 0)) if n else self.send(401, {'error': 'unauthorized'})
        if p == '/ekrany/maly/jest':    # mały ekran szuka serwera bazy w sieci
            return self.send(200, {'mesar': 'baza'})
        if p == '/ekrany/maly/mapa':
            n = EK.maly_nazwa(self.headers.get('X-Mesar-Ekran') or '')
            q = parse_qs(u.query)
            nr, od = (q.get('nr') or [''])[0][:16], (q.get('od') or ['0'])[0]
            m = EK.maly_mapa(n, nr, int(od) if re.fullmatch(r'\d{1,6}', od) else 0) if n else None
            return self.send(200, raw=m[1], ctype='application/octet-stream', headers=[('X-Mapa', m[0])]) if m else self.send(404 if n else 401, {'error': 'no_map'})
        if p == '/ekrany/maly':         # mały ekran 3,5" z kluczem w nagłówku
            n = EK.maly_nazwa(self.headers.get('X-Mesar-Ekran') or '')
            q = parse_qs(u.query)
            rs, fw = (q.get('rssi') or [''])[0], re.sub(r'[^\w.-]', '', (q.get('fw') or [''])[0])
            return self.send(200, EK.maly(n, int(rs) if re.fullmatch(r'-\d{1,3}', rs) else None, fw, NET['ok'], RADIO)) if n else self.send(401, {'error': 'unauthorized'})
        if p == '/ekrany/stan':
            return self.send(200, EK.stan()) if self.dowodca() else self.send(401, {'error': 'unauthorized'})
        if p == '/logowanie':
            return self.send(200, raw=open(f'{WWW}/logowanie.html', 'rb').read(), ctype='text/html; charset=utf-8')
        if p.startswith('/tv/'):
            return self.tv(p[4:])
        if p == '/auth/me':
            return self.me()
        if p == '/auth/channel':
            return self.proxy_or(lambda x, us: {'channel': konta().get('channel')} if konta().get('channel') else None)
        if p == '/auth/roster':
            def lok(x, us):
                if us.get('role') == 'ratownik':
                    return None
                return {'roster': sorted([{'netno': v.get('netno'), 'name': v.get('name'), 'holder': v.get('holder', ''), 'phone': v.get('phone', ''), 'kind': v.get('kind'), 'role': v.get('role')}
                                          for v in konta()['users'] if v.get('active') and v.get('netno') is not None], key=lambda r: r['netno'])}
            return self.proxy_or(lok)
        if p == '/auth/cmdkey':
            def lok(x, us):
                ck = konta().get('cmdkey')
                if not ck or us.get('role') == 'ratownik' or us.get('kind') == 'device':
                    return None
                return {'seed': ck.get('seed'), 'pub': ck.get('pub', '')}
            return self.proxy_or(lok)
        if p.startswith('/auth/'):
            return self.proxy_or(None)
        return self.send(404, {'error': 'not_found'})

    def bilet(self):
        """Bramka mostu radiowego przez tunel (Caddy forward_auth dla radio.mesar.pl). Bilet wydaje api.mesar.pl dowódcy:
        „<ważny do ms>.<id>.<HMAC-SHA256 tokenem tego serwera>” — w adresie (?b=), bo strumień zdarzeń nie wysyła nagłówków."""
        uid = self.bilet_ok(self.headers.get('X-Forwarded-Uri') or '/')
        return self.send(204, headers=[('X-Mesar-User', uid[:40])]) if uid else self.send(403, {'error': 'bilet'})

    def bilet_ok(self, uri):
        """→ id konta dowódcy albo '' (zły lub przeterminowany bilet)"""
        try:
            exp, uid, sig = (parse_qs(urlparse(uri).query).get('b') or [''])[0].split('.')
            tok = open(TOKEN_FILE).read().strip()
            if len(tok) < 32 or int(exp) < time.time() * 1000 or int(exp) > time.time() * 1000 + 13 * 3600e3:
                return ''
            dobry = hmac.new(tok.encode(), ('radio-bilet:' + exp + '.' + uid).encode(), hashlib.sha256).hexdigest()
            return uid if hmac.compare_digest(dobry, sig) else ''
        except Exception:
            return ''

    def dowodca(self):
        """Ekrany TV ustawia dowódca: zalogowany w sieci bazy albo z biletem (app.mesar.pl przez tunel)"""
        x, us = sesja(self.token())
        if x:
            return us.get('role') != 'ratownik' and us.get('kind') != 'device'
        return bool(self.bilet_ok(self.path))

    def ekran_tv(self):
        """Nazwa telewizora z jego klucza (ciasteczko) albo ''"""
        k = self.cookie('mesar_tv')
        h = sha(k) if k else ''
        return next((n for n, v in ekrany().items() if h and hmac.compare_digest(v.get('hash', ''), h)), '')

    def gate(self):
        uri = self.headers.get('X-Forwarded-Uri') or '/'
        path = urlparse(uri).path
        if path in PUBLIC or path.startswith('/vendor/fonts/'):
            return self.send(204)
        x, us = sesja(self.cookie('mesar_l'))
        if x:
            if path.startswith('/radio/') and (us.get('role') == 'ratownik' or us.get('kind') == 'device'):   # most radiowy: tylko dowódca (20.12.2026)
                return self.send(403, {'error': 'forbidden'})
            return self.send(204, headers=[('X-Mesar-User', str(us.get('id', '')))])
        k = self.cookie('mesar_tv')
        if k and path.startswith(TV_OK):
            h = sha(k)
            if any(hmac.compare_digest(v.get('hash', ''), h) for v in ekrany().values()):
                return self.send(204)
        if (self.headers.get('X-Forwarded-Method') or 'GET') == 'GET' and (path == '/' or path.endswith('.html')):
            return self.send(302, headers=[('Location', '/logowanie?next=' + quote(uri, safe=''))])
        return self.send(401, {'error': 'unauthorized'})

    def tv(self, klucz):
        h = sha(klucz)
        for nazwa, v in ekrany().items():
            if hmac.compare_digest(v.get('hash', ''), h):
                return self.send(302, headers=[self.set_cookie('mesar_tv', klucz, 10 * 365 * 86400), ('Location', '/ekran.html')])
        return self.send(403, raw='Nieznany klucz ekranu. Dodaj ekran w panelu serwera (Ekrany).'.encode(), ctype='text/plain; charset=utf-8')

    def me(self):
        t = self.token()
        x, us = sesja(t)
        if not x:
            return self.send(401, {'error': 'unauthorized'})
        if x['typ'] == 'chmura':
            st, j = chmura('GET', '/auth/me', t)
            if st == 401:
                usun_sesje(t)
                return self.send(401, {'error': 'unauthorized'})
            if st == 200:
                return self.send(200, {**j, 'token': t})
        if not us.get('email') and not us.get('name'):
            return self.send(503, {'error': 'offline', 'message': 'Brak internetu i kopii konta na serwerze bazy.'})
        return self.send(200, {'user': publiczny(us), 'token': t, 'offline': True})

    def proxy_or(self, lokalnie, method='GET', body=None):
        """Sesja chmury + internet → serwer w chmurze; inaczej odpowiedź lokalna (gdy jest) albo 503."""
        t = self.token()
        x, us = sesja(t)
        if not x:
            return self.send(401, {'error': 'unauthorized'})
        if x['typ'] == 'chmura':
            st, j = chmura(method, self.path, t, body, timeout=15)
            if st is not None:
                return self.send(st, j)
        loc = lokalnie(x, us) if lokalnie else None
        if loc is not None:
            return self.send(200, {**loc, 'offline': True})
        return self.send(503, {'error': 'offline', 'message': 'Ta funkcja wymaga internetu (serwer bazy pracuje bez łącza).'})

    # --- POST / PATCH ---
    def do_POST(self):
        p = urlparse(self.path).path
        b = self.body(4000000 if p in ('/auth/rec', '/auth/state', '/auth/arch', '/ekrany/migawka') else 65536)   # stan akcji i paczki rekordów są większe niż formularze
        if b is None:
            return self.send(400, {'error': 'bad_json'})
        if p.startswith('/ekrany/'):
            if p == '/ekrany/maly/paruj':
                if limit('ek:' + self.ip(), 'ek'):
                    return self.send(429, {'error': 'too_many', 'message': 'Za dużo prób. Spróbuj za 15 minut'})
                return self.send(*EK.paruj(b.get('kod') if isinstance(b, dict) else ''))
            if p == '/ekrany/maly/ok':
                if not EK.maly_nazwa(self.headers.get('X-Mesar-Ekran') or ''):
                    return self.send(401, {'error': 'unauthorized'})
                return self.send(*EK.maly_ok(b.get('id') if isinstance(b, dict) else ''))
            f = {'/ekrany/ust': EK.ustaw, '/ekrany/link': EK.link, '/ekrany/migawka': EK.migawka}.get(p)
            if not self.dowodca():
                return self.send(401, {'error': 'unauthorized'})
            if not f or not isinstance(b, dict):
                return self.send(404, {'error': 'not_found'})
            return self.send(*f(b))
        if p == '/auth/rec' and rekordy:
            return self.rec(b)
        if p == '/auth/login':
            return self.login(b)
        if p == '/auth/logout':
            t = self.token()
            x, _ = sesja(t)
            if x and x['typ'] == 'chmura':
                chmura('POST', '/auth/logout', t, {}, timeout=4)
            usun_sesje(t)
            return self.send(200, {'ok': True}, headers=[self.set_cookie('mesar_l', '', 0)])
        if p.startswith('/auth/'):
            return self.proxy_or(None, 'POST', b)
        return self.send(404, {'error': 'not_found'})

    def rec(self, b):
        x, us = sesja(self.token())
        if not x:
            return self.send(401, {'error': 'unauthorized'})
        if us.get('role') == 'ratownik' or us.get('kind') == 'device' or not isinstance(us.get('id'), int):
            return self.send(403, {'error': 'forbidden'})
        if x['typ'] == 'chmura':      # jest internet → prosto do chmury (baza to zapas na czas bez łącza; lustro dociąga rekordy w tle)
            st, j = chmura('POST', '/auth/rec', self.token(), b, timeout=4)
            if st is not None and st < 500:
                return self.send(st, j)
        try:
            st, j = rekordy.rec(REKORDY, us['id'], b)
        except Exception:
            return self.send(500, {'error': 'server', 'message': 'Błąd zapisu rekordów na serwerze bazy.'})
        return self.send(st, j)

    def do_PATCH(self):
        b = self.body()
        if b is None:
            return self.send(400, {'error': 'bad_json'})
        return self.proxy_or(None, 'PATCH', b)

    def login(self, b):
        email = str(b.get('email', '')).strip().lower()
        pw = str(b.get('password', ''))
        if limit('l:' + email, 'i:' + self.ip()):
            return self.send(429, {'error': 'too_many', 'message': 'Za dużo prób. Spróbuj za 15 minut.'})
        st, j = chmura('POST', '/auth/login', None, {'email': email, 'password': pw})
        if st == 200 and j.get('token'):
            nowa_sesja(j['token'], j['user']['id'], 'chmura')
            return self.send(200, {**j, 'offline': False}, headers=[self.set_cookie('mesar_l', j['token'], DNI * 86400)])
        if st is not None and st != 503 and st < 500:
            return self.send(st, j)           # serwer w chmurze rozstrzygnął (złe hasło, limit prób)
        # bez internetu: kopia kont na serwerze bazy
        u = uzytkownik(email=email)
        ok = u and u.get('kind') != 'device' and u.get('active') and u.get('hash') and hmac.compare_digest(pbkdf2(pw, u['salt']), u['hash'])
        if not ok:
            if not u:
                pbkdf2(pw, 'x')
            msg = 'Nieprawidłowy e-mail lub hasło.' if konta()['users'] else 'Brak internetu, a serwer bazy nie ma jeszcze kopii kont.'
            return self.send(401, {'error': 'bad_login', 'message': msg})
        t = secrets.token_hex(32)
        nowa_sesja(t, u['id'], 'lokalna')
        return self.send(200, {'user': publiczny(u), 'token': t, 'offline': True}, headers=[self.set_cookie('mesar_l', t, DNI * 86400)])


if __name__ == '__main__':
    os.makedirs(DIR, exist_ok=True)
    threading.Thread(target=sync_petla, daemon=True).start()
    threading.Thread(target=net_petla, daemon=True).start()
    threading.Thread(target=radio_stan_petla, daemon=True).start()
    threading.Thread(target=radio_petla, daemon=True).start()
    if rekordy:
        threading.Thread(target=rekordy.lustro_petla, args=(REKORDY, api_base, TOKEN_FILE, lambda: konta()['users']), daemon=True).start()
    ThreadingHTTPServer(('127.0.0.1', 9101), H).serve_forever()
