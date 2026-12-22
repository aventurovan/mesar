"""Ekrany TV w bazie (22.12.2026): co pokazuje który telewizor i obraz akcji prosto z serwera bazy, bez internetu.

Aplikacja dowódcy wysyła tu „migawkę” akcji bez danych osobowych (screens.js), telewizory pytają o nią co chwilę.
Migawka jest tylko w pamięci. Ustawienia telewizorów i stałe linki internetowe leżą w ekrany-ust.json (tylko dla mesar-auth).
Prowadzą te same trasy z sieci bazy (sesja dowódcy) i z app.mesar.pl przez tunel (bilet)."""
import json, os, re, threading, time

WIDOKI = ('mapa', 'tablica', 'podzial', 'drony', 'pogoda', 'auto')
LOCK = threading.Lock()
MIG = {'snap': None, 'at': 0.0, 'src': '', 'nr': 0}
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


def link_czysty(l):
    if not isinstance(l, dict) or not re.fullmatch(r'[a-z0-9]{6,20}', str(l.get('id', ''))) or not re.fullmatch(r'[A-Za-z0-9_-]{22}', str(l.get('k', ''))) or not re.fullmatch(r'[0-9a-f]{32}', str(l.get('w', ''))):
        return None
    return {'id': l['id'], 'k': l['k'], 'w': l['w'], 'name': str(l.get('name') or 'Ekran')[:40], 'at': int(l.get('at') or 0), 'st': True, 'ust': ust_czyste(l.get('ust'))}


class Ekrany:
    def __init__(self, plik, lista):
        self.plik, self.lista = plik, lista       # lista(): {nazwa: {hash, kiedy}} z panelu serwera

    def wczytaj(self):
        try:
            with open(self.plik) as f:
                d = json.load(f)
        except Exception:
            d = {}
        return {'ekrany': d.get('ekrany') or {}, 'linki': d.get('linki') or []}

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
            return {'ekrany': [{'nazwa': n, 'ust': ust_czyste(d['ekrany'].get(n), n), 'temu': round(t - WIDZ[n]['at']) if n in WIDZ else None, 'teraz': WIDZ.get(n, {}).get('widok', '')} for n in sorted(self.lista())],
                    'linki': d['linki'], 'src': MIG['src'] if t - MIG['at'] < CISZA else ''}

    def ustaw(self, b):
        n = str(b.get('nazwa', ''))
        if n not in self.lista():
            return 404, {'error': 'no_screen', 'message': 'Nie ma takiego ekranu. Dodaj go w panelu serwera bazy.'}
        with LOCK:
            d = self.wczytaj()
            d['ekrany'] = {k: v for k, v in d['ekrany'].items() if k in self.lista()}
            d['ekrany'][n] = ust_czyste(b.get('ust'), n)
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
            MIG.update(snap=snap, at=t, src=src, nr=MIG['nr'] + 1)
        return 200, {'zrodlo': True}

    def krotko(self):
        """Dla panelu serwera (tylko z tego komputera): kiedy ekran ostatnio pytał i co pokazuje"""
        with LOCK:
            return {n: {'temu': round(time.time() - w['at']), 'widok': w['widok']} for n, w in WIDZ.items()}
