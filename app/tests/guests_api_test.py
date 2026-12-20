"""Goście — test API na lokalnym serwerze (wrangler dev :8788, DEBUG_LINKS=1): wiadomości dowódca → gość, komunikat do wszystkich z potwierdzeniem,
inne sektory, potwierdzenie SOS, zakończenie udziału przez gościa. (19.12.2026)"""
import json, urllib.request, urllib.error
API = 'http://localhost:8788'
def call(path, body=None, tok=None):
    h = {'Content-Type': 'application/json'}
    if tok: h['Authorization'] = 'Bearer ' + tok
    try: return json.loads(urllib.request.urlopen(urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None, headers=h, method='POST' if body is not None else 'GET')).read())
    except urllib.error.HTTPError as e: return {'http': e.code, **json.loads(e.read() or b'{}')}
link = call('/auth/forgot', {'email': 'boss@mesar.pl'})['link']
TK = call('/auth/reset', {'token': link.split('=')[1], 'password': 'dlugiehaslo123'})['token']
code = call('/guest/new', {'name': 'Test API'}, TK)['code']
sq = lambda x: [{'lat': 49.78, 'lon': x}, {'lat': 49.78, 'lon': x + .004}, {'lat': 49.777, 'lon': x + .004}, {'lat': 49.777, 'lon': x}]
j1 = call(f'/guest/{code}/join', {'name': 'Anna Kowal', 'phone': '600111222', 'unit': 'PCK'}); j2 = call(f'/guest/{code}/join', {'name': 'Jan Nowak', 'phone': '600333444', 'unit': 'Policja'})
assert call(f'/guest/{code}/say', {'gid': 0, 'text': 'x'}).get('http') == 401, 'say tylko dla dowódcy'
call(f'/guest/{code}/say', {'gid': 0, 'text': 'Komunikat sprzed zgłoszenia nie powinien…'}, TK)   # jest po zgłoszeniu — widoczny
for j in (j1, j2): call(f'/guest/{code}/decide', {'gid': j['gid'], 'ok': True, 'team': 'STP-02', 'sector': {'name': 'A-05', 'points': sq(19.0)}}, TK)
call(f'/guest/{code}/points', {'points': [], 'sectors': [{'name': 'A-05', 'points': sq(19.0)}, {'name': 'A-04', 'points': sq(18.995)}, {'name': 'W-03', 'points': sq(19.005)}]}, TK)
call(f'/guest/{code}/say', {'gid': j1['gid'], 'text': 'Idź do mostu'}, TK); mid = call(f'/guest/{code}/say', {'gid': 0, 'text': 'Powrót do sztabu'}, TK)['id']
m1 = call(f'/guest/{code}/me', tok=j1['token']); m2 = call(f'/guest/{code}/me', tok=j2['token'])
assert [o['name'] for o in m1['others']] == ['A-04', 'W-03'], m1['others']
t1 = [m['text'] for m in m1['msgs']]; t2 = [m['text'] for m in m2['msgs']]
assert 'Idź do mostu' in t1 and 'Powrót do sztabu' in t1 and 'Idź do mostu' not in t2 and 'Powrót do sztabu' in t2, (t1, t2)
call(f'/guest/{code}/event', {'kind': 'meldunek', 'text': 'Przyjąłem'}, j1['token']); call(f'/guest/{code}/event', {'kind': 'ack', 'text': str(mid)}, j1['token'])
m1 = call(f'/guest/{code}/me', tok=j1['token']); b = [m for m in m1['msgs'] if m.get('mid') == mid][0]; assert b['all'] and b['acked'] and any(m['dir'] == 'me' and m['text'] == 'Przyjąłem' for m in m1['msgs']), m1['msgs']
assert not [m for m in call(f'/guest/{code}/me', tok=j2['token'])['msgs'] if m.get('mid') == mid][0]['acked']
stt = call(f'/guest/{code}/state?since=0', tok=TK); assert any(e['kind'] == 'ack' and e['gid'] == j1['gid'] for e in stt['events'])
call(f'/guest/{code}/event', {'kind': 'sos', 'text': 'SOS', 'lat': 49.78, 'lon': 19.0}, j1['token']); m1 = call(f'/guest/{code}/me', tok=j1['token']); assert m1['sos'] and not m1['sosAck']
call(f'/guest/{code}/sosack', {'gid': j1['gid']}, TK); m1 = call(f'/guest/{code}/me', tok=j1['token']); assert m1['sosAck'] > 0
g1 = [g for g in call(f'/guest/{code}/state?since=0', tok=TK)['guests'] if g['gid'] == j1['gid']][0]; assert g1['sos'] and g1['sosAck']
call(f'/guest/{code}/event', {'kind': 'sos_end', 'text': ''}, j1['token']); assert not call(f'/guest/{code}/me', tok=j1['token'])['sos']
# etap 2: osoby z własnego zespołu — samo imię i pozycja, bez telefonu; inny zespół niewidoczny
j3 = call(f'/guest/{code}/join', {'name': 'Piotr Lis', 'phone': '600555666', 'unit': 'OSP'}); call(f'/guest/{code}/decide', {'gid': j3['gid'], 'ok': True, 'team': 'STP-07'}, TK)
call(f'/guest/{code}/pos', {'lat': 49.779, 'lon': 19.001, 'acc': 9}, j2['token']); call(f'/guest/{code}/pos', {'lat': 49.75, 'lon': 19.05, 'acc': 9}, j3['token'])
mt = call(f'/guest/{code}/me', tok=j1['token'])['mates']; assert [m['name'] for m in mt] == ['Jan'] and abs(mt[0]['lat'] - 49.779) < 1e-6 and 'phone' not in mt[0], mt
assert call(f'/guest/{code}/me', tok=j3['token'])['mates'] == [], 'inny zespół nie widzi STP-02'
call(f'/guest/{code}/event', {'kind': 'koniec', 'text': 'Kończę'}, j2['token']); assert call(f'/guest/{code}/me', tok=j2['token'])['status'] == 'revoked'
call(f'/guest/{code}/end', {}, TK)
print('GOŚCIE API OK')
