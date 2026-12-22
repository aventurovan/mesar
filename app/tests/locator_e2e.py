"""Lokalizator osoby zaginionej — end-to-end z lokalnym serwerem (wrangler dev na :8788, ADMIN_EMAIL=boss@mesar.pl, DEBUG_LINKS=1).
Dowódca tworzy link → osoba otwiera stronę /l/, wysyła pozycję i stan → dowódca ma alarm, znacznik i stan → wysyła polecenie →
osoba je widzi → dowódca zatrzymuje."""
import http.server, threading, functools, os, json, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.join(os.path.dirname(__file__), '..', '..'); OUT = os.path.join(os.path.dirname(__file__), 'out')
API = 'http://localhost:8788'
def serve(d, port):
    s = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(http.server.SimpleHTTPRequestHandler, directory=d)); threading.Thread(target=s.serve_forever, daemon=True).start(); return s
serve(os.path.join(ROOT, 'app', 'www'), 8776); serve(os.path.join(ROOT, 'site', 'public'), 8777)
def post(path, body, tok=None):
    h = {'Content-Type': 'application/json'}
    if tok: h['Authorization'] = 'Bearer ' + tok
    return json.loads(urllib.request.urlopen(urllib.request.Request(API + path, data=json.dumps(body).encode(), headers=h, method='POST')).read())
link = post('/auth/forgot', {'email': 'boss@mesar.pl'})['link']
TK = post('/auth/reset', {'token': link.split('=')[1], 'password': 'dlugiehaslo123'})['token']
user = json.loads(urllib.request.urlopen(urllib.request.Request(API + '/auth/me', data=b'{"phone":"600100200"}', headers={'Authorization': 'Bearer ' + TK, 'Content-Type': 'application/json'}, method='PATCH')).read())['user']
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    cctx = b.new_context(viewport={'width': 1280, 'height': 800}); cmd = cctx.new_page(); cmd.on('pageerror', lambda e: errs.append('cmd ' + str(e)))
    cmd.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear();" +
        f"localStorage.setItem('mesar.authApi', JSON.stringify('{API}/auth')); localStorage.setItem('mesar.authToken', JSON.stringify('{TK}'));" +
        f"localStorage.setItem('mesar.account', JSON.stringify({json.dumps(user)})); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');" + "}")
    cmd.goto('http://localhost:8776/index.html'); cmd.wait_for_timeout(1500)
    cmd.evaluate("document.querySelector('#demoBtn').click()"); cmd.click('[data-go=wywiad]'); cmd.wait_for_timeout(400)
    cmd.locator('#map').click(position={'x': 150, 'y': 120}); cmd.fill('#acName', 'Ćwiczenie lokalizator'); cmd.click('#startBtn'); cmd.wait_for_timeout(6000)
    cmd.click('[data-go=zespoly]'); cmd.wait_for_timeout(500)
    cmd.once('dialog', lambda d: d.accept('Jan'))
    cmd.click('.ztools [data-ext=lok]'); cmd.click('#locNew'); cmd.wait_for_selector('#sheet #lCopy', timeout=15000)
    cmd.screenshot(path=f'{OUT}/lokalizator_link.png')
    url = cmd.evaluate("document.querySelector('#sheet .t12.muted').textContent.trim()")
    assert '/l/?k=' in url and '&t=' in url, url
    q = url.split('?', 1)[1]
    # osoba zaginiona
    pctx = b.new_context(viewport={'width': 390, 'height': 844}, geolocation={'latitude': 49.8012, 'longitude': 19.0511, 'accuracy': 23}, permissions=['geolocation'])
    pg = pctx.new_page(); pg.on('pageerror', lambda e: errs.append('osoba ' + str(e)))
    pg.add_init_script(f"window.MESAR_GUEST_API = '{API}/guest';")
    pg.goto(f'http://localhost:8777/l/?{q}'); pg.wait_for_selector('#go'); pg.screenshot(path=f'{OUT}/lokalizator_start.png')
    pg.click('#go'); pg.wait_for_function("document.getElementById('st').textContent.includes('wysłana')", timeout=15000)
    pg.click('[data-s=nie_moge_isc]'); pg.wait_for_timeout(800)
    # dowódca: alarm + stan (odpytywanie co 8 s)
    cmd.wait_for_function("document.querySelector('#sheet') && document.querySelector('#sheet').innerText.includes('NIE MOGĘ IŚĆ')", timeout=25000)
    t = cmd.inner_text('#sheet'); assert '49.80120' in t and '±23 m' in t, t
    cmd.click('[data-say="0"]'); cmd.wait_for_timeout(800)
    pg.wait_for_function("document.getElementById('msgs').innerText.includes('Zostań w miejscu')", timeout=30000)
    pg.screenshot(path=f'{OUT}/lokalizator_osoba.png')
    cmd.screenshot(path=f'{OUT}/lokalizator_dowodca.png')
    cmd.click('#sheet [data-x]'); cmd.wait_for_timeout(300)
    assert 'Lokalizator: ' in cmd.inner_text('#app'), 'brak alarmu lokalizatora'
    cmd.click('[data-go$=mapa]'); cmd.wait_for_timeout(1200); cmd.screenshot(path=f'{OUT}/lokalizator_mapa.png')
    # zły token → strona „link nie działa”
    bad = pctx.new_page(); bad.add_init_script(f"window.MESAR_GUEST_API = '{API}/guest';")
    bad.goto(f'http://localhost:8777/l/?k={q.split("&")[0][2:]}&t={"0" * 32}'); bad.wait_for_selector('#closed:not(.hidden)', timeout=10000)
    assert not errs, errs
print('lokalizator OK')
