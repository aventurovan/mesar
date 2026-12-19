"""(nagłówek z plandemo_test.py) Demo planowania krok po kroku (15.12.2026): ustawienia → „Demo planowania”, potem wszystkie kroki przez „Zrób za mnie” i „Dalej”
na syntetycznym terenie wokół zapory w Wapienicy (ciek 600 m na wschód = bariera, droga wschód–zachód). Sprawdza: obszar
teoretyczny, wyznaczniki, model wędrówki, propozycję z okręgu 50% i z wędrówki (podstawa „Z wędrówki”, obszar nie jest okręgiem),
utworzenie sektorów, POA z wędrówki i powrót wywiadu i sektorów sprzed demo. Full HD."""
import http.server, threading, functools, os, math, json, time, re
import numpy as np
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(HERE, '..', 'www'); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8802), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
LAT, LON = 49.77335, 18.97189
K = math.cos(math.radians(LAT)); STREAM_LON = LON + 600 / (111320 * K)
N, WORLD = 512, 256 * 2 ** 13
def tix(lat, lon):
    x = (lon + 180) / 360 * WORLD; s = math.sin(math.radians(lat)); y = (0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * WORLD
    return int(x // N), int(y // N)
X0, Y0 = tix(LAT, LON)
def shard(x, y):
    xs = np.arange(N) + x * N; lon = xs / WORLD * 360 - 180
    elev = np.full((N, N), 4000, dtype='<i2') + (np.arange(N)[:, None] // 4).astype('<i2')
    cover = np.ones((N, N), dtype='u1'); m = np.abs(lon - STREAM_LON) * 111320 * K < 18; cover[:, m] = 3
    return b'MST1' + b'\0' * 12 + elev.tobytes() + cover.tobytes()
def route(r):
    u = r.request.url
    if u.endswith('/teren/manifest.json'):
        return r.fulfill(status=200, content_type='application/json', body=json.dumps({'tiles': [f'{x}_{y}' for x in range(X0 - 10, X0 + 11) for y in range(Y0 - 10, Y0 + 11)]}))
    if '/teren/' in u and u.endswith('.bin'):
        x, y = map(int, u.rsplit('/', 1)[1][:-4].split('_')); return r.fulfill(status=200, content_type='application/octet-stream', body=shard(x, y))
    if '/osm/bariery_' in u:
        c = [[STREAM_LON + 0.00001 * (i % 2), LAT - 0.03 + i * 0.002] for i in range(31)]
        d = [[LON - 0.03 + i * 0.002, LAT + 0.0005] for i in range(31)]
        return r.fulfill(status=200, content_type='application/json', body=json.dumps({'d': [sum(d, [])], 'c': [sum(c, [])]}))
    if re.search(r'(tile|tiles/|terrarium|WMS|wms|MapServer|geoportal)', u) and '/teren/' not in u: return r.fulfill(status=204)
    return r.fallback()

with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    c = b.new_page(viewport={'width': 1920, 'height': 1080}); c.route('**/*', route); c.on('pageerror', lambda e: errs.append(str(e)))
    sent = []
    c.on('request', lambda r: sent.append(r.method + ' ' + r.url) if (r.url.startswith('ws') or (r.method != 'GET' and 'api.mesar.pl' in r.url)) else None)
    c.on('websocket', lambda w: sent.append('WS ' + w.url))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"'); localStorage.setItem('mesar.wywiad', JSON.stringify({profile:'turysta', kto:'MOJ WYWIAD'}));}")
    c.goto('http://127.0.0.1:8802/index.html'); c.wait_for_timeout(1500)
    c.evaluate("(document.querySelector('#exBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#exBtn'))).click()"); c.wait_for_selector('#exGo')
    c.fill('#exSeed', '4821'); c.click('#exGo')
    c.wait_for_selector('#exBar', timeout=60000); c.wait_for_timeout(800)
    assert 'ĆWICZENIE' in c.inner_text('#exBar')
    c.screenshot(path=os.path.join(OUT, 'cw_start.png'))
    c.click('#exDlg [data-close]')
    st = c.evaluate("""async () => { const X = await import('./js/cwiczenie.js'); const S = await import('./js/sar.js');
      return { name: S.A.action && S.A.action.name, terrain: X.EX.terrain, wyw: JSON.parse(localStorage.getItem('mesar.wywiad')).kto || '', seed: X.EX.seed, path: X.EX.sim.personPath().length }; }""")
    print(st)
    assert st['name'].startswith('ĆWICZENIE'), st
    assert st['wyw'] != 'MOJ WYWIAD', 'wywiad dowódcy odłożony na bok'
    assert 'NMT' in st['terrain'], st['terrain']
    # przyspieszony czas: grupy przyjeżdżają, z podpowiedziami są zatwierdzone i w zespołach
    c.evaluate("async () => { const X = await import('./js/cwiczenie.js'); X.setSpeed(120); }")
    c.wait_for_function("() => (window.__x = window.__x || 0, true)")
    for i in range(40):
        c.wait_for_timeout(1000)
        n = c.evaluate("async () => { const S = await import('./js/sar.js'); return S.A.teams.size; }")
        if n >= 4: break
    assert n >= 4, f'zespoły z grup: {n}'
    # dowódca: sektor wokół prawdziwego miejsca zaginionego (test podgląda silnik) dla pierwszej tyraliery
    c.evaluate("""async () => { const X = await import('./js/cwiczenie.js'); const S = await import('./js/sar.js'); X.setSpeed(5);
      X.EX.sc.dusk = 24 * 60; X.EX.sc.weather = [{ at: 0, temp: 6, wind: 4, rain: false }];   // test przepływu: dzień i sucho (noc i deszcz sprawdza cwsim2.test.mjs)
      const q = X.EX.sim.personNow(), d = 0.0016, k = 1 / Math.cos(q.lat * Math.PI / 180);
      const t = [...S.A.teams.values()].find((x) => x.kind === 8);
      await S.sendSector({ no: 1, team: t.no, cls: 1, points: [{ lat: q.lat - d * 0.6, lon: q.lon - d * k }, { lat: q.lat + d * 0.6, lon: q.lon - d * k }, { lat: q.lat + d * 0.6, lon: q.lon + d * k }, { lat: q.lat - d * 0.6, lon: q.lon + d * k }] });
      const dr = [...S.A.teams.values()].find((x) => x.kind === 2);
      if (dr) await S.sendSector({ no: 2, team: dr.no, cls: 3, points: [{ lat: q.lat - d, lon: q.lon - 3 * d * k }, { lat: q.lat + d, lon: q.lon - 3 * d * k }, { lat: q.lat + d, lon: q.lon - 1.2 * d * k }, { lat: q.lat - d, lon: q.lon - 1.2 * d * k }] });
      X.setSpeed(60); }""")
    c.wait_for_timeout(4000)
    nd = c.evaluate("async () => { const D = await import('./js/drones.js'); return [...D.DR.list.values()].filter((d) => String(d.id).startsWith('ĆW-BSP')).length; }")
    assert nd >= 1, 'dron ćwiczenia w podglądzie BSP'
    for i in range(200):
        c.wait_for_timeout(1000)
        if c.query_selector('#exDlg h3') and 'Odprawa' in c.inner_text('#exDlg h3'): break
    log = c.evaluate("async () => { const X = await import('./js/cwiczenie.js'); return X.EX.sim ? X.EX.sim.log.slice(-8) : []; }")
    print(log)
    print(c.evaluate("async () => { const X = await import('./js/cwiczenie.js'); if (!X.EX.sim) return 'koniec'; const s = X.EX.sim.summary(); return JSON.stringify({ t: s.t, sec: s.personSector, pod: s.podAtPerson, teams: s.teams.filter((x) => x.sector).map((x) => [x.name, x.mode, x.sector]) }); }"))
    c.screenshot(path=os.path.join(OUT, 'cw_odprawa.png'))
    txt = c.inner_text('#exDlg') if c.query_selector('#exDlg') else ''
    assert 'Odprawa' in txt, 'odprawa po odnalezieniu'
    assert 'Odnaleziony' in txt, txt[:300]
    mem = c.evaluate("async () => { const S = await import('./js/sar.js'); return [...S.A.members.values()].filter((m) => m.id >= 11).length; }")
    assert mem >= 15, mem
    # koniec ćwiczenia: akcja zamknięta, wywiad wraca, odprawa na mapie
    c.click('#exEndNow'); c.wait_for_timeout(1500)
    txt2 = c.inner_text('#exDlg')
    c.click('#exMap'); c.wait_for_timeout(1500)
    c.screenshot(path=os.path.join(OUT, 'cw_mapa.png'))
    after = c.evaluate("async () => { const S = await import('./js/sar.js'); const X = await import('./js/cwiczenie.js'); return { act: !!S.A.action, on: X.EX.on, wyw: JSON.parse(localStorage.getItem('mesar.wywiad')).kto || '' }; }")
    print(after)
    assert not after['act'] and not after['on'] and after['wyw'] == 'MOJ WYWIAD'
    nd2 = c.evaluate("async () => { const D = await import('./js/drones.js'); return [...D.DR.list.values()].filter((d) => String(d.id).startsWith('ĆW-')).length; }")
    assert nd2 == 0, f'drony ćwiczenia zostały po zakończeniu: {nd2}'
    assert c.query_selector('#exAarChip'), 'przycisk „Ukryj” odprawy na mapie'
    c.click('#exAarHide'); c.wait_for_timeout(800)
    assert not c.query_selector('#exAarChip') and not c.evaluate("localStorage.getItem('mesar.exAarMap') === 'true'"), 'odprawa schowana'
    assert not sent, 'ćwiczenie nic nie wysyła (łącze internetowe, ramki): ' + str(sent[:5])
    assert not errs, errs
    b.close()
print('OK ĆWICZENIE E2E')
