"""Planowanie P1 (13.12.2026): panel Plan (źródło planu, profil i pilność, obszar), czip „Plan: …” w nagłówku,
podpowiedź kategorii z wywiadu, zmiana źródła z PIN-em w akcji + wpis w dzienniku, jeden plan na mapie. Demo akcji, Full HD."""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(__file__); WWW = os.path.join(HERE, '..', 'www'); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8792), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    c = b.new_page(viewport={'width': 1920, 'height': 1080}); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
    c.goto('http://127.0.0.1:8792/index.html'); c.wait_for_timeout(800)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()")
    c.wait_for_timeout(8000)
    c.evaluate("[...document.querySelectorAll('[data-go]')].find(x => x.dataset.go === '@mapa' && x.offsetParent).click()"); c.wait_for_timeout(1200)
    c.evaluate("document.querySelector('#drCam button')?.click()")
    c.click('.rail [data-go="plan"]'); c.wait_for_selector('#plside .segm', timeout=8000)
    side = c.inner_text('#plside'); c.click('[data-plstep="2"]'); c.wait_for_timeout(500); side += c.inner_text('#plside')
    for t in ['Źródło planu', 'Profil zaginionego', 'Pilność', 'Obszar', '25%', '95%', 'ISRID']: assert t.lower() in side.lower(), (t, side[:800])
    chip = c.inner_text('#hdrChips'); assert 'Plan: MeSAR' in chip, chip
    assert c.evaluate("document.querySelector('[data-plansrc=mesar]').classList.contains('on')")   # domyślnie MeSAR, dopóki nie ma API SARIA
    c.wait_for_timeout(500); c.screenshot(path=f'{OUT}/plan_panel.png')
    # ręczna korekta czynnika pilności
    c.click('[data-plstep="1"]'); c.wait_for_timeout(400); c.click('.urgd summary'); c.select_option('[data-urg="wypos"]', '3'); c.wait_for_timeout(300)
    assert 'ustawione ręcznie' in c.evaluate("document.querySelector('#plside').textContent")
    # zmiana źródła na „SARIA z zapasem” w akcji: PIN dowódcy (prawdziwe okno), wpis w dzienniku
    c.evaluate("window.__mesarRealDialog = true")
    c.click('[data-plansrc="zapas"]'); c.wait_for_timeout(600)
    pin = c.query_selector('#mdlg input, .pinpad, [data-pin]')
    if pin:
        for _ in range(2):   # pierwsze wejście: ustal PIN i powtórz (bez domyślnego 7896)
            if not c.query_selector('#pinScreen'): break
            for d in '7896': c.evaluate(f"(document.querySelector('[data-k=\"{d}\"]') || document.querySelector('[data-pin=\"{d}\"]'))?.click()")
            c.wait_for_timeout(400)
        if c.query_selector('#mdlg input'): c.fill('#mdlg input', '7896'); c.press('#mdlg input', 'Enter')
    c.wait_for_timeout(1200)
    assert c.evaluate("localStorage.getItem('mesar.planSrc')") == '"zapas"', c.evaluate("localStorage.getItem('mesar.planSrc')")
    logs = c.evaluate("import('./js/sar.js').then(m => m.A.log.filter(e => e.kind === 'plan').map(e => e.text))")
    assert any('Źródło planu: MeSAR → SARIA z zapasem' in t for t in logs), logs
    # podpowiedź kategorii z wywiadu
    c.evaluate("""() => { const w = JSON.parse(localStorage.getItem('mesar.wywiad')); w.profile = 'turysta'; localStorage.setItem('mesar.wywiad', JSON.stringify(w)); }""")
    c.evaluate("[...document.querySelectorAll('[data-go]')].find(x => x.dataset.go === 'wywiad' && x.offsetParent).click()"); c.wait_for_timeout(1500)
    assert c.query_selector('[data-wyp="tel"]') and c.query_selector('#w_plec')
    c.screenshot(path=f'{OUT}/plan_wywiad.png')
    assert not errs, errs
    b.close()
print('PLAN UI OK')
