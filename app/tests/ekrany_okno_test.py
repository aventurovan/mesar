"""Ekrany sztabowe — drugie okno (bez internetu): demo akcji u dowódcy, trzy widoki ekranu w tej samej przeglądarce.
Sprawdza też, że na ekranie nie ma imion ani danych z wywiadu, oraz pomiar powierzchni na mapie dowódcy."""
import http.server, threading, functools, os, json
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8779), functools.partial(Q, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); errs = []
    ctx = b.new_context(viewport={'width': 1280, 'height': 800})
    c = ctx.new_page(); c.on('pageerror', lambda e: errs.append('cmd ' + str(e)))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');}")
    c.goto('http://127.0.0.1:8779/index.html'); c.wait_for_timeout(600)
    # pomiar powierzchni (przed demo — pusta mapa)
    c.evaluate("localStorage.setItem('mesar.dtab','\"mapa\"')"); c.reload(); c.wait_for_timeout(1200)
    c.click('[data-mt="mapa:measBtn"]'); c.click('[data-meas="1"]')
    m = c.locator('#map').bounding_box()
    for dx, dy in [(300, 200), (500, 210), (520, 400), (310, 380)]: c.mouse.click(m['x'] + dx, m['y'] + dy); c.wait_for_timeout(150)
    ha = c.inner_text('#measHa'); assert ('ha' in ha or 'm²' in ha), ha
    c.screenshot(path=f'{OUT}/pomiar_pow.png')
    c.click('#measX')
    c.click('[data-go=ustawienia]') if c.locator('.dhead [data-go=ustawienia]').count() == 0 else c.click('.dhead [data-go=ustawienia]')
    c.wait_for_timeout(500); c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
    # zespoły → karta ekranów
    c.click('[data-go=zespoly]'); c.wait_for_timeout(16000)
    c.click('#zTools'); assert c.locator('.zmenu [data-ext=ekr]').count() == 1; c.click('#zTools')
    secret = c.evaluate("JSON.parse(localStorage.getItem('mesar.roster')||'{}')")
    c.click('#zTools'); c.click('.zmenu [data-ext=ekr]'); c.wait_for_timeout(300)
    with ctx.expect_page() as pi: c.click('[data-scrwin="tablica"]')
    e = pi.value; e.on('pageerror', lambda x: errs.append('ekran ' + str(x)))
    e.set_viewport_size({'width': 1920, 'height': 1080})
    e.wait_for_selector('.tile', timeout=20000); e.wait_for_timeout(2500)
    t = e.inner_text('#root')
    assert 'DEMO' in t.upper() and 'w terenie' in t.lower(), t[:300]
    names = [v for k, v in secret.items() if k != '0' and v and len(v) > 3]
    leak = [n for n in names if n in t]
    assert not leak, 'imiona na ekranie: %s' % leak
    e.screenshot(path=f'{OUT}/ekran_tablica.png')
    e.keyboard.press('2'); e.wait_for_selector('.leaflet-container, .maplibregl-map'); e.wait_for_timeout(3500)
    gl = e.locator('#map.maplibregl-map').count() == 1   # ekran sztabu na MapLibre (WebGL), inaczej Leaflet
    if gl:
        assert e.locator('#map .maplibregl-marker').count() > 3, 'brak znaczników na mapie ekranu'
        e.evaluate("document.querySelector('#ctl [data-d3]').click()"); e.wait_for_timeout(1500); assert e.locator('#ctl [data-d3].on').count() == 1; e.screenshot(path=f'{OUT}/ekran_mapa_3d.png'); e.evaluate("document.querySelector('#ctl [data-d3]').click()"); e.wait_for_timeout(600)
    e.screenshot(path=f'{OUT}/ekran_mapa.png')
    assert e.locator('#ctl [data-role]').count() == 2, 'ekran Łączność ma nie być udostępniany'
    # Łączność — osobna zakładka tylko u dowódcy
    c.click('[data-go=lacznosc]'); c.wait_for_selector('.tbl'); c.wait_for_timeout(500)
    assert 'ratownicy w sieci' in c.inner_text('#app').lower()
    c.screenshot(path=f'{OUT}/dowodca_lacznosc.png'); c.click('[data-go=zespoly]')
    # czekamy na SOS w demo → zbliżenie na mapie
    e.keyboard.press('2'); e.wait_for_selector('#sosBox:not(.hidden)', timeout=80000); e.wait_for_timeout(2000)
    e.screenshot(path=f'{OUT}/ekran_mapa_sos.png')
    e.keyboard.press('1'); e.wait_for_selector('.tile.sos', timeout=5000); e.screenshot(path=f'{OUT}/ekran_tablica_sos.png')
    # koniec demo → ekran pokazuje koniec
    c.click('[data-go=ustawienia]') if c.locator('.dhead [data-go=ustawienia]').count() == 0 else c.click('.dhead [data-go=ustawienia]')
    c.wait_for_timeout(400); c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(3000)
    assert ('zakończona' in e.inner_text('#root').lower()) or ('brak aktywnej akcji' in e.inner_text('#root').lower()), e.inner_text('#root')[:200]
    assert not [x for x in errs if 'leaflet_pos' not in x], errs
    b.close()
srv.shutdown(); print('EKRANY OKNO OK')
