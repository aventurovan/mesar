"""P4: 25 nawigatorów zgłasza się z imieniem, telefonem i liczbą osób; dowódca: sektor jednym kliknięciem + Zatwierdź = nowy zespół."""
import http.server, threading, functools, os, json
from playwright.sync_api import sync_playwright
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8793), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
NAMES = ['Żbik','Ryś','Borsuk','Wilk','Sokół','Orzeł','Lis','Jeż','Kruk','Dzik','Bóbr','Łoś','Jastrząb','Kos','Sowa','Puszczyk','Wydra','Kuna','Tchórz','Gronostaj','Sarna','Jeleń','Żubr','Bocian','Czapla']
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    page = b.new_page(viewport={'width': 1280, 'height': 800}); page.on('pageerror', lambda e: errs.append(str(e)))
    page.add_init_script("localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"ustawienia\"');")
    page.goto('http://127.0.0.1:8793/index.html'); page.wait_for_timeout(800); page.evaluate("document.querySelector('#demoBtn').click()")
    page.evaluate("document.querySelector('[data-go=wywiad]').click()"); page.wait_for_timeout(400)
    page.locator('#map').click(position={'x': 300, 'y': 200}); page.fill('#acName', 'Test nawigatorów'); page.evaluate("document.querySelector('#startBtn').click()")
    page.wait_for_timeout(6000)
    page.set_viewport_size({'width': 1920, 'height': 1080})
    page.evaluate("""async (names) => { const m = await import('./js/sar.js'); const P = await import('./js/sarproto.js');
      const base = { lat: m.A.action.baseLat, lon: m.A.action.baseLon };
      const L = (dx, dy) => ({ lat: base.lat + dy, lon: base.lon + dx });
      for (const [no, dx] of [[11, 0.01], [12, 0.02], [13, 0.03], [14, 0.04]]) m.A.sectors.set(no, { no, status: 0, team: 0, points: [L(dx, 0), L(dx + 0.008, 0), L(dx + 0.008, 0.006), L(dx, 0.006)] });
      names.forEach((n, i) => { const id = 40 + i; m.onText('x', P.toText({ type: P.T.HELLO, id, seq: 900 + id, team: 0, flags: 2, tag: 5000 + id, name: n, full: 'Jan ' + n, phone: '60012' + (3400 + i), unit: i < 9 ? 'OSP Stare Bielsko' : 'OSP Kozy', persons: i === 2 ? 24 : 2 + (i % 4) }, base)); }); }""", NAMES)
    page.evaluate("document.querySelector('[data-go=zespoly]').click()"); page.wait_for_timeout(600)
    page.locator('[data-ext=zgl]').first.click(); page.wait_for_timeout(600)
    n0 = page.locator('[data-appr]').count(); print('nawigatorów do zatwierdzenia', n0)
    page.screenshot(path=f'{OUT}/nawigatorzy.png')
    clicks = 0
    sel = page.locator('[data-apsel="40"]')
    assert sel.count() >= 1, 'brak wolnych sektorów'
    sel.first.click(); clicks += 1
    page.locator('[data-apcnt="40"][data-d="1"]').click(); clicks += 1
    page.locator('[data-appr="40"]').click(); clicks += 1; page.wait_for_timeout(1500)
    teams = dict(json.loads(page.evaluate("localStorage.getItem('mesar.teams')")))
    t = [x for x in teams.values() if 40 in (x.get('ids') or [])]
    assert t and t[0]['navName'] == 'Jan Żbik' and t[0]['phone'] == '600123400' and t[0]['extra'] == 2, t
    secs = dict(json.loads(page.evaluate("localStorage.getItem('mesar.sectors')")))
    assert any(s.get('team') == t[0]['no'] for s in secs.values()), 'sektor nie przypisany'
    ap = {str(k): v for k, v in json.loads(page.evaluate("localStorage.getItem('mesar.approved')"))}
    assert ap['40']['nav']['full'] == 'Jan Żbik', ap['40']
    # tyraliera 24 osób (powyżej 15), pełna nazwa jednostki
    big = {str(k): v for k, v in json.loads(page.evaluate("(async () => { const m = await import('./js/sar.js'); return JSON.stringify([...m.A.pending]); })()"))}['42']['nav']
    assert big['persons'] == 24 and big['unit'] == 'OSP Stare Bielsko', big
    # drugi nawigator do istniejącego zespołu
    page.select_option('[data-aptm="41"]', str(t[0]['no'])); page.wait_for_timeout(300); page.locator('[data-appr="41"]').click(); page.wait_for_timeout(1200)
    teams = dict(json.loads(page.evaluate("localStorage.getItem('mesar.teams')")))
    t2 = teams[str(t[0]['no'])] if str(t[0]['no']) in teams else [x for x in teams.values() if x['no'] == t[0]['no']][0]
    assert 41 in t2['ids'] and t2['extra'] == 2 + 2, t2
    page.screenshot(path=f'{OUT}/nawigatorzy_po.png')
    rep = page.evaluate("async () => { const e = await import('./js/export.js'); return e.exportReport({ html: true }); }")
    assert 'nawigator: Jan Żbik' in str(rep), 'brak nazwiska w raporcie'
    print('kliknięć na zespół:', clicks, 'błędy', errs[:3])
    assert not errs, errs
srv.shutdown(); print('NAWIGATORZY OK')
