"""Ustawienia → Mapy → „Mapy na serwerze (BDOT10k)”: stan województw z /mapy/woj, budowa i usuwanie (administrator),
brak przycisków dla dowódcy. Serwer udawany przez page.route."""
import http.server, threading, functools, os, json
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8829), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
API = 'https://api.test.invalid'
def init(role):
    u = json.dumps({'id': 1, 'email': 'a@b.pl', 'name': 'Admin', 'role': role, 'kind': 'person', 'netno': 0, 'phone': '600000000'})
    return ("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0');"
            f"localStorage.setItem('mesar.authApi', JSON.stringify('{API}/auth')); localStorage.setItem('mesar.authToken', JSON.stringify('tok'));"
            f"localStorage.setItem('mesar.account', JSON.stringify({u})); localStorage.setItem('mesar.dtab','\"ustawienia\"'); localStorage.setItem('mesar.setCat','\"mapy\"');}}")
state = {'woj': {'24': {'nazwa': 'śląskie', 'parts': [{'file': '24.pmtiles', 'bounds': [18, 49, 20, 51]}], 'bytes': 240e6, 'built': '2026-12-04'}},
         'nmt': {'24': {'built': '2026-12-04', 'zmax': 13, 'complete': True}},
         'runs': [{'kind': 'bdot', 'woj': '12', 'status': 'in_progress', 'conclusion': None, 'url': 'https://github.com/x', 'at': '2026-12-04T18:00:00Z'}], 'can': True}
calls = []
def handle(route, req, role):
    u = req.url
    if '/auth/' in u:
        return route.fulfill(status=200, content_type='application/json', body=json.dumps({'user': {'id': 1, 'email': 'a@b.pl', 'name': 'Admin', 'role': role, 'kind': 'person', 'netno': 0, 'phone': '600000000'}}))
    if u.endswith('/mapy/woj') and req.method == 'GET': return route.fulfill(status=200, content_type='application/json', body=json.dumps(state))
    calls.append((req.method, u.replace(API, '')))
    return route.fulfill(status=200, content_type='application/json', body='{"ok":true}')
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    for role in ('admin', 'dowodca'):
        c = b.new_page(viewport={'width': 1440, 'height': 900}); c.on('pageerror', lambda e: errs.append(str(e))); c.on('dialog', lambda d: d.accept())
        c.route(API + '/**', lambda r, q, role=role: handle(r, q, role))
        c.add_init_script(init(role)); c.goto('http://127.0.0.1:8829/index.html'); c.wait_for_timeout(1500)
        if not c.locator('#bdotCard').count():
            c.click('.dhead [data-go=ustawienia]'); c.wait_for_timeout(800)
            if c.locator('[data-setcat=mapy]').count(): c.click('[data-setcat=mapy]'); c.wait_for_timeout(300)
        c.wait_for_function("document.querySelector('#bdotBody') && /śląskie/.test(document.querySelector('#bdotBody').textContent) && /MB/.test(document.querySelector('#bdotBody').textContent)", timeout=10000)
        t = c.locator('#bdotBody').inner_text()
        assert 'buduje się' in t and '240 MB' in t and 'rzeźba 2026-12-04' in t, t[:300]
        if role == 'admin':
            assert c.locator('[data-bdot="12"]').is_disabled() and c.locator('[data-bdotdel="24"]').count() == 1
            c.click('[data-bdot="06"]'); c.wait_for_timeout(600)
            c.click('[data-bdotdel="24"]'); c.wait_for_timeout(600)
            assert ('POST', '/mapy/woj/06') in calls and ('POST', '/mapy/woj/24/usun') in calls, calls
            c.screenshot(path=os.path.join(T, 'out', 'mapy_serwer.png'))
        else:
            assert c.locator('[data-bdot]').count() == 0, 'dowódca nie widzi przycisków'
        c.close()
    assert not errs, errs
    b.close()
srv.shutdown(); print('MAPY SERWER OK')
