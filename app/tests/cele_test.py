"""Cele (13.12.2026; 21.12.2026: po dodaniu celu od razu okno nazwy → Enter wysyła zespołom jako punkt): własny cel → „Zadanie: sprawdź cel” → punkt „Cel do sprawdzenia” (rodzaj 8) powiązany z celem;
usunięcie celu pyta o punkt (Usuń też punkt / Zostaw punkt); usunięcie punktu w Zespołach zdejmuje powiązanie; przyciski na dotyku ≥ 48×76 px."""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(__file__); WWW = os.path.join(HERE, '..', 'www'); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8791), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    ctx = b.new_context(viewport={'width': 1180, 'height': 820}, has_touch=True, is_mobile=False)
    c = ctx.new_page(); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
    c.goto('http://127.0.0.1:8791/index.html'); c.wait_for_timeout(800)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()")
    c.wait_for_timeout(1500)
    c.wait_for_timeout(6000)
    c.evaluate("[...document.querySelectorAll('[data-go]')].find(x => x.dataset.go === '@mapa' && x.offsetParent).click()"); c.wait_for_timeout(1500)
    c.screenshot(path=f'{OUT}/cele_start.png'); c.click('.rail [data-go="cele"]'); c.wait_for_timeout(1200)
    # przyciski narzędzi na dotyku
    sz = c.evaluate("[...document.querySelectorAll('#mtools .btn')].filter(x => x.offsetParent).map(x => { const r = x.getBoundingClientRect(); return [x.textContent.trim(), Math.round(r.width), Math.round(r.height)] })")
    assert sz and all(w >= 75 and h >= 47 for _, w, h in sz), sz
    # własny cel: przycisk „Cel” i dotknięcie mapy
    c.evaluate("document.querySelector('#mtools [data-mt=\"cele:celAddBtn\"]').click()"); c.wait_for_timeout(400)
    box = c.locator('#map').bounding_box(); c.mouse.click(box['x'] + box['width'] * 0.15, box['y'] + box['height'] * 0.55); c.wait_for_timeout(1200)
    assert c.locator('#ptName').count() == 1, 'po dodaniu celu ma się od razu otworzyć okno nazwy'
    assert c.evaluate("document.activeElement && document.activeElement.id") == 'ptName', 'kursor w polu nazwy'
    assert 'on' in c.locator('[data-pk="8"]').get_attribute('class'), 'punkt z celu powinien mieć rodzaj Cel do sprawdzenia'
    c.keyboard.type('Altana'); c.keyboard.press('Enter'); c.wait_for_timeout(1500)
    assert c.locator('#ptName').count() == 0, 'Enter zapisuje i zamyka okno'
    assert c.evaluate("import('./js/sar.js').then(m => [...m.A.points.values()].some(p => p.kind === 8 && p.name === 'Altana'))"), 'punkt Altana u zespołów'
    side = c.inner_text('#lpanel, .dcol.r.pl') if c.query_selector('.dcol.r.pl') else c.inner_text('body')
    assert 'Wysłany zespołom jako punkt' in side, side[:600]
    assert 'u zespołów' in side
    assert 'Altana' in side, 'cel przyjmuje nazwę z okna'
    n = c.evaluate("import('./js/sar.js').then(m => [...m.A.points.values()].filter(p => p.kind === 8).length)"); assert n == 1, n
    c.screenshot(path=f'{OUT}/cele_powiazanie.png')
    # usuń cel → pytanie; „Zostaw punkt”
    c.evaluate('window.__mesarRealDialog = true')
    c.click('#celDel'); c.wait_for_selector('#mdlg'); txt = c.inner_text('#mdlg'); assert 'Usunąć też punkt' in txt and 'Zostaw punkt' in txt, txt
    c.screenshot(path=f'{OUT}/cele_pytanie.png')
    c.click('#mdlg [data-no]'); c.wait_for_timeout(800)
    n = c.evaluate("import('./js/sar.js').then(m => [...m.A.points.values()].filter(p => p.kind === 8).length)"); assert n == 1, ('punkt powinien zostać', n)
    # drugi cel → wysłany → usunięcie z punktem
    c.evaluate("document.querySelector('#mtools [data-mt=\"cele:celAddBtn\"]').click()"); c.wait_for_timeout(400)
    c.mouse.click(box['x'] + box['width'] * 0.22, box['y'] + box['height'] * 0.8); c.wait_for_timeout(1200)
    c.click('#ptSave'); c.wait_for_timeout(1200)
    c.click('#celDel'); c.wait_for_selector('#mdlg'); c.click('#mdlg [data-yes]'); c.wait_for_timeout(1200)
    n = c.evaluate("import('./js/sar.js').then(m => [...m.A.points.values()].filter(p => p.kind === 8).length)"); assert n == 1, ('punkt drugiego celu powinien zniknąć', n)
    # trzeci cel: punkt usunięty w Zespołach → cel traci dopisek
    c.evaluate("document.querySelector('#mtools [data-mt=\"cele:celAddBtn\"]').click()"); c.wait_for_timeout(400)
    c.mouse.click(box['x'] + box['width'] * 0.3, box['y'] + box['height'] * 0.9); c.wait_for_timeout(1200)
    c.click('#ptSave'); c.wait_for_timeout(1200)
    c.click('#celPtEdit'); c.wait_for_selector('#ptDel'); c.click('#ptDel'); c.wait_for_timeout(1200)
    if c.query_selector('#mdlg [data-yes]'): c.click('#mdlg [data-yes]'); c.wait_for_timeout(800)
    assert c.locator('#celPoint').count() == 1, 'po usunięciu punktu cel powinien znów dać się wysłać'
    # czwarty cel: okno zamknięte bez zapisu → cel zostaje tylko u dowódcy, można wysłać później
    n0 = c.evaluate("import('./js/sar.js').then(m => m.A.points.size)")
    c.evaluate("document.querySelector('#mtools [data-mt=\"cele:celAddBtn\"]').click()"); c.wait_for_timeout(400)
    c.mouse.click(box['x'] + box['width'] * 0.4, box['y'] + box['height'] * 0.7); c.wait_for_timeout(1200)
    c.click('.sheetbox [data-x]'); c.wait_for_timeout(800)
    assert c.evaluate("import('./js/sar.js').then(m => m.A.points.size)") == n0 and c.locator('#celPoint').count() == 1
    assert not errs, errs
    b.close()
print('CELE OK', sz[:3])
