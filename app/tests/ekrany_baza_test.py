"""Ekrany TV w bazie: prawdziwy auth.py (klucz telewizora, ustawienia, obraz akcji) i aplikacja dowódcy z demo. Bez internetu.
Telewizor ma zegar przestawiony o 2 h (Raspberry bez podtrzymania). Sprawdza: zmianę widoku z aplikacji, śledzenie, na zmianę, SOS, stały link, dwa urządzenia dowódcy, brak imion."""
import http.server, importlib.util, json, os, sys, tempfile, threading, time, urllib.request, urllib.error
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); WWW = HERE + '/../www'; OUT = HERE + '/out'; SB = HERE + '/../../serwer-bazy'
T = tempfile.mkdtemp()
sys.path.insert(0, SB + '/auth')
sp = importlib.util.spec_from_file_location('auth', SB + '/auth/auth.py'); A = importlib.util.module_from_spec(sp); sp.loader.exec_module(A)
A.KONTA, A.SESJE, A.STAN, A.EKRANY, A.REKORDY = [T + '/' + x for x in ('konta.json', 'sesje.json', 'stan.json', 'ekrany.json', 'rek.db')]; A.EK.plik = T + '/ust.json'; A.api_base = lambda: 'http://127.0.0.1:9'
json.dump({'users': [{'id': 1, 'email': 'd@t.pl', 'name': 'Paweł', 'role': 'dowodca', 'kind': 'user', 'active': True, 'netno': 0, 'phone': '600000000'}, {'id': 2, 'email': 'r@t.pl', 'name': 'Rat', 'role': 'ratownik', 'kind': 'user', 'active': True, 'netno': 9}], 'channel': None}, open(A.KONTA, 'w'))
KL = {'tv1': 'a' * 48, 'tv2': 'b' * 48}; json.dump({n: {'hash': A.sha(k), 'kiedy': 'x'} for n, k in KL.items()}, open(A.EKRANY, 'w'))
A.nowa_sesja('dow', 1, 'lokalna'); A.nowa_sesja('rat', 2, 'lokalna')
class S(A.H):
    def do_GET(self):
        p = self.path.split('?')[0]
        if p.startswith(('/auth/', '/ekrany/', '/tv/')): return A.H.do_GET(self)
        if p == '/js/config.js': return self.send(200, raw=open(WWW + p).read().replace('BAZA = false', 'BAZA = true').encode(), ctype='text/javascript')
        f = WWW + ('/index.html' if p == '/' else p)
        if not os.path.isfile(f): return self.send(404, {'e': 1})
        return self.send(200, raw=open(f, 'rb').read(), ctype={'html': 'text/html', 'js': 'text/javascript', 'css': 'text/css', 'png': 'image/png', 'svg': 'image/svg+xml'}.get(f.rsplit('.', 1)[-1], 'application/octet-stream'))
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 18901), S); threading.Thread(target=srv.serve_forever, daemon=True).start(); U = 'http://127.0.0.1:18901'
def rq(p, b=None, ck='mesar_l=dow'):
    try:
        with urllib.request.urlopen(urllib.request.Request(U + p, data=json.dumps(b).encode() if b is not None else None, headers={'Cookie': ck, 'Content-Type': 'application/json'})) as r: return r.status, json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e: return e.code, {}
# uprawnienia i czyszczenie ustawień
assert rq('/ekrany/stan', ck='')[0] == 401 and rq('/ekrany/stan', ck='mesar_l=rat')[0] == 401 and rq('/ekrany/stan', ck='mesar_tv=' + KL['tv1'])[0] == 401
assert rq('/ekrany/moj', ck='mesar_tv=zly')[0] == 401 and rq('/ekrany/migawka', {'src': 'x', 'snap': {}}, ck='mesar_tv=' + KL['tv1'])[0] == 401
assert rq('/ekrany/ust', {'nazwa': 'tv9', 'ust': {}})[0] == 404
s, j = rq('/ekrany/ust', {'nazwa': 'tv1', 'ust': {'widok': '<x>', 'co': 'a', 'sledz': 'miejsce', 'm': [1, 'x', 3], 'obce': 1}}); assert s == 200 and j['ust']['widok'] == 'mapa' and j['ust']['sledz'] == 'akcja' and 'obce' not in j['ust'], j
# dwa urządzenia: prawdziwa akcja wygrywa z brakiem akcji, potem nadaje jedno
ak = {'act': {'name': 'x'}}; m = lambda src, snap: rq('/ekrany/migawka', {'src': src, 'snap': snap})[1]['zrodlo']
assert m('A', {'act': None}) and m('B', ak) and not m('A', {'act': None}) and not m('A', ak) and m('B', ak) and not m('C', {**ak, 'link': {'demo': True}}); A.ekr.MIG.update(snap=None, at=0, src='')
print('EKRANY BAZA: SERWER OK')
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    cc = b.new_context(viewport={'width': 1920, 'height': 1080}); cc.add_cookies([{'name': 'mesar_l', 'value': 'dow', 'url': U}])
    c = cc.new_page(); c.on('pageerror', lambda e: errs.append('cmd ' + str(e)))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.netUrl','\"ws://127.0.0.1:9\"'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
    c.goto(U + '/index.html'); c.wait_for_timeout(1500)
    tvs = {}
    for n in KL:
        x = b.new_context(viewport={'width': 1920, 'height': 1080}); g = x.new_page(); g.on('pageerror', lambda e, n=n: errs.append(n + ' ' + str(e)))
        g.add_init_script('{ const o = Date.now; Date.now = () => o() - 7200e3; }'); g.goto(U + '/tv/' + KL[n]); tvs[n] = g
    t1, t2 = tvs['tv1'], tvs['tv2']; t1.wait_for_timeout(2500); assert 'TV1' in t1.inner_text('#top') and 'Serwer bazy' in t1.inner_text('#top'), t1.inner_text('body')[:300]
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
    c.click('[data-go=ekrany]'); c.wait_for_selector('.ekr', timeout=10000)
    t1.wait_for_selector('#map .maplibregl-marker, #map .leaflet-marker-icon', timeout=40000, state='attached'); t2.wait_for_selector('.tile', timeout=20000)
    assert t1.locator('#view.v-mapa').count() and t2.locator('#view.v-tablica').count(); assert not t1.locator('#stale:not(.hidden)').count(), 'zegar telewizora'
    c.wait_for_timeout(4500); t = c.inner_text('.ekpad'); assert t.count('działa, teraz') == 2, t[:600]; assert not c.locator('.ekpad .setnav').count(), 'obce zakładki'; c.screenshot(path=OUT + '/ekb_app.png')
    def klik(tv, k, v): c.click(f'[data-ekust="tv:{tv}|{k}|{v}"]')
    klik('tv2', 'widok', 'podzial'); t2.wait_for_selector('#view.v-podzial .li', timeout=6000); t2.wait_for_timeout(2500); t2.screenshot(path=OUT + '/ekb_podzial.png')
    zes = c.evaluate("document.querySelector('[data-ekzesp=\"tv:tv1\"] option:nth-child(2)').value"); z0 = t1.evaluate("document.querySelector('#map').dataset.x")
    c.select_option('[data-ekzesp="tv:tv1"]', zes); c.wait_for_timeout(500); assert json.load(open(A.EK.plik))['ekrany']['tv1']['zesp'] == zes; t1.wait_for_timeout(3500); t1.screenshot(path=OUT + '/ekb_zespol.png')
    klik('tv1', 'widok', 'drony'); t1.wait_for_selector('#view.v-drony', timeout=6000); t1.wait_for_timeout(2000); t1.screenshot(path=OUT + '/ekb_drony.png')
    c.evaluate("""async () => { const h = Math.floor(Date.now() / 36e5) * 36e5, o = (u) => new Response(JSON.stringify(u), { headers: { 'content-type': 'application/json' } }), f = window.fetch;
      window.fetch = (u, x) => String(u).includes('open-meteo') ? Promise.resolve(o({ elevation: 400, hourly: { time: Array.from({ length: 24 }, (_, i) => new Date(h + (i - 2) * 36e5).toISOString()), ...Object.fromEntries([['temperature_2m', -4], ['apparent_temperature', -9], ['wind_speed_10m', 3.4], ['wind_gusts_10m', 8.5], ['wind_speed_120m', 8.6], ['wind_direction_10m', 220], ['precipitation', 0.2], ['relative_humidity_2m', 70], ['dew_point_2m', -8], ['visibility', 9000]].map(([k, v]) => [k, Array.from({ length: 24 }, (_, i) => +(v + (k === 'temperature_2m' ? i / 3 : 0)).toFixed(1))])) } })) : f(u, x);
      const m = await import('./js/meteo.js'); await m.loadMeteo(49.79, 19.05); }""")
    klik('tv2', 'widok', 'pogoda'); t2.wait_for_function("/porywy/.test(document.querySelector('#view.v-pogoda #bok')?.innerText || '')", timeout=20000); t2.wait_for_timeout(1500); t2.screenshot(path=OUT + '/ekb_pogoda.png'); print(t2.inner_text('#bok')[:160].replace('\n', ' | '))
    klik('tv2', 'widok', 'auto'); c.wait_for_selector('[data-ekust="tv:tv2|co|15"]'); klik('tv2', 'co', '15'); c.wait_for_timeout(600); c.screenshot(path=OUT + '/ekb_app2.png')
    wid = set()
    for _ in range(34): t2.wait_for_timeout(1000); wid.add(t2.get_attribute('#view', 'class'))
    assert {'v-mapa', 'v-tablica'} <= wid, wid
    # imiona nie wychodzą na ekran
    im = [v for k, v in c.evaluate("JSON.parse(localStorage.getItem('mesar.roster')||'{}')").items() if k != '0' and v and len(v) > 3]; assert not [n for n in im if n in t2.inner_text('body') or n in json.dumps(A.ekr.MIG['snap'], ensure_ascii=False)]
    assert 'plat' not in json.dumps(A.ekr.MIG['snap'])
    # SOS w demo: każdy telewizor sam przechodzi na mapę z miejscem
    klik('tv2', 'widok', 'pogoda'); t2.wait_for_selector('#sosBox:not(.hidden)', timeout=90000); assert t2.locator('#view.v-mapa').count(); t2.wait_for_timeout(2500); t2.screenshot(path=OUT + '/ekb_sos.png')
    print('EKRANY BAZA: WIDOKI I SOS OK')
    # po restarcie telewizor pamięta ustawienie
    t1.reload(); t1.wait_for_selector('#view', timeout=15000); assert json.load(open(A.EK.plik))['ekrany']['tv1']['widok'] == 'drony'
    # stały link: zapis na serwerze bazy, widoczny na drugim urządzeniu, przeżywa koniec akcji
    c.click('#scrNew'); c.fill('#slName', 'Sztab'); c.screenshot(path=OUT + '/ekb_link.png'); c.click('#slMake'); c.wait_for_selector('#slCopy'); c.click('#sheet [data-x]'); c.wait_for_timeout(1500)
    l = json.load(open(A.EK.plik))['linki']; assert len(l) == 1 and l[0]['name'] == 'Sztab', l
    c2 = b.new_context(viewport={'width': 390, 'height': 844}); c2.add_cookies([{'name': 'mesar_l', 'value': 'dow', 'url': U}]); d = c2.new_page(); d.on('pageerror', lambda e: errs.append('tel ' + str(e)))
    d.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.netUrl','\"ws://127.0.0.1:9\"'); localStorage.setItem('mesar.dtab','\"ekrany\"');}")
    d.goto(U + '/index.html'); d.wait_for_selector('.ekurl', timeout=15000); d.wait_for_timeout(1000); assert 'Sztab' in d.inner_text('.ekpad'); assert d.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'); d.screenshot(path=OUT + '/ekb_tel.png')
    d.wait_for_timeout(3000); assert (A.ekr.MIG['snap'] or {}).get('act'), 'telefon bez akcji nie zabiera obrazu'
    c.evaluate("(document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn')).click()"); c.wait_for_timeout(4000)
    t1.wait_for_function("/zakończona|Brak aktywnej/.test(document.body.innerText)", timeout=15000); assert len(c.evaluate("JSON.parse(localStorage.getItem('mesar.scrLinks'))")) == 1
    # odebrany dostęp
    json.dump({'tv2': json.load(open(A.EKRANY))['tv2']}, open(A.EKRANY, 'w')); t1.wait_for_function("/Sparuj/.test(document.body.innerText)", timeout=15000)
    e = [x for x in errs if 'leaflet_pos' not in x]; assert not e, e
print('EKRANY BAZA OK'); os._exit(0)
