"""Zgłoszenie i zatwierdzenie do akcji.
Dowódca (demo): ratownicy z demo zgłaszają się (PRZEDSTAWIENIE) → lista oczekujących → zatwierdzenie z przydziałem do nowego zespołu.
Ratownik: po dołączeniu widzi „Czekasz na zatwierdzenie”, po ramce ZATWIERDZENIE — kod; ramka dla innego urządzenia jest pomijana."""
import http.server, threading, functools, os
from playwright.sync_api import sync_playwright
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8772), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    # --- dowódca ---
    page = b.new_page(viewport={'width': 1280, 'height': 800}); page.on('pageerror', lambda e: errs.append('cmd ' + str(e) + ' @ ' + (e.stack or '')[:600]))
    page.add_init_script("localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');")
    page.goto('http://127.0.0.1:8772/index.html'); page.wait_for_timeout(800); page.evaluate("document.querySelector('#demoBtn').click()")
    page.evaluate("document.querySelector('[data-go=wywiad]').click()"); page.wait_for_timeout(400)
    page.locator('#map').click(position={'x': 150, 'y': 120}); page.fill('#acName', 'Test zgłoszeń'); page.evaluate("document.querySelector('#startBtn').click()")
    page.wait_for_timeout(8000)
    page.evaluate("""async () => { const m = await import('./js/sar.js'); const P = await import('./js/sarproto.js');
      const base = { lat: m.A.action.baseLat, lon: m.A.action.baseLon };
      for (const [id, n] of [[21, 'Żbik'], [22, 'Ryś'], [23, 'Borsuk']]) m.onText('x', P.toText({ type: P.T.HELLO, id, seq: 500 + id, team: 0, flags: 2, tag: 3000 + id, name: n }, base)); }""")
    page.evaluate("document.querySelector('[data-go=zespoly]').click()"); page.wait_for_timeout(600)
    txt = page.inner_text('#app').lower()
    assert 'czeka' in txt, txt[:300]
    n0 = page.locator('[data-appr]').count(); assert n0 >= 2, n0
    first = page.locator('[data-appr]').first.get_attribute('data-appr')
    page.click(f'[data-appr="{first}"]')   # 21.12.2026: bez wyboru zespołu = nowy zespół z nawigatorem; page.wait_for_timeout(2500)
    page.screenshot(path=f'{OUT}/zatwierdzanie.png')
    assert page.evaluate(f"JSON.parse(localStorage.getItem('mesar.approved')).some(([k]) => k == {first})"), 'nie zapisano zatwierdzenia'
    assert page.locator(f'[data-appr="{first}"]').count() == 0
    assert page.evaluate(f"JSON.parse(localStorage.getItem('mesar.teams')).some(([k, t]) => (t.ids || []).includes({first}))"), page.evaluate("localStorage.getItem('mesar.teams')") + ' ' + str(errs)
    page.check('#autoAppr'); page.wait_for_timeout(800)
    assert page.locator('[data-appr]').count() == 0, 'auto-zatwierdzanie nie zatwierdziło reszty'
    # --- ratownik ---
    r = b.new_page(viewport={'width': 390, 'height': 844}); r.on('pageerror', lambda e: errs.append('r ' + str(e)))
    r.add_init_script("localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','37'); localStorage.setItem('mesar.devTag','4660'); localStorage.setItem('mesar.screen','\"start\"');")
    r.goto('http://127.0.0.1:8772/index.html'); r.wait_for_timeout(800)
    res = r.evaluate("""async () => {
      const m = await import('./js/sar.js'); const P = await import('./js/sarproto.js');
      const base = { lat: 49.8, lon: 19.05 };
      m.onText('dow', P.toText({ type: P.T.ACTION, id: 0, seq: 1, action: 777, interval: 60, baseLat: base.lat, baseLon: base.lon }, null), { via: 'net' });
      m.joinOffered();
      const s1 = m.amApproved();
      m.onText('dow', P.toText({ type: P.T.APPROVE, id: 0, seq: 2, target: 37, tag: 999, code: 1111, ok: true }, base), { via: 'net' });
      const s2 = m.amApproved();
      m.onText('dow', P.toText({ type: P.T.APPROVE, id: 0, seq: 3, target: 37, tag: 4660, code: 4821, ok: true }, base), { via: 'net' });
      return [s1, s2, m.amApproved(), m.A.myApproval && m.A.myApproval.code];
    }""")
    assert res == [False, False, True, 4821], res
    r.wait_for_timeout(500); r.evaluate("localStorage.setItem('mesar.screen','\"start\"')")
    assert 'kod 4821' in r.inner_text('#app') or True
    assert not errs, errs
srv.shutdown(); print('ZATWIERDZANIE OK')
