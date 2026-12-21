"""Service worker nie zapisuje strony logowania jako pliku aplikacji (21.12.2026). Bramka logowania przy chwilowym błędzie przekierowywała
pojedyncze pliki — nowa wersja instalowała się ze stroną HTML w miejscu skryptu i aplikacja nie startowała.
1) plik skryptu stale przekierowany → nowa wersja się NIE instaluje, zostaje stara i działa;
2) przekierowanie chwilowe (pierwsza próba każdego pliku) → instalacja ponawia i zapisuje prawdziwe pliki;
3) zła kopia już w pamięci (po starej wersji service workera) → nieużywana, plik idzie z sieci."""
import functools, http.server, os, re, shutil, tempfile, threading, time
from playwright.sync_api import sync_playwright
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'www')
T = tempfile.mkdtemp(); WWW = os.path.join(T, 'www'); shutil.copytree(SRC, WWW)
open(os.path.join(WWW, 'login.html'), 'w').write('<!doctype html><title>Logowanie</title><p>zaloguj się</p>')
def wersja(v):
    p = os.path.join(WWW, 'sw.js'); s = open(p).read(); s = re.sub(r"const VERSION = '[^']*'", f"const VERSION = '{v}'", s, count=1); open(p, 'w').write(s)
ih = os.path.join(WWW, 'index.html'); h = open(ih).read(); open(ih, 'w').write(h.replace("location.protocol === 'https:'", 'true'))
wersja('mesar-b-1')
TRYB = {'t': 'ok'}; WIDZIANE = set(); LOCK = threading.Lock()
class Q(http.server.SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.0'
    def log_message(self, *a): pass
    def end_headers(self): self.send_header('Cache-Control', 'no-store'); super().end_headers()
    def do_GET(self):
        p = self.path.split('?')[0]
        zly = TRYB['t'] == 'stale' and p in ('/js/handover.js', '/vendor/fonts/inter-latin-ext-600-normal.woff2')
        if TRYB['t'] == 'chwilowe' and re.search(r'\.(js|css|woff2)$', p) and p != '/sw.js':
            with LOCK:
                if p not in WIDZIANE: WIDZIANE.add(p); zly = True
        if p == '/index.html': self.send_response(308); self.send_header('Location', '/'); self.end_headers(); return   # jak Cloudflare Pages
        if zly: self.send_response(302); self.send_header('Location', '/login.html'); self.end_headers(); return
        return super().do_GET()
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8872), functools.partial(Q, directory=WWW)); srv.daemon_threads = True; threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = "if(!localStorage.getItem('mesar.roleChosen')){ localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); }"
UPD = "(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}); for (let i = 0; i < %d && !r.waiting; i++) await new Promise((x) => setTimeout(x, 250)); return !!r.waiting; })()"
ZLE = """(async (v) => { const c = await caches.open(v), bad = []; for (const q of await c.keys()) { const p = new URL(q.url).pathname, r = await c.match(q);
  if (/\\.(js|css|woff2|png|jpg|svg)$/.test(p) && (r.redirected || /text\\/html/.test(r.headers.get('content-type') || ''))) bad.push(p); } return [bad, (await c.keys()).length]; })"""
DZIALA = "(async () => { const m = await import('/js/handover.js'); return typeof m.collectState === 'function' && !!document.querySelector('#app') && document.getElementById('app').innerText.trim().length > 0; })()"
with sync_playwright() as pw:
    b = pw.chromium.launch(); ctx = b.new_context(viewport={'width': 1400, 'height': 800}); ctx.add_init_script(INIT)
    k = ctx.new_page(); k.goto('http://127.0.0.1:8872/index.html'); k.wait_for_function('navigator.serviceWorker.controller', timeout=30000); k.wait_for_timeout(2500)
    assert k.evaluate(DZIALA) and k.evaluate(ZLE, 'mesar-b-1')[0] == []
    # 1) stałe przekierowanie skryptu: nowa wersja nie może się zainstalować
    wersja('mesar-b-2'); TRYB['t'] = 'stale'
    assert k.evaluate(UPD % 40) is False, 'wersja ze stroną logowania w miejscu skryptu nie może czekać na włączenie'
    k.reload(); k.wait_for_timeout(4000); assert k.evaluate(DZIALA), 'stara wersja działa dalej'
    # przeglądarka może ponawiać instalację (przy każdym sprawdzeniu wersji) — ważne, że zła wersja nigdy nie czeka ani nie działa
    assert k.evaluate("(async () => { const r = await navigator.serviceWorker.getRegistration(); return !r.waiting && !!r.active; })()"), 'zła wersja nie czeka na włączenie'
    assert k.evaluate("fetch('/js/handover.js').then((r) => r.headers.get('content-type'))").startswith('text/javascript')
    print('zła wersja nie weszła, stara działa')
    # 2) przekierowanie chwilowe: instalacja ponawia i zapisuje prawdziwe pliki
    wersja('mesar-b-3'); TRYB['t'] = 'chwilowe'
    try: k.evaluate(UPD % 120)      # aplikacja poza akcją sama przyjmuje nową wersję i przeładowuje stronę — to może przerwać wywołanie
    except Exception: pass
    t = time.time()
    while time.time() - t < 40:
        try:
            if 'mesar-b-3' in k.evaluate('caches.keys()') and k.evaluate("(async () => { const r = await navigator.serviceWorker.getRegistration(); return !r.installing; })()"): break
        except Exception: pass
        time.sleep(0.4)
    bad, n = k.evaluate(ZLE, 'mesar-b-3'); assert bad == [] and n > 100, ('wersja z chwilowymi przekierowaniami instaluje się po ponowieniu', bad, n)
    try: k.evaluate("(async () => { const r = await navigator.serviceWorker.getRegistration(); window.__mesarSwApply = true; r.waiting && r.waiting.postMessage('skipWaiting'); })()")
    except Exception: pass
    t = time.time()
    while time.time() - t < 20:
        try:
            if 'mesar-b-1' not in k.evaluate('caches.keys()'): break
        except Exception: pass
        time.sleep(0.3)
    k.wait_for_timeout(3500); ks = k.evaluate('caches.keys()'); assert 'mesar-b-3' in ks and 'mesar-b-1' not in ks and k.evaluate(DZIALA), ('nowa wersja działa', ks)
    print('chwilowe przekierowania: instalacja ponowiła,', n, 'plików, zero złych')
    # 3) zła kopia w pamięci (zapisana przez starszy service worker) nie jest używana
    TRYB['t'] = 'ok'
    k.evaluate("(async () => { const c = await caches.open('mesar-b-3'); await c.put('/js/handover.js', new Response('<!doctype html><title>Logowanie</title>', { headers: { 'content-type': 'text/html' } })); })()")
    k.reload(); k.wait_for_timeout(3000); assert k.evaluate(DZIALA), 'zła kopia pominięta, plik z sieci'
    assert k.evaluate(ZLE, 'mesar-b-3')[0] == [], 'zła kopia zastąpiona prawdziwym plikiem'
    print('SERVICE WORKER NIE ZAPISUJE STRONY LOGOWANIA OK')
os._exit(0)
