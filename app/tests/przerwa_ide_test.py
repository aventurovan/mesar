# Ekran Meldunek ratownika: przycisk Przerwa (ST_BREAK) i karta SOS z "IDĘ NA POMOC" (REPORT.GOING, ref = nr ratownika).
import http.server, threading, functools
from playwright.sync_api import sync_playwright
WWW='/home/claude/mesar/app/www'
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8873),functools.partial(Q,directory=WWW)); threading.Thread(target=srv.serve_forever,daemon=True).start()
FR = "Promise.all([import('./js/sar.js'), import('./js/sarproto.js')]).then(([M, P]) => M.onText('x', P.toText(%s, { lat: M.A.action.baseLat, lon: M.A.action.baseLon }), { via: 'net' }))"
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]; r=b.new_page(viewport={'width':390,'height':844}); r.on('pageerror', lambda e: errs.append(str(e)))
    r.route('**/*tile*', lambda x: x.fulfill(status=204))
    r.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','37'); localStorage.setItem('mesar.screen','\"start\"');}")
    r.goto('http://127.0.0.1:8873/index.html'); r.wait_for_timeout(600)
    r.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); r.wait_for_selector('#joinBtn',timeout=8000); r.click('#joinBtn')
    r.wait_for_function("(localStorage.getItem('mesar.myApproval') || '').includes('4821')", timeout=25000); r.wait_for_timeout(3000)
    r.add_style_tag(content='#toast{display:none!important}')
    q = lambda js: r.evaluate("import('./js/sar.js').then((M) => { const { A, me } = M; return " + js + "; })")
    r.evaluate(FR % "{ type: P.T.SOS, id: 5, seq: 9001, lat: M.A.action.baseLat + 0.002, lon: M.A.action.baseLon + 0.002, reason: 1 }"); r.wait_for_timeout(500)
    r.click('#tabs [data-go="meldunki"]'); r.wait_for_timeout(1000)
    r.screenshot(path='/home/claude/mesar/app/tests/out/przerwa_ide_sos.png')
    r.click('[data-going="5"]'); r.wait_for_timeout(300)
    btn = r.locator('.confbox button, #confirm button').filter(has_text='POTWIER'); 
    if btn.count(): btn.first.click()
    r.wait_for_timeout(1500)
    assert q("A.log.some((e) => e.id === 37 && /Idę na pomoc → /.test(e.text))"), q("A.log.slice(-3).map(e=>e.text)")
    assert 'Idziesz do' in r.inner_text('#app')
    r.click('#brkBtn'); r.wait_for_timeout(300)
    btn = r.locator('.confbox button, #confirm button').filter(has_text='POTWIER')
    if btn.count(): btn.first.click()
    r.wait_for_timeout(1500)
    assert q("A.myStatus") == 0x24, q("A.myStatus")
    r.screenshot(path='/home/claude/mesar/app/tests/out/przerwa_ide_przerwa.png')
    r.click('#brkEnd'); r.wait_for_timeout(300)
    btn = r.locator('.confbox button, #confirm button').filter(has_text='POTWIER')
    if btn.count(): btn.first.click()
    r.wait_for_timeout(1500)
    assert q("A.myStatus") == 0x20, hex(q("A.myStatus")); assert not errs, errs
    b.close()
srv.shutdown(); print('OK')
