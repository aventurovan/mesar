"""Kod QR otwiera aplikację (24.12.2026): wybór aplikacja / przeglądarka na mesar.pl/g/, wejście z linku w aplikacji (z kontem i bez), pliki .well-known."""
import functools, http.server, json, os, shutil, sys, tempfile, threading
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = HERE + '/../..'; OUT = HERE + '/out'; os.makedirs(OUT, exist_ok=True); sys.dont_write_bytecode = True
W = tempfile.mkdtemp(); shutil.copytree(ROOT + '/app/www', W + '/www'); shutil.copytree(ROOT + '/site/public/g', W + '/www/g', dirs_exist_ok=True); shutil.copytree(ROOT + '/site/public/fonts', W + '/www/fonts', dirs_exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
s = http.server.ThreadingHTTPServer(('127.0.0.1', 8779), functools.partial(Q, directory=W + '/www')); threading.Thread(target=s.serve_forever, daemon=True).start(); U = 'http://127.0.0.1:8779'
S = {'nat': False, 'core': ''}
def route(r):
    u = r.request.url
    if u.endswith('capacitor-core.js') and S['nat']: return r.fulfill(status=200, content_type='text/javascript', body=S['core'])   # w przeglądarce ta biblioteka udaje „web” — podkładamy natywne odpowiedzi po niej
    if u.startswith(U): return r.fallback()
    if '/guest/' not in u: return r.fulfill(status=204)
    o = {'ok': True, 'open': True, 'name': 'Poszukiwania Dębowiec'} if u.endswith('/info') else {'gid': 1, 'token': 't'} if u.endswith('/join') else {'status': 'pending', 'action': 'Test'}
    r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*'}, body=json.dumps(o))
CORE = open(ROOT + '/app/www/vendor/capacitor-core.js').read()
AND, IPH = 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1'
APKA = "window.MESAR_APKA={android:'https://mesar.pl/apk',ios:'https://testflight.apple.com/join/TEST'};"
NAT = """localStorage.setItem('mesar.authApi', JSON.stringify('https://api.mesar.pl/auth')); localStorage.setItem('mesar.guestTest','1');window.__l=[];window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'android',Plugins:{App:{getLaunchUrl:async()=>(%s),addListener:(n,f)=>{window.__l.push(f);return {remove(){}}}}}};"""
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    def str_(ua, init='', w=390, h=844):
        i = init.find('window.Capacitor='); S.update(nat=i >= 0, core=CORE + ';{ const n=' + init[i + 17:].rstrip(';') + '; Object.assign(window.Capacitor, { isNativePlatform: n.isNativePlatform, getPlatform: n.getPlatform }); window.Capacitor.Plugins.App = n.Plugins.App; }' if i >= 0 else '')
        g = b.new_context(viewport={'width': w, 'height': h}, user_agent=ua, is_mobile=True, has_touch=True, device_scale_factor=2).new_page(); g.on('pageerror', lambda e: errs.append(str(e))); g.route('**/*', route)
        if init: g.add_init_script(init)
        return g
    G = U + '/g/index.html?k=ABCDEFGH'
    g = str_(IPH, "window.MESAR_APKA={android:'',ios:''};"); g.goto(G); g.wait_for_selector('#vJoin:not(.hidden)'); assert g.locator('#vPick.hidden').count() == 1, 'bez linków: jak dotąd'
    for ua, n in ((AND, 'android'), (IPH, 'ios')):
        g = str_(ua, APKA); g.goto(G); g.wait_for_selector('#vPick:not(.hidden)'); assert 'Dębowiec' in g.inner_text('#pAct'); h = g.get_attribute('#pOpen', 'href'); g.wait_for_timeout(300); g.screenshot(path=f'{OUT}/gosc_wybor_{n}.png')
        if n == 'ios': assert h == 'mesar://g?k=ABCDEFGH' and 'testflight' in g.get_attribute('#pInst', 'href') and 'TestFlight' in g.inner_text('#pHint')
        else: assert h.startswith('intent://g?k=ABCDEFGH#Intent;scheme=mesar;package=pl.meshcoresouth.mesar;') and 'a%3Dbrak' in h and h.endswith(';end'), h
        g.evaluate("document.getElementById('pInst').addEventListener('click', (e) => e.preventDefault())"); g.click('#pInst'); assert g.inner_text('#pOpen') == 'Otwórz w aplikacji' and 'zeskanuj kod' in g.inner_text('#pHint'); g.screenshot(path=f'{OUT}/gosc_wybor_{n}_po.png')
        g.click('#pWeb'); assert g.is_visible('#fJoin')
    g = str_(AND, APKA, 320, 568); g.goto(G + '&a=brak'); g.wait_for_selector('#vPick:not(.hidden)'); assert 'Nie znalazłem' in g.inner_text('#pHint') and g.evaluate('document.documentElement.scrollWidth <= innerWidth')
    # aplikacja bez konta: link prosto do zgłoszenia, bez strony wyboru; ten sam adres startowy nie wraca po przeładowaniu
    g = str_(AND, APKA + NAT % "{url:'https://mesar.pl/g/?k=ABCDEFGH'}"); g.goto(U + '/index.html'); g.wait_for_url('**/g/index.html?k=ABCDEFGH&d=mesar.pl', timeout=20000); g.wait_for_selector('#vJoin:not(.hidden)')
    g.on('dialog', lambda d: d.accept()); g.evaluate("window.__l.forEach((f) => f({url:'https://zly.example/g/?k=BBBBBBBB'}))"); g.wait_for_timeout(500); assert 'ABCDEFGH' in g.url
    g.evaluate("window.__l.forEach((f) => f({url:'mesar://g?k=BBBBBBBB'}))"); g.wait_for_url('**/g/index.html?k=BBBBBBBB&d=mesar.pl', timeout=10000); g.wait_for_selector('#vJoin:not(.hidden)'); g.wait_for_timeout(500); assert 'BBBBBBBB' in g.url
    # aplikacja otwarta, obcy link nic nie robi, dobry wchodzi
    g = str_(AND, NAT % 'null'); g.goto(U + '/index.html'); g.wait_for_selector('#lgGuest', timeout=20000); g.evaluate("window.__l.forEach((f) => f({url:'https://zly.example/g/?k=ABCDEFGH'}))"); g.wait_for_timeout(600); assert '/g/' not in g.url
    g.evaluate("window.__l.forEach((f) => f({url:'mesar://g?k=ABCDEFGH'}))"); g.wait_for_url('**/g/index.html?k=ABCDEFGH*', timeout=10000)
    # z kontem: pytanie
    g = str_(AND, NAT % 'null'); g.goto(U + '/index.html'); g.wait_for_selector('#lgGuest', timeout=20000)
    for tak in (False, True):
        g.evaluate("import('./js/gosc.js').then((m) => { window.__l = []; m.guestLinks('Jan Test'); window.__l.forEach((f) => f({url:'mesar://g?k=ABCDEFGH'})); })"); g.wait_for_selector('#guestAsk'); assert 'Jan Test' in g.inner_text('#guestAsk')
        if not tak: g.screenshot(path=OUT + '/gosc_konto.png'); g.click('#gaNie'); g.wait_for_timeout(400); assert '/g/' not in g.url and g.locator('#guestAsk').count() == 0
        else: g.click('#gaTak'); g.wait_for_url('**/g/index.html?k=ABCDEFGH*', timeout=10000)
    assert not errs, errs; b.close()
sys.path.insert(0, ROOT + '/tools'); import linki_aplikacji as L
assert L.zrob(W, '', '') == [] and L.zrob(W, 'zły', 'AA:BB') == [] and not os.path.exists(W + '/.well-known'); assert L.zrob(W, 'ABCDE12345', ':'.join(['ab'] * 32)) == ['apple-app-site-association', 'assetlinks.json']
assert json.load(open(W + '/.well-known/apple-app-site-association'))['applinks']['details'][0]['appIDs'] == ['ABCDE12345.pl.meshcoresouth.mesar']
print('KOD QR OTWIERA APLIKACJĘ OK'); shutil.rmtree(W, ignore_errors=True); os._exit(0)
