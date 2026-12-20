"""Lokalizator — SMS awaryjny (14.12.2026): strona osoby bez internetu przygotowuje SMS z pozycją na numer sztabu,
dowódca wkleja go w MeSAR („Nanieś SMS z pozycją”) i pozycja pojawia się przy lokalizatorze. Serwer podstawiony."""
import http.server, threading, functools, os, json
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(__file__); ROOT = os.path.join(HERE, '..', '..'); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
def serve(d, port):
    s = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(http.server.SimpleHTTPRequestHandler, directory=d)); threading.Thread(target=s.serve_forever, daemon=True).start()
serve(os.path.join(ROOT, 'site', 'public'), 8797); serve(os.path.join(ROOT, 'app', 'www'), 8798)
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    # 1. strona osoby: GET działa, potem internet znika (POST zrywany) → karta SMS z numerem sztabu i pozycją
    pctx = b.new_context(viewport={'width': 390, 'height': 844}, geolocation={'latitude': 49.8012, 'longitude': 19.0511, 'accuracy': 23}, permissions=['geolocation'], user_agent='Mozilla/5.0 (Linux; Android 14)')
    pg = pctx.new_page(); pg.on('pageerror', lambda e: errs.append('osoba ' + str(e)))
    pg.add_init_script("window.MESAR_GUEST_API = 'http://api.test/guest';")
    def api(r):
        if r.request.method == 'GET': return r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps({'ok': True, 'name': 'Jan', 'msgs': [], 'stopped': False, 'tel': '600100200'}))
        return r.abort('internetdisconnected')
    pg.route('http://api.test/**', api)
    pg.goto('http://127.0.0.1:8797/l/?k=ABCDEFGH&t=' + 'a' * 32); pg.wait_for_selector('#go'); pg.wait_for_timeout(500)
    pg.click('#go'); pg.click('[data-s=nie_moge_isc]')
    pg.wait_for_selector('#sms:not(.hidden)', timeout=20000)
    href = pg.get_attribute('#smsGo', 'href'); body = pg.inner_text('#smsTxt')
    assert href.startswith('sms:600100200?body=MESAR%2049.80120%2019.05110'), href
    assert body.startswith('MESAR 49.80120 19.05110 +-23m') and 'NIE MOGĘ IŚĆ' in body, body
    pg.screenshot(path=f'{OUT}/lokalizator_sms_osoba.png')
    # 2. dowódca (demo akcji): lokalizator → Nanieś SMS → pozycja z SMS na liście i w dzienniku
    c = b.new_page(viewport={'width': 1920, 'height': 1080}); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
    c.goto('http://127.0.0.1:8798/index.html'); c.wait_for_timeout(800)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()")
    c.wait_for_timeout(6000)
    c.evaluate("document.querySelector('[data-go=zespoly]').click()"); c.wait_for_timeout(600)
    c.click('#zTools'); c.click('.zmenu [data-ext=lok]'); c.wait_for_timeout(300)
    c.evaluate("window.__mesarRealDialog = true"); c.click('#locNew')
    for a in ['Jan', '600 100 200']:
        c.wait_for_selector('.mdlgi', timeout=5000); c.fill('.mdlgi', a); c.keyboard.press('Enter'); c.wait_for_timeout(500)
    c.evaluate("window.__mesarRealDialog = false")
    c.wait_for_selector('#sheet #lSmsIn', timeout=10000)
    assert '600 100 200' in c.inner_text('#sheet') or '600100200' in c.inner_text('#sheet'), c.inner_text('#sheet')[:400]
    c.click('#lSmsIn'); c.wait_for_selector('#smsIn')
    c.fill('#smsIn', body); c.wait_for_timeout(200)
    assert '49.80120' in c.inner_text('#smsOut') and 'NIE MOGĘ IŚĆ' in c.inner_text('#smsOut'), c.inner_text('#smsOut')
    c.click('#smsOk'); c.wait_for_selector('#sheet #lSmsIn', timeout=5000)
    t = c.inner_text('#sheet'); assert '49.80120' in t and '±23 m' in t and 'NIE MOGĘ IŚĆ' in t, t[:500]
    c.screenshot(path=f'{OUT}/lokalizator_sms_dowodca.png')
    logs = c.evaluate("import('./js/sar.js').then(m => m.A.log.filter(e => e.kind === 'lokalizator').map(e => e.text))")
    assert any('pozycja z SMS' in x for x in logs), logs
    assert not errs, errs
    b.close()
print('LOKALIZATOR SMS OK')
