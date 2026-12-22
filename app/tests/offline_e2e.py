"""Offline-first (store-and-forward) — dowódca i ratownik w dwóch przeglądarkach przez lokalny serwer (wrangler dev :8788).
Ratownik dołącza, traci radio i internet: ślad i znalezisko ze zdjęciem zapisują się w lokalnej bazie (UUID, UTC);
zamknięcie aplikacji niczego nie gubi (ślad wraca z bazy); po powrocie internetu meldunek wychodzi sam, dowódca dostaje
brakujący kawałek śladu i pełne zdjęcie (1280 px), miniatura była pierwsza; kolejka w telefonie pusta, bez duplikatów."""
import http.server, threading, functools, os, io, random
from PIL import Image
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www'); OUT = os.path.join(T, 'out')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8771), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
KEY = os.urandom(16).hex()
im = Image.new('RGB', (2400, 1800)); px = im.load()
for y in range(0, 1800, 4):
    for x in range(0, 2400, 4):
        c = (random.randrange(256), (x // 9) % 256, (y // 7) % 256)
        for dy in range(4):
            for dx in range(4): px[x + dx, y + dy] = c
JPG = os.path.join(OUT, 'offline_foto.jpg'); im.save(JPG, quality=92)

def init(id_, extra=''):
    return ("if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t','1'); localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.theme','\"noc\"');"
            f"localStorage.setItem('mesar.myId','{id_}'); localStorage.setItem('mesar.netUrl','\"ws://127.0.0.1:8788\"');"
            "localStorage.setItem('mesar.channel', JSON.stringify({name:'MeSAR-offline', secret:'" + KEY + "'}));" + extra + " }")
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    cmd = b.new_context(viewport={'width': 1194, 'height': 834}).new_page(); cmd.on('pageerror', lambda e: errs.append('cmd ' + str(e)))
    cmd.add_init_script(init(0, "localStorage.setItem('mesar.dtab','\"wywiad\"');"))
    cmd.goto('http://127.0.0.1:8771/index.html'); cmd.wait_for_selector('.chip.ok:has-text("Internet"), .lkdots .lk.ok:has-text("Internet")', timeout=10000)
    cmd.fill('#acName', 'Test offline'); cmd.click('#startBtn'); cmd.wait_for_timeout(1500)
    r = b.new_context(viewport={'width': 390, 'height': 844}).new_page(); r.on('pageerror', lambda e: errs.append('r ' + str(e)))
    r.add_init_script(init(2, "localStorage.setItem('mesar.screen','\"start\"');"))
    r.goto('http://127.0.0.1:8771/index.html'); r.wait_for_selector('#joinBtn', timeout=10000); r.fill('#navFull', 'Jan Borsuk'); r.fill('#navPhone', '600100200'); r.click('#joinBtn'); r.wait_for_timeout(1500)
    # brak łączności: internet wyłączony, radia nie ma
    r.evaluate("import('./js/net.js').then((m) => m.setNet(false))"); r.wait_for_timeout(800)
    n = r.evaluate("""import('./js/sar.js').then(async (s) => { const b = { lat: s.A.action.baseLat, lon: s.A.action.baseLon };
        for (let i = 0; i < 12; i++) { s.setMyPos({ lat: b.lat + 0.0003 * i, lon: b.lon + 0.0002 * i, acc: 5 }); await new Promise((x) => setTimeout(x, 60)); }
        return s.A.members.get(s.me.id).track.length; })""")
    assert n >= 12, n
    r.click('[data-go=meldunki]'); r.fill('#repText', 'plecak')
    r.click('[data-rep="3"]'); r.wait_for_selector('#clSend'); r.set_input_files('#clPhoto', JPG); r.wait_for_selector('#clPrev img', timeout=10000); r.click('#clSend')
    r.wait_for_timeout(1200)
    ob = r.evaluate("import('./js/outbox.js').then((m) => m.count())")
    assert ob['q'] == 1 and ob['ph'] == 1 and ob['trk'] >= 12, ob
    assert 'w kolejce' in r.evaluate("import('./js/sar.js').then((s) => JSON.stringify(s.A.log))")
    full = r.evaluate("import('./js/outbox.js').then((m) => m.phList()).then((l) => l[0].d.length)")
    assert 120000 < full <= 240000, full   # pełne ok. 180 kB (base64)
    # licznik „Kolejka” na pasku mapy ratownika + lista po dotknięciu
    r.click('[data-go=mapa]'); r.wait_for_selector('#qBtn', timeout=5000)
    assert 'Kolejka · 3' in r.inner_text('#qBtn'), r.inner_text('#qBtn')
    r.click('#qBtn'); r.wait_for_selector('text=Czeka na łączność'); r.wait_for_timeout(300)
    t = r.inner_text('body'); assert 'plecak' in t and 'Pełne zdjęcie' in t and 'Ślad bez internetu' in t, t[:600]
    r.screenshot(path=f'{OUT}/offline_kolejka.png'); r.keyboard.press('Escape'); r.click('[data-x]') if r.locator('[data-x]').count() else None
    # zamknięcie aplikacji: ślad i kolejka zostają
    r.reload(); r.wait_for_timeout(2500)
    n2 = r.evaluate("import('./js/sar.js').then((s) => s.A.members.get(s.me.id).track.length)")
    assert n2 >= 12, n2
    assert r.evaluate("import('./js/outbox.js').then((m) => m.count())")['q'] == 1
    r.evaluate("import('./js/net.js').then((m) => m.setNet(false))")
    # dowódca jeszcze nic nie wie
    assert 'plecak' not in cmd.evaluate("import('./js/sar.js').then((s) => JSON.stringify(s.A.log))")
    before = cmd.evaluate("import('./js/sar.js').then((s) => (s.A.members.get(2) || { track: [] }).track.length)")
    # internet wraca
    r.evaluate("import('./js/net.js').then((m) => m.setNet(true))")
    for _ in range(40):
        got = cmd.evaluate("""Promise.all([import('./js/sar.js'), import('./js/photos.js')]).then(async ([s, ph]) => ({ log: JSON.stringify(s.A.log).includes('plecak'),
            trk: (s.A.members.get(2) || { track: [] }).track.length, thumb: !!(await ph.getPhoto('2:' + (s.A.log.find((e) => e.id === 2 && /plecak/.test(e.text)) || {}).seq)),
            full: !!(await ph.getPhoto('2:' + (s.A.log.find((e) => e.id === 2 && /plecak/.test(e.text)) || {}).seq + ':full')) }))""")
        if got['log'] and got['trk'] >= before + 10 and got['thumb'] and got['full']: break
        cmd.wait_for_timeout(1000)
    assert got['log'] and got['trk'] >= before + 10 and got['thumb'] and got['full'], (got, before)
    n_log = cmd.evaluate("import('./js/sar.js').then((s) => s.A.log.filter((e) => e.id === 2 && /plecak/.test(e.text)).length)")
    assert n_log == 1, n_log   # bez duplikatów
    r.wait_for_timeout(1500)
    ob = r.evaluate("import('./js/outbox.js').then((m) => m.count())")
    assert ob['q'] == 0 and ob['ph'] == 0 and ob['trk'] == 0, ob
    r.click('[data-go=mapa]'); r.wait_for_timeout(600); assert r.locator('#qBtn').count() == 0
    cmd.screenshot(path=f'{OUT}/offline_dowodca.png'); r.screenshot(path=f'{OUT}/offline_ratownik.png')
    assert not errs, errs
    print('OFFLINE OK', got)
