"""Rekordy stanu akcji na serwerze bazy (etap 3 synchronizacji urządzeń dowódcy, 20.12.2026).

Serwer bazy trzyma własną kopię rekordów konta (te same tabele co chmura: server/src/auth.js, POST /auth/rec), żeby laptop, tablet i telefon
w sieci wozu edytowały akcję razem także bez internetu. Gdy internet jest, wątek „lustro” co chwilę wymienia rekordy z chmurą
(POST /auth/rec/mirror, token synchronizacji) — z oryginalnym czasem i urządzeniem, więc „ostatni zapis rekordu wygrywa” tak samo po obu stronach.
Treść rekordów jest zaszyfrowana w przeglądarce kluczem konta; baza przechowuje szyfrogram i klucz konta (dostaje go z chmury przy pierwszym lustrze).
"""
import base64, json, os, re, sqlite3, threading, time, urllib.request, urllib.error

B64 = re.compile(r'^[A-Za-z0-9+/=]*$')
LOCK = threading.RLock()
BUDZIK = threading.Event()          # zmiana z urządzenia w wozie → lustro od razu
STAN = {'ok': 0, 'proba': 0, 'blad': ''}


def ms():
    return int(time.time() * 1000)


def baza(path):
    d = sqlite3.connect(path, timeout=10, isolation_level=None)
    d.execute('PRAGMA journal_mode=WAL')
    d.execute('CREATE TABLE IF NOT EXISTS urec (uid INTEGER NOT NULL, rk TEXT NOT NULL, t INTEGER NOT NULL, dev TEXT NOT NULL, seq INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY (uid, rk))')
    d.execute('CREATE INDEX IF NOT EXISTS urec_seq ON urec (uid, seq)')
    d.execute('CREATE TABLE IF NOT EXISTS udev (uid INTEGER NOT NULL, dev TEXT NOT NULL, label TEXT NOT NULL, radio INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (uid, dev))')
    d.execute('CREATE TABLE IF NOT EXISTS ulead (uid INTEGER PRIMARY KEY, dev TEXT NOT NULL, label TEXT NOT NULL, at INTEGER NOT NULL, epoch INTEGER NOT NULL)')
    d.execute('CREATE TABLE IF NOT EXISTS ukey (uid INTEGER PRIMARY KEY, k TEXT NOT NULL)')
    d.execute('CREATE TABLE IF NOT EXISTS umir (uid INTEGER PRIMARY KEY, since INTEGER NOT NULL, pushed INTEGER NOT NULL)')   # lustro: kursor chmury i ostatni wysłany numer lokalny
    return d


def _jeden(d, q, *a):
    r = d.execute(q, a).fetchone()
    return r


def _wpisz(d, uid, rk, t, dev, body, seq):
    """ostatni zapis wygrywa (czas, przy remisie urządzenie) → True, gdy rekord wszedł"""
    cur = _jeden(d, 'SELECT t, dev FROM urec WHERE uid = ? AND rk = ?', uid, rk)
    if cur and (cur[0] > t or (cur[0] == t and cur[1] >= dev)):
        return False
    d.execute('INSERT OR REPLACE INTO urec (uid, rk, t, dev, seq, body) VALUES (?, ?, ?, ?, ?, ?)', (uid, rk, t, dev, seq, body))
    return True


def _dobry(rk, body, dev):
    return isinstance(rk, str) and 0 < len(rk) <= 240 and isinstance(body, str) and len(body) <= 400000 and bool(B64.match(body)) and isinstance(dev, str) and 0 < len(dev) <= 40


def rec(path, uid, body):
    """POST /auth/rec na serwerze bazy — to samo co w chmurze. → (status, json)"""
    now = ms()
    dev = str(body.get('dev') or '')[:40]
    label = str(body.get('label') or '')[:60]
    if not dev:
        return 400, {'error': 'bad_request'}
    ops = body.get('ops') if isinstance(body.get('ops'), list) else []
    if len(ops) > 600:
        return 413, {'error': 'too_many', 'message': 'Za dużo zmian naraz.'}
    with LOCK:
        d = baza(path)
        try:
            k = _jeden(d, 'SELECT k FROM ukey WHERE uid = ?', uid)
            if not k:
                return 503, {'error': 'offline', 'message': 'Wspólna edycja na serwerze bazy ruszy po jego pierwszym połączeniu z internetem (klucz konta).'}
            d.execute('BEGIN IMMEDIATE')
            lead = _jeden(d, 'SELECT dev, label, at, epoch FROM ulead WHERE uid = ?', uid)
            lead = {'dev': lead[0], 'label': lead[1], 'at': lead[2], 'epoch': lead[3]} if lead else {'dev': dev, 'label': label, 'at': now, 'epoch': 1}
            if body.get('reset'):
                d.execute('DELETE FROM urec WHERE uid = ?', (uid,))
                d.execute('INSERT OR REPLACE INTO umir (uid, since, pushed) VALUES (?, 0, 0)', (uid,))
                lead = {'dev': dev, 'label': label, 'at': now, 'epoch': lead['epoch'] + 1}
            elif lead['dev'] != dev:      # urządzenie z automatami: milczy ponad 25 s albo nie ma radia, a pytające ma → zmiana
                ld = _jeden(d, 'SELECT radio, at FROM udev WHERE uid = ? AND dev = ?', uid, lead['dev'])
                if body.get('take') or not ld or ld[1] < now - 25000 or (body.get('radio') and not ld[0]):
                    lead = {'dev': dev, 'label': label, 'at': now, 'epoch': lead['epoch']}
            if lead['dev'] == dev:
                lead['label'] = label
            d.execute('INSERT OR REPLACE INTO ulead (uid, dev, label, at, epoch) VALUES (?, ?, ?, ?, ?)', (uid, lead['dev'], lead['label'], lead['at'], lead['epoch']))
            d.execute('INSERT OR REPLACE INTO udev (uid, dev, label, radio, at) VALUES (?, ?, ?, ?, ?)', (uid, dev, label, 1 if body.get('radio') else 0, now))
            d.execute('DELETE FROM udev WHERE uid = ? AND at < ?', (uid, now - 24 * 3600000))
            try:
                ep = int(body.get('epoch') or 0)
            except Exception:
                ep = 0
            stale = not body.get('reset') and ep != lead['epoch']
            seq = _jeden(d, 'SELECT COALESCE(MAX(seq), 0) FROM urec WHERE uid = ?', uid)[0]
            n = 0
            if not stale:
                for o in ops:
                    if not isinstance(o, dict):
                        continue
                    rk, b = o.get('rk'), '' if o.get('body') is None else o.get('body')
                    if not _dobry(rk, b, dev):
                        continue
                    try:
                        t = min(max(0, int(o.get('t') or 0)), now + 2000)
                    except Exception:
                        continue
                    if _wpisz(d, uid, rk, t, dev, b, seq + 1):
                        seq += 1
                        n += 1
            if n:
                d.execute("DELETE FROM urec WHERE uid = ? AND body = '' AND t < ?", (uid, now - 7 * 24 * 3600000))
            try:
                since = 0 if stale else max(0, int((body.get('sinceB') if 'sinceB' in body else body.get('since')) or 0))   # sinceB: kursor tej bazy (since = kursor chmury)
            except Exception:
                since = 0
            rows = d.execute('SELECT rk, t, dev, seq, body FROM urec WHERE uid = ? AND seq > ? ORDER BY seq LIMIT 3000', (uid, since)).fetchall()
            recs = [{'rk': r[0], 't': r[1], 'dev': r[2], 'seq': r[3], 'body': None if r[4] == '' else r[4]} for r in rows if (r[2] != dev if since else (r[4] != '' if stale else True))]
            devs = [{'dev': r[0], 'label': r[1], 'radio': r[2], 'at': r[3]} for r in d.execute('SELECT dev, label, radio, at FROM udev WHERE uid = ? AND at > ? ORDER BY at DESC LIMIT 12', (uid, now - 90000))]
            count = _jeden(d, "SELECT COUNT(*) FROM urec WHERE uid = ? AND body != ''", uid)[0]
            d.execute('COMMIT')
        except Exception:
            try:
                d.execute('ROLLBACK')
            except Exception:
                pass
            raise
        finally:
            d.close()
    if n or body.get('take') or body.get('reset'):
        BUDZIK.set()
    return 200, {'ok': True, 'now': now, 'seq': seq, 'epoch': lead['epoch'], 'stale': stale, 'key': k[0], 'count': count, 'applied': n, 'baza': True, 'src': 'baza',
                 'mirror': {'ok': STAN['ok'], 'blad': STAN['blad']}, 'lead': {'dev': lead['dev'], 'label': lead['label'], 'at': lead['at']}, 'devs': devs, 'recs': recs}


def lustro_raz(path, api, token, uids, timeout=15):
    """jedna wymiana z chmurą dla podanych kont → True, gdy się udała"""
    now = ms()
    users = []
    with LOCK:
        d = baza(path)
        try:
            for uid in uids:
                lead = _jeden(d, 'SELECT dev, label, at, epoch FROM ulead WHERE uid = ?', uid)
                m = _jeden(d, 'SELECT since, pushed FROM umir WHERE uid = ?', uid) or (0, 0)
                rows = d.execute('SELECT rk, t, dev, body, seq FROM urec WHERE uid = ? AND seq > ? ORDER BY seq LIMIT 1500', (uid, m[1])).fetchall()
                users.append({'uid': uid, 'epoch': lead[3] if lead else 0, 'lead': {'dev': lead[0], 'label': lead[1], 'at': lead[2]} if lead else None, 'since': m[0],
                              'recs': [{'rk': r[0], 't': r[1], 'dev': r[2], 'body': r[3]} for r in rows], '_top': rows[-1][4] if rows else m[1],
                              'devs': [{'dev': r[0], 'label': r[1], 'radio': r[2], 'at': r[3]} for r in d.execute('SELECT dev, label, radio, at FROM udev WHERE uid = ? AND at > ?', (uid, now - 90000))]})
        finally:
            d.close()
    top = {u['uid']: u.pop('_top') for u in users}
    ep0 = {u['uid']: u['epoch'] for u in users}
    req = urllib.request.Request(api + '/auth/rec/mirror', data=json.dumps({'users': users}).encode(), method='POST',
                                 headers={'Content-Type': 'application/json', 'x-baza-token': token, 'User-Agent': 'mesar-baza'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        out = json.load(r)
    with LOCK:
        d = baza(path)
        try:
            d.execute('BEGIN IMMEDIATE')
            for U in out.get('users') or []:
                uid = int(U['uid'])
                if isinstance(U.get('key'), str) and len(base64.b64decode(U['key'])) == 32:
                    d.execute('INSERT OR REPLACE INTO ukey (uid, k) VALUES (?, ?)', (uid, U['key']))
                lead = _jeden(d, 'SELECT dev, label, at, epoch FROM ulead WHERE uid = ?', uid)
                le = lead[3] if lead else 0
                if le != ep0.get(uid, 0):
                    continue          # w trakcie wymiany urządzenie w wozie zastąpiło stan — następna wymiana
                ce, cl = int(U.get('epoch') or 0), U.get('lead')
                pushed = top.get(uid, 0)
                if U.get('wipe') or ce > le:
                    d.execute('DELETE FROM urec WHERE uid = ?', (uid,))
                    pushed = 0
                if cl and (ce > le or not lead or int(cl.get('at') or 0) > lead[2]):
                    d.execute('INSERT OR REPLACE INTO ulead (uid, dev, label, at, epoch) VALUES (?, ?, ?, ?, ?)', (uid, str(cl['dev'])[:40], str(cl.get('label') or '')[:60], int(cl.get('at') or 0), ce))
                elif lead and ce > le:
                    d.execute('UPDATE ulead SET epoch = ? WHERE uid = ?', (ce, uid))
                seq = _jeden(d, 'SELECT COALESCE(MAX(seq), 0) FROM urec WHERE uid = ?', uid)[0]
                base_seq = seq
                for o in U.get('recs') or []:
                    rk, b, dev = o.get('rk'), '' if o.get('body') is None else o.get('body'), str(o.get('dev') or '')
                    if not _dobry(rk, b, dev):
                        continue
                    if _wpisz(d, uid, rk, int(o.get('t') or 0), dev, b, seq + 1):
                        seq += 1
                if U.get('wipe') or ce > le:
                    pushed = seq      # wszystko, co mamy, przyszło z chmury
                elif seq == base_seq:
                    pushed = max(pushed, top.get(uid, 0))
                for x in U.get('devs') or []:
                    dev, at = str(x.get('dev') or '')[:40], int(x.get('at') or 0)
                    cur = _jeden(d, 'SELECT at FROM udev WHERE uid = ? AND dev = ?', uid, dev)
                    if dev and (not cur or cur[0] < at):
                        d.execute('INSERT OR REPLACE INTO udev (uid, dev, label, radio, at) VALUES (?, ?, ?, ?, ?)', (uid, dev, str(x.get('label') or '')[:60], 1 if x.get('radio') else 0, at))
                d.execute('INSERT OR REPLACE INTO umir (uid, since, pushed) VALUES (?, ?, ?)', (uid, int(U.get('seq') or 0), pushed))
            d.execute('COMMIT')
        except Exception:
            try:
                d.execute('ROLLBACK')
            except Exception:
                pass
            raise
        finally:
            d.close()
    return True


def lustro_petla(path, api_base, token_file, konta):
    """wątek: wymiana z chmurą co 2 s, gdy ktoś w wozie pracuje, inaczej co 15 s; od razu po zmianie z urządzenia"""
    while True:
        try:
            tok = open(token_file).read().strip()
            uids = [u['id'] for u in konta() if u.get('active') and u.get('role') != 'ratownik' and u.get('kind') != 'device' and isinstance(u.get('id'), int)]
            if tok and uids:
                lustro_raz(path, api_base(), tok, uids[:40])
                STAN.update({'ok': ms(), 'proba': ms(), 'blad': ''})
        except urllib.error.HTTPError as e:
            STAN.update({'proba': ms(), 'blad': f'chmura odpowiedziała {e.code}'})
        except Exception as e:
            STAN.update({'proba': ms(), 'blad': 'brak połączenia z chmurą' if isinstance(e, (urllib.error.URLError, OSError)) else 'błąd lustra: ' + type(e).__name__})
        zywe = False
        try:
            with LOCK:
                d = baza(path)
                zywe = _jeden(d, 'SELECT COUNT(*) FROM udev WHERE at > ?', ms() - 60000)[0] > 0
                d.close()
        except Exception:
            pass
        BUDZIK.wait(2 if zywe else 15)
        BUDZIK.clear()
