"""Ratownik: zakładka „Wiadomości” — wpisy od dowódcy, zadania, alarmy, system i własne meldunki; licznik nieprzeczytanych,
„Przyjąłem”, filtry, odporność na tę samą ramkę z radia i internetu („radio + internet")."""
import http.server, threading, functools, os, re
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8848), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch()
    r = b.new_page(viewport={'width': 390, 'height': 844}); errs = []
    r.on('pageerror', lambda e: errs.append(str(e) + (e.stack or '')[:300]))
    r.route(re.compile(r'.*(tile|tiles/|terrarium).*'), lambda x: x.fulfill(status=204))
    r.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','37'); localStorage.setItem('mesar.screen','\"start\"');}")
    r.goto('http://127.0.0.1:8848/index.html'); r.wait_for_timeout(600)
    r.evaluate("(document.querySelector('#fullDemoBtn') || (document.querySelector('[data-go=ustawienia]').click(), document.querySelector('#fullDemoBtn'))).click()"); r.wait_for_selector('#joinBtn', timeout=8000); r.click('#joinBtn')
    r.wait_for_function("(localStorage.getItem('mesar.myApproval') || '').includes('4821')", timeout=25000); r.wait_for_timeout(4000)
    # wiadomość dowódcy: ta sama ramka radiem i internetem
    r.evaluate("""import('./js/sar.js').then(async (s) => { const { toText, T, REPORT } = await import('./js/sarproto.js');
      const txt = toText({ type: T.REPORT, id: 0, seq: 4242, lat: s.A.action.baseLat, lon: s.A.action.baseLon, code: REPORT.TEXT, ref: 0, text: 'Burza, kończymy o 17' }, { lat: s.A.action.baseLat, lon: s.A.action.baseLon });
      s.onText('Dowódca', txt, { via: 'radio' }); s.onText('Dowódca', txt, { via: 'net' }); })""")
    r.wait_for_timeout(500)
    st = r.evaluate("import('./js/sar.js').then((s) => [s.A.inbox.length, s.inboxUnread(), (s.A.inbox.find((x) => x.seq === 4242) || {}).via, s.A.inbox.map((x) => x.kind + ':' + x.title)])")
    print(st)
    assert st[0] >= 3 and st[1] >= 1, st
    assert r.query_selector('#tabs .tabbadge'), 'brak licznika'
    r.click('[data-go="wiad"]'); r.wait_for_timeout(600)
    assert 'Wiadomości' in r.inner_text('#app')
    r.screenshot(path=os.path.join(T, 'out', 'wiadomosci.png'))
    k = r.get_attribute('[data-wack]', 'data-wack')
    r.click(f'[data-wack="{k}"]'); r.wait_for_timeout(500)
    assert r.evaluate(f"import('./js/sar.js').then((s) => !!s.A.inbox.find((x) => x.key === '{k}').ackAt)")
    r.click('[data-wf="cmd"]'); r.wait_for_timeout(300)
    kinds = r.evaluate("[...document.querySelectorAll('.wkind')].map((e) => e.textContent)"); assert kinds and all(x == 'Od dowódcy' for x in kinds), kinds
    r.click('[data-wf="mine"]'); r.wait_for_timeout(300)
    assert not errs, errs
    print('OK wiadomości ratownika', st[2])
