"""Małe ekrany 3,5" w bazie (24.12.2026): prawdziwy auth.py + aplikacja dowódcy z demo. Kod z panelu → klucz, osobne ustawienia, alarm i „Przyjąłem”, QR, brak danych osobowych."""
import http.server, importlib.util, json, os, sys, tempfile, threading, time, urllib.request, urllib.error
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); WWW = HERE + '/../www'; OUT = HERE + '/out'; SB = HERE + '/../../serwer-bazy'
T = tempfile.mkdtemp(); sys.path.insert(0, SB + '/auth')
sp = importlib.util.spec_from_file_location('auth', SB + '/auth/auth.py'); A = importlib.util.module_from_spec(sp); sp.loader.exec_module(A); E = A.ekr
A.KONTA, A.SESJE, A.STAN, A.EKRANY, A.REKORDY = [T + '/' + x for x in ('konta.json', 'sesje.json', 'stan.json', 'ekrany.json', 'rek.db')]; A.EK.plik = T + '/ust.json'; A.api_base = lambda: 'http://127.0.0.1:9'
json.dump({'users': [{'id': 1, 'email': 'd@t.pl', 'name': 'Paweł', 'role': 'dowodca', 'kind': 'user', 'active': True, 'netno': 0, 'phone': '600000000'}]}, open(A.KONTA, 'w')); A.nowa_sesja('dow', 1, 'lokalna')
def wpis(kod, do=1800): return {'typ': 'maly', 'kod': A.sha(kod), 'kod_do': time.time() + do, 'kiedy': 'x'}
L = {'Dowódca': wpis('11112222'), 'Wejście': wpis('33334444'), 'Zapasowy': wpis('55556666', -5), 'tv1': {'hash': A.sha('a' * 48), 'kiedy': 'x'}}
zap = lambda: json.dump(L, open(A.EKRANY, 'w')); zap()
class S(A.H):
    def do_GET(self):
        p = self.path.split('?')[0]
        if p.startswith(('/auth/', '/ekrany/')): return A.H.do_GET(self)
        if p == '/js/config.js': return self.send(200, raw=open(WWW + p).read().replace('BAZA = false', 'BAZA = true').encode(), ctype='text/javascript')
        f = WWW + ('/index.html' if p == '/' else p)
        if not os.path.isfile(f): return self.send(404, {'e': 1})
        return self.send(200, raw=open(f, 'rb').read(), ctype={'html': 'text/html', 'js': 'text/javascript', 'css': 'text/css', 'png': 'image/png', 'svg': 'image/svg+xml'}.get(f.rsplit('.', 1)[-1], 'application/octet-stream'))
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 18902), S); threading.Thread(target=srv.serve_forever, daemon=True).start(); U = 'http://127.0.0.1:18902'
def rq(p, b=None, **h):
    try:
        with urllib.request.urlopen(urllib.request.Request(U + p, data=json.dumps(b).encode() if b is not None else None, headers={'Content-Type': 'application/json', **{k.replace('_', '-'): v for k, v in h.items()}})) as r: return r.status, json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b'{}')
assert rq('/ekrany/maly/jest')[1] == {'mesar': 'baza'}
assert rq('/ekrany/maly/paruj', {'kod': '99999999'})[0] == 403 and rq('/ekrany/maly/paruj', {'kod': '55556666'})[0] == 403
s, k1 = rq('/ekrany/maly/paruj', {'kod': '1111 2222'}); assert s == 200 and k1['nazwa'] == 'Dowódca', (s, k1)
assert rq('/ekrany/maly/paruj', {'kod': '11112222'})[0] == 409, 'kod działa raz'; k2 = rq('/ekrany/maly/paruj', {'kod': '33334444'})[1]
K = lambda k: {'X_Mesar_Ekran': k['klucz']}
assert rq('/ekrany/maly')[0] == 401 and rq('/ekrany/maly', X_Mesar_Ekran='x')[0] == 401 and rq('/ekrany/maly/ok', {'id': 'x'})[0] == 401 and rq('/ekrany/stan', **K(k1))[0] == 401 and rq('/ekrany/moj', **K(k1))[0] == 401
assert k1['klucz'] not in open(A.EK.plik).read(), 'klucz ma leżeć tylko jako skrót'
s, d = rq('/ekrany/maly?rssi=-58&fw=0.1.0', **K(k1)); assert s == 200 and d['widok'] == 'radar' and d['akcja'] is None and d['wiek'] is None, d
w = rq('/ekrany/maly', **K(k2))[1]; assert w['widok'] == 'qr' and w['dz'] is False, w
kr = A.EK.krotko()['Dowódca']; assert kr['rssi'] == -58 and kr['fw'] == '0.1.0' and kr['widok'] == 'radar', kr
# migawka sztuczna: geometria, kolejność alarmów, Przyjąłem, wiek
now = 1_800_000_000_000; B = [49.80, 19.05]
sn = {'ts': now, 'act': {'name': 'x', 'start': now - 9660e3, 'base': B}, 'link': {},
      'teams': [{'no': 1, 'name': 'Zespół 1', 'n': 4, 'sec': 'A-01', 'bat': 88}, {'no': 2, 'name': 'Zespół 2', 'n': 3, 'sec': 'A-04', 'bat': 41, 'sos': {'at': now - 24e3, 'r': 'R3'}}, {'no': 3, 'name': 'Kobra', 'n': 3}, {'no': 4, 'name': 'Zespół 4', 'n': 4}],
      'members': [{'t': 'Zespół 1', 'lat': 49.80 + .6 / 111.2, 'lon': 19.05, 'nav': True}, {'t': 'Zespół 1', 'lat': 50, 'lon': 19.05}, {'t': 'Zespół 2', 'lat': 49.80, 'lon': 19.05 + 1.2 / 71.85, 'sos': True}, {'t': 'Kobra', 'lat': 49.80 - .9 / 111.2, 'lon': 19.05}],
      'alarms': [{'k': 'sos', 'at': now - 24e3, 'team': 'Zespół 2', 'lat': 49.80, 'lon': 19.05 + 1.2 / 71.85, 'acked': False}], 'wsp': [{'at': now - 60e3, 'team': 'Kobra', 'r': 'R5'}, {'at': now - 4000e3, 'team': 'Zespół 1', 'r': 'R1'}], 'fnd': [{'at': now - 5e3, 'team': 'Zespół 1', 'r': 'R1'}]}
mig = lambda s, qr='': rq('/ekrany/migawka', {'src': 't', 'snap': s, 'qr': qr}, Cookie='mesar_l=dow')
assert mig(sn, 'https://mesar.pl/g/?k=ABCD2345')[1]['zrodlo']; d = rq('/ekrany/maly', **K(k1))[1]; a = d['akcja']
assert abs(a['trwa'] - 9660) < 3 and a['zesp'] == 4 and a['osob'] == 14 and a['bez'] == 1 and a['zasieg'] == 2, a
assert [(z['n'], z['km'], z['az'], z['sos']) for z in a['zes']] == [('1', .6, 0, False), ('2', 1.2, 90, True), ('3', .9, 180, False)], a['zes']
x = d['alarm']; assert (x['k'], x['zes'], x['km'], x['ki'], x['sek'], x['bat'], x['r'], x['jeszcze']) == ('sos', 'Zespół 2', 1.2, 'E', 'A-04', 41, 'R3', 2) and 23 <= x['od'] <= 27, x
assert 'qr' in d and d['qr'] == ''; w = rq('/ekrany/maly', **K(k2))[1]; assert w['qr'].endswith('ABCD2345') and w['alarm'] is None and w['akcja'] == {'demo': False}, w
kol = []
for _ in range(3): x = rq('/ekrany/maly', **K(k1))[1]['alarm']; kol.append((x['k'], x['zes'])); assert rq('/ekrany/maly/ok', {'id': x['id']}, **K(k1))[0] == 200
assert kol == [('sos', 'Zespół 2'), ('wsp', 'Kobra'), ('fnd', 'Zespół 1')], kol; d = rq('/ekrany/maly', **K(k1))[1]; assert d['alarm'] is None and d['akcja']['zes'][1]['sos'], 'po „Przyjąłem” kropka zostaje czerwona'
mig({**sn, 'act': None}); assert rq('/ekrany/maly', **K(k1))[1]['akcja'] is None; mig({'v': 1, 'ts': now, 'end': 'koniec'}); assert rq('/ekrany/maly', **K(k1))[1]['akcja'] is None
E.MIG.update(snap={**sn, 'act': {**sn['act'], 'base': [None, None]}}, at=time.time()); assert rq('/ekrany/maly', **K(k1))[1]['akcja']['bez'] == 4, 'akcja bez pozycji bazy'
# mapa: numer w odpowiedzi, obraz tylko dla ekranu z mapą; stan radia i GPS
A.RADIO.update(A.radio_skrot({'czas': 1000, 'companion': {'jest': True, 'blad': ''}, 'rpt': {'jest': True, 'odczyt': 990, 'gps': {'fix': True, 'lat': 49.8, 'lon': 19.0}}})); mig(sn); t0 = time.time(); d = {'mapa': ''}
while not d['mapa'] and time.time() - t0 < 15: d = rq('/ekrany/maly', **K(k1))[1]; time.sleep(.2)
assert len(d['mapa']) == 12 and d['lora'] and d['gps'], d; r = urllib.request.urlopen(urllib.request.Request(U + '/ekrany/maly/mapa', headers={'X-Mesar-Ekran': k1['klucz']})); assert len(r.read()) == 330 * 320 * 2 and r.headers['X-Mapa'] == d['mapa']
import zlib; z = b''
while len(z) < d['mapaz']: r = urllib.request.urlopen(urllib.request.Request(U + f"/ekrany/maly/mapa?nr={d['mapa']}&od={len(z)}", headers={'X-Mesar-Ekran': k1['klucz']})).read(); assert 0 < len(r) <= 8192; z += r
assert len(z) == d['mapaz'] and len(zlib.decompress(z)) == 512 + 330 * 320, 'mapa w kawałkach'
def kod(k):
    try: return urllib.request.urlopen(urllib.request.Request(U + '/ekrany/maly/mapa', headers={'X-Mesar-Ekran': k})).status
    except urllib.error.HTTPError as e: return e.code
assert kod(k2['klucz']) == 404 and kod('x') == 401 and rq('/ekrany/maly', **K(k2))[1]['mapa'] == '', 'ekran przy wejściu nie dostaje mapy'
assert A.radio_skrot({'czas': 1000, 'companion': {'jest': False}, 'rpt': {'jest': True, 'odczyt': 700, 'gps': {'fix': True, 'lat': 1, 'lon': 1}}}) == {'lora': False, 'gps': False} and A.radio_skrot({}) == {'lora': False, 'gps': False}
assert E.na_ekran('ĆWICZENIE — Senior z demencją — zapora Wapienica') == 'ĆWICZENIE – Senior z demencją – zapora Wapienica' and E.na_ekran('Žilina 🚨 „Żółw”  Müller') == 'Zilina „Żółw” Muller' and E.na_ekran(None) == ''
# kod QR zna tylko jedno urządzenie: drugie bez kodu go nie kasuje, zamknięcie dostępu tak; urządzenie bez akcji nie przejmuje ekranów po chwili ciszy
M2 = lambda src, s, **k: rq('/ekrany/migawka', {'src': src, 'snap': s, **k}, Cookie='mesar_l=dow')[1]; Q1 = 'https://mesar.pl/g/?k=ABCD2345'; qr = lambda: rq('/ekrany/maly', **K(k2))[1]['qr']
M2('t', sn, qr=Q1); assert qr() == Q1; E.MIG['at'] -= E.CISZA + 1; assert M2('u', sn)['zrodlo'] and qr() == Q1, 'inne urządzenie przejęło nadawanie, kod zostaje'
E.MIG['at'] -= E.CISZA + 1; assert not M2('w', {**sn, 'act': None})['zrodlo'] and qr() == Q1; E.MIG['at'] -= E.TRZYMAJ; assert M2('w', {**sn, 'act': None})['zrodlo'] and qr() == Q1, 'obce urządzenie bez akcji nie kasuje kodu'
M2('t', sn, qr=Q1); d = rq('/ekrany/maly', **K(k2))[1]; assert d['qr'] == Q1 and d['qrn'] == 'x', d; E.QR.update(url='', nazwa='', plik=''); E.MIG.update(snap=None, at=0, src=''); assert qr() == Q1, 'kod przeżywa restart serwera'; M2('t', sn, qr=Q1)
M2('u', sn, qrk=Q1); assert qr() == '', 'zamknięty dostęp'; M2('t', sn, qr=Q1); assert qr() == '', 'drugie urządzenie nie wskrzesza zamkniętego kodu'
M2('t', sn, qr=Q1 + '6'); assert qr() == Q1 + '6'; M2('t', {**sn, 'act': {**sn['act'], 'start': now}}); assert qr() == '', 'nowa akcja'; E.QR['koniec'] = ''; M2('t', sn, qr=Q1); assert qr() == Q1; M2('t', {**sn, 'act': None}); assert qr() == '', 'koniec akcji'; M2('t', sn, qr=Q1); E.QR['do'] = 1; assert qr() == '', 'po terminie'; mig(sn)
s, j = rq('/ekrany/ust', {'nazwa': 'Dowódca', 'ust': {'widok': 'off', 'al': True, 'dz': False, 'obce': 1}}, Cookie='mesar_l=dow'); assert j['ust'] == {'widok': 'off', 'al': True, 'dz': False}, j
rq('/ekrany/ust', {'nazwa': 'Dowódca', 'ust': {}}, Cookie='mesar_l=dow')
L['Wejście'] = wpis('77778888'); zap(); assert rq('/ekrany/maly', **K(k2))[0] == 401, 'nowy kod odbiera dostęp'; k2 = rq('/ekrany/maly/paruj', {'kod': '77778888'})[1]; assert rq('/ekrany/maly', **K(k2))[0] == 200
for _ in range(12): s = rq('/ekrany/maly/paruj', {'kod': '1'})[0]
assert s == 429; E.MIG.update(snap=None, at=0, src=''); E.QR.update(url='', koniec=''); E.OK_AL.clear(); print('MAŁY EKRAN: SERWER OK')
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    cc = b.new_context(viewport={'width': 1920, 'height': 1080}); cc.add_cookies([{'name': 'mesar_l', 'value': 'dow', 'url': U}]); c = cc.new_page(); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.netUrl','\"ws://127.0.0.1:9\"'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
    c.goto(U + '/index.html'); c.wait_for_timeout(1500)
    stop = []
    def ekrany():
        while not stop: rq('/ekrany/maly?rssi=-60', **K(k1)); rq('/ekrany/maly?rssi=-60', **K(k2)); time.sleep(1.5)
    threading.Thread(target=ekrany, daemon=True).start()
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
    c.click('[data-go=ekrany]'); c.wait_for_selector('[data-ekmaly]', timeout=10000); c.wait_for_timeout(5000)
    t = c.inner_text('.ekpad'); assert t.count('podłączony, teraz') == 2 and 'jeszcze się nie połączył' in t and 'TV1' in t, t[:900]; assert c.locator('[data-ekmaly]').count() == 9 and c.locator('[data-ekust="tv:tv1|widok|mapa"]').count() == 1; c.screenshot(path=OUT + '/ekm_app.png')
    d = rq('/ekrany/maly', **K(k1))[1]; assert d['akcja'] and len(d['akcja']['zes']) >= 2 and d['akcja']['demo'], d
    im = [v for k, v in c.evaluate("JSON.parse(localStorage.getItem('mesar.roster')||'{}')").items() if k != '0' and v and len(v) > 3]; assert not [n for n in im if n in json.dumps(d, ensure_ascii=False)], 'imiona'
    c.click('[data-ekmaly="tv:Dowódca|qr"]'); c.wait_for_timeout(700); u = json.load(open(A.EK.plik))['ekrany']['Dowódca']; assert u == {'widok': 'qr', 'al': False, 'dz': False}, u
    c.click('[data-ekmaly="tv:Dowódca|off"]'); c.wait_for_timeout(700); assert json.load(open(A.EK.plik))['ekrany']['Dowódca'] == {'widok': 'off', 'al': True, 'dz': True}
    c.click('[data-ekdz="tv:Dowódca"]'); c.wait_for_timeout(700); assert json.load(open(A.EK.plik))['ekrany']['Dowódca']['dz'] is False; assert 'Wejście' not in json.load(open(A.EK.plik))['ekrany'], 'drugi ekran bez zmian'
    t0 = time.time(); x = None
    while time.time() - t0 < 100 and not x: c.wait_for_timeout(1000); x = rq('/ekrany/maly', **K(k1))[1]['alarm']
    assert x and x['k'] in ('sos', 'wsp') and x['zes'], x; print('alarm z demo:', x)
    c.set_viewport_size({'width': 390, 'height': 844}); c.wait_for_timeout(1500); assert c.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'); c.screenshot(path=OUT + '/ekm_tel.png')
    stop.append(1); e = [x for x in errs if 'leaflet_pos' not in x]; assert not e, e
print('MAŁY EKRAN OK'); os._exit(0)
