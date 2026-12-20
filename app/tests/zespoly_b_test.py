"""Zakładka Zespoły — lista i szczegóły (makieta B, 20.12.2026): zgłoszenia otwierają się same, wybór zespołu, filtr, status, progi alarmów, edycja, przydział osoby z sieci, szkic otwiera mapę."""
import http.server, threading, functools, os, re
from playwright.sync_api import sync_playwright
T=os.path.dirname(os.path.abspath(__file__)); WWW=os.path.join(T,'..','www'); OUT=os.path.join(T,'out')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8795),functools.partial(Q,directory=WWW)); threading.Thread(target=srv.serve_forever,daemon=True).start()
INIT=re.search(r'add_init_script\("(.*)"\)',open(os.path.join(T,'full_demo_test.py'),encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_page(viewport={'width':1920,'height':1080}); errs=[]; c.on('pageerror', lambda e: errs.append(str(e))); c.add_init_script(INIT)
    c.goto('http://127.0.0.1:8795/index.html'); c.wait_for_timeout(600)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(45000)
    c.click('.dtabs [data-go=zespoly]'); c.wait_for_timeout(800)
    n0=c.locator('[data-appr]').count(); assert n0>=1, 'zgłoszenia otwierają się same'
    first=c.locator('[data-appr]').first.get_attribute('data-appr'); c.select_option(f'[data-aptm="{first}"]', index=1); c.click(f'[data-appr="{first}"]'); c.wait_for_timeout(2500)
    assert c.locator(f'[data-appr="{first}"]').count()==0, 'zatwierdzony znika z listy'
    c.click('#zBack'); c.wait_for_timeout(400); assert c.locator('.zdet').count()==1
    c.click('.zl >> nth=1'); c.wait_for_timeout(400); t=c.inner_text('.zdet'); assert 'Skład' in t.replace('SKŁAD','Skład') or 'SKŁAD' in t
    c.click('[data-zf=baz]'); c.wait_for_timeout(300); assert c.locator('.zl').count()>=1
    c.click('[data-zf=all]'); c.screenshot(path=os.path.join(OUT,'zespoly_b.png')); c.click('.zdet [data-tst$=":1"]'); c.wait_for_timeout(400)
    c.click('#zLimits'); c.wait_for_timeout(300); c.click('#sheet [data-zl="watch:15"]'); c.wait_for_timeout(300); assert c.evaluate("JSON.parse(localStorage.getItem('mesar.watchMin'))")==15
    c.screenshot(path=os.path.join(OUT,'zespoly_progi.png')); c.click('#sheet [data-x]')
    c.click('.zdet [data-tedit]'); c.wait_for_selector('#sheet #tmSave'); c.click('#sheet [data-x]')
    if c.locator('[data-zfree]').count(): c.click('[data-zfree] >> nth=0'); c.wait_for_selector('#sheet [data-zas]'); c.click('#sheet [data-zas] >> nth=0'); c.wait_for_timeout(1500); print('przydział z sieci OK')
    assert c.locator('#zMapSlot .leaflet-container').count() == 1 and c.locator('#zMapSlot .leaflet-interactive, #zMapSlot path').count() >= 1, 'mała mapa z sektorem w szczegółach zespołu'
    assert c.locator('.ztools [data-ext]').count() >= 6 and c.locator('.ztools #zLimits').count() == 1, 'narzędzia zawsze widoczne'
    c.screenshot(path=os.path.join(OUT,'zespoly_z1.png'))
    c.click('.zdet [data-zmap]'); c.wait_for_timeout(900); assert c.evaluate("document.querySelector('.dtabs .on')?.textContent") == 'Mapa', '„Pokaż na mapie” otwiera mapę'
    print('errs', errs); assert not errs
    print('ZESPOŁY B OK'); b.close()
