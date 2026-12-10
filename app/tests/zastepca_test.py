"""Zastępca dowódcy.
1) Dowódca na telefonie (390×844): pasek Pulpit · Mapa · Obsada · Dziennik · Menu, kafelki z SF9 i końcem akcji;
   nadanie roli zastępcy z Obsady; polecenia zastępcy (ramka POLECENIE): projekt sektora czeka w „Wymaga uwagi”,
   zatwierdzenie robi z niego sektor; prośba o uprawnienie; polecenie bez uprawnienia odrzucone; „Widok komputera”.
2) Ratownik-zastępca: po ramce NADAJ ma Pulpit i Obsadę, rysuje sektor palcem (projekt do dowódcy), kłódki na kafelkach."""
import http.server, threading, functools, os, re
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8857), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(T, 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
FR = "Promise.all([import('./js/sar.js'), import('./js/sarproto.js')]).then(([M, P]) => M.onText('x', P.toText(%s, M.A.action ? { lat: M.A.action.baseLat, lon: M.A.action.baseLon } : null), { via: 'net' }))"
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    # ---------- 1. dowódca na telefonie ----------
    c = b.new_page(viewport={'width': 390, 'height': 844}); c.on('pageerror', lambda e: errs.append(str(e) + (e.stack or '')[:400]))
    c.route(re.compile(r'.*(tile|tiles/|terrarium|WMS|wms|MapServer).*'), lambda x: x.fulfill(status=204))
    c.add_init_script(INIT); c.goto('http://127.0.0.1:8857/index.html'); c.wait_for_timeout(800)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
    c.add_style_tag(content='#toast{display:none!important}')
    q = lambda js: c.evaluate("import('./js/sar.js').then((M) => { const { A, me } = M; return " + js + "; })")
    tabs = c.inner_text('#tabs'); assert all(x in tabs for x in ['Pulpit', 'Mapa', 'Obsada', 'Dziennik', 'Menu']), tabs
    c.click('#tabs [data-go="zpulpit"]'); c.wait_for_timeout(700)
    t = c.inner_text('#app'); assert 'DOWÓDCA' in t and 'Sektor palcem' in t and 'Tryb SF9' in t and 'Zakończ akcję' in t and 'Ekrany TV' in t, t[:600]
    assert c.locator('.ztile.lock').count() == 0, 'dowódca ma kłódkę'
    c.screenshot(path=os.path.join(T, 'out', 'zastepca_dowodca_pulpit.png'))
    c.click('#tabs [data-go="zobsada"]'); c.wait_for_timeout(700)
    dep = int(c.get_attribute('[data-zdep]', 'data-zdep'))
    c.click('[data-zdep="%d"]' % dep); c.wait_for_selector('#pOk'); c.click('#pOk'); c.wait_for_timeout(500)
    assert q("A.deputies.get(%d)" % dep) == 0b111111, q("[...A.deputies]")
    n0 = q("A.sectors.size")
    pts = "[{lat: M.A.action.baseLat + 0.001, lon: M.A.action.baseLon}, {lat: M.A.action.baseLat + 0.001, lon: M.A.action.baseLon + 0.002}, {lat: M.A.action.baseLat + 0.002, lon: M.A.action.baseLon + 0.001}]"
    c.evaluate(FR % ("{ type: P.T.CMDREQ, id: %d, seq: 62001, op: 7, points: %s }" % (dep, pts))); c.wait_for_timeout(400)
    assert q("A.drafts.length") == 1 and q("A.sectors.size") == n0, 'projekt nie czeka'
    c.evaluate(FR % ("{ type: P.T.CMDREQ, id: %d, seq: 62002, op: 8, bit: 8 }" % dep)); c.wait_for_timeout(400)
    assert q("A.permAsks.length") == 1
    c.click('#tabs [data-go="zpulpit"]'); c.wait_for_timeout(700)
    t = c.inner_text('#zattn'); assert 'Projekt sektora' in t and 'prosi o uprawnienie' in t, t
    c.screenshot(path=os.path.join(T, 'out', 'zastepca_do_zatwierdzenia.png'))
    c.click('[data-dfok]'); c.wait_for_timeout(600)
    assert q("A.drafts.length") == 0 and q("A.sectors.size") == n0 + 1, 'projekt nie zatwierdzony'
    c.click('[data-pmok]'); c.wait_for_timeout(500)
    assert q("A.deputies.get(%d)" % dep) == 0b111111 | (1 << 8) and q("A.permAsks.length") == 0
    # polecenie od kogoś, kto nie jest zastępcą — odrzucone
    other = q("[...A.members.values()].find((m) => m.id && m.id !== %d && !A.deputies.has(m.id)).id" % dep)
    c.evaluate(FR % ("{ type: P.T.CMDREQ, id: %d, seq: 62003, op: 5, text: 'test' }" % other)); c.wait_for_timeout(400)
    assert q("A.log.some((e) => e.id === %d && /brak uprawnienia/.test(e.text))" % other), 'brak odmowy'
    # zastępca przydziela zespół — wykonuje dowódca
    no = q("[...A.sectors.keys()].pop()"); tm = q("[...A.teams.keys()][0]")
    c.evaluate(FR % ("{ type: P.T.CMDREQ, id: %d, seq: 62004, op: 2, no: %d, team: %d }" % (dep, no, tm))); c.wait_for_timeout(500)
    assert q("A.sectors.get(%d).team" % no) == tm, 'przydział nie wykonany'
    # Popraw: projekt otwiera się do edycji, zatwierdzenie wysyła poprawiony sektor
    c.evaluate(FR % ("{ type: P.T.CMDREQ, id: %d, seq: 62005, op: 7, points: %s }" % (dep, pts))); c.wait_for_timeout(400)
    n1 = q("A.sectors.size")
    c.click('#tabs [data-go="zpulpit"]'); c.wait_for_timeout(600); c.click('[data-dfed]'); c.wait_for_selector('#zdrawBar'); c.wait_for_timeout(500)
    assert 'Poprawa projektu' in c.inner_text('#zdrawBar') and c.locator('.zpt').count() == 3
    box = c.locator('#map').bounding_box(); c.mouse.click(box['x'] + 60, box['y'] + 140); c.wait_for_timeout(300)
    c.screenshot(path=os.path.join(T, 'out', 'zastepca_popraw.png')); assert '4/10' in c.inner_text('#zdrawBar'), (box, c.inner_text('#zdrawBar'))
    c.screenshot(path=os.path.join(T, 'out', 'zastepca_popraw.png'))
    c.click('#zdOk'); c.wait_for_timeout(700)
    assert q("A.drafts.length") == 0 and q("A.sectors.size") == n1 + 1 and q("[...A.sectors.values()].pop().points.length") == 4, 'poprawiony projekt'
    # usuwanie osoby: bez uprawnienia odmowa, z uprawnieniem (wszystkie) wykonane
    victim = q("[...A.members.values()].find((m) => m.id && m.id !== %d && m.id !== %d).id" % (dep, other))
    c.evaluate(FR % ("{ type: P.T.CMDREQ, id: %d, seq: 62006, op: 9, who: %d }" % (dep, victim))); c.wait_for_timeout(400)
    assert q("A.members.has(%d)" % victim), 'usunięty bez uprawnienia'
    c.evaluate("import('./js/sar.js').then((M) => M.grantDeputy(%d, M.ALL_PERMS))" % dep); c.wait_for_timeout(300)
    c.evaluate(FR % ("{ type: P.T.CMDREQ, id: %d, seq: 62007, op: 9, who: %d }" % (dep, victim))); c.wait_for_timeout(600)
    assert not q("A.members.has(%d)" % victim), 'nie usunięty'
    # zatwierdzenie przez zastępcę dotyczy wskazanej osoby, nie nadawcy
    c.evaluate(FR % ("{ type: P.T.CMDREQ, id: %d, seq: 62011, op: 1, who: 41 }" % dep)); c.wait_for_timeout(500)
    assert q("A.approved.has(41)"), 'zatwierdzenie 41'
    # SF9 z uprawnieniem
    c.evaluate(FR % ("{ type: P.T.CMDREQ, id: %d, seq: 62009, op: 10, preset: 1 }" % dep)); c.wait_for_timeout(11000)
    assert q("A.preset") == 1, 'SF9 od zastępcy'
    c.evaluate(FR % ("{ type: P.T.CMDREQ, id: %d, seq: 62010, op: 10, preset: 0 }" % dep)); c.wait_for_timeout(11000)
    assert q("A.preset") == 0
    # Widok komputera i powrót
    c.click('#tabs [data-go="zpulpit"]'); c.wait_for_timeout(600); c.click('[data-zt="desk"]'); c.wait_for_timeout(900)
    assert c.locator('.dtabs').first.is_visible() and not c.locator('#tabs').is_visible(), 'widok komputera'
    c.click('#phViewBtn'); c.wait_for_timeout(700); assert 'DOWÓDCA' in c.inner_text('#app')
    # dziennik diagnostyczny: ramki odebrane i wysłane, polecenia, stan
    import json
    lines = [json.loads(x) for x in c.evaluate("import('./js/diag.js').then((D) => D.diagText({ test: 1 }))").strip().split('\n')]
    ks = {x['k'] for x in lines}
    assert lines[0]['k'] == 'hdr' and {'rx', 'tx', 'op', 'dz', 'nav', 'st'} <= ks, ks
    assert any(x['k'] == 'rx' and x.get('ty') == 'CMDREQ' and x.get('op') == 7 for x in lines) and any(x['k'] == 'tx' and x.get('ty') == 'GRANT' for x in lines)
    c.click('#tabs [data-go="zmenu"]'); c.wait_for_timeout(500); c.click('[data-go="ustawienia"]'); c.wait_for_timeout(800)
    assert 'DZIENNIK DIAGNOSTYCZNY' in c.inner_text('#app').upper() and c.query_selector('#diagSave')
    c.close()
    # ---------- 2. ratownik-zastępca ----------
    r = b.new_page(viewport={'width': 390, 'height': 844}); r.on('pageerror', lambda e: errs.append(str(e) + (e.stack or '')[:400])); r.on('dialog', lambda d: d.accept())
    r.route(re.compile(r'.*(tile|tiles/|terrarium).*'), lambda x: x.fulfill(status=204))
    r.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','37'); localStorage.setItem('mesar.screen','\"start\"');}")
    r.goto('http://127.0.0.1:8857/index.html'); r.wait_for_timeout(600)
    r.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); r.wait_for_selector('#joinBtn', timeout=8000); r.click('#joinBtn')
    r.wait_for_function("(localStorage.getItem('mesar.myApproval') || '').includes('4821')", timeout=25000); r.wait_for_timeout(2000)
    r.add_style_tag(content='#toast{display:none!important}')
    rq = lambda js: r.evaluate("import('./js/sar.js').then((M) => { const { A, me } = M; return " + js + "; })")
    assert 'Pulpit' not in r.inner_text('#tabs')
    r.evaluate(FR % "{ type: P.T.GRANT, id: 0, seq: 63001, target: 37, perms: 0b111111 }"); r.wait_for_timeout(700)
    assert rq("A.myPerms") == 0b111111 and 'Pulpit' in r.inner_text('#tabs') and 'Obsada' in r.inner_text('#tabs'), r.inner_text('#tabs')
    r.click('#tabs [data-go="zpulpit"]'); r.wait_for_timeout(700)
    t = r.inner_text('#app'); assert 'ZASTĘPCA' in t and 'projekt dla dowódcy' in t and 'Tryb SF9' not in t and 'Zakończ akcję' not in t, t[:600]
    r.click('[data-zt="rysuj"]'); r.wait_for_selector('#zdrawBar'); r.wait_for_timeout(800)
    box = r.locator('#map').bounding_box()
    for dx, dy in [(-60, -60), (60, -60), (0, 50)]:
        r.mouse.click(box['x'] + box['width'] / 2 + dx, box['y'] + box['height'] / 2 + dy); r.wait_for_timeout(250)
    assert '3/10' in r.inner_text('#zdrawBar'), r.inner_text('#zdrawBar')
    r.screenshot(path=os.path.join(T, 'out', 'zastepca_rysowanie.png'))
    r.click('#zdOk'); r.wait_for_timeout(800)
    assert r.locator('#zdrawBar').count() == 0 and rq("A.log.some((e) => /Do dowódcy: projekt sektora \\(3/.test(e.text))"), 'projekt nie wysłany'
    # mniej uprawnień: kłódki
    r.evaluate(FR % "{ type: P.T.GRANT, id: 0, seq: 63002, target: 37, perms: 0b100001 }"); r.wait_for_timeout(500)
    r.click('#tabs [data-go="zpulpit"]'); r.wait_for_timeout(700)
    assert r.locator('.ztile.lock').count() == 3, r.locator('.ztile.lock').count()   # zadanie, wiadomość, apel
    r.screenshot(path=os.path.join(T, 'out', 'zastepca_pulpit.png'))
    # pełne uprawnienia: kafelki SF9 i koniec akcji, przycisk Usuń w Obsadzie
    r.evaluate(FR % "{ type: P.T.GRANT, id: 0, seq: 63004, target: 37, perms: 0b1111111111 }"); r.wait_for_timeout(500)
    r.click('#tabs [data-go="zpulpit"]'); r.wait_for_timeout(600)
    assert r.locator('[data-zt="sf9"]').count() == 1 and r.locator('[data-zt="end"]').count() == 1 and r.locator('.ztile.lock').count() == 0
    r.click('#tabs [data-go="zobsada"]'); r.wait_for_timeout(600); assert r.locator('[data-zrm]').count() > 0
    r.evaluate(FR % "{ type: P.T.GRANT, id: 0, seq: 63005, target: 37, perms: 0b100001 }"); r.wait_for_timeout(500)
    r.click('#tabs [data-go="zobsada"]'); r.wait_for_timeout(600); assert 'W AKCJI' in r.inner_text('#app').upper(), (r.inner_text('#app')[:400], errs)
    # odebranie roli: wraca zwykły pasek
    r.evaluate(FR % "{ type: P.T.GRANT, id: 0, seq: 63003, target: 37, perms: 0 }"); r.wait_for_timeout(700)
    assert 'Pulpit' not in r.inner_text('#tabs') and 'Meldunki' in r.inner_text('#tabs')
    assert not errs, errs
    b.close()
srv.shutdown(); print('ZASTĘPCA OK')
