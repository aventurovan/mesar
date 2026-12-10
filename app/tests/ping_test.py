"""Ping radia ratownika w zakładce Łączność (odpowiedź PONG tylko radiem), puls wozu; ratownik: chip „Łączność R I”.
Dawniej: pomiar płynności mapy 3D (dowódca, demo Bielska): klatki na sekundę podczas obrotu kamery, długie zadania JS,
liczba tworzonych elementów strony (znaczniki). Uruchom przed i po zmianie: python3 tests/perf_3d.py [etykieta]"""
import http.server, threading, functools, os, re, sys, json
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8851), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(T, 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
INIT = INIT.replace("localStorage.clear();", "localStorage.clear(); localStorage.setItem('mesar.glMap','true'); localStorage.setItem('mesar.theme', '\"noc\"'); ")
with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    c = br.new_page(viewport={'width': 1920, 'height': 1080}); errs = []
    c.on('pageerror', lambda e: errs.append(str(e) + ' ' + (e.stack or '')[:600]))
    c.route(re.compile(r'.*(tile|WMS|wms|terrarium|MapServer|tiles/).*'), lambda r: r.fulfill(status=204))
    c.add_init_script(INIT); c.goto('http://127.0.0.1:8851/index.html'); c.wait_for_timeout(800)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
    c.click('[data-go="@mapa"]'); c.wait_for_timeout(1500)
    c.click('[data-go="lacznosc"]'); c.wait_for_timeout(800)
    assert c.query_selector('#pingAll') and c.query_selector('[data-ping]') and c.query_selector('[data-beat="2"].acc'), 'brak przycisków'
    id0 = int(c.get_attribute('[data-ping]', 'data-ping'))
    c.evaluate("import('./js/sar.js').then((M) => M.ping(%d))" % id0); c.wait_for_timeout(300)
    nonce = c.evaluate("import('./js/sar.js').then((M) => M.A.members.get(%d).ping.nonce)" % id0)
    st = c.evaluate("import('./js/sar.js').then((M) => M.A.members.get(%d).ping.state)" % id0)
    assert st == 'wait', st
    # PONG przez internet NIE liczy się (to nie jest sprawdzenie radia)
    c.evaluate("""Promise.all([import('./js/sar.js'), import('./js/sarproto.js')]).then(([M, P]) => M.onText('x', P.toText({ type: P.T.PONG, id: %d, seq: 60001, nonce: %d, snr: -3, bat: 70 }, null), { via: 'net' }))""" % (id0, nonce)); c.wait_for_timeout(200)
    assert c.evaluate("import('./js/sar.js').then((M) => M.A.members.get(%d).ping.state)" % id0) == 'wait'
    c.evaluate("""Promise.all([import('./js/sar.js'), import('./js/sarproto.js')]).then(([M, P]) => M.onText('x', P.toText({ type: P.T.PONG, id: %d, seq: 60002, nonce: %d, snr: -3, bat: 70 }, null), { via: 'radio', snr: 5.5, hops: 2 }))""" % (id0, nonce)); c.wait_for_timeout(1200)
    p = c.evaluate("import('./js/sar.js').then((M) => M.A.members.get(%d).ping)" % id0)
    assert p['state'] == 'ok' and p['snrUp'] == -3 and p['snrDown'] == 5.5 and p['hops'] == 2, p
    c.evaluate("window.dispatchEvent(new Event('resize'))"); c.wait_for_timeout(1500)
    c.screenshot(path='/tmp/ping.png')
    # tryb awaryjny SF9: 3 ramki PRZEŁĄCZ PRESET, po ok. 10 s stan SF9 i czerwony chip w nagłówku
    c.evaluate("import('./js/sar.js').then((M) => M.switchPreset(1))"); c.wait_for_timeout(11500)
    assert c.evaluate("import('./js/sar.js').then((M) => M.A.preset)") == 1
    c.evaluate("window.dispatchEvent(new Event('resize'))"); c.wait_for_timeout(800)
    assert 'SF9' in c.inner_text('#hdrChips') and 'Wróć na SF6' in c.inner_text('#sf9Btn'), c.inner_text('#hdrChips')
    assert not errs, errs
    print('OK ping radia', p)
