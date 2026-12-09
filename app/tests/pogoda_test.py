"""Nakładki Wiatr i Temperatura (Open-Meteo, 9.12.2026): siatka punktów, jedno zapytanie, wybór godziny, dane z pamięci bez sieci."""
import http.server, threading, functools, os, re, json, datetime
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright
T = os.path.dirname(os.path.abspath(__file__)); WWW = os.path.join(T, '..', 'www'); OUT = os.path.join(T, 'out'); os.makedirs(OUT, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8843), functools.partial(Q, directory=WWW)); threading.Thread(target=srv.serve_forever, daemon=True).start()
calls = []; online = [True]
def om(route):
    if not online[0]: return route.abort()
    q = parse_qs(urlparse(route.request.url).query); calls.append(q)
    la = q['latitude'][0].split(','); n = len(la)
    h0 = datetime.datetime.now(datetime.timezone.utc).replace(minute=0, second=0, microsecond=0) - datetime.timedelta(hours=1)
    times = [(h0 + datetime.timedelta(hours=i)).strftime('%Y-%m-%dT%H:%M') for i in range(9)]
    one = lambda i: {'latitude': float(la[i]), 'hourly': {'time': times, 'temperature_2m': [-2 + k for k in range(9)], 'wind_speed_10m': [5 + 5 * k for k in range(9)], 'wind_direction_10m': [270] * 9, 'wind_gusts_10m': [12 + 6 * k for k in range(9)]}}
    body = [one(i) for i in range(n)] if n > 1 else one(0)
    route.fulfill(status=200, body=json.dumps(body), headers={'content-type': 'application/json', 'access-control-allow-origin': '*'})
with sync_playwright() as p:
    br = p.chromium.launch(); c = br.new_page(viewport={'width': 1600, 'height': 950}); errs = []; c.on('pageerror', lambda x: errs.append(str(x)))
    c.route(re.compile(r'.*api\.open-meteo\.com/v1/forecast\?latitude=.*,.*'), om)
    c.route(re.compile(r'.*(arcgisonline|tile\.openstreetmap|/tiles/|terrarium|geoportal|mapy\.com|overpass).*'), lambda r: r.fulfill(status=404, body=''))
    c.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"mapa\"'); localStorage.setItem('mesar.mapcfg', JSON.stringify({ base: 'none', over: ['wiatr', 'temp'] }));}")
    c.goto('http://127.0.0.1:8843/index.html'); c.wait_for_timeout(1500)
    calls.clear(); c.evaluate("window.mesarMap.setView([49.80, 19.05], 13)"); c.wait_for_timeout(1800)
    nw = c.locator('.meteo .mw').count(); nt = c.locator('.meteo .mt').count()
    assert nw >= 20 and nw == nt and nw <= 140, (nw, nt)
    assert len(calls) <= 2, ('jedno zapytanie na nakładkę (wspólna pamięć)', len(calls))
    assert c.locator('.meteo .mw b').first.inner_text().startswith('10'), c.locator('.meteo .mw b').first.inner_text()   # teraz = 10 km/h
    assert c.locator('.meteo .mt').first.inner_text() == '−1°', c.locator('.meteo .mt').first.inner_text()
    rot = c.locator('.meteo .mw svg').first.get_attribute('style'); assert 'rotate(90deg)' in rot, rot   # z zachodu (270°) → wieje na wschód
    c.screenshot(path=f'{OUT}/pogoda_wiatr_temp.png')
    c.click('#lyChips [data-mh="3"]'); c.wait_for_timeout(500)
    assert c.locator('.meteo .mt').first.inner_text() == '2°' and c.locator('.meteo .mw b').first.inner_text().startswith('25'), 'prognoza +3 h'
    assert c.locator('#lyChips [data-mh="3"].on').count() == 1 and re.search(r'z \d\d:\d\d', c.inner_text('#lyChips .meteoh')), c.inner_text('#lyChips .meteoh')
    k0 = len(calls); c.evaluate("window.mesarMap.setZoom(14)"); c.wait_for_timeout(1500); assert c.locator('.meteo .mw').count() > 0
    online[0] = False; c.reload(); c.wait_for_timeout(1500); c.evaluate("window.mesarMap.setView([49.80, 19.05], 13)"); c.wait_for_timeout(1200)
    assert c.locator('.meteo .mw').count() >= 20, 'bez sieci: dane z pamięci'
    assert not errs, errs
    br.close()
srv.shutdown(); print('POGODA OK')
