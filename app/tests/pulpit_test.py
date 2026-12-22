"""Pulpit dowódcy: własny układ okien — zakładka w górnym menu, okna z danymi akcji, tryb edycji (lista okien, dodawanie
kliknięciem i przeciągnięciem, przestawianie, zmiana rozmiaru rogiem, usuwanie), kilka pulpitów, zapis w urządzeniu."""
import http.server, threading, functools, os, re, json
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8804), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(T, 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
kinds = lambda c: c.evaluate("[...document.querySelectorAll('.pwin')].map((x) => x.dataset.pk)")
saved = lambda c: json.loads(c.evaluate("localStorage.getItem('mesar.pulpity')"))
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 1600, 'height': 950}); c.on('pageerror', lambda e: errs.append(str(e))); c.on('dialog', lambda d: d.accept())
    c.add_init_script(INIT)
    c.goto('http://127.0.0.1:8804/index.html'); c.wait_for_timeout(600)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(9000)
    c.click('.dtabs [data-go=pulpit]'); c.wait_for_timeout(1200)
    assert c.locator('.dtabs [data-go=pulpit].on').count() == 1
    k0 = kinds(c); assert k0[:3] == ['liczniki', 'minimapa', 'zespoly'] and len(k0) == 8, k0
    # okna mają dane z akcji demo
    assert int(c.locator('.pkpi b').first.inner_text()) > 0
    assert c.locator('[data-pk=zespoly] [data-tmcard]').count() > 0 and c.locator('[data-pk=dziennik] .lg').count() > 0
    assert c.locator('[data-pk=sektory] tbody tr').count() > 0 and 'Pokrycie śladem' in c.locator('[data-pk=sektory]').inner_text()
    assert c.locator('#pmap .leaflet-pane, #pmap .maplibregl-canvas').count() > 0 and c.locator('#pmap .leaflet-marker-icon').count() > 0   # stara albo nowa mapa
    txt = c.locator('.pgrid').inner_text(); assert 'POD' not in txt and 'POA' not in txt
    # mini-mapa ma to samo co mapa akcji: punkty (Sztab, Dom…) i ludzi, nie tylko sektory
    pm = c.locator('#pmap').inner_text(); assert 'Sztab' in pm and 'A-01' in pm, pm
    assert c.locator('#pmap .leaflet-marker-icon').count() >= 8, c.locator('#pmap .leaflet-marker-icon').count()
    # szeroki ekran: nazwy pulpitów i „Edytuj układ” są w nagłówku, osobnego paska nie ma
    assert c.locator('.dhead [data-psel]').count() == 1 and c.locator('.dhead #pNew').count() == 1 and c.locator('.dhead #pEditBtn').count() == 1 and c.locator('.ppbar').count() == 0
    hb = c.locator('.dhead .ppick').bounding_box(); ch = c.locator('#hdrChips').bounding_box(); assert hb['x'] + hb['width'] <= ch['x'], (hb, ch)
    # odświeżanie danych nie przebudowuje układu (mini-mapa zostaje ta sama)
    c.evaluate("document.querySelector('#pmap').dataset.mark = '1'"); c.wait_for_timeout(4000)
    assert c.evaluate("document.querySelector('#pmap').dataset.mark") == '1'
    # skrót z okna do całej strony
    c.click('[data-pk=dziennik] header [data-go]'); c.wait_for_timeout(600); assert c.locator('.dtabs [data-go=dziennik].on').count() == 1
    c.click('.dtabs [data-go=pulpit]'); c.wait_for_timeout(900)
    # --- edycja ---
    assert c.locator('.ppal').count() == 0
    c.click('#pEditBtn'); c.wait_for_timeout(500)
    assert c.locator('.ppal .pitem').count() == 14 and c.locator('.ppal .pitem.used').count() == 8
    # dodanie kliknięciem (na koniec)
    c.click('[data-padd=pogoda]'); c.wait_for_timeout(500); assert kinds(c)[-1] == 'pogoda'
    assert c.locator('[data-padd=pogoda]').is_disabled()
    # dodanie przeciągnięciem z listy na konkretne miejsce: przed „zespoly”
    z = c.locator('.pwin[data-pk=zespoly]').bounding_box()
    c.locator('[data-padd=baterie]').hover(); c.mouse.down(); c.mouse.move(z['x'] + 60, z['y'] + 80, steps=8); c.mouse.move(z['x'] + 30, z['y'] + 90, steps=4); c.mouse.up(); c.wait_for_timeout(600)
    k = kinds(c); assert k.index('baterie') == k.index('zespoly') - 1, k
    # przestawianie przeciągnięciem: „alarmy” przed „zespoly” (lewa połowa okna)
    c.locator('.pwin[data-pk=alarmy] header b').hover(); f = c.locator('.pwin[data-pk=zespoly]').bounding_box(); y = f['y'] + f['height'] - 40; assert 250 < y < 900, f
    c.mouse.down(); c.mouse.move(f['x'] + 100, y, steps=8); c.mouse.move(f['x'] + 30, y, steps=4); c.mouse.up(); c.wait_for_timeout(600)
    k = kinds(c); assert k.index('alarmy') == k.index('zespoly') - 1 == 3, k
    # przyciski ‹ › (tablet bez przeciągania)
    for _ in range(3): c.click('.pwin[data-pk=alarmy] [data-pshift="-1"]'); c.wait_for_timeout(400)
    assert kinds(c)[0] == 'alarmy', kinds(c)
    c.click('.pwin[data-pk=alarmy] [data-pshift="1"]'); c.wait_for_timeout(400); assert kinds(c)[1] == 'alarmy'
    # zmiana rozmiaru rogiem
    w = c.locator('.pwin[data-pk=pogoda]'); w.scroll_into_view_if_needed(); bb = w.bounding_box(); h = w.locator('.prs').bounding_box()
    c.mouse.move(h['x'] + h['width'] / 2, h['y'] + h['height'] / 2); c.mouse.down(); c.mouse.move(bb['x'] + bb['width'] * 2, bb['y'] + bb['height'] * 1.5 + 60, steps=10); c.mouse.up(); c.wait_for_timeout(600)
    it = [i for i in saved(c)['list'][0]['items'] if i['k'] == 'pogoda'][0]; assert it['w'] == 6 and it['h'] == 3, it
    # usuwanie okna
    c.click('.pwin[data-pk=baterie] [data-pdel]'); c.wait_for_timeout(400); assert 'baterie' not in kinds(c)
    # notatka: kilka sztuk, tekst zostaje po odświeżeniu danych i po przeładowaniu
    c.click('[data-padd=notatka]'); c.wait_for_timeout(300); c.click('[data-padd=notatka]'); c.wait_for_timeout(400); assert kinds(c).count('notatka') == 2
    c.click('#pEditBtn'); c.wait_for_timeout(500); assert c.locator('.ppal').count() == 0 and c.locator('.prs').count() == 0
    c.locator('.pnote').first.fill('Zbiórka 14:00 przy wozie'); c.wait_for_timeout(4000)
    assert c.locator('.pnote').first.input_value() == 'Zbiórka 14:00 przy wozie'
    # drugi pulpit
    c.click('#pNew'); c.wait_for_timeout(500); assert c.locator('.pwin').count() == 0 and 'pusty' in c.locator('.pempty').inner_text()
    c.fill('#pName', 'Łączność'); c.locator('#pName').dispatch_event('change'); c.wait_for_timeout(400)
    e = c.locator('.pempty').bounding_box()
    c.locator('[data-padd=lacznosc]').hover(); c.mouse.down(); c.mouse.move(e['x'] + 200, e['y'] + 30, steps=8); c.mouse.move(e['x'] + 220, e['y'] + 40, steps=3); c.mouse.up(); c.wait_for_timeout(600)
    assert kinds(c) == ['lacznosc'], kinds(c)
    c.click('#pEditBtn'); c.wait_for_timeout(400)
    s = saved(c); assert [x['name'] for x in s['list']] == ['Sztab', 'Łączność'] and s['cur'] == s['list'][1]['id']
    # przeładowanie: układ i notatka zostają
    c.reload(); c.wait_for_timeout(900); c.click('.dtabs [data-go=pulpit]'); c.wait_for_timeout(900)
    assert kinds(c) == ['lacznosc']
    c.click('[data-psel]:has-text("Sztab")'); c.wait_for_timeout(700)
    assert kinds(c)[:2] == ['liczniki', 'alarmy'] and c.locator('.pnote').first.input_value() == 'Zbiórka 14:00 przy wozie'
    # usunięcie pulpitu i przywrócenie domyślnego
    c.click('[data-psel]:has-text("Łączność")'); c.wait_for_timeout(400); c.click('#pEditBtn'); c.wait_for_timeout(300); c.click('#pDelete'); c.wait_for_timeout(500)
    assert len(saved(c)['list']) == 1 and c.locator('#pDelete').is_disabled()
    c.click('#pReset'); c.wait_for_timeout(500); assert kinds(c) == k0
    # uszkodzony zapis nie wywraca ekranu
    c.evaluate("localStorage.setItem('mesar.pulpity', JSON.stringify({ cur: 'x', list: [{ id: 'a', name: 'Zły', items: [{ k: 'nieznane', w: 99, h: -3 }, { k: 'slonce', w: 99, h: 0 }] }] }))")
    c.reload(); c.wait_for_timeout(900); c.click('.dtabs [data-go=pulpit]'); c.wait_for_timeout(700)
    assert kinds(c) == ['slonce'] and 'span 12' in c.locator('.pwin').get_attribute('style')
    # mapa: przycisk „Ukryte: n · pokaż” nie nachodzi na ikony z prawej strony mapy
    c.evaluate("localStorage.setItem('mesar.mapVis', JSON.stringify({ ludzie: false }))"); c.click('.dtabs [data-go="@mapa"]'); c.wait_for_timeout(1200)
    u = c.locator('#lyVisAll').bounding_box(); m = c.locator('.mside').bounding_box(); assert u and m and u['y'] + u['height'] <= m['y'], (u, m)
    # wąski ekran: pasek z pulpitami wraca nad okna
    c.set_viewport_size({'width': 800, 'height': 900}); c.click('.dtabs [data-go=pulpit]'); c.wait_for_timeout(800)
    assert c.locator('.ppbar [data-psel]').count() == 1 and c.locator('.ppbar #pEditBtn').count() == 1 and c.locator('.dhead [data-psel]').count() == 0
    assert not errs, errs
    c.evaluate("localStorage.removeItem('mesar.pulpity')")
    b.close()
srv.shutdown(); print('PULPIT OK')
