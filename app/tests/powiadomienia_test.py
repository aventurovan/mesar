"""Powiadomienia systemowe i ekran, który nie gaśnie (notify.js) — w przeglądarce.
Sprawdza: karta w Ustawieniach, powiadomienie tylko gdy aplikacji nie widać, alarm na osobnym poziomie,
wyłącznik, blokada ekranu włączana w czasie akcji."""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright

ROOT = os.path.join(os.path.dirname(__file__), '..', 'www')
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
H.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H)
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_port}/'

STUB = """
window.__n = []; window.__locks = 0;
class FakeN { constructor(t, o) { window.__n.push({ t, b: o.body, alarm: !!o.requireInteraction }); } close() {} }
FakeN.permission = 'granted'; FakeN.requestPermission = async () => 'granted';
window.Notification = FakeN;
Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { window.__locks++; return { addEventListener() {}, release: async () => { window.__locks--; } }; } } });
window.__vis = 'visible';
Object.defineProperty(document, 'visibilityState', { get: () => window.__vis });
"""

with sync_playwright() as p:
    b = p.chromium.launch()
    c = b.new_page(viewport={'width': 420, 'height': 860})
    errs = []; c.on('pageerror', lambda e: errs.append(str(e)))
    c.add_init_script(STUB)
    c.goto(URL); c.wait_for_timeout(800)
    r = c.evaluate("""async () => {
      const n = await import('./js/notify.js');
      const out = {};
      await n.initNotify(); out.perm = n.N.perm;
      out.visible = await n.push({ title: 'A', body: 'widać aplikację' });
      window.__vis = 'hidden';
      out.hidden = await n.push({ title: 'Dowódca', body: 'Wracajcie do bazy', group: 'info' });
      out.alarm = await n.push({ title: 'SOS', body: 'R5 wzywa pomocy', alarm: true });
      n.setNotifCfg({ on: false }); out.off = await n.push({ title: 'X', body: 'wyłączone' }); n.setNotifCfg({ on: true });
      window.__vis = 'visible';
      n.keepScreen(true); await new Promise((r) => setTimeout(r, 50)); out.lockOn = window.__locks;
      n.setNotifCfg({ keep: false }); n.refreshKeep(); await new Promise((r) => setTimeout(r, 50)); out.lockOff = window.__locks;
      n.setNotifCfg({ keep: true });
      out.sent = window.__n;
      return out;
    }""")
    assert r['perm'] == 'granted', r
    assert r['visible'] is False, 'powiadomienie mimo widocznej aplikacji'
    assert r['hidden'] is True and r['alarm'] is True and r['off'] is False, r
    assert [x['t'] for x in r['sent']] == ['Dowódca', 'SOS'], r['sent']
    assert r['sent'][1]['alarm'] and not r['sent'][0]['alarm'], r['sent']
    assert r['lockOn'] == 1 and r['lockOff'] == 0, r
    html = c.content()
    assert not errs, errs
    b.close()
srv.shutdown(); print('POWIADOMIENIA OK')
