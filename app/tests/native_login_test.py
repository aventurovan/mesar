"""Logowanie w aplikacji natywnej (symulacja: tryb tokenu wymuszony przez mesar.authApi, serwer kont to atrapa).
1) bez tokenu — ekran logowania, 2) parowanie telefonu z wozu kodem → numer w sieci 3, nazwa „Ratownik 3”,
3) prośba o numer telefonu, 4) token w nagłówku Authorization, 5) odłączenie wraca do logowania."""
import http.server, threading, functools, os, json
from playwright.sync_api import sync_playwright
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8771), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
dev = {'id': 3, 'email': '', 'name': 'Ratownik 3', 'role': 'ratownik', 'kind': 'device', 'netno': 3, 'phone': '', 'holder': '', 'active': True}
seen = {'auth': []}

def api(route):
    req = route.request; u = req.url
    seen['auth'].append(req.headers.get('authorization', ''))
    cors = {'access-control-allow-origin': '*', 'access-control-allow-headers': 'Content-Type, Authorization', 'access-control-allow-methods': 'GET, POST, PATCH', 'content-type': 'application/json'}
    if req.method == 'OPTIONS': return route.fulfill(status=204, headers=cors)
    if u.endswith('/pair'):
        code = json.loads(req.post_data)['code']
        if code != '123456': return route.fulfill(status=400, body=json.dumps({'message': 'Kod jest nieprawidłowy albo wygasł.'}), headers=cors)
        return route.fulfill(status=200, body=json.dumps({'user': dev, 'token': 'ab' * 32}), headers=cors)
    if u.endswith('/me') and req.method == 'PATCH':
        dev.update({k: v for k, v in json.loads(req.post_data).items()}); return route.fulfill(status=200, body=json.dumps({'user': dev}), headers=cors)
    if u.endswith('/me'): return route.fulfill(status=200, body=json.dumps({'user': dev}), headers=cors)
    if u.endswith('/channel'): return route.fulfill(status=200, body=json.dumps({'channel': {'name': 'mesar', 'secret': 'c1' * 16}}), headers=cors)
    if u.endswith('/logout'): return route.fulfill(status=200, body='{"ok":true}', headers=cors)
    route.fulfill(status=404, body='{}', headers=cors)

with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844})
    ctx.route('https://api.test/**', api)
    page = ctx.new_page(); errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
    page.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear();localStorage.setItem('mesar.authApi','\"https://api.test/auth\"');localStorage.setItem('mesar.theme','\"noc\"');}")
    page.goto('http://127.0.0.1:8771/index.html'); page.wait_for_selector('#loginScreen')
    page.click('[data-lm=woz]'); page.fill('#lgCode', '999999'); page.click('#lgPair'); page.wait_for_timeout(400)
    assert 'nieprawidłowy' in page.inner_text('#loginScreen'), 'brak komunikatu o złym kodzie'
    page.screenshot(path=f'{OUT}/login_woz.png')
    page.fill('#lgCode', '123456'); page.click('#lgPair'); page.wait_for_load_state(); page.wait_for_timeout(1500)
    assert page.locator('#loginScreen').count() == 0, 'ekran logowania po sparowaniu'
    assert page.evaluate("localStorage.getItem('mesar.myId')") == '3', 'numer w sieci nie z konta'
    assert page.evaluate("JSON.parse(localStorage.getItem('mesar.roster'))['3']") == 'Ratownik 3'
    page.wait_for_selector('#phIn'); page.screenshot(path=f'{OUT}/login_telefon.png')
    page.fill('#phIn', '600 700 800'); page.click('#phSave'); page.wait_for_timeout(400)
    assert dev['phone'] == '600 700 800'
    assert any(a == 'Bearer ' + 'ab' * 32 for a in seen['auth']), 'token nie idzie w nagłówku'
    assert page.evaluate("JSON.parse(localStorage.getItem('mesar.channel')).secret") == 'c1' * 16
    # odłączenie
    page.evaluate("localStorage.setItem('mesar.screen','\"ustawienia\"')"); page.reload(); page.wait_for_timeout(1200)
    page.once('dialog', lambda d: d.accept()); page.click('#logoutBtn'); page.wait_for_selector('#loginScreen')
    assert not errs, errs
srv.shutdown(); print('LOGOWANIE NATYWNE OK')
