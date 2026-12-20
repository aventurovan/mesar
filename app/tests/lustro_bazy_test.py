"""Etap 3 synchronizacji (20.12.2026): kopia rekordów na serwerze bazy + lustro z chmurą. Lokalny serwer chmury: wrangler dev :8788
z DEBUG_LINKS=1, ADMIN_EMAIL=boss@mesar.pl, BAZA_SYNC_TOKEN=<TOKEN poniżej>. Moduł bazy (serwer-bazy/auth/rekordy.py) wołany wprost.
Sprawdza: klucz konta z chmury, rekordy w obie strony, praca bazy bez internetu, „ostatni zapis wygrywa” po powrocie sieci, usunięcia,
przejęcie nadawania, zastąpienie stanu (nowa epoka) w obie strony."""
import json, os, sys, tempfile, time, urllib.request, urllib.error
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'serwer-bazy', 'auth'))
import rekordy
API = 'http://localhost:8788'; TOKEN = 'test-token-lustra-bazy-0123456789abcdef'
def call(path, body=None, tok=None):
    h = {'Content-Type': 'application/json'}
    if tok: h['Authorization'] = 'Bearer ' + tok
    try: return json.loads(urllib.request.urlopen(urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None, headers=h, method='POST' if body is not None else 'GET')).read())
    except urllib.error.HTTPError as e: return {'http': e.code, **json.loads(e.read() or b'{}')}
link = call('/auth/forgot', {'email': 'boss@mesar.pl'})['link']
TK = call('/auth/reset', {'token': link.split('=')[1], 'password': 'dlugiehaslo123'})['token']
UID = call('/auth/me', tok=TK)['user']['id']
DB = os.path.join(tempfile.mkdtemp(), 'rekordy.db')
now = lambda: int(time.time() * 1000)
def chmura(dev, since, epoch, ops=(), **kw): return call('/auth/rec', {'dev': dev, 'label': dev, 'since': since, 'epoch': epoch, 'ops': list(ops), **kw}, TK)
def baza(dev, since, epoch, ops=(), **kw):
    st, j = rekordy.rec(DB, UID, {'dev': dev, 'label': dev, 'since': since, 'epoch': epoch, 'ops': list(ops), **kw}); assert st == 200, (st, j); return j
def lustro(): return rekordy.lustro_raz(DB, API, TOKEN, [UID])
def stan(f, dev='podglad'): return {r['rk']: r['body'] for r in f(dev, 0, -1)['recs']}
assert call('/auth/rec/mirror', {'users': []}).get('http') == 403, 'lustro tylko z tokenem'
assert rekordy.rec(DB, UID, {'dev': 'lap'})[0] == 503, 'bez klucza konta baza jeszcze nie obsługuje'
# telefon w chmurze zapisuje dwa rekordy → lustro → laptop w bazie je widzi (i ma ten sam klucz konta)
c = chmura('tel', 0, -1); ep = c['epoch']; t0 = now()
chmura('tel', c['seq'], ep, [{'rk': 'sectors\u00011', 't': t0, 'body': 'QUFB'}, {'rk': 'wywiad\u0001opis', 't': t0, 'body': 'QkJC'}])
lustro()
b = baza('lap', 0, -1); assert b['key'] == c['key'] and b['epoch'] == ep and b['baza'], b
assert {r['rk']: r['body'] for r in b['recs']} == {'sectors\u00011': 'QUFB', 'wywiad\u0001opis': 'QkJC'}, b['recs']
assert b['lead']['dev'] == 'tel', 'nadaje telefon — także według bazy'
# laptop w bazie dodaje sektor → lustro → telefon go dostaje; drugie lustro niczego nie zmienia (bez echa)
baza('lap', b['seq'], ep, [{'rk': 'sectors\u00012', 't': now(), 'body': 'Q0ND'}]); lustro()
c2 = chmura('tel', c['seq'] + 2, ep); assert [r['rk'] for r in c2['recs']] == ['sectors\u00012'], c2['recs']
s1 = chmura('x', 0, -1)['seq']; lustro(); lustro(); assert chmura('x', 0, -1)['seq'] == s1, 'lustro bez zmian nie tworzy nowych wpisów'
# baza BEZ internetu: laptop i tablet pracują razem przez bazę
tb = baza('tab', 0, -1); baza('lap', 0, ep, [{'rk': 'teams\u00011', 't': now(), 'body': 'REQ='}])
assert [r['rk'] for r in baza('tab', tb['seq'], ep)['recs']] == ['teams\u00011'], 'tablet widzi zmianę laptopa bez chmury'
# w tym czasie: ten sam rekord zmieniony w bazie (wcześniej) i w chmurze (później) + usunięcie w bazie → po lustrze zgodnie po obu stronach
tA = now(); baza('lap', 0, ep, [{'rk': 'sectors\u00011', 't': tA, 'body': 'U1RBUlk='}, {'rk': 'sectors\u00012', 't': tA, 'body': None}])
chmura('tel', 0, ep, [{'rk': 'sectors\u00011', 't': tA + 500, 'body': 'Tk9XWQ=='}])
lustro(); lustro()
sb, sc = stan(baza), stan(chmura)
assert sb == sc == {'sectors\u00011': 'Tk9XWQ==', 'wywiad\u0001opis': 'QkJC', 'teams\u00011': 'REQ='}, (sb, sc)
# przejęcie nadawania w bazie → chmura wie
time.sleep(0.01); baza('lap', 0, ep, take=True); lustro(); assert chmura('tel', 0, ep)['lead']['dev'] == 'lap'
# zastąpienie stanu z laptopa w bazie (nowa epoka) → chmura bierze stan bazy, telefon dostaje „stale” i wczytuje od zera
r = baza('lap', 0, 0, [{'rk': 'action', 't': now(), 'body': 'QUtDSkE='}], reset=True, take=True); assert r['epoch'] == ep + 1
lustro(); lustro()
c3 = chmura('tel', 5, ep); assert c3['stale'] and c3['epoch'] == ep + 1 and {x['rk']: x['body'] for x in c3['recs']} == {'action': 'QUtDSkE='}, c3
# i w drugą stronę: zastąpienie w chmurze → baza czyści swoje i bierze chmurę
chmura('tel', 0, 0, [{'rk': 'action', 't': now(), 'body': 'Q0hNVVJB'}], reset=True, take=True)
baza('lap', 0, ep + 1, [{'rk': 'stary', 't': now(), 'body': 'WA=='}])   # zmiana w bazie ze starej epoki — przepada
lustro(); lustro()
sb, sc = stan(baza), stan(chmura); assert sb == sc == {'action': 'Q0hNVVJB'}, (sb, sc)
assert baza('lap', 0, -1)['epoch'] == ep + 2 and baza('lap', 0, -1)['lead']['dev'] == 'tel'
print('LUSTRO BAZY OK')
