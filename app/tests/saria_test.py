"""Integracja z SARIA na atrapie (tools/saria-mock): lista akcji, plan, sektory ze strefy, znalezisko → skrzynka obserwacji."""
import http.server, threading, functools, os, subprocess, time, json, urllib.request
from playwright.sync_api import sync_playwright
ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
WWW = os.path.join(ROOT, 'app', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
mock = subprocess.Popen(['node', os.path.join(ROOT, 'tools', 'saria-mock', 'server.mjs'), '8790'], stdout=subprocess.PIPE)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8768), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
time.sleep(0.8)
errors = []
try:
    with sync_playwright() as p:
        br = p.chromium.launch(); pg = br.new_page(viewport={'width': 1194, 'height': 1000})
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.route('https://tile.openstreetmap.org/**', lambda r: r.fulfill(status=404, body=''))
        pg.add_init_script("""localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','"ustawienia"');
          localStorage.setItem('mesar.saria', JSON.stringify({mode:'direct', url:'http://127.0.0.1:8790/api/mesar/v1', key:'test-key-mesar', token:'', actionId:'', show:true, auto:true}));""")
        pg.goto('http://127.0.0.1:8768/index.html'); pg.wait_for_timeout(500)
        pg.click('[data-setcat=integ]'); pg.wait_for_timeout(200); pg.click('#srTest'); pg.wait_for_timeout(800)
        assert 'aktywnych akcji: 1' in pg.inner_text('#app'), 'brak połączenia z atrapą'
        pg.click('[data-setcat=radio]'); pg.evaluate("document.querySelector('#demoBtn').click()"); pg.click('.dtabs [data-go=wywiad]'); pg.wait_for_timeout(400)
        pg.click('[data-sract="act_TEST_BESKIDY"]'); pg.wait_for_timeout(1200)
        t = pg.inner_text('#app')
        assert 'wersja 1' in t.lower() and '50%' in t and 'tylko dowódca' in t, t[-800:]
        assert 'NIEZWALIDOWANY na danych PL' in t, 'brak uwag metodycznych SARIA'
        assert 'resztkowe' in t and 't0s0' in t and 'cel0' in t, t[-800:]
        pg.click('#srPls'); pg.wait_for_timeout(300)
        pg.fill('#acName', 'Test SARIA'); pg.click('#startBtn'); pg.wait_for_timeout(1500)
        pg.click('.dtabs [data-go="@mapa"]'); pg.click('.rail [data-go=sektory]'); pg.wait_for_timeout(800)
        pg.once('dialog', lambda d: d.accept())
        pg.click('[data-srzone="zone-t0s0"]'); pg.click('[data-genn="4"]'); pg.click('#genGo'); pg.wait_for_timeout(1200)
        pg.screenshot(path=f'{OUT}/dowodca_saria_sektory.png')
        n = pg.evaluate("JSON.parse(localStorage.getItem('mesar.sectors')).length")
        assert n >= 4, f'sektory ze strefy: {n}'
        secs = pg.evaluate("JSON.parse(localStorage.getItem('mesar.sectors'))")
        st = [v for k, v in secs if v.get('sariaTask') == 't0s0']
        assert len(st) == 4, secs
        task_no = st[0]['no']
        pg.select_option('[data-srst="cel0"]', 'zakonczone'); pg.wait_for_timeout(600)
        # raport zespołu z sektora powiązanego z zadaniem SARIA → meldunek z zadania
        pg.evaluate(f"""async () => {{ const m = await import('./js/sar.js'); const P = await import('./js/sarproto.js');
          m.onText('x', P.toText({{ type: P.T.DEBRIEF, id: 3, seq: 901, no: {task_no}, pct: 80, cond: 1, clues: 1, text: 'potok' }}, {{ lat: m.A.action.baseLat, lon: m.A.action.baseLon }})); }}""")
        pg.wait_for_timeout(1500)
        pg.wait_for_timeout(22000)   # demo: znalezisko R5 po ~18 s
        inbox = json.loads(urllib.request.urlopen('http://127.0.0.1:8790/_inbox').read())
        assert inbox['observations'], 'znalezisko nie dotarło do SARIA'
        o = inbox['observations'][0]
        assert o['source'] == 'MeSAR' and o['type'] in ('znalezisko', 'slad', 'swiadek', 'zagrozenie', 'inne', 'odnaleziono_osobe') and o['team_name'], o
        ts = [x for x in inbox['task_status'] if x['task_id'] == 't0s0' and 'coverage_pct' in x]
        assert ts and ts[0]['status'] == 'w_toku' and 5 <= ts[0]['coverage_pct'] <= 30 and abs(ts[0]['pod_pct'] - 0.6 * ts[0]['coverage_pct']) <= 1, inbox['task_status']
        assert any(x['task_id'] == 'cel0' and x['status'] == 'zakonczone' for x in inbox['task_status']), inbox['task_status']
        urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8790/_bump', method='POST')).read()
        pg.click('.dtabs [data-go=wywiad]'); pg.click('#srLoad'); pg.wait_for_timeout(800)
        assert 'wersja 2' in pg.inner_text('#app').lower(), 'brak nowej wersji planu'

        pg.screenshot(path=f'{OUT}/dowodca_saria_wywiad.png')
        br.close()
finally:
    mock.terminate(); srv.shutdown()
print('BŁĘDY', errors) if errors else print('saria OK')
