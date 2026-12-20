"""Strona gościa (site/public/g) z udawanym serwerem: zakładki, wiadomości i komunikat do wszystkich z potwierdzeniem,
SOS na 3 dotknięcia z potwierdzeniem dowódcy, inne sektory na szaro, strzałka kierunku z azymutem, lista Stan, tryb kieszeniowy. (19.12.2026)"""
import http.server, threading, functools, json, os, time
from playwright.sync_api import sync_playwright
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
s = http.server.ThreadingHTTPServer(('127.0.0.1', 8776), functools.partial(Q, directory=os.path.join(ROOT, 'site', 'public'))); threading.Thread(target=s.serve_forever, daemon=True).start()
LAT, LON = 49.78, 19.0
sq = lambda dx, dy, w=0.004: [{'lat': LAT + dy, 'lon': LON + dx}, {'lat': LAT + dy, 'lon': LON + dx + w}, {'lat': LAT + dy - w * 0.65, 'lon': LON + dx + w}, {'lat': LAT + dy - w * 0.65, 'lon': LON + dx}]
S = {'tiles': 0, 'off': False, 'posts': [], 'events': [], 'sos': False, 'ack': 0, 'msgs': [{'id': 'c1', 'mid': 1, 'ts': int(time.time() * 1000) - 60000, 'dir': 'cmd', 'all': False, 'text': 'Sektor A-05, tyraliera wzdłuż potoku.'}]}
def me():
    acked = [int(e['text']) for e in S['events'] if e['kind'] == 'ack']
    mine = [{'id': 'e%d' % i, 'ts': e['ts'], 'dir': 'me', 'kind': e['kind'], 'text': e['text'], 'photo': False} for i, e in enumerate(S['events']) if e['kind'] in ('meldunek', 'znalezisko', 'sos', 'sos_end')]
    ms = sorted([dict(m, acked=m['mid'] in acked) if m.get('all') else m for m in S['msgs']] + mine, key=lambda m: m['ts'])
    return {'status': 'approved', 'action': 'Test', 'name': 'Jan Test', 'unit': 'OSP', 'team': 'STP-02', 'task': 'tyraliera wzdłuż potoku do mostu', 'sector': {'name': 'A-05', 'points': sq(-0.002, 0.0015)},
            'others': [{'name': 'A-04', 'points': sq(-0.0065, 0.0015)}, {'name': 'W-03', 'points': sq(0.0025, 0.0015)}], 'points': [{'name': 'Sztab', 'kind': 'baza', 'lat': LAT - 0.002, 'lon': LON - 0.003, 'radius': 0}], 'mates': [{'name': 'Sylwia', 'lat': LAT + 0.0008, 'lon': LON + 0.0006, 'at': int(time.time() * 1000) - 20000}], 'msgs': ms, 'sos': S['sos'], 'sosAck': S['ack']}
import base64
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==')
def route(r):
    u = r.request.url
    if '/guest/' not in u:
        if '/tiles/' in u: S['tiles'] += 1; return r.fulfill(status=200, content_type='image/png', body=PNG)
        return r.fulfill(status=204) if 'tile.openstreetmap' in u else r.fallback()
    if S['off']: return r.abort()
    J = lambda o: r.fulfill(status=200, content_type='application/json', body=json.dumps(o))
    if u.endswith('/info'): return J({'ok': True, 'open': True, 'name': 'Test'})
    if u.endswith('/join'): return J({'gid': 1, 'token': 't'})
    if u.endswith('/me'): return J(me())
    if u.endswith('/pos'): S['posts'].append(json.loads(r.request.post_data)); return J({'ok': True})
    if u.endswith('/event'):
        e = json.loads(r.request.post_data); e['ts'] = int(time.time() * 1000); S['events'].append(e)
        if e['kind'] == 'sos': S['sos'] = True; S['ack'] = 0
        if e['kind'] == 'sos_end': S['sos'] = False
        return J({'ok': True})
    return J({})
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 390, 'height': 844}, geolocation={'latitude': LAT, 'longitude': LON, 'accuracy': 8}, permissions=['geolocation'], is_mobile=True, has_touch=True)
    g = c.new_page(); errs = []; g.on('pageerror', lambda e: errs.append(str(e))); g.route('**/*', route)
    g.add_init_script("window.MESAR_GUEST_API='http://127.0.0.1:8776/guest'")
    g.goto('http://127.0.0.1:8776/g/?k=ABCDEFGH'); g.wait_for_selector('#vJoin:not(.hidden)')
    g.fill('#jName', 'Jan Test'); g.fill('#jPhone', '600100200'); g.select_option('#jUnit', 'OSP'); g.click('#fJoin button'); g.wait_for_selector('#field:not(.hidden)', timeout=15000); g.wait_for_timeout(2500)
    assert len(S['posts']) >= 1, 'pierwsza pozycja od razu'
    assert 'STP-02 · sektor A-05' in g.inner_text('#fTeam') and 'N49.78000 E19.00000' in g.inner_text('#fCoord'), g.inner_text('.hd')
    assert g.locator('.sl').count() == 3 and g.locator('.sl.mine').count() == 1, 'mój sektor i dwa szare z nazwami'
    # kierunek telefonu: strzałka i azymut (zgoda na czujnik wychodzi z dotknięcia)
    g.click('#bCenter'); g.wait_for_timeout(400)
    g.evaluate("window.dispatchEvent(Object.assign(new Event('deviceorientationabsolute'), { absolute: true, alpha: 29 }))"); g.wait_for_timeout(500)
    assert '331°' in g.inner_text('.meic') and 'azymut 331° NW' in g.inner_text('#fCoord'), g.inner_text('#fCoord')
    g.screenshot(path=f'{OUT}/gosc_mapa.png')
    g.click('#bLayers'); g.click('.sheet [data-b=orto]'); assert g.evaluate("localStorage.getItem('mesar.guest.base')") == 'orto'
    # wiadomości: komunikat do wszystkich → plakietka, potwierdzenie
    S['msgs'].append({'id': 'c2', 'mid': 2, 'ts': int(time.time() * 1000), 'dir': 'cmd', 'all': True, 'text': 'Powrót do sztabu, osoba odnaleziona.'})
    g.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); g.wait_for_timeout(1500)
    assert g.inner_text('#msgBdg') == '2', 'plakietka nieprzeczytanych: ' + g.inner_text('#msgBdg')
    g.click('[data-tab=pMsg]'); g.wait_for_timeout(300); g.click('#msgQuick [data-o="Przyjąłem"]'); g.wait_for_timeout(800)
    g.fill('#mIn', 'Jestem przy moście'); g.click('#mSendB'); g.wait_for_timeout(800)
    g.screenshot(path=f'{OUT}/gosc_wiadomosci.png')
    g.click('[data-ack="2"]'); g.wait_for_timeout(1000)
    kinds = [(e['kind'], e['text']) for e in S['events']]; assert ('meldunek', 'Przyjąłem') in kinds and ('meldunek', 'Jestem przy moście') in kinds and ('ack', '2') in kinds, kinds
    assert 'potwierdzono odbiór' in g.inner_text('#msgList') and g.evaluate("document.getElementById('msgBdg').classList.contains('hidden')")
    # SOS: 2 dotknięcia nie wysyłają, 3 — tak; potwierdzenie dowódcy; odwołanie 3 dotknięcia
    g.click('#bSos'); g.click('#sosTap'); g.click('#sosTap'); g.wait_for_timeout(300); assert not S['sos']
    g.screenshot(path=f'{OUT}/gosc_sos.png')
    g.click('#sosTap'); g.wait_for_timeout(1200); assert S['sos'] and 'Czekam na potwierdzenie' in g.inner_text('#sosSt'), g.inner_text('#sosSt')
    S['ack'] = int(time.time() * 1000); g.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); g.wait_for_timeout(1500)
    assert 'Dowódca potwierdził odbiór' in g.inner_text('#sosSt'), g.inner_text('#sosSt')
    for _ in range(3): g.click('#sosOffTap')
    g.wait_for_timeout(1000); assert not S['sos'] and g.evaluate("document.getElementById('sosOn').classList.contains('hidden')")
    # Stan + tryb kieszeniowy
    g.click('[data-tab=pSt]'); g.wait_for_timeout(300); t = g.inner_text('#stList'); assert 'Lokalizacja' in t and 'działa · ±8 m' in t and 'Kompas' in t and '331°' in t, t
    g.screenshot(path=f'{OUT}/gosc_stan.png')
    g.click('#bPocket'); g.wait_for_timeout(300); bb = g.locator('#pkOff').bounding_box(); g.mouse.move(bb['x'] + 20, bb['y'] + 20); g.mouse.down(); g.wait_for_timeout(2300); g.mouse.up()
    assert g.evaluate("document.getElementById('pocket').classList.contains('hidden')")
    # etap 2: osoba z zespołu na mapie, mapa sektora pobrana do telefonu, ślad ze statystykami i GPX, kolejka bez zasięgu
    assert 'Sylwia' in g.inner_text('#map'), 'osoba z zespołu na mapie'
    n = g.evaluate("caches.open('mesar-g-kafle').then(c => c.keys()).then(k => k.length)"); assert n > 20 and S['tiles'] >= n, (n, S['tiles'])
    g.click('[data-tab=pSt]'); t = g.inner_text('#stList'); assert 'Mapa bez zasięgu' in t and 'sektor pobrany' in t, t
    for i in range(1, 9): c.set_geolocation({'latitude': LAT + i * 0.0003, 'longitude': LON + i * 0.0001, 'accuracy': 6}); g.wait_for_timeout(450)
    g.click('[data-tab=pTrk]'); g.wait_for_timeout(400); t = g.inner_text('#trkSt'); assert 'przebyta droga' in t and ' m' in t and not t.startswith('0 m'), t
    assert 'Do sztabu' in g.inner_text('#cmpBase') and 'azymut' in g.inner_text('#cmpBase') and 'Kierunek 331°' in g.inner_text('#cmpT'), g.inner_text('#cmpBase')
    g.screenshot(path=f'{OUT}/gosc_trasa.png')
    with g.expect_download() as d: g.click('#trkGpx')
    x = open(d.value.path(), encoding='utf-8').read(); assert d.value.suggested_filename.endswith('.gpx') and x.count('<trkpt') >= 5 and '<time>' in x, x[:300]
    import xml.dom.minidom; xml.dom.minidom.parseString(x)
    g.click('#trkShow'); g.wait_for_timeout(600); assert g.evaluate("!document.getElementById('pMap').classList.contains('hidden')"); g.screenshot(path=f'{OUT}/gosc_slad_mapa.png')
    S['off'] = True; ev0 = len(S['events'])
    g.click('[data-tab=pMsg]'); g.fill('#mIn', 'Bez zasięgu przy szałasie'); g.click('#mSendB'); g.wait_for_timeout(900)
    assert len(S['events']) == ev0 and g.evaluate("JSON.parse(localStorage.getItem('mesar.guest.ABCDEFGH.q')).length") == 1, 'meldunek czeka w kolejce'
    g.click('[data-tab=pSt]'); assert 'Czeka na zasięg' in g.inner_text('#stList')
    # odświeżenie strony bez zasięgu: ostatni sektor i ślad zostają
    g.reload(); g.wait_for_selector('#field:not(.hidden)', timeout=8000); assert 'sektor A-05' in g.inner_text('#fTeam')
    S['off'] = False; g.evaluate("window.dispatchEvent(new Event('online'))"); g.wait_for_timeout(1500)
    assert any('Bez zasięgu przy szałasie' in e['text'] and 'po powrocie zasięgu' in e['text'] for e in S['events']), S['events'][-2:]
    assert g.evaluate("JSON.parse(localStorage.getItem('mesar.guest.ABCDEFGH.q')).length") == 0
    g.click('[data-tab=pSt]'); g.wait_for_timeout(300)
    g.click('#bLeave'); g.click('#lvYes'); g.wait_for_selector('#vMsg:not(.hidden)'); assert ('koniec', 'Kończę udział w akcji') in [(e['kind'], e['text']) for e in S['events']]
    assert not errs, errs
    print('GOŚĆ STRONA OK')
    b.close()
s.shutdown()
