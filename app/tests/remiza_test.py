"""Remiza jako punkt wyjazdu: dojazd w Wywiadzie, znacznik na mapie, karta w ustawieniach dowódcy, cel „Remiza” u ratownika."""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8777), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
def init(id_, extra):
    return ("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.theme','\"noc\"');"
            f"localStorage.setItem('mesar.myId','{id_}');" + extra + "}")
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_context(viewport={'width': 1920, 'height': 945}).new_page(); c.on('pageerror', lambda e: errs.append(str(e)))
    c.route('**/router.project-osrm.org/**', lambda r: r.fulfill(status=200, content_type='application/json', body='{"routes":[{"distance":12400,"duration":1080}]}'))
    c.add_init_script(init(0, "localStorage.setItem('mesar.dtab','\"wywiad\"'); localStorage.setItem('mesar.wywiad', JSON.stringify({profile:'demencja', lkp:{lat:49.7805, lon:18.9752}}));"))
    c.goto('http://127.0.0.1:8777/index.html'); c.wait_for_selector('#driveInfo', timeout=10000); c.wait_for_timeout(1200)
    t = c.inner_text('#driveInfo'); assert 'remizy' in c.get_attribute('#driveInfo','title') and '12,4 km' in t and '18 min' in t and 'drogą' in t, t
    assert c.locator('text=🚒').count() >= 1
    c.screenshot(path=f'{OUT}/remiza_wywiad.png')
    c.evaluate("localStorage.setItem('mesar.dtab','\"ustawienia\"'); localStorage.setItem('mesar.setCat','\"jedn\"')"); c.reload(); c.wait_for_selector('#ubLat', timeout=10000)
    assert c.input_value('#ubLat') == '49.820372' and c.input_value('#ubLon') == '18.995509'
    c.fill('#ubLat', '99'); c.click('#ubSave'); c.wait_for_selector('text=poza Polską')
    r = b.new_context(viewport={'width': 390, 'height': 844}).new_page(); r.on('pageerror', lambda e: errs.append('r ' + str(e)))
    r.add_init_script(init(3, "localStorage.setItem('mesar.screen','\"punkt\"');"))
    r.goto('http://127.0.0.1:8777/index.html'); r.wait_for_selector('text=powrót do bazy', timeout=10000)
    assert not errs, errs
    b.close()
srv.shutdown(); print('REMIZA OK')
