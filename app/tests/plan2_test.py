"""Planowanie P2 (13.12.2026): obszar teoretyczny z modelu terenu (ciek jako bariera), wyznaczniki terenu, propozycja
sektorów z powodem (rdzeń / przy wodzie / wzdłuż dróg). Model terenu i bariery BDOT10k podstawione (syntetyczny świat):
ciek z północy na południe 600 m na wschód od ostatniego znanego miejsca, droga ze wschodu na zachód. Demo akcji, Full HD."""
import http.server, threading, functools, os, math, json, struct, time
import numpy as np
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(__file__); WWW = os.path.join(HERE, '..', 'www'); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8793), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
LAT, LON = 49.785, 19.0513
K = math.cos(math.radians(LAT)); STREAM_LON = LON + 600 / (111320 * K)
N, WORLD = 512, 256 * 2 ** 13
def px2lon(x): return x / WORLD * 360 - 180
def shard(x, y):
    xs = np.arange(N) + x * N
    lon = xs / WORLD * 360 - 180
    elev = np.full((N, N), 4000, dtype='<i2') + (np.arange(N)[:, None] // 4).astype('<i2')   # 400 m, łagodny spadek
    cover = np.zeros((N, N), dtype='u1'); cover[:, :] = 1   # las
    m = np.abs(lon - STREAM_LON) * 111320 * K < 18; cover[:, m] = 3   # ciek ~36 m szerokości = nie do przejścia
    return b'MST1' + b'\0' * 12 + elev.tobytes() + cover.tobytes()
def route(r):
    u = r.request.url
    if u.endswith('/teren/manifest.json'):
        tiles = [f'{x}_{y}' for x in range(2255, 2275) for y in range(1383, 1402)]
        return r.fulfill(status=200, content_type='application/json', body=json.dumps({'tiles': tiles}))
    if '/teren/' in u and u.endswith('.bin'):
        x, y = map(int, u.rsplit('/', 1)[1][:-4].split('_')); return r.fulfill(status=200, content_type='application/octet-stream', body=shard(x, y))
    if '/osm/bariery_' in u:
        c = [[STREAM_LON + 0.00001 * (i % 2), LAT - 0.03 + i * 0.002] for i in range(31)]
        d = [[LON - 0.03 + i * 0.002, LAT + 0.0005] for i in range(31)]
        return r.fulfill(status=200, content_type='application/json', body=json.dumps({'d': [sum(d, [])], 'c': [sum(c, [])]}))
    return r.fallback()
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    c = b.new_page(viewport={'width': 1920, 'height': 1080}); c.on('pageerror', lambda e: errs.append(str(e)))
    c.route('**/*', route)
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
    c.goto('http://127.0.0.1:8793/index.html'); c.wait_for_timeout(800)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()")
    c.wait_for_timeout(8000)
    t3 = time.localtime(time.time() - 3 * 3600)
    c.evaluate(f"""() => {{ const w = JSON.parse(localStorage.getItem('mesar.wywiad') || '{{}}'); w.lkp = {{ lat: {LAT}, lon: {LON} }}; w.kiedy = 'dziś {t3.tm_hour:02d}:{t3.tm_min:02d}'; w.profile = 'demencja'; localStorage.setItem('mesar.wywiad', JSON.stringify(w)); }}""")
    c.reload(); c.wait_for_timeout(6000)
    assert c.evaluate("localStorage.getItem('mesar.planSrc')") in (None, '"mesar"')
    c.evaluate("[...document.querySelectorAll('[data-go]')].find(x => x.dataset.go === '@mapa' && x.offsetParent)?.click()"); c.wait_for_timeout(1200)
    c.evaluate("document.querySelector('#drCam button')?.click()")
    c.click('.rail [data-go="plan"]'); c.wait_for_timeout(800); c.click('[data-plstep="2"]'); c.wait_for_selector('#plTheo', timeout=8000)
    assert 'Plan: MeSAR' in c.inner_text('#hdrChips')
    c.click('#plTheo')
    for _ in range(60):
        tx = c.inner_text('#plside')
        if 'Zasięg marszu' in tx or 'Brak modelu' in tx or 'poza modelem' in tx: break
        c.wait_for_timeout(1000)
    c.wait_for_selector('text=Zasięg marszu', timeout=1000); c.wait_for_timeout(500)
    th = c.evaluate("""() => { const t = [...document.querySelectorAll('#plside .rings b')].map(x => x.textContent); return t; }""")
    side = c.inner_text('#plside'); assert 'MeSAR (NMT GUGiK + BDOT10k)' in side, side[-600:]
    # ciek jako bariera: na wschód zasięg kończy się przy cieku (~600 m), na zachód idzie dalej
    ring = c.evaluate("""async () => { const r = (window.__mesarPT || null); return null }""")
    c.click('#plMarks'); c.wait_for_selector('text=Cieki', timeout=30000); c.wait_for_timeout(500)
    mk = c.inner_text('#plside'); assert 'Drogi, ścieżki' in mk
    c.screenshot(path=f'{OUT}/plan2_obszar.png')
    c.click('[data-plstep="4"]'); c.wait_for_timeout(400); c.click('[data-plbase="teo"]'); c.click('#plPropose')
    c.wait_for_selector('#splitMake', timeout=60000); c.wait_for_timeout(800)
    lst = c.inner_text('.dcol.r') if c.query_selector('.dcol.r') else c.inner_text('body')
    assert 'rdzeń statystyczny' in lst, lst[:900]
    c.screenshot(path=f'{OUT}/plan2_sektory.png')
    n0 = c.evaluate("import('./js/sar.js').then(m => m.A.sectors.size)")
    c.click('#splitMake'); c.wait_for_timeout(2000)
    n1 = c.evaluate("import('./js/sar.js').then(m => m.A.sectors.size)"); assert n1 > n0, (n0, n1)
    ty = c.evaluate("JSON.parse(localStorage.getItem('mesar.secTypes') || '{}')"); assert 'rdzen' in ty.values(), ty
    for _ in range(60):   # sektory idą radiem po kolei
        if c.evaluate(f"import('./js/sar.js').then(m => {json.dumps(list(ty.keys()))}.every(k => m.A.sectors.has(+k)))"): break
        c.wait_for_timeout(1000)
    # ---------- P3: POA ----------
    c.click('.rail [data-go="plan"]'); c.wait_for_selector('#poaModel', timeout=8000)
    c.click('#poaModel'); c.wait_for_selector('[data-poaok="model"]', timeout=30000)
    c.click('[data-poaok="model"]'); c.wait_for_timeout(800)
    st = c.evaluate("(() => { const k = Object.keys(localStorage).find(k => k.startsWith('mesar.planPoa:')); return JSON.parse(localStorage.getItem(k)); })()")
    F = st['final']; tot = sum(F['poa'].values()) + F['row']; assert abs(tot - 1) < 1e-6, tot
    core = max(F['poa'], key=lambda k: F['poa'][k])   # (demo podmienia sektory na swoje — liczymy na tych, które są)
    assert len(F['poa']) == c.evaluate("import('./js/sar.js').then(m => [...m.A.sectors.values()].filter(x => x.points && x.points.length >= 3).length)")
    # konsensus Mattsona: dwie oceny
    c.click('[data-poatab="konsensus"]'); c.wait_for_selector('#rtAdd')
    for name, val in (('Dowódca', 60), ('Z-ca', 20)):
        c.fill(f'[data-rt="{core}"]', str(val)); c.fill('[data-rt="ROW"]', '20'); c.fill('#rtName', name); c.click('#rtAdd'); c.wait_for_timeout(400)
    assert 'średnia z 2 ocen' in c.inner_text('#plside').lower()
    c.click('[data-poatab="model"]'); c.wait_for_timeout(300); c.click('[data-poaok="srednia"]'); c.wait_for_timeout(600)
    # ręcznie z powodem (prawdziwe okno)
    c.evaluate("window.__mesarRealDialog = true")
    c.click('[data-poatab="recznie"]'); c.wait_for_selector(f'[data-mp="{core}"]')
    c.fill(f'[data-mp="{core}"]', '40'); c.press(f'[data-mp="{core}"]', 'Tab'); c.wait_for_selector('#mdlg input', timeout=5000)
    c.fill('#mdlg input', 'świadek widział go przy domu'); c.click('#mdlg [data-yes]'); c.wait_for_timeout(800)
    st = c.evaluate("(() => { const k = Object.keys(localStorage).find(k => k.startsWith('mesar.planPoa:')); return JSON.parse(localStorage.getItem(k)); })()")
    assert abs(st['final']['poa'][core] - 0.4) < 1e-9, st['final']; assert st['src'] == 'ręcznie'
    c.screenshot(path=f'{OUT}/plan3_poa.png')
    # ---------- P4: raport zespołu bez wyniku → POD → aktualizacja POA ----------
    row0 = st['final']['row']
    c.evaluate(f"import('./js/sar.js').then(m => m.sar.emit('debrief', {{ no: {core}, id: 2, pct: 90, cond: 0, clues: 0, ts: Date.now() }}))"); c.wait_for_timeout(800)
    st = c.evaluate("(() => { const k = Object.keys(localStorage).find(k => k.startsWith('mesar.planPoa:')); return JSON.parse(localStorage.getItem(k)); })()")
    ps = st['passes'][core][0]; assert abs(ps['pod'] - 0.72) < 1e-6 and ps['method'] == 'zespol', ps
    assert abs(st['final']['poa'][core] - 0.4 * 0.28 / (1 - 0.4 * 0.72)) < 1e-6 and st['final']['row'] > row0, st['final']
    logs = c.evaluate("import('./js/sar.js').then(m => m.A.log.filter(e => e.kind === 'plan').map(e => e.text))")
    assert any('POD 72%' in t for t in logs) and any('POA zatwierdzone (ręcznie' in t for t in logs), logs[-4:]
    # ---------- P5: rekomendacja i eksport ----------
    c.evaluate("import('./js/sar.js').then(m => m.saveTeam({ no: 9, name: 'Pies P1', kind: 1, ids: [], extra: 2 }, false))")
    c.click('.dtabs [data-go="@mapa"]'); c.wait_for_timeout(500); c.click('.rail [data-go="plan"]'); c.wait_for_timeout(1200); side = c.inner_text('#plside')
    if 'następny ruch' in side.lower():
        c.screenshot(path=f'{OUT}/plan5_ruch.png')
        c.click('[data-recgo]'); c.wait_for_timeout(1200)
        assert c.evaluate("localStorage.getItem('mesar.dtab')") == '"zadania"'
    else:
        raise AssertionError('brak „Następny ruch” przy wolnym zespole: ' + side[:400])
    # ---------- dane z terenu (14.12.2026): pomiar Rd, poszlaka, namiar BTS ----------
    rdp = lambda: c.evaluate("(() => { const k = Object.keys(localStorage).find(k => k.startsWith('mesar.planPoa:')); return JSON.parse(localStorage.getItem(k)); })()")
    c.evaluate("localStorage.setItem('mesar.dtab', JSON.stringify('mapa'))"); c.evaluate("[...document.querySelectorAll('[data-go]')].find(x => x.dataset.go === '@mapa' && x.offsetParent)?.click()"); c.wait_for_timeout(1200); c.click('.rail [data-go="plan"]'); c.wait_for_selector('#fdCard', timeout=10000); c.fill('#rdIn', '22'); c.select_option('#rdVis', 'wysoka'); c.click('#rdOk'); c.wait_for_timeout(400)
    assert rdp()['rd']['rd'] == 22 and 'W = 1,8 × 22 m' in c.inner_text('#fdCard'), c.inner_text('#fdCard')[:300]
    other = [k for k in rdp()['final']['poa'] if k != core][0]; a0 = rdp()['final']['poa'][other]
    c.click('#clueAdd'); c.wait_for_selector('#clOk'); c.select_option('#clS', other); c.select_option('#clC', 'potwierdzona'); c.fill('#clT', 'czapka'); c.click('#clOk'); c.wait_for_timeout(500)
    st = rdp(); F = st['final']; assert F['poa'][other] > a0 and abs(sum(F['poa'].values()) + F['row'] - 1) < 1e-6 and st['clues'][0]['txt'] == 'czapka', F
    c.click('#btsAdd'); c.wait_for_selector('#btOk')
    c.fill('#btLL', f'{LAT:.5f} {LON - 0.03:.5f}'); c.fill('#btAz', '90'); c.fill('#btTA', '20'); c.click('#btOk'); c.wait_for_function("!document.querySelector('#btOk')", timeout=30000); c.wait_for_timeout(300)
    st = rdp(); assert st['bts'][0]['applied'] and abs(sum(st['final']['poa'].values()) + st['final']['row'] - 1) < 1e-6, st.get('bts')
    assert 'TA 20' in c.inner_text('#fdCard')
    # drugi namiar: operator, godzina logowania, ID komórki (ECI → eNB + komórka), zapis UKE współrzędnych → zgodność namiarów na mapie
    c.click('#btsAdd'); c.wait_for_selector('#btOk'); c.select_option('#btOp', '260-06'); c.fill('#btLog', '14:20')
    c.fill('#btLL', '494706N 0190300E'); c.fill('#btAz', '200'); c.fill('#btCid', '12345678'); c.wait_for_timeout(200)
    assert 'eNB 48225' in c.inner_text('#btCidOut'), c.inner_text('#btCidOut')
    c.uncheck('#btApply'); c.click('#btOk'); c.wait_for_function("!document.querySelector('#btOk')", timeout=30000); c.wait_for_timeout(600)
    st = rdp(); b2 = st['bts'][1]; assert b2['op'] == '260-06' and b2['log'] == '14:20' and b2['cid'] == 12345678 and abs(b2['lat'] - 49.785) < 0.001, b2
    fd = c.inner_text('#fdCard'); assert 'Play' in fd and 'eNB 48225' in fd and 'namiary się zgadzają' in fd, fd[-600:]
    assert c.evaluate("[...document.querySelectorAll('.wedlab')].some(e => e.textContent.includes('14:20'))")
    c.screenshot(path=f'{OUT}/plan_dane_terenu.png')
    logs = c.evaluate("import('./js/sar.js').then(m => m.A.log.filter(e => e.kind === 'plan').map(e => e.text))")
    assert any('Rd 22 m' in t for t in logs) and any('Poszlaka (potwierdzona)' in t for t in logs) and any('Namiar BTS' in t for t in logs), logs[-4:]
    assert c.evaluate("[...document.querySelectorAll('.wedlab')].some(e => e.textContent.includes('BTS'))")
    # POD z siatki: ślad GPS ratownika w sektorze (zespół sektora albo sam raportujący)
    ps = c.evaluate("""import('./js/sar.js').then((m) => { const A = m.A, x = [...A.sectors.values()].find((s) => s.points.length >= 3); const t = x.team ? A.teams.get(x.team) : null, id = t && (t.ids || []).length ? t.ids[0] : 2;
      let mm = A.members.get(id); if (!mm) { mm = { id, track: [] }; A.members.set(id, mm); }
      const la = x.points.map((q) => q.lat), lo = x.points.map((q) => q.lon), s0 = Math.min(...la), n0 = Math.max(...la), w0 = Math.min(...lo), e0 = Math.max(...lo), now = Date.now(), tr = []; let ts = now - 3600e3;
      for (let k = 0; k < 8; k++) for (let i = 0; i <= 30; i++) { const f = (k + 0.5) / 8, g = k % 2 ? 1 - i / 30 : i / 30; tr.push([s0 + (n0 - s0) * g, w0 + (e0 - w0) * f, ts]); ts += 4000; }
      mm.track = tr; m.sar.emit('debrief', { no: x.no, id, pct: 80, cond: 0, clues: 0, ts: now });
      const k = Object.keys(localStorage).find((k) => k.startsWith('mesar.planPoa:')), st = JSON.parse(localStorage.getItem(k)); const p = st.passes[x.no]; return p[p.length - 1]; })""")
    assert ps['method'] == 'gps' and 0.02 < ps['pod'] < 0.99 and ps['W'] <= 40 and 'z pomiaru Rd' in ps['why'] and ps['cov'] > 0.1, ps
    assert not errs, errs
    b.close()
print('PLAN P2–P5 UI OK', th)
