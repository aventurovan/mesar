"""Równoczesna edycja akcji z kilku urządzeń konta (etap 2 synchronizacji, 20.12.2026) — dwie przeglądarki + lokalny serwer
(wrangler dev :8788, DEBUG_LINKS=1, ADMIN_EMAIL=boss@mesar.pl). Sprawdza: wczytanie na pustym urządzeniu, zmiany w obie strony bez
przeładowania, łączenie zmian różnych rekordów, „ostatni zapis wygrywa” dla tego samego rekordu, usuwanie, pola wywiadu, start akcji,
polecenie z urządzenia nienadającego wysłane raz przez nadające, brak podwójnych potwierdzeń i wpisów dziennika, przejęcie nadawania, szyfrogram na serwerze."""
import http.server, threading, functools, os, json, urllib.request, urllib.error
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
API = 'http://localhost:8788'
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8786), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
def call(path, body=None, tok=None):
    h = {'Content-Type': 'application/json'}
    if tok: h['Authorization'] = 'Bearer ' + tok
    try: return json.loads(urllib.request.urlopen(urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None, headers=h, method='POST' if body is not None else 'GET')).read())
    except urllib.error.HTTPError as e: return {'http': e.code, **json.loads(e.read() or b'{}')}
link = call('/auth/forgot', {'email': 'boss@mesar.pl'})['link']
TK = call('/auth/reset', {'token': link.split('=')[1], 'password': 'dlugiehaslo123'})['token']
user = call('/auth/me', tok=TK)['user']
assert call('/auth/rec', {'dev': 'x'}).get('http') == 401, 'bez logowania brak dostępu'
INIT = ("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear();" +
    f"localStorage.setItem('mesar.authApi', JSON.stringify('{API}/auth')); localStorage.setItem('mesar.authToken', JSON.stringify('{TK}'));" +
    "localStorage.setItem('mesar.netUrl', JSON.stringify('ws://localhost:8788')); localStorage.setItem('mesar.netOn', 'false');" +
    f"localStorage.setItem('mesar.account', JSON.stringify({json.dumps(user)})); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"%s\"');" + "%s}")
PLAN = "localStorage.setItem('mesar.wywiad', JSON.stringify({ lkp: { lat: 49.7712, lon: 18.9705 }, profile: 'demencja', kiedy: '20.12.2026 08:30', opis: 'plan z telefonu w drodze' }));"
SQ = lambda dx: [{'lat': a + dx, 'lon': b} for a, b in ((49.77, 18.97), (49.772, 18.97), (49.772, 18.973), (49.77, 18.973))]
SAR = "const s = await import('./js/sar.js');"
def wf(pg, expr, arg=None, timeout=20000):   # wait_for_function nie czeka na obietnice — funkcje async sprawdzamy przez evaluate
    import time; t0 = time.time()
    while True:
        if pg.evaluate(expr, arg) if arg is not None else pg.evaluate(expr): return
        if (time.time() - t0) * 1000 > timeout: raise TimeoutError('wf: ' + expr[:120])
        pg.wait_for_timeout(300)
def phone(pg):
    if pg.locator('#phSave').count(): pg.fill('#phIn', '600100200'); pg.click('#phSave'); pg.wait_for_timeout(600)
def secs(pg): return pg.evaluate("async () => { %s return [...s.A.sectors.keys()].sort(); }" % SAR)
def wait_secs(pg, want, t=20000): wf(pg, "async (w) => { %s return JSON.stringify([...s.A.sectors.keys()].sort()) === JSON.stringify(w); }" % SAR, arg=want, timeout=t)
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    tel = b.new_context(viewport={'width': 1300, 'height': 850}).new_page(); tel.on('pageerror', lambda e: errs.append('tel ' + str(e)))
    tel.add_init_script(INIT % ('wywiad', PLAN)); tel.goto('http://localhost:8786/index.html')
    tel.wait_for_function("document.body.innerText.includes('Na żywo')", timeout=40000)
    for _ in range(20):
        r = call('/auth/rec', {'dev': 'test', 'label': 'test', 'since': 0, 'epoch': -1}, TK)
        if r['count'] > 3: break
        tel.wait_for_timeout(500)
    assert r['count'] > 3 and r['lead']['label'].startswith('komputer'), r
    assert not any('plan z telefonu' in (x['body'] or '') for x in r['recs']), 'na serwerze tylko szyfrogram'
    # komputer: puste dane, to samo konto → sam wczytuje akcję
    ck = b.new_context(viewport={'width': 1600, 'height': 900}); kom = ck.new_page(); kom.on('pageerror', lambda e: errs.append('kom ' + str(e)))
    kom.add_init_script(INIT % ('sektory', '')); kom.goto('http://localhost:8786/index.html')
    kom.wait_for_function("(JSON.parse(localStorage.getItem('mesar.wywiad') || '{}').opis || '') === 'plan z telefonu w drodze'", timeout=40000)
    kom.wait_for_function("/Na żywo · \\d urządz/.test(document.body.innerText) && !document.querySelector('[data-stan=take]')", timeout=40000)   # bez „przejmij”: urządzenia są równorzędne
    kom.wait_for_timeout(1500); phone(kom); phone(tel)
    kom.evaluate("window.__noReload = 1"); tel.evaluate("window.__noReload = 1")
    # telefon rysuje sektor i zakłada zespół → komputer widzi bez przeładowania
    tel.evaluate("async (pts) => { %s await s.sendSector({ no: 1, points: pts, planned: true }); await s.saveTeam({ no: 1, name: 'Z1' }, false); }" % SAR, SQ(0))
    wait_secs(kom, [1]); assert kom.evaluate("window.__noReload") == 1, 'komputer nie przeładował strony'
    kom.wait_for_timeout(1200); kom.screenshot(path=f'{OUT}/zmiany_sektor.png')
    # oba urządzenia dodają RÓŻNE sektory w tej samej chwili → oba zostają na obu
    kom.evaluate("async (pts) => { %s s.sendSector({ no: 2, points: pts, planned: true }); }" % SAR, SQ(0.004))
    tel.evaluate("async (pts) => { %s s.sendSector({ no: 3, points: pts, planned: true }); }" % SAR, SQ(0.008))
    wait_secs(kom, [1, 2, 3]); wait_secs(tel, [1, 2, 3])
    # ten sam rekord: późniejsza zmiana wygrywa na obu
    tel.evaluate("async () => { %s await s.saveTeam({ no: 1, name: 'Alfa' }, false); }" % SAR); tel.wait_for_timeout(1500)
    kom.evaluate("async () => { %s await s.saveTeam({ no: 1, name: 'Bravo' }, false); }" % SAR)
    for pg in (tel, kom): wf(pg, "async () => { %s return (s.A.teams.get(1) || {}).name === 'Bravo'; }" % SAR, timeout=20000)
    # usunięcie na komputerze znika na telefonie; pola wywiadu łączą się (każde urządzenie zmienia inne pole)
    kom.evaluate("async () => { %s await s.deleteSector(2); }" % SAR); wait_secs(tel, [1, 3])
    kom.evaluate("(() => { const w = JSON.parse(localStorage.getItem('mesar.wywiad')); w.imie = 'Jan'; localStorage.setItem('mesar.wywiad', JSON.stringify(w)); })()")
    tel.evaluate("(() => { const w = JSON.parse(localStorage.getItem('mesar.wywiad')); w.opis = 'opis z telefonu'; localStorage.setItem('mesar.wywiad', JSON.stringify(w)); })()")
    for pg in (tel, kom): pg.wait_for_function("(() => { const w = JSON.parse(localStorage.getItem('mesar.wywiad') || '{}'); return w.imie === 'Jan' && w.opis === 'opis z telefonu' && !!w.lkp; })()", timeout=20000)
    assert kom.evaluate("window.__noReload") == 1 and tel.evaluate("window.__noReload") == 1
    kom.screenshot(path=f'{OUT}/zmiany_plan.png')
    # komputer bez sieci zmienia nazwę zespołu, telefon PÓŹNIEJ zmienia ją inaczej → po powrocie sieci zostaje późniejsza (z telefonu)
    ck.set_offline(True); kom.wait_for_timeout(500)
    kom.evaluate("async () => { %s await s.saveTeam({ no: 1, name: 'Bez sieci' }, false); }" % SAR); kom.wait_for_timeout(5000)
    tel.evaluate("async () => { %s await s.saveTeam({ no: 1, name: 'Z telefonu' }, false); }" % SAR); tel.wait_for_timeout(3000)
    ck.set_offline(False)
    for pg in (kom, tel): wf(pg, "async () => { %s return (s.A.teams.get(1) || {}).name === 'Z telefonu'; }" % SAR, timeout=30000)
    tel.wait_for_timeout(3000); assert tel.evaluate("async () => { %s return s.A.teams.get(1).name; }" % SAR) == 'Z telefonu'
    # start akcji na telefonie (nadaje, udawane radio) → komputer przechodzi w akcję
    tel.evaluate("async () => { %s window.__sent = []; s.setTransport({ send: async (t) => { window.__sent.push(t); } }); await s.startAction({ name: 'Test zmian', lat: 49.7712, lon: 18.9705, interval: 30 }); }" % SAR)
    wf(kom, "async () => { %s return !!s.A.action && s.A.action.name === 'Test zmian' && !window.__noReload; }" % SAR, timeout=30000)
    kom.wait_for_function("/Na żywo/.test(document.body.innerText)", timeout=30000); tel.wait_for_timeout(9000)   # telefon rozsyła plan (sektory, zespoły) z odstępami
    n0 = tel.evaluate("window.__sent.length"); assert n0 >= 1, n0
    # mapa planu na komputerze NIE jest przebudowywana przy każdej zmianie z innego urządzenia (kręgi i kafle zostają)
    kom.evaluate("document.querySelector('.dtabs [data-go=plan]').click()"); kom.wait_for_timeout(2500)
    assert kom.evaluate("(() => { window.__m = document.querySelector('#map'); window.__paths = document.querySelectorAll('#map path').length; return !!window.__m && window.__paths > 0; })()"), 'mapa planu z kręgami'
    for i in range(4): tel.evaluate("async (i) => { %s await s.saveTeam({ no: 1, name: 'Zmiana ' + i }, false); }" % SAR, i); tel.wait_for_timeout(1500)
    wf(kom, "async () => { %s return (s.A.teams.get(1) || {}).name === 'Zmiana 3'; }" % SAR, timeout=20000)
    assert kom.evaluate("document.querySelector('#map') === window.__m && document.querySelectorAll('#map path').length >= window.__paths"), 'mapa nie została przebudowana, kręgi są'
    # komputer BEZ żadnego łącza: polecenia idą przez telefon (zapas), każde raz
    kom.evaluate("async () => { %s await s.sectorStatus(1, 2, 40); await s.sendTask({ no: 1, kind: 0, goal: 'las przy drodze' }); }" % SAR)
    tel.wait_for_function("window.__sent.length >= %d" % (n0 + 2), timeout=25000); tel.wait_for_timeout(2500)
    assert tel.evaluate("window.__sent.length") == n0 + 2, (n0, tel.evaluate("window.__sent.length"))
    wf(kom, "async () => { %s const t = s.A.tasks.get(1); return !!t && t.seq > 0 && t.goal === 'las przy drodze' && !JSON.parse(localStorage.getItem('mesar.txq') || '[]').length; }" % SAR, timeout=20000)
    # meldunek ratownika słyszą oba urządzenia: potwierdza tylko nadające, w dzienniku jeden wpis na obu
    txt = tel.evaluate("async () => { %s const p = await import('./js/sarproto.js'); return p.toText({ id: 5, seq: 77, type: p.T.REPORT, lat: 49.771, lon: 18.971, code: p.REPORT.TEXT, ref: 0, text: 'widze slady' }, { lat: s.A.action.baseLat, lon: s.A.action.baseLon }); }" % SAR)
    n1 = tel.evaluate("window.__sent.length")
    for pg in (kom, tel): pg.evaluate("async (t) => { %s s.onText('R5', t, {}); }" % SAR, txt)
    tel.wait_for_function("window.__sent.length === %d" % (n1 + 1), timeout=8000); tel.wait_for_timeout(6000)
    assert tel.evaluate("window.__sent.length") == n1 + 1, 'jedno potwierdzenie'
    for pg in (tel, kom): assert pg.evaluate("async () => { %s return s.A.log.filter((e) => e.id === 5 && /widze slady/.test(e.text || '')).length; }" % SAR) == 1, 'jeden wpis dziennika'
    # komputer dostaje własne łącze → polecenia wysyła SAM, telefon ich nie dubluje
    kom.evaluate("async () => { %s window.__sent = []; s.setTransport({ send: async (t) => { window.__sent.push(t); } }); }" % SAR)
    n2 = tel.evaluate("window.__sent.length")
    kom.evaluate("async () => { %s await s.sectorStatus(3, 2, 10); }" % SAR); kom.wait_for_timeout(5000)
    assert kom.evaluate("window.__sent.length") == 1 and tel.evaluate("window.__sent.length") == n2, (kom.evaluate("window.__sent.length"), tel.evaluate("window.__sent.length"), n2)
    # meldunek słyszą oba: potwierdza nadal tylko jedno (automaty na telefonie)
    txt2 = tel.evaluate("async () => { %s const p = await import('./js/sarproto.js'); return p.toText({ id: 6, seq: 91, type: p.T.REPORT, lat: 49.771, lon: 18.971, code: p.REPORT.TEXT, ref: 0, text: 'drugi meldunek' }, { lat: s.A.action.baseLat, lon: s.A.action.baseLon }); }" % SAR)
    for pg in (kom, tel): pg.evaluate("async (t) => { %s s.onText('R6', t, {}); }" % SAR, txt2)
    tel.wait_for_function("window.__sent.length === %d" % (n2 + 1), timeout=8000); kom.wait_for_timeout(3000); assert kom.evaluate("window.__sent.length") == 1
    # telefon znika (uśpiony) → automaty same przechodzą na komputer, bez klikania
    tel.close()
    wf(kom, "async () => { const z = await import('./js/zmiany.js'); return z.ZM.lead; }", timeout=60000)
    txt3 = kom.evaluate("async () => { %s const p = await import('./js/sarproto.js'); return p.toText({ id: 6, seq: 92, type: p.T.REPORT, lat: 49.771, lon: 18.971, code: p.REPORT.TEXT, ref: 0, text: 'trzeci meldunek' }, { lat: s.A.action.baseLat, lon: s.A.action.baseLon }); }" % SAR)
    kom.wait_for_timeout(1500); n3 = kom.evaluate("window.__sent.length")   # po przejęciu automatów komputer mógł już wysłać puls albo ponowienie
    kom.evaluate("async (t) => { %s s.onText('R6', t, {}); }" % SAR, txt3); kom.wait_for_function("window.__sent.length > %d" % n3, timeout=8000)
    kom.screenshot(path=f'{OUT}/zmiany_akcja.png')
    assert not errs, errs
    print('ZMIANY OK', n0, n1); b.close()
srv.shutdown()
