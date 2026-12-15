"""Dowódca na telefonie (390×844, makieta K1): nagłówek nazwa + ⋯ + Apel; na mapie tylko „Narzędzia”, warstwy, kompas/przybliżanie;
menu Narzędzia od dołu uruchamia narzędzie (rysowanie sektora pokazuje tylko swoje przyciski); „Pełna mapa” chowa listy; „Więcej”."""
import http.server, threading, functools, os, re
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8835), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = re.search(r'add_init_script\("(.*)"\)', open(os.path.join(T, 'full_demo_test.py'), encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_page(viewport={'width': 390, 'height': 844}); c.on('pageerror', lambda e: errs.append(str(e))); c.on('dialog', lambda d: d.accept())
    c.add_init_script(INIT + ";localStorage.setItem('mesar.deskView','true');"); c.goto('http://127.0.0.1:8835/index.html'); c.wait_for_timeout(800)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(8000)
    c.locator('[data-go="@mapa"]').first.click(); c.wait_for_timeout(1200)
    c.add_style_tag(content='#toast{display:none!important}')
    vis = lambda sel: c.locator(sel).first.is_visible() if c.locator(sel).count() else False
    assert vis('#phToolsBtn') and vis('#phMoreBtn') and vis('#apelBtn') and vis('[data-layers]'), 'brak przycisków telefonu'
    assert not vis('#mtools') and not vis('#sf9Btn') and not vis('[data-ms="szuk"]'), 'pasek narzędzi albo przyciski nagłówka widoczne na telefonie'
    c.click('#phToolsBtn'); c.wait_for_selector('#phSheet')
    t = c.inner_text('#phSheet'); assert all(x in t for x in ['Nowy sektor', 'Pomiar', 'Obiekty OSM', 'Drukuj', 'Dopasuj do akcji']), t
    c.click('#phSheet [data-phi="Narzędzia rysowania|0"]'); c.wait_for_timeout(700)
    assert c.locator('#phSheet').count() == 0 and vis('#mtools') and 'Rysuję' in c.inner_text('#mtools'), 'rysowanie nie ruszyło z menu'
    assert not vis('#mtools [data-mt="mapa:ptBtn"]'), 'w trybie rysowania widać inne narzędzia'
    c.locator('#mtools [data-mt="sektory:drawBtn"]').click(); c.wait_for_timeout(500)
    c.click('#phFullBtn'); c.wait_for_timeout(500)
    assert not vis('.rail') and not vis('.dtabs') and vis('#phStat') and vis('#phZwin'), 'pełna mapa'
    c.screenshot(path=os.path.join(T, 'out', 'telefon_dowodcy_pelna.png'))
    c.click('#phZwin'); c.wait_for_timeout(400); assert vis('.dtabs') and not vis('#phStat')
    c.click('#phMoreBtn'); c.wait_for_selector('#phSheet'); t = c.inner_text('#phSheet'); assert 'Ustawienia' in t and 'SF9' not in t, t   # SF9 usunięty 15.12.2026
    c.click('#phSheet [data-phi="Aplikacja|1"]'); c.wait_for_timeout(600); assert 'ustawienia' in c.evaluate("JSON.parse(localStorage.getItem('mesar.dtab'))")
    assert not errs, errs
    b.close()
srv.shutdown(); print('TELEFON DOWÓDCY OK')
