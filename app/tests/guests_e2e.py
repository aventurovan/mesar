"""Goście przez kod QR — test end-to-end z lokalnym serwerem (wrangler dev na :8788, DEBUG_LINKS=1).
Dowódca (konto przez token) otwiera dostęp gości → gość w przeglądarce zgłasza się → dowódca zatwierdza z sektorem →
gość widzi mapę, wysyła znalezisko i SOS → dowódca ma alarm → dowódca kończy dostęp → gość widzi koniec."""
import http.server, threading, functools, os, json, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.join(os.path.dirname(__file__), '..', '..'); OUT = os.path.join(os.path.dirname(__file__), 'out')
API = 'http://localhost:8788'
def serve(d, port):
    s = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(http.server.SimpleHTTPRequestHandler, directory=d)); threading.Thread(target=s.serve_forever, daemon=True).start(); return s
s1 = serve(os.path.join(ROOT, 'app', 'www'), 8774); s2 = serve(os.path.join(ROOT, 'site', 'public'), 8775)
def post(path, body, tok=None):
    h = {'Content-Type': 'application/json'};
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
        f"localStorage.setItem('mesar.account', JSON.stringify({json.dumps(user)})); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}}")
    cmd.goto('http://localhost:8774/index.html'); cmd.wait_for_timeout(1500)
    cmd.evaluate("document.querySelector('#demoBtn').click()"); cmd.click('[data-go=wywiad]'); cmd.wait_for_timeout(400)
    cmd.locator('#map').click(position={'x': 150, 'y': 120}); cmd.fill('#acName', 'Ćwiczenie gości'); cmd.click('#startBtn'); cmd.wait_for_timeout(8000)
    cmd.click('[data-go=zespoly]'); cmd.wait_for_timeout(500)
    cmd.click('.ztools [data-ext=gos]'); cmd.click('#gOpen'); cmd.wait_for_selector('#sheet svg'); cmd.screenshot(path=f'{OUT}/goscie_qr.png'); cmd.click('#sheet [data-x]')
    code = cmd.evaluate("JSON.parse(localStorage.getItem('mesar.guestAction')).code"); assert len(code) == 8, code
    # gość
    gctx = b.new_context(viewport={'width': 390, 'height': 844}, geolocation={'latitude': 49.8012, 'longitude': 19.0511}, permissions=['geolocation'])
    g = gctx.new_page(); g.on('pageerror', lambda e: errs.append('gość ' + str(e)))
    g.add_init_script(f"window.MESAR_GUEST_API = '{API}/guest';")
    g.goto(f'http://localhost:8775/g/?k={code}'); g.wait_for_selector('#vJoin:not(.hidden)')
    assert 'Ćwiczenie gości' in g.inner_text('#jAct')
    g.fill('#jName', 'Anna Kowal'); g.fill('#jPhone', '600 111 222'); g.select_option('#jUnit', 'PCK'); g.click('#fJoin button')
    g.wait_for_selector('#vWait:not(.hidden)'); g.screenshot(path=f'{OUT}/gosc_czeka.png')
    cmd.wait_for_selector('[data-gok]', timeout=15000)
    assert 'Anna Kowal' in cmd.inner_text('#app')
    secs = cmd.evaluate("[...document.querySelectorAll('[data-gsec] option')].map(o => o.value).filter(Boolean)")
    if secs: cmd.select_option('[data-gsec]', secs[0])
    cmd.click('[data-gok]'); cmd.wait_for_timeout(800)
    g.wait_for_selector('#field:not(.hidden)', timeout=15000); g.wait_for_timeout(1500); g.screenshot(path=f'{OUT}/gosc_mapa.png')
    # znalezisko
    g.click('#bClue'); g.fill('#cText', 'czerwona czapka'); g.click('#cSend'); g.wait_for_timeout(800)
    # SOS (przytrzymanie 2 s)
    bb = g.locator('#bSos').bounding_box(); g.mouse.move(bb['x'] + 20, bb['y'] + 10); g.mouse.down(); g.wait_for_timeout(2300); g.mouse.up()
    g.wait_for_selector('#sosOn:not(.hidden)'); g.wait_for_timeout(500)
    cmd.wait_for_function("document.querySelector('#alarmBar') && document.querySelector('#alarmBar').innerText.includes('SOS')", timeout=20000)
    cmd.screenshot(path=f'{OUT}/goscie_dowodca.png')
    assert 'czerwona czapka' in cmd.inner_text('#app'), 'brak znaleziska u dowódcy'
    # koniec dostępu
    cmd.once('dialog', lambda d: d.accept()); cmd.click('#gClose'); cmd.wait_for_timeout(800)
    g.wait_for_selector('#vMsg:not(.hidden)', timeout=25000)
    assert 'zakończ' in g.inner_text('#vMsg').lower(), g.inner_text('#vMsg')
    assert not [e for e in errs if 'leaflet_pos' not in e], errs
s1.shutdown(); s2.shutdown(); print('GOŚCIE OK')
