"""Test kart BSP i prognozy z podstawioną odpowiedzią Open-Meteo (bez internetu)."""
import http.server, threading, functools, os, json, time
from playwright.sync_api import sync_playwright
WWW = os.path.join(os.path.dirname(__file__), '..', 'www'); OUT = os.path.join(os.path.dirname(__file__), 'out')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8766), functools.partial(http.server.SimpleHTTPRequestHandler, directory=WWW))
threading.Thread(target=srv.serve_forever, daemon=True).start()
t0 = int(time.time()) // 3600 * 3600
times = [time.strftime('%Y-%m-%dT%H:%M', time.localtime(t0 + i * 3600)) for i in range(-48, 72)]
n = len(times)
H = {'time': times, 'temperature_2m': [2.0 - i * 0.2 for i in range(n)], 'apparent_temperature': [-2.0] * n, 'relative_humidity_2m': [90] * n, 'dew_point_2m': [0.5] * n,
     'precipitation': [0, 0, 0.3] + [0] * (n - 3), 'precipitation_probability': [20] * n, 'weather_code': [3] * n, 'cloud_cover': [80] * n, 'cloud_cover_low': [60] * n,
     'visibility': [8000] * n, 'freezing_level_height': [600] * n, 'wind_speed_10m': [3.5] * n, 'wind_speed_80m': [6.2] * n, 'wind_speed_120m': [7.4 + i * 0.3 for i in range(n)],
     'wind_direction_10m': [280] * n, 'wind_direction_120m': [285] * n, 'wind_gusts_10m': [7.0] * n}
body = json.dumps({'elevation': 520, 'hourly': H})
errors = []
with sync_playwright() as p:
    br = p.chromium.launch(); pg = br.new_page(viewport={'width': 1194, 'height': 1100})
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.route('https://api.open-meteo.com/**', lambda r: r.fulfill(status=200, content_type='application/json', body=body, headers={'Access-Control-Allow-Origin': '*'}))
    pg.route('https://danepubliczne.imgw.pl/**', lambda r: r.fulfill(status=200, content_type='application/json', body='[]', headers={'Access-Control-Allow-Origin': '*'}))
    pg.add_init_script("localStorage.clear(); localStorage.setItem('mesar.roleChosen','true'); localStorage.setItem('mesar.myId','0'); localStorage.setItem('mesar.dtab','\"warunki\"'); localStorage.setItem('mesar.wywiad', JSON.stringify({profile:'demencja', lkp:{lat:49.8, lon:19.05}}));")
    pg.goto('http://127.0.0.1:8766/index.html'); pg.wait_for_timeout(800)
    pg.click('#wxBtn'); pg.wait_for_timeout(2500)
    txt = pg.inner_text('#app')
    pg.screenshot(path=f'{OUT}/dowodca_bsp.png', full_page=True)
    assert 'Wiatr 120 m' in txt and 'Prognoza godzinowa'.upper() in txt.upper(), txt[:500]
    assert 'oblodzenie' in txt.lower()
    assert 'hipotermia' in txt.lower() and 'ciepły i martwy' in txt, 'brak karty hipotermii'
    pg.fill('#hy_age', '90'); pg.press('#hy_age', 'Tab'); pg.wait_for_timeout(500)
    pg.evaluate("document.querySelector('.dgrid').scrollTop = 99999"); pg.wait_for_timeout(300); pg.screenshot(path=f'{OUT}/dowodca_hipotermia.png')
    br.close()
srv.shutdown()
print('BŁĘDY', errors) if errors else print('meteo OK')
