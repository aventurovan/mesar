"""Ekrany sztabowe przez internet — test z lokalnym serwerem (wrangler dev :8788, DEBUG_LINKS=1).
Ekran pokazuje kod → dowódca paruje → ekran widzi tablicę; link dla służby → widzi mapę; zamknięcie linku → ekran służby gaśnie,
ekran w wozie działa dalej; widz nie może zapisać do pokoju ekranu."""
import http.server, threading, functools, os, json, urllib.request
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
API = 'http://localhost:8788'
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8783), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
def post(path, body):
    return json.loads(urllib.request.urlopen(urllib.request.Request(API + path, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json'}, method='POST')).read())
link = post('/auth/forgot', {'email': 'boss@mesar.pl'})['link']
TK = post('/auth/reset', {'token': link.split('=')[1], 'password': 'dlugiehaslo123'})['token']
user = json.loads(urllib.request.urlopen(urllib.request.Request(API + '/auth/me', headers={'Authorization': 'Bearer ' + TK})).read())['user']
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    cctx = b.new_context(viewport={'width': 1280, 'height': 800}); cmd = cctx.new_page(); cmd.on('pageerror', lambda e: errs.append('cmd ' + str(e)))
    cmd.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear();" +
        f"localStorage.setItem('mesar.authApi', JSON.stringify('{API}/auth')); localStorage.setItem('mesar.authToken', JSON.stringify('{TK}')); localStorage.setItem('mesar.netUrl', JSON.stringify('ws://127.0.0.1:8788'));" +
        f"localStorage.setItem('mesar.account', JSON.stringify({json.dumps(user)})); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}}")
    cmd.goto('http://127.0.0.1:8783/index.html'); cmd.wait_for_timeout(1500)
    cmd.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); cmd.wait_for_timeout(8000)
    cmd.click('[data-go=zespoly]'); cmd.wait_for_timeout(800)
    # ekran w wozie: parowanie kodem
    sctx = b.new_context(viewport={'width': 1920, 'height': 1080}); scr = sctx.new_page(); scr.on('pageerror', lambda e: errs.append('ekran ' + str(e)))
    scr.add_init_script(f"window.MESAR_SCR_API = '{API}';")
    scr.goto('http://127.0.0.1:8783/ekran.html'); scr.wait_for_selector('.code .n', timeout=15000)
    scr.screenshot(path=f'{OUT}/ekran_parowanie.png')
    code = scr.inner_text('.code .n').replace(' ', ''); assert len(code) == 6, code
    cmd.click('.dhead [data-go=ekrany]'); cmd.click('#scrPair'); cmd.fill('#spCode', code); cmd.click('#spGo')
    scr.wait_for_selector('.tile', timeout=25000); scr.wait_for_timeout(1500)
    assert 'Internet' in scr.inner_text('#top'), scr.inner_text('#top')
    scr.screenshot(path=f'{OUT}/ekran_net_tablica.png')
    # link dla służby
    cmd.wait_for_timeout(600); cmd.click('#scrNew'); cmd.fill('#slName', 'Policja KMP'); cmd.click('[data-slst="0"]'); assert cmd.input_value('#slName') == 'Policja KMP'; cmd.click('#slMake'); cmd.wait_for_selector('#slCopy')
    links = cmd.evaluate("JSON.parse(localStorage.getItem('mesar.scrLinks'))"); assert len(links) == 2, links
    pol = [l for l in links if l['name'] == 'Policja KMP'][0]
    ectx = b.new_context(viewport={'width': 1280, 'height': 800}); ext = ectx.new_page(); ext.on('pageerror', lambda e: errs.append('służba ' + str(e)))
    ext.add_init_script(f"window.MESAR_SCR_API = '{API}';")
    ext.goto(f"http://127.0.0.1:8783/ekran.html#k={pol['k']}&r=mapa"); ext.wait_for_selector('.legend', timeout=25000); ext.wait_for_timeout(1500)
    ext.screenshot(path=f'{OUT}/ekran_net_sluzba.png')
    # widz nie może pisać do pokoju
    res = ext.evaluate("""async (k) => { const w = await import('./js/scrwire.js'); const { room } = await w.linkKeys(k);
        return await new Promise((ok) => { const s = new WebSocket('ws://localhost:8788/ws?room=' + room + '&kind=s');
          s.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === 'hello') s.send(JSON.stringify({ t: 'm', d: 'QUJD', w: '0'.repeat(32) })); if (m.t === 'err') ok(m.e); };
          setTimeout(() => ok('brak odpowiedzi'), 4000); }); }""", pol['k'])
    assert res == 'read_only', res
    # zamknięcie linku służby
    cmd.click('#sheet [data-x]'); cmd.wait_for_timeout(300)
    cmd.once('dialog', lambda d: d.accept())
    cmd.click(f"[data-scrdel=\"{pol['id']}\"]")
    ext.wait_for_function("document.body.innerText.toLowerCase().includes('zamknięty')", timeout=15000)
    scr.wait_for_timeout(4000); assert scr.locator('.tile').count() > 0, 'ekran w wozie zgasł'
    ext.screenshot(path=f'{OUT}/ekran_net_zamkniety.png')
    # stały link: widok zmieniany z aplikacji, bez logowania, działa po końcu akcji i pokazuje następną
    cmd.click('#scrNew'); cmd.fill('#slName', 'Sztab'); cmd.click('#slMake'); cmd.wait_for_selector('#slCopy'); cmd.click('#sheet [data-x]'); cmd.wait_for_timeout(500)
    st = [l for l in cmd.evaluate("JSON.parse(localStorage.getItem('mesar.scrLinks'))") if l['name'] == 'Sztab'][0]; assert st['st']
    nctx = b.new_context(viewport={'width': 1920, 'height': 1080}); s2 = nctx.new_page(); s2.on('pageerror', lambda e: errs.append('stały ' + str(e))); s2.add_init_script(f"window.MESAR_SCR_API = '{API}';")
    s2.goto(f"http://127.0.0.1:8783/ekran.html#k={st['k']}"); s2.wait_for_selector('#view.v-mapa', timeout=25000)
    cmd.click(f"[data-ekust=\"ln:{st['id']}|widok|podzial\"]"); s2.wait_for_selector('#view.v-podzial .li', timeout=8000)
    s2.keyboard.press('1'); s2.wait_for_selector('#view.v-tablica .tile', timeout=4000); cmd.click(f"[data-ekust=\"ln:{st['id']}|widok|drony\"]"); s2.wait_for_selector('#view.v-drony', timeout=8000)
    cmd.screenshot(path=f'{OUT}/ekran_net_app.png')
    demo = "(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"
    cmd.evaluate(demo); s2.wait_for_function("/zakończona|Brak aktywnej/.test(document.body.innerText)", timeout=20000)
    assert {l['name'] for l in cmd.evaluate("JSON.parse(localStorage.getItem('mesar.scrLinks'))")} == {'Sztab', 'Ekrany sparowane kodem'}
    cmd.wait_for_timeout(1500); cmd.evaluate(demo); s2.wait_for_selector('#view.v-drony', timeout=30000)
    assert not [e for e in errs if 'leaflet_pos' not in e], errs
    b.close()
srv.shutdown(); print('EKRANY NET OK')
