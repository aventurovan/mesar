"""Gość w aplikacji (etap 3, 20.12.2026): logowanie → „Gość — kod QR akcji” → aparat czyta kod → strona gościa z paczki (www/g/) →
pozycja z wtyczki pracy w tle (udawanej), także gdy strona zeszła z ekranu; obcy kod QR odrzucony; powrót do logowania po zakończeniu udziału."""
import http.server, threading, functools, json, os, shutil, tempfile, time
import qrcode, numpy as np, cv2
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..'); OUT = os.path.join(HERE, 'out')
# paczka jak w buildzie: www + kopia strony gościa
W = tempfile.mkdtemp(); shutil.copytree(os.path.join(ROOT, 'app', 'www'), os.path.join(W, 'www')); os.makedirs(os.path.join(W, 'www', 'g'))
for f in ('index.html', 'leaflet.js', 'leaflet.css'): shutil.copy(os.path.join(ROOT, 'site', 'public', 'g', f), os.path.join(W, 'www', 'g', f))
def cam(text, path):   # nagranie z „aparatu”: kod QR na jasnym tle, MJPEG
    q = qrcode.QRCode(border=4, box_size=10); q.add_data(text); q.make()
    m = (np.array(q.get_matrix(), dtype=np.uint8) ^ 1) * 255; m = cv2.resize(m, (420, 420), interpolation=cv2.INTER_NEAREST)
    fr = np.full((480, 640, 3), 200, np.uint8); fr[30:450, 110:530] = m[:, :, None]
    ok, jpg = cv2.imencode('.jpg', fr, [cv2.IMWRITE_JPEG_QUALITY, 92]); open(path, 'wb').write(jpg.tobytes() * 30)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
s = http.server.ThreadingHTTPServer(('127.0.0.1', 8777), functools.partial(Q, directory=os.path.join(W, 'www'))); threading.Thread(target=s.serve_forever, daemon=True).start()
LAT, LON = 49.78, 19.0; S = {'posts': [], 'events': [], 'urls': []}
def route(r):
    u = r.request.url
    if '127.0.0.1:8777' in u: return r.fallback()
    if '/guest/' not in u: return r.fulfill(status=204)
    S['urls'].append(u)
    J = lambda o: r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*'}, body=json.dumps(o))
    if r.request.method == 'OPTIONS': return J({})
    if u.endswith('/info'): return J({'ok': True, 'open': True, 'name': 'Test'})
    if u.endswith('/join'): return J({'gid': 1, 'token': 't'})
    if u.endswith('/me'): return J({'status': 'approved', 'action': 'Test', 'name': 'Jan Test', 'unit': 'Policja', 'team': 'STP-02', 'task': '', 'sector': None, 'others': [], 'mates': [], 'points': [], 'msgs': [], 'sos': False, 'sosAck': 0})
    if u.endswith('/pos'): S['posts'].append(json.loads(r.request.post_data)); return J({'ok': True})
    if u.endswith('/event'): S['events'].append(json.loads(r.request.post_data)); return J({'ok': True})
    return J({})
NATIVE = """localStorage.setItem('mesar.authApi', JSON.stringify('https://api.mesar.pl/auth')); localStorage.setItem('mesar.guestTest', '1');   // strona aplikacji: tryb natywny bez tokenu → ekran logowania
window.__bg = { started: 0, stopped: 0, cb: null };
window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { BackgroundGeolocation: {
  start: async (o, cb) => { window.__bg.started++; window.__bg.opt = o; window.__bg.cb = cb; }, stop: async () => { window.__bg.stopped++; } } } };"""
def run(p, text, expect_ok):
    mj = os.path.join(W, 'cam.mjpeg'); cam(text, mj)
    b = p.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-video-capture={mj}'])
    c = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, permissions=['camera'])
    g = c.new_page(); errs = []; g.on('pageerror', lambda e: errs.append(str(e))); g.route('**/*', route); g.add_init_script(NATIVE)
    g.goto('http://127.0.0.1:8777/index.html'); g.wait_for_selector('#lgGuest', timeout=20000)
    g.screenshot(path=f'{OUT}/gosc_app_logowanie.png')
    g.click('#lgGuest'); g.wait_for_selector('#guestScan')
    if not expect_ok:
        g.wait_for_function("document.getElementById('gsMsg').textContent.includes('To nie jest kod akcji')", timeout=20000)
        g.screenshot(path=f'{OUT}/gosc_app_skan.png')
        assert '/g/' not in g.url and g.evaluate("localStorage.getItem('mesar.guestMode')") is None
        g.fill('#gsCode', 'abc'); g.click('#gsGo'); assert 'Kod ma 8 znaków' in g.inner_text('#gsMsg')
        g.click('#gsBack'); assert g.locator('#guestScan').count() == 0 and g.locator('#lgGuest').count() == 1
        b.close(); return
    g.wait_for_url('**/g/index.html?k=ABCDEFGH&d=mesar.pl', timeout=20000); g.wait_for_selector('#vJoin:not(.hidden)')
    assert any(u.startswith('https://api.mesar.pl/guest/ABCDEFGH/') for u in S['urls']), S['urls'][:3]
    g.fill('#jName', 'Jan Test'); g.fill('#jPhone', '600100200'); g.select_option('#jUnit', 'Policja'); g.click('#fJoin button'); g.wait_for_selector('#field:not(.hidden)', timeout=15000)
    assert g.evaluate('window.__bg.started') == 1 and g.evaluate('window.__bg.opt.requestPermissions') is True, 'pozycja z wtyczki pracy w tle'
    fix = "window.__bg.cb({ latitude: %f, longitude: %f, accuracy: 7, altitude: 412, speed: 1.2, bearing: 40 })"
    g.evaluate(fix % (LAT, LON)); g.wait_for_timeout(1200); assert len(S['posts']) == 1 and abs(S['posts'][0]['lat'] - LAT) < 1e-6, S['posts']
    assert 'w tle' in g.inner_text('#fGps') and 'ekran może zgasnąć' not in g.inner_text('#fGps'), g.inner_text('#fGps')
    # strona zeszła z ekranu (wygaszony ekran): pozycje dalej wychodzą
    g.evaluate("Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange'))")
    n = len(S['posts']); g.wait_for_timeout(8500); g.evaluate(fix % (LAT + 0.001, LON)); g.wait_for_timeout(1200);   # wysyłka po 25 m ruchu, nie częściej niż co 8 s assert len(S['posts']) > n, 'pozycja w tle wysłana'
    g.evaluate("Object.defineProperty(document, 'visibilityState', { get: () => 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange'))")
    g.click('[data-tab=pSt]'); g.wait_for_timeout(300); t = g.inner_text('#stList'); assert 'Praca w tle' in t and 'możesz wygasić ekran' in t, t
    g.screenshot(path=f'{OUT}/gosc_app_stan.png')
    # aplikacja zamknięta i otwarta ponownie: wraca na stronę gościa, bez ponownego skanowania
    g.goto('http://127.0.0.1:8777/index.html'); g.wait_for_url('**/g/index.html?k=ABCDEFGH&d=mesar.pl', timeout=20000); g.wait_for_selector('#field:not(.hidden)', timeout=15000)
    g.click('[data-tab=pSt]'); g.click('#bApp'); g.wait_for_timeout(400); assert '/g/' in g.url, 'w trakcie akcji nie wypuszczamy bez „Kończę udział”'
    g.click('#bLeave'); g.click('#lvYes'); g.wait_for_selector('#vMsg:not(.hidden)'); assert g.evaluate('window.__bg.stopped') >= 1
    g.click('#mApp'); g.wait_for_selector('#lgGuest', timeout=20000); assert g.evaluate("localStorage.getItem('mesar.guestMode')") is None
    assert not errs, errs
    b.close()
with sync_playwright() as p:
    run(p, 'https://mesar.pl/g/?k=ABCDEFGH', True)
    run(p, 'https://zly-serwer.example/g/?k=ABCDEFGH', False)
print('GOŚĆ W APLIKACJI OK')
s.shutdown(); shutil.rmtree(W, ignore_errors=True)
