"""DEMO z samouczkiem (demo.<domena>, lokalnie ?tour): cały 5-minutowy scenariusz przyspieszony ×6 (ok. 1 min).
Sprawdza: brak błędów, każdy element, który klika kursor, istnieje, akcja/sektory/zespoły/gość/archiwum, plansza końcowa,
zablokowane kliknięcia widza i komunikat na telefonie. Zrzuty: out/demo_*.png"""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8873), functools.partial(Q, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
X = 6
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); errs, miss = [], []
    c = b.new_page(viewport={'width': 1920, 'height': 1080})
    c.on('pageerror', lambda e: errs.append(str(e) + (e.stack or '')[:300]))
    c.on('console', lambda m: miss.append(m.text) if '[demo]' in m.text else None)
    # stare dane w przeglądarce muszą zniknąć (demo zawsze od zera)
    c.goto('http://127.0.0.1:8873/index.html'); c.evaluate("localStorage.setItem('mesar.action', JSON.stringify({id: 9, name: 'STARA'}))")
    c.goto(f'http://127.0.0.1:8873/index.html?tour&x={X}')
    c.wait_for_timeout(1500)
    assert c.locator('#tourBlock').count() == 1 and c.locator('#tourCap').count() == 1
    c.mouse.click(700, 30)   # klik widza w zakładkę „Akcje” nic nie robi
    c.wait_for_timeout(300)
    assert c.evaluate("document.querySelector('[data-go=\"pulpit\"]').classList.contains('on')"), 'klik widza przeszedł'
    q = lambda js: c.evaluate("import('./js/sar.js').then((M) => { const { A } = M; return " + js + "; })")
    # po tytułach okienka samouczka (czas zależy od szybkości komputera)
    shots = {'saria': 'Dane z SARIA', 'mapa': 'Zestaw „Woda”', 'zespoly': 'Goście przez kod QR', 'ekran': 'Ekran sztabu', 'szukanie': 'Pokrycie', 'odnaleziony': 'ODNALEZIONY'}
    for name, title in shots.items():
        try: c.wait_for_function("(t) => (document.querySelector('#tourCap b.t') || {}).textContent === t", arg=title, timeout=60000)
        except Exception: c.screenshot(path=f'{OUT}/demo_blad.png'); raise AssertionError((title, c.evaluate("(document.querySelector('#tourCap b.t') || {}).textContent"), errs, miss))
        c.wait_for_timeout(700)
        c.screenshot(path=f'{OUT}/demo_{name}.png')
        if name == 'zespoly':
            assert q("A.action && A.action.name").startswith('Ćwiczenie — zaginiony senior'), q("A.action")
            assert q("A.sectors.size") == 4 and q("A.teams.size") == 3 and q("A.approved.size") == 6, (q("A.sectors.size"), q("A.teams.size"), q("A.approved.size"))
        if name == 'ekran':
            assert c.evaluate("import('./js/guests.js').then((G) => G.GS.list.filter((g) => g.status === 'approved').length)") == 1
        if name == 'szukanie':
            assert q("A.tasks.size") == 4 and q("A.members.get(11).track.length") > 3
    c.wait_for_selector('#tourEnd', timeout=15000)
    c.screenshot(path=f'{OUT}/demo_koniec.png')
    assert q("!A.action"), 'akcja nie zakończona'
    assert c.evaluate("import('./js/archive.js').then((R) => R.listArchive()).then((l) => l.length)") == 1
    assert 'Obejrzyj jeszcze raz' in c.inner_text('#tourEnd')
    assert not miss, miss
    assert not errs, errs
    # telefon: tylko komunikat
    m = b.new_page(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
    m.goto(f'http://127.0.0.1:8873/index.html?tour'); m.wait_for_timeout(1500)
    assert 'Obejrzyj na komputerze' in m.inner_text('#tourEnd'), m.inner_text('body')[:200]
    assert m.locator('#tourCap').count() == 0
    b.close()
srv.shutdown(); print('DEMO OK')
