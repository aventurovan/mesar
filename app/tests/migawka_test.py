"""Zakończona akcja nie wraca z migawki (20.12.2026, noc). Dwa urządzenia jednego konta + lokalny serwer (wrangler dev :8788,
DEBUG_LINKS=1, ADMIN_EMAIL=boss@mesar.pl). Urządzenie A prowadzi akcję i zapisało migawkę (kopię zapasową stanu) — jest w niej trwająca akcja.
A kończy akcję; B dostaje koniec z rekordów i przeładowuje stronę. Tuż po przeładowaniu B NIE może wczytać starej migawki
(wcześniej wczytywało ją, a potem wysyłało starą akcję i stary znacznik końca jako nowe zmiany — akcja wracała na obu urządzeniach)."""
import http.server, threading, functools, os, json, time, urllib.request, urllib.error
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
WWW = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'www'); API = 'http://localhost:8788'
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8787), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
def call(path, body=None, tok=None):
    h = {'Content-Type': 'application/json'}
    if tok: h['Authorization'] = 'Bearer ' + tok
    try: return json.loads(urllib.request.urlopen(urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None, headers=h, method='POST' if body is not None else 'GET')).read())
    except urllib.error.HTTPError as e: return {'http': e.code, **json.loads(e.read() or b'{}')}
link = call('/auth/forgot', {'email': 'boss@mesar.pl'})['link']
TK = call('/auth/reset', {'token': link.split('=')[1], 'password': 'dlugiehaslo123'})['token']
user = call('/auth/me', tok=TK)['user']
INIT = ("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear();" +
    f"localStorage.setItem('mesar.authApi', JSON.stringify('{API}/auth')); localStorage.setItem('mesar.authToken', JSON.stringify('{TK}'));" +
    "localStorage.setItem('mesar.netUrl', JSON.stringify('ws://localhost:8788')); localStorage.setItem('mesar.netOn', 'false');" +
    f"localStorage.setItem('mesar.account', JSON.stringify({json.dumps(user)})); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"mapa\"');" + "%s}")
PLAN = "localStorage.setItem('mesar.wywiad', JSON.stringify({ lkp: { lat: 49.7712, lon: 18.9705 }, profile: 'demencja', opis: 'migawka' }));"
SAR = "const s = await import('./js/sar.js');"
ACT = "(async () => { %s return s.A.action ? s.A.action.name : null; })()" % SAR
LS = "(() => { const a = JSON.parse(localStorage.getItem('mesar.action') || 'null'); return a ? a.name : null; })()"
END = "(() => { const a = JSON.parse(localStorage.getItem('mesar.actEnded') || 'null'); return a ? a.id : 0; })()"
def wf(p, js, want, s=30, co=''):
    t = time.time(); got = None
    while time.time() - t < s:
        try:
            got = p.evaluate(js)
            if got == want: return
        except Exception: pass
        time.sleep(0.4)
    raise AssertionError(f'nie doczekałem: {co} (jest {got!r}, ma być {want!r})')
def phone(pg):
    if pg.locator('#phSave').count(): pg.fill('#phIn', '600100200'); pg.click('#phSave'); pg.wait_for_timeout(600)
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    A = b.new_context(viewport={'width': 1500, 'height': 850}).new_page(); A.on('pageerror', lambda e: errs.append('A ' + str(e)))
    A.add_init_script(INIT % PLAN); A.goto('http://localhost:8787/index.html'); A.wait_for_function("document.body.innerText.includes('Na żywo')", timeout=40000); phone(A)
    A.evaluate("async () => { %s s.setTransport({ send: async () => {} }); await s.startAction({ name: 'Migawka', lat: 49.7712, lon: 18.9705, interval: 30 }); }" % SAR)
    wf(A, ACT, 'Migawka', co='akcja na A'); AID = A.evaluate("JSON.parse(localStorage.getItem('mesar.action')).id")
    B = b.new_context(viewport={'width': 1500, 'height': 850}).new_page(); B.on('pageerror', lambda e: errs.append('B ' + str(e)))
    B.add_init_script(INIT % ''); B.goto('http://localhost:8787/index.html')
    wf(B, LS, 'Migawka', 40, 'akcja na B'); B.wait_for_function("/Na żywo · \\d urządz/.test(document.body.innerText)", timeout=40000); phone(B); B.wait_for_timeout(2000)
    # A zapisuje świeżą migawkę z trwającą akcją (w praktyce robi to samo co minutę) — nowszą niż ta, którą zna B
    v0 = call('/auth/state/meta', tok=TK)['ver']
    A.evaluate("async () => { const st = await import('./js/stan.js'); await st.stanPush({ take: true, force: true }); }")
    v1 = call('/auth/state/meta', tok=TK)['ver']; assert v1 > v0, (v0, v1)
    # A kończy akcję → B dostaje koniec i przeładowuje stronę; po przeładowaniu nic nie może wrócić
    A.evaluate("async () => { %s await s.endAction(); }" % SAR)
    wf(A, LS, None, co='koniec na A'); wf(B, LS, None, 30, 'koniec na B')
    for i in range(40):   # 20 s: w starym kodzie akcja wracała po 3–5 s od przeładowania B
        time.sleep(0.5)
        assert B.evaluate(LS) is None, f'akcja wróciła na B po {i / 2:.1f} s'
        assert A.evaluate(LS) is None, f'akcja wróciła na A po {i / 2:.1f} s'
    assert A.evaluate(END) == AID and B.evaluate(END) == AID, ('znacznik końca', AID, A.evaluate(END), B.evaluate(END))
    # ręczne przeładowanie B, dalej przed następną migawką — to samo
    B.reload(); B.wait_for_timeout(9000)
    assert B.evaluate(LS) is None and A.evaluate(LS) is None and B.evaluate(END) == AID and A.evaluate(END) == AID, 'po przeładowaniu B'
    assert A.evaluate(ACT) is None and B.evaluate(ACT) is None
    # nowa akcja z B dochodzi do A i zostaje
    B.evaluate("async () => { %s s.setTransport({ send: async () => {} }); await s.startAction({ name: 'Nowa', lat: 49.7712, lon: 18.9705, interval: 30 }); }" % SAR)
    wf(A, LS, 'Nowa', 30, 'nowa akcja na A'); time.sleep(8); assert A.evaluate(LS) == 'Nowa' and B.evaluate(LS) == 'Nowa'
    assert not errs, errs
    print('MIGAWKA NIE PRZYWRACA AKCJI OK')
os._exit(0)
