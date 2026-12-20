"""Nowa wersja aplikacji (service worker): po przyjęciu jej w jednej karcie WSZYSTKIE karty przeładowują się same i działają dalej
(nie zawieszają się), a strumień /radio/strumien nie blokuje włączenia nowej wersji."""
import functools, http.server, os, re, shutil, tempfile, threading, time
from playwright.sync_api import sync_playwright
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'www')
T = tempfile.mkdtemp(); WWW = os.path.join(T, 'www'); shutil.copytree(SRC, WWW)
def wersja(v):
    p = os.path.join(WWW, 'sw.js'); s = open(p).read(); s = re.sub(r"const VERSION = '[^']*'", f"const VERSION = '{v}'", s, count=1); open(p, 'w').write(s)
    open(os.path.join(WWW, 'wersja.txt'), 'w').write(v)
ih = os.path.join(WWW, 'index.html'); h = open(ih).read(); assert "location.protocol === 'https:'" in h; open(ih, 'w').write(h.replace("location.protocol === 'https:'", 'true'))   # test idzie po http://127.0.0.1
wersja('mesar-test-1')
class Q(http.server.SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.0'
    def log_message(self, *a): pass
    def end_headers(self): self.send_header('Cache-Control', 'no-store'); super().end_headers()
    def do_GET(self):
        if self.path.startswith('/radio/strumien'):      # strumień bez końca (jak most radiowy)
            self.send_response(200); self.send_header('Content-Type', 'text/event-stream'); self.end_headers()
            try:
                self.wfile.write(b'event: stan\ndata: {"jest": false}\n\n'); self.wfile.flush()
                while True: time.sleep(1); self.wfile.write(b': .\n\n'); self.wfile.flush()
            except OSError: return
        return super().do_GET()
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8871), functools.partial(Q, directory=WWW)); srv.daemon_threads = True; threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = "if(!localStorage.getItem('mesar.roleChosen')){ localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); } window.__zaladowano = Date.now();"
with sync_playwright() as pw:
    b = pw.chromium.launch(); ctx = b.new_context(viewport={'width': 1400, 'height': 800}); ctx.add_init_script(INIT)
    k1 = ctx.new_page(); k1.goto('http://127.0.0.1:8871/index.html'); k1.wait_for_function('navigator.serviceWorker.controller', timeout=30000)
    k2 = ctx.new_page(); k2.goto('http://127.0.0.1:8871/index.html'); k2.wait_for_function('navigator.serviceWorker.controller', timeout=30000)
    k1.wait_for_timeout(2500)
    for k in (k1, k2): k.evaluate("window.__es = new EventSource('/radio/strumien?c=test1234')")      # otwarty strumień w obu kartach
    k1.wait_for_timeout(1500)
    t1, t2 = k1.evaluate('window.__zaladowano'), k2.evaluate('window.__zaladowano')
    wersja('mesar-test-2')
    try:      # karta 1 sprawdza aktualizację; poza akcją i bez radia aplikacja przyjmuje ją sama (przeładowanie może przerwać to wywołanie)
        k1.evaluate("(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); for (let i = 0; i < 60 && !r.waiting; i++) await new Promise((x) => setTimeout(x, 250)); if (r.waiting) { window.__mesarSwApply = true; r.waiting.postMessage('skipWaiting'); } })()")
    except Exception: pass
    t0 = time.time()
    def nowa(k, stary):
        try: return k.evaluate('window.__zaladowano') != stary and k.evaluate("(async () => (await caches.keys()).includes('mesar-test-2'))()")
        except Exception: return False
    while time.time() - t0 < 25 and not (nowa(k1, t1) and nowa(k2, t2)): time.sleep(0.3)
    assert nowa(k1, t1), 'karta 1 nie przeładowała się po przyjęciu nowej wersji'
    assert nowa(k2, t2), 'karta 2 (druga, bierna) nie przeładowała się sama'
    print('przeładowanie obu kart po', round(time.time() - t0, 1), 's')
    for k in (k1, k2):      # strony żyją: zapytanie przez service workera wraca od razu
        t = time.time(); assert k.evaluate("fetch('/wersja.txt').then((r) => r.text())") == 'mesar-test-2' and time.time() - t < 5
        k.wait_for_selector('#app', timeout=10000)
    k1.wait_for_timeout(4000)
    assert k1.evaluate('window.__zaladowano') and len(ctx.pages) == 2
    print('NOWA WERSJA WE WSZYSTKICH KARTACH OK')
os._exit(0)
