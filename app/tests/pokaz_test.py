"""POKAZ 10 min (dowódca, Full HD): akcja, symulowana obsada w trzech kierunkach, dron, znaleziska, SOS, odnalezienie.
Czas przewijany (show.t0) — test trwa ok. 1 min. Zrzuty: out/pokaz_*.png"""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8861), functools.partial(Q, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 1920, 'height': 1080}); c.on('pageerror', lambda e: errs.append(str(e) + (e.stack or '')[:300]))
    c.on('dialog', lambda d: d.accept())
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
    c.goto('http://127.0.0.1:8861/index.html'); c.wait_for_timeout(700)
    c.evaluate("(document.querySelector('#showBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#showBtn'))).click()"); c.wait_for_timeout(1500)
    for btn in c.locator('#confirm button, .confbox button').all():
        if 'Tak' in btn.inner_text() or 'Dalej' in btn.inner_text() or 'OK' in btn.inner_text(): btn.click(); break
    c.wait_for_timeout(12000)
    q = lambda js: c.evaluate("Promise.all([import('./js/sar.js'), import('./js/demo.js')]).then(([M, D]) => { const { A } = M; return " + js + "; })")
    assert q("A.action && A.action.name") == 'POKAZ — poszukiwania', q("A.action")
    assert q("A.sectors.size") == 4 and q("A.teams.size") >= 3 and q("A.tasks.size") == 3, (q("A.sectors.size"), q("A.teams.size"), q("A.tasks.size"))
    assert c.locator('#showBar').count() == 1
    c.add_style_tag(content='#toast{display:none!important}')
    def jump(s):
        c.evaluate(f"import('./js/demo.js').then((D) => {{ D.show.t0 = Date.now() - {s} * 1000; }})"); c.wait_for_timeout(7000)
    jump(100); c.screenshot(path=f'{OUT}/pokaz_1_ruch.png')
    pos = q("[11, 14, 16].map((i) => { const m = A.members.get(i); return m && [m.lat, m.lon]; })")
    base = q("[A.action.baseLat, A.action.baseLon]")
    assert pos[0][0] > base[0] and pos[1][1] > base[1] and pos[2][1] < base[1], ('kierunki', pos, base)   # N, E, W
    assert q("A.log.some((e) => /ślady/.test(e.text || ''))"), 'brak znaleziska'
    jump(360); c.screenshot(path=f'{OUT}/pokaz_2_sos.png')
    assert q("!!(A.members.get(11) || {}).sos"), 'brak SOS'
    jump(515); c.screenshot(path=f'{OUT}/pokaz_3_odnalezienie.png')
    assert q("A.log.some((e) => /ODNALEZIONO/.test(e.text || ''))"), 'brak odnalezienia'
    jump(605); assert 'Koniec' in c.inner_text('#showBar')
    c.click('#showStop'); c.wait_for_timeout(1500)
    assert q("!A.action") and c.locator('#showBar').count() == 0, 'pokaz nie zakończony'
    assert not errs, errs
    b.close()
srv.shutdown(); print('POKAZ OK')
