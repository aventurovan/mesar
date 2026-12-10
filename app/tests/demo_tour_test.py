"""DEMO z samouczkiem (demo.<domena>, lokalnie ?tour): cały scenariusz 8:10 przyspieszony ×6 (ok. 1,5 min).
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
    shots = {'saria': 'Dane z SARIA', 'pogoda': 'Warunki pogodowe', 'mapa': 'Zestaw „Woda”', 'las': 'Zestaw „Las”', 'odczyt': 'Odczyt wydzielenia leśnego',
             'teren': 'Teren i sektory', 'zespoly': 'Goście przez kod QR', 'ekran': 'Ekran sztabu', 'status': 'Status ratownika', 'jasny': 'Styl jasny',
             'szukanie': 'Pokrycie', 'cele': 'Cele z SARIA', 'wiadomosc': 'Wiadomość do wszystkich — radiem', 'czat': 'Czat — przez internet', 'dron_rid': 'Dron z Remote ID', 'dron_dji': 'Dron DJI przez serwer bazy',
             'dron_cieplo': 'Punkt ciepła w obrazie z kamery', 'dron_3d': 'Lot drona w 3D', 'apel': 'Apel',
             'kontakt': 'Brak kontaktu', 'sos': 'SOS', 'raport': 'Raport z sektora', 'ponowne': 'S-01 do ponownego przeszukania', 'odnaleziony': 'ODNALEZIONY',
             'odtwarzanie': 'Odtwarzanie akcji', 'raporthtml': 'Raport z akcji'}
    lake = []
    for name, title in shots.items():
        try: c.wait_for_function("(t) => window.__tour && __tour.caps.includes(t)", arg=title, timeout=60000)
        except Exception: c.screenshot(path=f'{OUT}/demo_blad.png'); raise AssertionError((title, c.evaluate("(document.querySelector('#tourCap b.t') || {}).textContent"), errs, miss))
        c.wait_for_timeout(700)
        c.screenshot(path=f'{OUT}/demo_{name}.png')
        if name == 'zespoly':
            assert q("A.action && A.action.name").startswith('Ćwiczenie — zaginiony senior'), q("A.action")
            assert q("A.sectors.size") == 4 and q("A.teams.size") == 3 and q("A.approved.size") == 6, (q("A.sectors.size"), q("A.teams.size"), q("A.approved.size"))
        if name == 'ekran':
            assert c.evaluate("import('./js/guests.js').then((G) => G.GS.list.filter((g) => g.status === 'approved').length)") == 1
        lake += c.evaluate("__tour.sims.filter((x) => __tour.inLake(x.e, x.n)).map((x) => x.name + ' ' + Math.round(x.e) + ',' + Math.round(x.n))")
        if name == 'teren':
            assert c.evaluate("JSON.parse(localStorage.getItem('mesar.mapcfg')).over.length") == 0, c.evaluate("localStorage.getItem('mesar.mapcfg')")
        if name == 'jasny':
            assert c.evaluate('__tour.pops') >= 2, ('okienka ratowników', c.evaluate('__tour.pops'), miss)
        if name == 'cele':
            assert c.evaluate("import('./js/saria.js').then((S) => S.planCele().length)") == 3
            assert q("!!(A.action && A.action.baseLat)")
        if name == 'raport':
            pass
        if name == 'apel':   # po rozdziale „Dron”: punkt z obrazu kamery zapisany i wysłany
            assert q("[...A.points.values()].some((p) => p.kind === 7)"), 'brak punktu z kamery drona'
        if name == 'odnaleziony':
            chat = c.evaluate("import('./js/chat.js').then((C) => C.messages().map((m) => m.f + '>' + m.to))")
            assert len(chat) >= 3 and '0>t1' in chat and '14>cmd' in chat, chat
            s1 = q("JSON.stringify({ team: A.sectors.get(1).team, st: A.sectors.get(1).status, goal: (A.tasks.get(1) || {}).goal })")
            assert '"team":2' in s1 and '"st":1' in s1 and 'ponownie' in s1, s1
            assert q("!!(A.tasks.get(2) || {}).debrief")
        if name == 'raport':   # po zdarzeniach (przy wolnym komputerze kroki się skracają, więc sprawdzamy dziennik)
            log = q("A.log.map((e) => e.text || '').join('\\n')")
            for w in ['Brak kontaktu: Sokół', 'SOS', 'Apel nr 1', 'Idę na pomoc']: assert w in log, (w, log[-1500:])
        if name == 'szukanie':
            assert q("A.tasks.size") == 3 and q("A.members.get(11).track.length") > 3
    assert not lake, ('ratownik w jeziorze', lake)
    # tylko alarmy ze scenariusza (bez fałszywych „po czasie powrotu” dla numerów ratowników)
    assert q("A.alarms.every((a) => a.kind === 'kontakt' ? a.id === 15 : false)") or q("A.alarms.length === 0"), q("JSON.stringify(A.alarms)")
    c.wait_for_selector('#tourEnd', timeout=30000)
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
