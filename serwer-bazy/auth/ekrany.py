"""Ekrany TV w bazie (22.12.2026): co pokazuje który telewizor i obraz akcji prosto z serwera bazy, bez internetu.

Aplikacja dowódcy wysyła tu „migawkę” akcji bez danych osobowych (screens.js), telewizory pytają o nią co chwilę.
Migawka jest tylko w pamięci. Ustawienia telewizorów i stałe linki internetowe leżą w ekrany-ust.json (tylko dla mesar-auth).
Prowadzą te same trasy z sieci bazy (sesja dowódcy) i z app.mesar.pl przez tunel (bilet)."""
import mapa_ekran
import hashlib, hmac, json, math, os, re, secrets, threading, time

WIDOKI = ('mapa', 'tablica', 'podzial', 'drony', 'pogoda', 'auto')
LOCK = threading.Lock()
MIG = {'snap': None, 'at': 0.0, 'src': '', 'nr': 0, 'qr': ''}
MALY = ('radar', 'qr', 'off')    # widoki małego ekranu 3,5" (ESP32, 24.12.2026)
MAPA = mapa_ekran.MapaEkranu()
OK_AL = {}           # alarmy przyjęte na małych ekranach („Przyjąłem”): id → czas; wycisza wszystkie małe ekrany, dowódca potwierdza osobno w aplikacji
ALARM_S = 1800       # s: „Wsparcie” i „Odnaleziony” starsze niż pół godziny nie budzą już ekranu (np. po restarcie serwera); SOS budzi, dopóki trwa
WIDZ = {}            # nazwa ekranu → {'at': czas ostatniego pytania, 'widok': co teraz pokazuje}
CISZA = 20           # s: po takiej ciszy źródła obraz akcji może przejąć inne urządzenie dowódcy


def ust_czyste(u, nazwa=''):
    """Ustawienia ekranu z aplikacji: tylko znane pola i wartości"""
    u = u if isinstance(u, dict) else {}
    o = {'widok': u.get('widok') if u.get('widok') in WIDOKI else ('tablica' if nazwa.endswith('2') else 'mapa')}
    a = [w for w in (u.get('auto') if isinstance(u.get('auto'), list) else []) if w in WIDOKI[:-1]]
    o['auto'] = list(dict.fromkeys(a)) or ['mapa', 'tablica']
    try:
        o['co'] = max(10, min(600, int(u.get('co', 30))))
    except (TypeError, ValueError):
        o['co'] = 30
    o['base'] = u.get('base') if u.get('base') in ('mapa', 'orto', 'topo') else 'mapa'
    o['sledz'] = u.get('sledz') if u.get('sledz') in ('akcja', 'zespol', 'miejsce') else 'akcja'
    o['zesp'] = str(u.get('zesp') or '')[:40]
    m = u.get('m')
    ok = isinstance(m, list) and len(m) == 3 and all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in m) and abs(m[0]) <= 90 and abs(m[1]) <= 180 and 3 <= m[2] <= 20
    o['m'] = m if ok else None
    if (o['sledz'] == 'miejsce' and not o['m']) or (o['sledz'] == 'zespol' and not o['zesp']):
        o['sledz'] = 'akcja'
    o['d3'] = bool(u.get('d3'))
    o['sos'] = u.get('sos') is not False
    return o


def maly_czyste(u, nazwa=''):
    """Ustawienia małego ekranu: widok, czy pokazuje alarmy, czy ma dźwięk"""
    u = u if isinstance(u, dict) else {}
    wej = nazwa.lower().startswith('wej')
    w = u.get('widok') if u.get('widok') in MALY else ('qr' if wej else 'radar')
    dom = w != 'qr'                                            # przy wejściu stoją obcy: alarmy trzeba włączyć świadomie
    return {'widok': w, 'al': bool(u.get('al', dom)), 'dz': bool(u.get('dz', dom))}


def odl_az(a, b):
    """→ (km, azymut 0–359) z punktu a do b, albo None"""
    try:
        (la, lo), (la2, lo2) = [(float(p[0]), float(p[1])) for p in (a, b)]
    except (TypeError, ValueError, IndexError):
        return None
    y, x = (la2 - la) * 111.2, (lo2 - lo) * 111.32 * math.cos(math.radians((la + la2) / 2))
    return math.hypot(x, y), round(math.degrees(math.atan2(x, y))) % 360


KIER = ('N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW')
kier = lambda az: KIER[int((az + 22.5) // 45) % 8]


def poz_zespolu(mem, nazwa):
    """Pozycja zespołu: nawigator, a gdy go nie słychać — ostatnio słyszany z zespołu"""
    c = [m for m in mem if m.get('t') == nazwa and m.get('lat') is not None and not m.get('g')]
    c.sort(key=lambda m: (not m.get('nav'), -(m.get('heard') or 0)))
    return (c[0]['lat'], c[0]['lon']) if c else None


def maly_obraz(snap, wiek):
    """Z migawki akcji (bez danych osobowych) liczy to, co rysuje mały ekran: zespoły względem bazy i alarmy"""
    act = (snap or {}).get('act')
    if not act or snap.get('end'):
        return None
    baza, tms, mem = act.get('base'), snap.get('teams') or [], snap.get('members') or []
    teraz = (snap.get('ts') or 0) + wiek * 1000                 # czas w zegarze aplikacji dowódcy, nie serwera
    poz = lambda n: poz_zespolu(mem, n)
    zes, bez = [], 0
    for t in tms:
        g = odl_az(baza, poz(t.get('name')))
        if g:
            zes.append({'n': str(t.get('no', '')), 'km': round(g[0], 2), 'az': g[1], 'sos': bool(t.get('sos'))})
        else:
            bez += 1
    al = []
    def dodaj(k, at, tm, r, lat, lon):
        t = next((x for x in tms if x.get('name') == tm), None)
        g = odl_az(baza, (lat, lon)) or odl_az(baza, poz(tm))
        s = max(0, round((teraz - (at or teraz)) / 1000))
        if k != 'sos' and s > ALARM_S:
            return
        nz = str(tm or '')
        if t and re.fullmatch(r'Z(espół )?\s?\d+', nz):
            nz = f"Zespół {t.get('no')}"
        al.append({'id': f'{k}:{tm}:{at}'[:80], 'k': k, 'zes': nz[:16], 'od': s, 'sek': str((t or {}).get('sec') or '')[:8], 'bat': (t or {}).get('bat'), 'r': str(r or '')[:5],
                   **({'km': round(g[0], 2), 'az': g[1], 'ki': kier(g[1])} if g else {})})
    for a in snap.get('alarms') or []:
        if a.get('k') == 'sos' and not a.get('acked'):
            t = next((x for x in tms if x.get('name') == a.get('team')), None)
            dodaj('sos', a.get('at'), a.get('team'), ((t or {}).get('sos') or {}).get('r'), a.get('lat'), a.get('lon'))
    for k in ('wsp', 'fnd'):
        for a in snap.get(k) or []:
            dodaj(k, a.get('at'), a.get('team'), a.get('r'), a.get('lat'), a.get('lon'))
    al.sort(key=lambda a: (('sos', 'wsp', 'fnd').index(a['k']), a['od']))
    mx = max([z['km'] for z in zes] or [0])
    prog = next((p for p in (.25, .5, 1, 2, 5, 10, 20, 50, 100) if mx <= p * .97), 200)      # zewnętrzny krąg radaru
    return {'trwa': max(0, round((teraz - act['start']) / 1000)) if act.get('start') else None, 'zesp': len(tms), 'osob': sum(int(t.get('n') or 0) for t in tms),
            'zes': zes[:24], 'bez': bez, 'zasieg': prog, 'al': al[:9], 'demo': bool((snap.get('link') or {}).get('demo'))}


def link_czysty(l):
    if not isinstance(l, dict) or not re.fullmatch(r'[a-z0-9]{6,20}', str(l.get('id', ''))) or not re.fullmatch(r'[A-Za-z0-9_-]{22}', str(l.get('k', ''))) or not re.fullmatch(r'[0-9a-f]{32}', str(l.get('w', ''))):
        return None
    return {'id': l['id'], 'k': l['k'], 'w': l['w'], 'name': str(l.get('name') or 'Ekran')[:40], 'at': int(l.get('at') or 0), 'st': True, 'ust': ust_czyste(l.get('ust'))}


class Ekrany:
    def __init__(self, plik, lista):
        self.plik, self.lista = plik, lista       # lista(): {nazwa: {hash, kiedy}} z panelu serwera; mały ekran: {typ: 'maly', kod, kod_do, kiedy}

    typ = lambda self, n: (self.lista().get(n) or {}).get('typ', 'tv')

    def czyste(self, u, n):
        return maly_czyste(u, n) if self.typ(n) == 'maly' else ust_czyste(u, n)

    def wczytaj(self):
        try:
            with open(self.plik) as f:
                d = json.load(f)
        except Exception:
            d = {}
        return {'ekrany': d.get('ekrany') or {}, 'linki': d.get('linki') or [], 'male': d.get('male') or {}}

    def zapisz(self, d):
        with open(self.plik + '.tmp', 'w') as f:
            json.dump(d, f)
        os.chmod(self.plik + '.tmp', 0o600)
        os.replace(self.plik + '.tmp', self.plik)

    def moj(self, nazwa, widok, nr):
        """Telewizor pyta: moje ustawienia i obraz akcji (pełny tylko wtedy, gdy jest nowszy niż ten, który już mam)"""
        with LOCK:
            WIDZ[nazwa] = {'at': time.time(), 'widok': widok if widok in WIDOKI else ''}
            u = ust_czyste(self.wczytaj()['ekrany'].get(nazwa), nazwa)
            nowe = MIG['snap'] is not None and nr != MIG['nr']
            return {'nazwa': nazwa, 'ust': u, 'czas': int(time.time() * 1000), 'nr': MIG['nr'], 'wiek': round(time.time() - MIG['at'], 1) if MIG['snap'] else None, **({'snap': MIG['snap']} if nowe else {})}

    def stan(self):
        """Dla aplikacji dowódcy: telewizory, ich ustawienia i czy działają; stałe linki internetowe"""
        with LOCK:
            d, t = self.wczytaj(), time.time()
            return {'ekrany': [{'nazwa': n, 'typ': self.typ(n), 'ust': self.czyste(d['ekrany'].get(n), n), 'temu': round(t - WIDZ[n]['at']) if n in WIDZ else None, 'teraz': WIDZ.get(n, {}).get('widok', '')} for n in sorted(self.lista())],
                    'linki': d['linki'], 'src': MIG['src'] if t - MIG['at'] < CISZA else ''}

    def ustaw(self, b):
        n = str(b.get('nazwa', ''))
        if n not in self.lista():
            return 404, {'error': 'no_screen', 'message': 'Nie ma takiego ekranu. Dodaj go w panelu serwera bazy.'}
        with LOCK:
            d = self.wczytaj()
            d['ekrany'] = {k: v for k, v in d['ekrany'].items() if k in self.lista()}
            d['ekrany'][n] = self.czyste(b.get('ust'), n)
            self.zapisz(d)
        return 200, {'ok': True, 'ust': d['ekrany'][n]}

    def link(self, b):
        with LOCK:
            d = self.wczytaj()
            if b.get('usun'):
                d['linki'] = [x for x in d['linki'] if x['id'] != b['usun']]
            else:
                l = link_czysty(b.get('link'))
                if not l:
                    return 400, {'error': 'bad_link'}
                d['linki'] = [x for x in d['linki'] if x['id'] != l['id']] + [l]
                if len(d['linki']) > 8:
                    return 409, {'error': 'too_many', 'message': 'Najwyżej 8 stałych linków. Zamknij nieużywany.'}
            self.zapisz(d)
        return 200, {'ok': True}

    def migawka(self, b):
        """Obraz akcji od aplikacji dowódcy. Gdy otwartych jest kilka jego urządzeń, nadaje jedno: dopóki nie zamilknie
        albo dopóki inne nie ma prawdziwej akcji, a ono nie (brak akcji i demo ustępują)."""
        src, snap = str(b.get('src', ''))[:40], b.get('snap')
        if not src or not isinstance(snap, dict):
            return 400, {'error': 'bad_snap'}
        waga = lambda s: 0 if not s or not s.get('act') else 1 if (s.get('link') or {}).get('demo') else 2
        with LOCK:
            t = time.time()
            if src != MIG['src'] and t - MIG['at'] < CISZA and waga(snap) <= waga(MIG['snap']):
                return 200, {'zrodlo': False}
            qr = str(b.get('qr') or '')
            MIG.update(snap=snap, at=t, src=src, nr=MIG['nr'] + 1, qr=qr if re.fullmatch(r'https://[\w./?=&-]{5,120}', qr) else '')
        return 200, {'zrodlo': True}

    def krotko(self):
        """Dla panelu serwera (tylko z tego komputera): kiedy ekran ostatnio pytał i co pokazuje"""
        with LOCK:
            return {n: {'temu': round(time.time() - w['at']), 'widok': w['widok'], **{k: w[k] for k in ('rssi', 'fw') if k in w}} for n, w in WIDZ.items()}

    # ---------- małe ekrany 3,5" (firmware/ekran35) — 24.12.2026 ----------
    def paruj(self, kod):
        """Ekran wpisał kod z panelu (8 cyfr, 30 min, jednorazowy) → dostaje stały klucz. Serwer trzyma tylko jego skrót."""
        h = hashlib.sha256(re.sub(r'\D', '', str(kod)).encode()).hexdigest()
        with LOCK:
            d = self.wczytaj()
            for n, v in self.lista().items():
                if v.get('typ') != 'maly' or not hmac.compare_digest(str(v.get('kod', '')), h) or time.time() > v.get('kod_do', 0):
                    continue
                if (d['male'].get(n) or {}).get('kod') == v['kod']:
                    return 409, {'error': 'used', 'message': 'Ten kod jest już użyty'}
                k = secrets.token_hex(24)
                d['male'][n] = {'hash': hashlib.sha256(k.encode()).hexdigest(), 'kod': v['kod']}
                self.zapisz(d)
                return 200, {'nazwa': n, 'klucz': k}
        return 403, {'error': 'bad_code', 'message': 'Zły kod albo minęło 30 minut'}

    def maly_nazwa(self, klucz):
        """Nazwa ekranu z klucza; klucz jest ważny, dopóki w panelu jest ten sam wpis (usunięcie albo nowy kod go kasuje)"""
        if not klucz:
            return ''
        h, l = hashlib.sha256(str(klucz).encode()).hexdigest(), self.lista()
        with LOCK:
            m = self.wczytaj()['male']
        return next((n for n, v in m.items() if (l.get(n) or {}).get('typ') == 'maly' and l[n].get('kod') == v.get('kod') and hmac.compare_digest(v.get('hash', ''), h)), '')

    def maly(self, nazwa, rssi=None, fw='', net=True, radio=None):
        """Mały ekran pyta co 1,5 s: co mam pokazywać i dane do narysowania"""
        with LOCK:
            t = time.time()
            u = maly_czyste(self.wczytaj()['ekrany'].get(nazwa), nazwa)
            WIDZ[nazwa] = {'at': t, 'widok': u['widok'], **({'rssi': rssi} if rssi is not None else {}), 'fw': fw[:12]}
            for k in [k for k, w in OK_AL.items() if t - w > 86400]:
                OK_AL.pop(k)
            wiek = t - MIG['at'] if MIG['snap'] else None
            o = maly_obraz(MIG['snap'], wiek) if MIG['snap'] else None
            a = None
            if o:
                akt = [x for x in o.pop('al') if x['id'] not in OK_AL]
                a = {**akt[0], 'jeszcze': len(akt) - 1} if akt and u['al'] else None
                if not u['al']:                                 # ekran bez alarmów (przy wejściu) nie dostaje też pozycji ani SOS
                    for z in o['zes']:
                        z['sos'] = False
            r = radio or {}
            nr = MAPA.odswiez(mapa_ekran.dane(MIG['snap'], lambda n: poz_zespolu((MIG['snap'] or {}).get('members') or [], n), r.get('poz'))) if u['widok'] == 'radar' else ''
            return {'lora': bool(r.get('lora')), 'gps': bool(r.get('gps')), 'mapa': nr, 'mapaz': len(MAPA.z.get(nr, b'')), 'nazwa': nazwa, 'widok': u['widok'], 'al': u['al'], 'dz': u['dz'], 'czas': int(t), 'net': bool(net), 'wiek': round(wiek) if wiek is not None else None,
                    'akcja': o if u['widok'] != 'qr' else ({'demo': o['demo']} if o else None), 'alarm': a, 'qr': MIG['qr'] if u['widok'] == 'qr' and o else ''}

    def maly_mapa(self, nazwa, nr='', od=0):
        """Obraz mapy (surowe RGB565) — tylko dla ekranu, który ma pokazywać mapę, nie dla kodu QR przy wejściu"""
        with LOCK:
            w = maly_czyste(self.wczytaj()['ekrany'].get(nazwa), nazwa)['widok']
        with MAPA.lock:
            if w != 'radar':
                return None
            if nr:                       # program od 0.2.1: kawałek spakowanej mapy
                z = MAPA.z.get(nr, b'')[od:od + 8192]
                return (nr, z) if z else None
            return (MAPA.nr, MAPA.raw) if MAPA.raw else None

    def maly_ok(self, idn):
        with LOCK:
            if len(OK_AL) < 500:
                OK_AL[str(idn)[:80]] = time.time()
        return 200, {'ok': True}
