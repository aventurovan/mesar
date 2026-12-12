"""Moduł BSP (drony grupy) w panelu bocznym mapy dowódcy: flota z przeglądami wg DJI, baterie, rejestr, zapis lotu z telemetrii,
książka lotów (pilot z osób w akcji, eksport CSV), misja SAR z sektora (2 drony) i plik KMZ dla DJI Pilot 2. Demo akcji, Full HD."""
import http.server, threading, functools, os, io, zipfile, re
from playwright.sync_api import sync_playwright
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out'); os.makedirs(OUT, exist_ok=True)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8786), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
GL = os.environ.get('BSP_GL', 'true')
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    ctx = b.new_context(viewport={'width': 1920, 'height': 1080}, accept_downloads=True)
    c = ctx.new_page(); c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); indexedDB.deleteDatabase('mesar-bsp'); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.glMap','%s'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}" % GL)
    c.goto('http://127.0.0.1:8786/index.html'); c.wait_for_timeout(800)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()")
    c.wait_for_timeout(9000)
    c.evaluate("[...document.querySelectorAll('[data-go]')].find(x => x.dataset.go === '@mapa' && x.offsetParent).click()"); c.wait_for_timeout(1500)
    c.click('.rail [data-go="bsp"]'); c.wait_for_selector('#bside .bsptabs', timeout=8000)
    def yes():   # w demo okna potwierdzeń bywają zatwierdzane same
        try: c.wait_for_selector('.mdlgb [data-yes]', timeout=1500); c.click('.mdlgb [data-yes]')
        except Exception: pass
        c.wait_for_timeout(400)

    # --- Flota: trzy drony (numer seryjny drona z demo = ten z telemetrii), bateria ---
    c.click('[data-btab="flota"]'); c.wait_for_selector('#bAddAc')
    assert c.evaluate("document.getElementById('bside').getBoundingClientRect().width") > 1000, 'panel Flota nie rozwinięty'
    sn = c.evaluate("import('./js/drones.js').then(m => (m.DR.list.get('D1D0C3M4TD01') || {}).id || '')")
    assert sn, 'demo bez drona DJI'
    for name, model, s in [('BSP-1', 'M4TD', sn), ('BSP-2', 'M4T', '1581F6Q8X24B0001'), ('BSP-3', 'M300', '1ZNBJ7R0010001')]:
        c.click('#bAddAc'); c.fill('#baName', name); c.select_option('#baModel', model); c.fill('#baSn', s); c.click('#baSave'); c.wait_for_timeout(300)
    assert c.locator('.bspac').count() == 3, 'brak kart dronów'
    c.locator('.bspac', has_text='BSP-1').click(); c.wait_for_timeout(300)
    txt = c.inner_text('#bside')
    assert 'GOTOWY' in txt and 'podstawowy' in txt and 'co 200 h lub 6 mies.' in txt, txt[:600]
    assert 'co 500 h lub 12 mies.' in txt, 'śmigła M4TD wg DJI (500 h / 12 mies.)'
    c.click('#bAddBat'); c.fill('#bbName', 'D3-B1'); c.select_option('#bbModel', 'M4TD'); c.fill('#bbHp', '72'); c.click('#bbSave'); c.wait_for_timeout(300)
    assert 'TYLKO SZKOLENIA' in c.inner_text('#bside'), 'bateria z kondycją 72% → tylko szkolenia'
    c.click('[data-bsvc="basic"]'); yes()
    c.click('#bAddEv'); c.click('[data-evt="zdarzenie"]'); c.fill('#bEvTxt', 'Powrót awaryjny po utracie łącza'); c.click('#bEvSave'); c.wait_for_timeout(300)
    t2 = c.inner_text('#bside'); assert 'Przegląd podstawowy' in t2 and 'Powrót awaryjny' in t2, t2[-500:]
    c.screenshot(path=f'{OUT}/bsp_flota.png')

    # --- Na mapie: lot BSP-1 nagrywa się, pilot z osób w akcji; lądowanie kończy lot ---
    c.click('[data-btab="mapa"]'); c.wait_for_timeout(5500)
    assert 'zapis lotu' in c.inner_text('#bside'), c.inner_text('#bside')[:500]
    c.screenshot(path=f'{OUT}/bsp_mapa.png')
    c.evaluate("""async () => { const b = await import('./js/bsp.js'), d = await import('./js/drones.js');
      for (const L of b.B.live.values()) L.start -= 15 * 60e3; d.DR.list.delete('D1D0C3M4TD01'); b.recordTick(); }""")
    c.wait_for_timeout(600)
    fl = c.evaluate("import('./js/bsp.js').then(m => m.flights().map(f => ({ ac: f.ac, n: f.acName, dur: f.dur, tr: f.track.length, a: f.action && f.action.k, src: f.src })))")
    assert fl and fl[0]['n'] == 'BSP-1' and fl[0]['dur'] >= 900 and fl[0]['tr'] >= 2 and fl[0]['a'] == 'cw' and fl[0]['src'] == 'dock', fl

    # --- Loty: wiersz, karta lotu z trasą na mapie, pilot z osób w akcji, CSV ---
    c.click('[data-btab="loty"]'); c.wait_for_selector('tr[data-bfl]')
    c.click('tr[data-bfl]'); c.wait_for_selector('#bspCard:not(.hidden) #bfSave')
    opts = c.evaluate("[...document.querySelectorAll('#bfAct option')].map(o => o.textContent)")
    assert any('ĆWICZENIE' in o for o in opts), opts
    c.screenshot(path=f'{OUT}/bsp_loty.png')
    with c.expect_download() as dl: c.click('#bCsv')
    csv = open(dl.value.path(), encoding='utf-8-sig').read()
    assert 'BSP-1' in csv and 'ĆWICZENIE' in csv and 'auto · Dock 3' in csv, csv[:300]

    # --- Misja: pasy w sektorze, dwa drony, pilot dla M4T, KMZ ---
    c.click('[data-btab="misja"]'); c.wait_for_selector('[data-bdr]')
    assert c.evaluate("document.getElementById('bside').getBoundingClientRect().width") < 500, 'panel Misja za szeroki'
    c.click('[data-bpat="pasy"]'); c.wait_for_timeout(200)
    ids = c.evaluate("[...document.querySelectorAll('[data-bdr]')].map(x => x.dataset.bdr)")
    c.check(f'[data-bdr="{ids[0]}"]'); c.wait_for_timeout(200); c.check(f'[data-bdr="{ids[1]}"]'); c.wait_for_timeout(200)
    if c.locator('[data-bmpil]').count(): c.select_option('[data-bmpil]', index=1)
    c.click('#bPlan'); c.wait_for_selector('[data-bkmz]')
    parts = c.locator('[data-bkmz]').count(); assert parts == 2, f'oczekiwano 2 tras, jest {parts}'
    res = c.inner_text('#bside').lower(); assert 'odstęp pasów' in res and 'bateria' in res, res[-400:]
    c.screenshot(path=f'{OUT}/bsp_misja.png')
    with c.expect_download(timeout=60000) as dl: c.click('[data-bkmz="1"]')
    z = zipfile.ZipFile(io.BytesIO(open(dl.value.path(), 'rb').read()))
    names = z.namelist(); assert names == ['wpmz/template.kml', 'wpmz/waylines.wpml'], names
    wl = z.read('wpmz/waylines.wpml').decode()
    n = wl.count('<Placemark>'); hs = [int(x) for x in re.findall(r'<wpml:executeHeight>(-?\d+)</wpml:executeHeight>', wl)]
    assert n >= 5 and len(hs) == n and min(hs) >= 15, (n, hs[:10])
    assert '<wpml:droneEnumValue>99</wpml:droneEnumValue>' in wl and 'relativeToStartPoint' in wl, 'M4T w WPML'
    assert c.evaluate("import('./js/bsp.js').then(m => m.B.ms.size)") == 1, 'misja nie zapisana'
    # parser logów DJI ładuje się (biblioteka w aplikacji, bez internetu)
    assert c.evaluate("import('./vendor/dji-log-parser.js').then(m => typeof m.DJILog === 'function')"), 'parser logów DJI'
    assert not errs, errs
srv.shutdown(); print('BSP OK')
