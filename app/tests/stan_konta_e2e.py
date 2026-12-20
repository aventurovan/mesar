"""Stan akcji na koncie (etap 1 synchronizacji, 20.12.2026) — test z lokalnym serwerem (wrangler dev :8788, DEBUG_LINKS=1, ADMIN_EMAIL=boss@mesar.pl).
Telefon robi plan → zapis na koncie; komputer (inna przeglądarka, puste dane) sam wczytuje plan i podgląda; przejęcie prowadzenia;
telefon dowiaduje się, że już nie prowadzi; treść na serwerze jest zaszyfrowana; ratownik nie ma dostępu."""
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
assert call('/auth/state/meta').get('http') == 401, 'bez logowania brak dostępu'
INIT = ("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear();" +
    f"localStorage.setItem('mesar.authApi', JSON.stringify('{API}/auth')); localStorage.setItem('mesar.authToken', JSON.stringify('{TK}'));" +
    f"localStorage.setItem('mesar.account', JSON.stringify({json.dumps(user)})); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"wywiad\"');" + "%s}")
PLAN = "localStorage.setItem('mesar.wywiad', JSON.stringify({ lkp: { lat: 49.7712, lon: 18.9705 }, profile: 'demencja', kiedy: '20.12.2026 08:30', opis: 'plan z telefonu w drodze' }));"
def phone(pg):   # jednorazowe pytanie o numer telefonu konta — nie dotyczy testu
    if pg.locator('#phSave').count(): pg.fill('#phIn', '600100200'); pg.click('#phSave'); pg.wait_for_timeout(600)
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    tel = b.new_context(viewport={'width': 1300, 'height': 850}).new_page(); tel.on('pageerror', lambda e: errs.append('tel ' + str(e)))
    tel.add_init_script(INIT % PLAN); tel.goto('http://localhost:8786/index.html')
    tel.wait_for_function("document.body.innerText.includes('Konto ✓')", timeout=30000)
    m = call('/auth/state/meta', tok=TK); assert m['ver'] >= 1 and m['size'] > 200, m
    raw = call('/auth/state', tok=TK)['body']; assert 'plan z telefonu' not in raw and '"ct"' in raw, 'na serwerze tylko szyfrogram'
    # komputer: puste dane, to samo konto → sam wczytuje plan i podgląda
    kom = b.new_context(viewport={'width': 1600, 'height': 900}).new_page(); kom.on('pageerror', lambda e: errs.append('kom ' + str(e)))
    kom.add_init_script(INIT % ''); kom.goto('http://localhost:8786/index.html')
    kom.wait_for_function("(JSON.parse(localStorage.getItem('mesar.wywiad') || '{}').opis || '') === 'plan z telefonu w drodze'", timeout=40000)
    kom.wait_for_selector('[data-stan=take]', timeout=30000); assert 'Podgląd' in kom.inner_text('[data-stan=take]')
    kom.screenshot(path=f'{OUT}/stan_podglad.png')
    # telefon zmienia plan → komputer (bez akcji, nie dotykany) odświeża się sam
    tel.evaluate("(() => { const w = JSON.parse(localStorage.getItem('mesar.wywiad')); w.opis = 'plan poprawiony na telefonie'; localStorage.setItem('mesar.wywiad', JSON.stringify(w)); })()")
    kom.wait_for_function("(JSON.parse(localStorage.getItem('mesar.wywiad') || '{}').opis || '') === 'plan poprawiony na telefonie'", timeout=70000)
    # przejęcie prowadzenia na komputerze
    kom.wait_for_selector('[data-stan=take]', timeout=30000); kom.wait_for_timeout(1500); phone(kom); kom.click('[data-stan=take]')
    kom.wait_for_function("document.body.innerText.includes('Konto ✓')", timeout=40000)
    lead = call('/auth/state/meta', tok=TK); assert lead['label'].startswith('komputer'), lead
    kom.screenshot(path=f'{OUT}/stan_prowadzi.png')
    # telefon dowiaduje się, że już nie prowadzi, i przestaje zapisywać
    tel.wait_for_selector('[data-stan=take]', timeout=40000)
    v = call('/auth/state/meta', tok=TK)['ver']
    tel.evaluate("(() => { const w = JSON.parse(localStorage.getItem('mesar.wywiad')); w.opis = 'zmiana na podglądzie'; localStorage.setItem('mesar.wywiad', JSON.stringify(w)); })()"); tel.wait_for_timeout(15000)
    m2 = call('/auth/state/meta', tok=TK); assert m2['dev'] == lead['dev'], 'podgląd nie nadpisuje konta'
    assert not errs, errs
    print('STAN KONTA OK', v, m2['ver']); b.close()
srv.shutdown()
