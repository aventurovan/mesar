"""Dwie karty tej samej przeglądarki pod tym samym adresem (wspólny localStorage): start i koniec akcji w jednej karcie
musi być od razu widoczny w drugiej, a karta ze starym stanem nie może przywrócić zakończonej akcji ani skasować nowej."""
import functools, http.server, os, threading, time
from playwright.sync_api import sync_playwright
WWW = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'www')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8861), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
INIT = "if(!localStorage.getItem('mesar.roleChosen')){ localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); }"
ACT = "(async () => { const s = await import('/js/sar.js'); return s.A.action ? s.A.action.name : null; })()"
LS = "(() => { const a = JSON.parse(localStorage.getItem('mesar.action') || 'null'); return a ? a.name : null; })()"
def wf(p, js, want, s=15, co=''):
    t = time.time()
    while time.time() - t < s:
        try:
            if p.evaluate(js) == want: return
        except Exception: pass
        time.sleep(0.3)
    raise AssertionError(f'nie doczekałem: {co} (jest {p.evaluate(js)!r}, ma być {want!r})')
with sync_playwright() as pw:
    b = pw.chromium.launch(); ctx = b.new_context(viewport={'width': 1600, 'height': 900}); ctx.add_init_script(INIT)
    errs = []
    k1 = ctx.new_page(); k1.on('pageerror', lambda e: errs.append('k1 ' + str(e))); k1.goto('http://127.0.0.1:8861/index.html'); k1.wait_for_timeout(2500)
    k2 = ctx.new_page(); k2.on('pageerror', lambda e: errs.append('k2 ' + str(e))); k2.goto('http://127.0.0.1:8861/index.html'); k2.wait_for_timeout(2500)
    assert k1.evaluate(ACT) is None and k2.evaluate(ACT) is None
    # start akcji w karcie 1 → karta 2 sama ją pokazuje
    k1.evaluate("(async () => { const s = await import('/js/sar.js'); await s.startAction({ name: 'Dwie karty', lat: 49.82, lon: 19.04 }).catch(() => {}); })()")
    wf(k1, ACT, 'Dwie karty', co='akcja w karcie 1'); wf(k2, ACT, 'Dwie karty', co='akcja w karcie 2 po starcie w karcie 1')
    AID = k1.evaluate("JSON.parse(localStorage.getItem('mesar.action')).id")
    k2.wait_for_timeout(4000); assert k1.evaluate(LS) == 'Dwie karty' and k1.evaluate(ACT) == 'Dwie karty', 'karta 2 nie może skasować nowej akcji'
    # zmiana planu w karcie 2 (sektor) → karta 1 ją widzi bez przeładowania
    k2.evaluate("(async () => { const s = await import('/js/sar.js'); s.A.sectors.set(1, { no: 1, pts: [{lat:49.82,lon:19.04},{lat:49.83,lon:19.04},{lat:49.83,lon:19.05}], planned: true }); s.persist ? s.persist() : (await import('/js/util.js')).store.set('sectors', [...s.A.sectors]); })()")
    wf(k1, "(async () => { const s = await import('/js/sar.js'); return s.A.sectors.size; })()", 1, co='sektor z karty 2 w karcie 1')
    # koniec akcji w karcie 2 → karta 1 też bez akcji i NIE przywraca jej
    # karta 1 „żyje”: co 50 ms coś się w niej zmienia (jak przy ramkach z radia) — nie może przez to zapisać starej akcji z powrotem
    k1.evaluate("(async () => { const s = await import('/js/sar.js'); window.__zyje = setInterval(() => { try { s.sar.emit('change'); s.renameAction && s.A.action && s.renameAction(s.A.action.name); } catch (e) {} }, 50); })()")
    k2.evaluate("(async () => { const s = await import('/js/sar.js'); await s.endAction().catch(() => {}); })()")
    wf(k2, ACT, None, co='koniec w karcie 2'); wf(k1, ACT, None, co='koniec widoczny w karcie 1')
    k1.wait_for_timeout(6000)
    assert k1.evaluate(LS) is None and k2.evaluate(LS) is None and k1.evaluate(ACT) is None and k2.evaluate(ACT) is None, 'zakończona akcja nie może wrócić'
    # „stara karta” (uśpiona w tle, stary kod): zapisuje zakończoną akcję z powrotem prosto do pamięci przeglądarki — aplikacja kasuje ją ponownie
    stara = ctx.new_page(); stara.goto('http://127.0.0.1:8861/icon-192.png')
    stara.evaluate("localStorage.setItem('mesar.action', JSON.stringify({ id: %d, name: 'Dwie karty', baseLat: 49.82, baseLon: 19.04, interval: 60, joined: true, startedAt: Date.now() }))" % AID)
    wf(k1, LS, None, co='zapisana z powrotem akcja skasowana'); k1.wait_for_timeout(2500)
    assert k1.evaluate(ACT) is None and k2.evaluate(ACT) is None and k1.evaluate(LS) is None
    k1.reload(); k1.wait_for_timeout(2500); assert k1.evaluate(ACT) is None, 'po przeładowaniu zakończona akcja nie wraca'
    # nowa akcja (inny numer) działa normalnie
    k1.evaluate("(async () => { const s = await import('/js/sar.js'); await s.startAction({ name: 'Druga', lat: 49.82, lon: 19.04 }).catch(() => {}); })()")
    wf(k1, ACT, 'Druga', co='nowa akcja w karcie 1'); wf(k2, ACT, 'Druga', co='nowa akcja w karcie 2'); k1.wait_for_timeout(3000); assert k1.evaluate(LS) == 'Druga'
    assert not errs, errs
    print('DWIE KARTY OK')
os._exit(0)
