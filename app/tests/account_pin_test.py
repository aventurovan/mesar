"""Test PIN-u dowódcy przypisanego do konta (wersja web app.<domena>).
Aplikacja jest podawana pod https://app.mesar.pl przez przechwycenie żądań, serwer kont (/auth/*) jest atrapą.
1) dowódca bez PIN-u ustala go przy pierwszym przejściu na dowódcę, 2) potem PIN jest sprawdzany, 3) ratownik nie przejdzie na dowódcę."""
import hashlib, json, os, mimetypes
from playwright.sync_api import sync_playwright
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
user = {'id': 1, 'email': 'd@mesar.pl', 'name': 'Dowódca Test', 'role': 'dowodca', 'phone': '600100200', 'netno': 9, 'kind': 'person', 'active': True, 'hasPin': False, 'pinSalt': None, 'pinHash': None}
posted = []

def files(route):
    path = route.request.url.split('app.mesar.pl', 1)[1].split('?')[0]
    if path in ('', '/'): path = '/index.html'
    fp = os.path.join(WWW, path.lstrip('/'))
    if not os.path.isfile(fp): return route.fulfill(status=404, body='')
    route.fulfill(status=200, body=open(fp, 'rb').read(), headers={'content-type': mimetypes.guess_type(fp)[0] or 'application/octet-stream'})

def api(route):
    u = route.request.url
    cors = {'access-control-allow-origin': 'https://app.mesar.pl', 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'Content-Type', 'content-type': 'application/json'}
    if route.request.method == 'OPTIONS': return route.fulfill(status=204, headers=cors)
    if u.endswith('/auth/me'): return route.fulfill(status=200, body=json.dumps({'user': user}), headers=cors)
    if u.endswith('/auth/channel'): return route.fulfill(status=200, body=json.dumps({'channel': {'name': 'mesar', 'secret': 'c0' * 16, 'ver': 1}}), headers=cors)
    if u.endswith('/auth/pin'):
        d = json.loads(route.request.post_data); posted.append(d)
        salt = 'ab' * 16; h = hashlib.pbkdf2_hmac('sha256', d['pin'].encode(), salt.encode(), 100000).hex()
        user.update(pinSalt=salt, pinHash=h, hasPin=True)
        return route.fulfill(status=200, body=json.dumps({'ok': True, 'pinSalt': salt, 'pinHash': h}), headers=cors)
    route.fulfill(status=404, body='{}', headers=cors)

def pin(page, code):
    for k in code: page.click(f'#pinScreen [data-k="{k}"]')
    page.wait_for_timeout(500)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 800}, service_workers='block')
    ctx.route('https://app.mesar.pl/**', files); ctx.route('https://api.mesar.pl/**', api)
    ctx.route(lambda url: 'app.mesar.pl' not in url and 'api.mesar.pl' not in url and not url.startswith('data:'), lambda r: r.abort())
    page = ctx.new_page(); errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
    page.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.setCat','\"jedn\"'); localStorage.setItem('mesar.myId','5'); localStorage.setItem('mesar.screen','\"ustawienia\"');}")
    page.goto('https://app.mesar.pl/index.html'); page.wait_for_timeout(1200)
    assert page.locator('#logoutBtn').count() == 1, 'brak karty Konto z Wyloguj'
    # 1) pierwsze przejście na dowódcę: ustalenie PIN-u
    page.select_option('#myRole', 'cmd'); page.wait_for_selector('#pinScreen')
    assert 'Ustal PIN' in page.inner_text('#pinScreen'); page.screenshot(path=f'{OUT}/konto_pin_ustal.png')
    pin(page, '2468'); pin(page, '2468'); page.wait_for_timeout(500)
    assert posted and posted[-1]['pin'] == '2468', posted
    assert page.evaluate("localStorage.getItem('mesar.myId')") == '0', 'nie przełączono na dowódcę po ustaleniu PIN-u'
    # 2) powrót na ratownika i ponownie na dowódcę: PIN sprawdzany lokalnie
    page.click('.dhead [data-go=ustawienia]'); page.wait_for_timeout(300)
    page.select_option('#myRole', 'r'); page.wait_for_timeout(300)
    page.select_option('#myRole', 'cmd'); page.wait_for_selector('#pinScreen')
    pin(page, '1111'); assert 'Błędny PIN' in page.inner_text('#pinScreen')
    pin(page, '2468'); page.wait_for_timeout(500)
    assert page.evaluate("localStorage.getItem('mesar.myId')") == '0', 'poprawny PIN nie przełączył'
    # 3) konto ratownika: brak przejścia na dowódcę
    user.update(role='ratownik'); page.reload(); page.wait_for_timeout(1500)
    assert page.evaluate("localStorage.getItem('mesar.myId')") != '0', 'ratownik został dowódcą'
    assert page.locator('#connBtn').count() == 1 and page.locator('#usbBtn').count() == 0, 'ratownik ma mieć tylko Bluetooth'
    # kanał grupy z konta (prywatny)
    assert page.evaluate("JSON.parse(localStorage.getItem('mesar.channel')).secret") == 'c0' * 16, 'nie przyjęto klucza kanału z konta'
    assert page.locator('#chKey').count() == 0, 'zalogowany nie powinien wpisywać klucza ręcznie'
    assert not errs, errs
print('KONTO PIN OK')
