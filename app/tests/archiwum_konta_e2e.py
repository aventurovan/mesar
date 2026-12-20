"""Archiwum akcji na koncie (20.12.2026) — dwie przeglądarki + wrangler dev :8788 (DEBUG_LINKS=1, ADMIN_EMAIL=boss@mesar.pl).
Zakończona akcja z jednego urządzenia pojawia się w zakładce „Akcje” na drugim; na serwerze leży szyfrogram; usunięcie znika wszędzie;
pokaz („demo”) i trwająca akcja nie są wysyłane."""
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
assert call('/auth/arch').get('http') == 401
INIT = ("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear();" +
    f"localStorage.setItem('mesar.authApi', JSON.stringify('{API}/auth')); localStorage.setItem('mesar.authToken', JSON.stringify('{TK}')); localStorage.setItem('mesar.netOn', 'false');" +
    f"localStorage.setItem('mesar.account', JSON.stringify({json.dumps(user)})); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"akcje\"');" + "}")
def wf(pg, expr, arg=None, timeout=20000):   # wait_for_function nie czeka na obietnice — funkcje async sprawdzamy przez evaluate
    import time; t0 = time.time()
    while True:
        if pg.evaluate(expr, arg) if arg is not None else pg.evaluate(expr): return
        if (time.time() - t0) * 1000 > timeout: raise TimeoutError('wf: ' + expr[:120])
        pg.wait_for_timeout(300)
TRACK = [[49.77 + i * 0.0001, 18.97 + i * 0.00012] for i in range(400)]
MK = """async ([key, name, ended, demo, track]) => { const a = await import('./js/archive.js'); const t0 = Date.now() - 3 * 3600e3;
  await a.putArchive({ key, demo, drill: demo, action: { id: 7, name, startedAt: t0, baseLat: 49.77, baseLon: 18.97 }, name, startedAt: t0, endedAt: ended ? t0 + 7200e3 : null, savedAt: t0 + 7200e3, lkp: { lat: 49.77, lon: 18.97 },
    sectors: [{ no: 1, points: [{ lat: 49.77, lon: 18.97 }, { lat: 49.772, lon: 18.97 }, { lat: 49.772, lon: 18.973 }], cov: 40 }], teams: [{ no: 1, name: 'Z1', ids: [5] }], tasks: [], points: [], log: [{ ts: t0 + 60000, id: 5, kind: 'meldunek', text: 'widze slady przy potoku' }], clueMeta: {},
    members: [{ id: 5, track }], names: { 5: 'R5' }, result: null }); }"""
SYNC = "async () => { const s = await import('./js/archsync.js'); await s.archSync(); return { ...s.AS }; }"
KEYS = "async () => { const a = await import('./js/archive.js'); return (await a.listArchive()).map((x) => x.key).sort(); }"
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    A_ = b.new_context(viewport={'width': 1600, 'height': 900}).new_page(); A_.on('pageerror', lambda e: errs.append('A ' + str(e)))
    A_.add_init_script(INIT); A_.goto('http://localhost:8786/index.html'); A_.wait_for_timeout(3000)
    for a in (['a7-1', 'Poszukiwania Straconka', True, False, TRACK], ['a8-2', 'Akcja niezakończona', False, False, []], ['demo', 'POKAZ', True, True, []]): A_.evaluate(MK, a)
    st = A_.evaluate(SYNC); assert st['on'] and st['up'] == 1 and not st['err'], st
    items = call('/auth/arch', tok=TK)['items']; assert [x['k'] for x in items] == ['a7-1'] and items[0]['ended'] == 1, items
    raw = call('/auth/arch/item?k=a7-1', tok=TK)['body']; assert 'Straconka' not in raw and 'potoku' not in raw and '"ct"' in raw and len(raw) < 40000, len(raw)
    # drugie urządzenie: puste archiwum → akcja pobiera się i jest w zakładce „Akcje”
    B_ = b.new_context(viewport={'width': 1600, 'height': 900}).new_page(); B_.on('pageerror', lambda e: errs.append('B ' + str(e) + ' :: ' + (e.stack or '')[:600]))
    B_.add_init_script(INIT); B_.goto('http://localhost:8786/index.html')
    B_.wait_for_function("document.body.innerText.includes('Poszukiwania Straconka')", timeout=40000)
    assert B_.evaluate(KEYS) == ['a7-1']
    assert B_.evaluate("async () => { const a = await import('./js/archive.js'); const s = await a.getArchive('a7-1'); return [s.members[0].track.length, s.log[0].text, s.lkp.lat]; }") == [400, 'widze slady przy potoku', 49.77]
    B_.wait_for_function("document.body.innerText.includes('wspólne dla wszystkich urządzeń')", timeout=15000); B_.screenshot(path=f'{OUT}/archiwum_konta.png')
    # usunięcie na drugim urządzeniu → znika na pierwszym i nie wraca
    B_.evaluate("async () => { const s = await import('./js/archsync.js'); await s.archDelete('a7-1'); await s.archSync(); }")
    for _ in range(20):
        if call('/auth/arch', tok=TK)['items'][0]['del'] == 1: break
        B_.wait_for_timeout(500)
    assert call('/auth/arch', tok=TK)['items'][0]['del'] == 1 and call('/auth/arch/item?k=a7-1', tok=TK).get('http') == 404
    wf(A_, "async () => { const s = await import('./js/archsync.js'); return !s.AS.busy; }"); A_.evaluate(SYNC); assert A_.evaluate(KEYS) == ['a8-2', 'demo'], A_.evaluate(KEYS)
    A_.evaluate(SYNC); assert [x['k'] for x in call('/auth/arch', tok=TK)['items']] == ['a7-1']
    assert not errs, errs
    print('ARCHIWUM KONTA OK', len(raw)); b.close()
srv.shutdown()
