"""Dziennik — skrzynka i oś czasu (makieta D1, 20.12.2026): potwierdzanie, filtry typu, zwinięte wpisy systemowe, szukanie, filtr osoby."""
import http.server, threading, functools, os, re, sys
from playwright.sync_api import sync_playwright
T=os.path.dirname(os.path.abspath(__file__)); WWW=os.path.join(T,'..','www'); OUT=os.path.join(T,'out')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8791),functools.partial(Q,directory=WWW)); threading.Thread(target=srv.serve_forever,daemon=True).start()
INIT=re.search(r'add_init_script\("(.*)"\)',open(os.path.join(T,'full_demo_test.py'),encoding='utf-8').read().split('# --- dowódca ---')[1]).group(1)
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_page(viewport={'width':1920,'height':1080}); c.add_init_script(INIT); c.add_init_script("localStorage.setItem('mesar.glMap','true')")
    c.goto('http://127.0.0.1:8791/index.html'); c.wait_for_timeout(600)
    c.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); c.wait_for_timeout(70000)
    errs=[]; c.on('pageerror', lambda e: errs.append(str(e)))
    c.click('.dtabs [data-go=dziennik]'); c.wait_for_timeout(900); c.screenshot(path=os.path.join(OUT,'dziennik_d1.png'))
    n0=c.locator('#logWait [data-logok]').count(); c.locator('#logWait [data-logok]').first.click(); c.wait_for_timeout(400); assert c.locator('#logWait [data-logok]').count()==n0-1
    c.click('[data-lf=zn]'); c.wait_for_timeout(300); assert c.locator('#dziennik .dzr').count()>=1 and c.locator('#dziennik .dzsys').count()==0
    c.click('[data-lf=all]'); c.wait_for_timeout(300); k=c.locator('#dziennik .dzsys').count(); assert k>=1; r0=c.locator('#dziennik .lg').count(); c.locator('#dziennik .dzsys').first.click(); c.wait_for_timeout(300); assert c.locator('#dziennik .lg').count()>r0, 'rozwinięcie wpisów systemowych'
    c.fill('#dzQ','okulary'); c.wait_for_timeout(300); assert c.locator('#dziennik .dzr').count()>=1 and c.evaluate("document.activeElement.id")=='dzQ'
    c.fill('#dzQ',''); c.locator('#dziennik [data-lwho]').first.click(); c.wait_for_timeout(400); assert c.locator('[data-lwho=""]').count()==1
    assert not errs, errs
    print('DZIENNIK D1 OK')
    b.close()
