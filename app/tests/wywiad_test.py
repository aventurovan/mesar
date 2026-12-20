"""Wywiad 14.12.2026: pytania wg kategorii, ostrzeżenie o ryzyku samobójstwa, pierścienie Grampian (płeć, transport),
kategoria Depresja, miejsca z wywiadu → Cele, nazwy sektorów z rodzajem (A/Q/DRON/P/W). Demo akcji, Full HD."""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(__file__); WWW = os.path.join(HERE, '..', 'www'); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8796), functools.partial(Q, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    c = b.new_page(viewport={'width': 1920, 'height': 1080}); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
    c.goto('http://127.0.0.1:8796/index.html'); c.wait_for_timeout(800)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()")
    c.wait_for_timeout(8000)
    # nazwy sektorów w demo: A-01, Q-01, P-01, DRON-01
    labs = c.evaluate("import('./js/sar.js').then(s => [...s.A.sectors.values()].map(x => x.cls))")
    c.evaluate("[...document.querySelectorAll('[data-go]')].find(x => x.dataset.go === 'wywiad' && x.offsetParent).click()"); c.wait_for_timeout(1000)
    t = c.inner_text('#wywQ')
    assert 'pytania do wywiadu' in t.lower() and 'Jaki okres życia' in t and 'Oceń ryzyko samobójstwa' in t, t[:600]
    c.select_option('#w_plec', 'M'); c.wait_for_timeout(300); c.select_option('#w_transport', 'pieszo'); c.wait_for_timeout(400)
    rs = c.inner_text('#ringSrc'); assert 'Grampian (mężczyzna, pieszo)' in rs, rs
    assert '1,6 km' in c.inner_text('.rings'), c.inner_text('.rings')
    c.fill('#wq_okres', 'lata 70., praca w hucie'); c.wait_for_timeout(200)
    assert 'odpowiedzi 1/' in c.inner_text('#wqCount')
    # miejsce z wywiadu ze współrzędnych → cel
    c.select_option('#wpTyp', 'dom'); c.fill('#lkpQ', '49.7812 18.9712'); c.click('#wpGo'); c.wait_for_timeout(600)
    assert 'Dom' in c.inner_text('#wyPlaces') and 'od PLS' in c.inner_text('#wyPlaces'), c.inner_text('#wyPlaces')[-600:]
    own = c.evaluate("JSON.parse(localStorage.getItem('mesar.celeOwn')||'[]')"); assert any(x['id'].startswith('wyw:') and x.get('wyw') for x in own), own
    c.screenshot(path=f'{OUT}/wywiad_pytania.png')
    # depresja: kategoria i pytania
    c.click('[data-prof="depresja"]'); c.wait_for_timeout(500)
    t = c.inner_text('#wywQ'); assert 'mówił albo pisał o śmierci' in t and 'Oceń ryzyko samobójstwa' in t, t[:500]
    c.click('[data-prof="demencja"]'); c.wait_for_timeout(400)
    # Cele: miejsce z wywiadu na liście
    c.evaluate("[...document.querySelectorAll('[data-go]')].find(x => x.dataset.go === '@mapa' && x.offsetParent).click()"); c.wait_for_timeout(1200)
    c.click('.rail [data-go="cele"]'); c.wait_for_timeout(800)
    side = c.inner_text('#side'); assert 'Dom' in side and 'wywiad' in side, side[-500:]
    # usunięcie w wywiadzie zdejmuje cel
    c.evaluate("[...document.querySelectorAll('[data-go]')].find(x => x.dataset.go === 'wywiad' && x.offsetParent).click()"); c.wait_for_timeout(800)
    c.click('[data-wpdel]'); c.wait_for_timeout(400)
    own = c.evaluate("JSON.parse(localStorage.getItem('mesar.celeOwn')||'[]')"); assert not any(x['id'].startswith('wyw:') for x in own), own
    # zmiana rodzaju sektora w oknie sektora
    c.evaluate("[...document.querySelectorAll('[data-go]')].find(x => x.dataset.go === '@mapa' && x.offsetParent).click()"); c.wait_for_timeout(1200)
    nm = c.evaluate("""import('./js/sar.js').then(async (s) => { const x = [...s.A.sectors.values()][0]; await s.sendSector({ ...x, cls: 5, cn: 0 }); return [x.no, s.A.sectors.get(x.no).cls, s.A.sectors.get(x.no).cn]; })""")
    assert nm[1] == 5 and nm[2] >= 1, nm
    secs = c.evaluate("import('./js/sar.js').then(s => [...s.A.sectors.values()].map(x => [x.no, x.cls, x.cn]))")
    print('WYWIAD OK', labs, secs, errs[:3])
    assert not errs, errs
    b.close()
srv.shutdown()
