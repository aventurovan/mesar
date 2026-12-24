"""Panel serwera bazy (schemat K4): prawdziwy agent i pliki panelu, udawany stan serwera. Schemat, każdy widok, stare linki, zachowanie rozwinięć, telefon."""
import http.server, importlib.util, json, os, threading, time
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); SB = os.path.join(HERE, '..', '..', 'serwer-bazy'); OUT = os.path.join(HERE, 'out')
sp = importlib.util.spec_from_file_location('agent', SB + '/panel/agent.py'); A = importlib.util.module_from_spec(sp); sp.loader.exec_module(A); A.SECRET = 'x'
import math, tempfile
A.POM_PLIK = tempfile.mkdtemp() + '/pomiary.jsonl'; t = int(time.time())
def pom(m): c = 5 + 4 * math.sin(m / 90) + (55 if 700 < m < 760 else 0) + (m * 7919 % 7); return [t - m * 60, round(c, 1), round(26 + 3 * math.sin(m / 400), 1), round(41 + c / 4, 1)]
with open(A.POM_PLIK, 'w') as f: f.writelines(json.dumps(pom(m)) + '\n' for m in range(3600, 0, -1) if not 1500 < m < 1620); f.write('[17978')   # 60 h, dziura 2 h (serwer wyłączony), urwany zapis
A.pom_wczytaj(); assert 2700 < len(A.POM) <= 2881, len(A.POM); A.pom_przepisz(); assert len(open(A.POM_PLIK).readlines()) == len(A.POM)
D = A.pomiary(); assert D['krok'] == 300 and 540 < len(D['p']) < 580 and max(p[2] for p in D['p']) > 60, len(D['p'])
T = int(time.time()); W16 = ['02', '04', '06', '08', '10', '12', '14', '16', '18', '20', '22', '24', '26', '28', '30', '32']
woj = [{'kod': k, 'nazwa': k, 'zbudowane': '2026-12-08', 'bajty': 8e8, 'komplet': True} for k in W16]
def w(i, n, **k): return {'id': i, 'nazwa': n, 'zrodlo': 'R2', 'pliki': 20, 'bajty': 9e9, 'r2_pliki': 20, 'wersja': '2026-12-08', **k}
us = lambda n, st='dziala', o='Up 2 hours': {'nazwa': n, 'rodzaj': 'docker', 'stan': st, 'opis': o}
S = {'host': '349S14', 'nazwa': 'Serwer bazy', 'czas': T, 'uptime_s': 190000, 'cpu': 4, 'load': .2, 'rdzenie': 8, 'temp': 41, 'ram': {'razem': 16e9, 'uzyte': 4e9}, 'dyski': [{'razem': 2.4e11, 'uzyte': 9e10}, {'razem': 1e12, 'uzyte': 6.2e11}],
     'uslugi': [us(n) for n in ('caddy', 'kafle', 'valhalla', 'mosquitto', 'mediamtx', 'cloudflared', 'panel', 'auth', 'radio', 'chrony', 'docker')],
     'urzadzenia': [{'nazwa': 'sdr_adsb', 'opis': 'SDR ADS-B (NESDR)', 'jest': False, 'cel': ''}, {'nazwa': 'rid', 'opis': 'Odbiornik Remote ID', 'jest': False, 'cel': ''}], 'usb': ['Raspberry Pi RP2040'], 'gps': {'stratum': 3, 'odchylka_ms': 0.4}, 'ups': {},
     'siec': {'adresy': ['192.168.1.13'], 'brama': '192.168.1.1', 'interfejs': 'enp1s0', 'internet_ms': 20}, 'runner': {'zainstalowany': True, 'stan': 'active'}, 'tunel': True, 'tls': 'local.mesar.pl', 'akcja': False, 'wersja': {'sha': 'b50fb3baaa', 'kiedy': '2026-12-21 23:20'},
     'prosby': [], 'kopie': [{'plik': 'mesar-20261221-0300.tar.gz', 'rozmiar': 91000}], 'mapy': 3.1e11, 'kafle': {'local': 900, 'remote': 12, 'miss': 1, 'netDown': False},
     'mapy_spis': {'kiedy': 'x', 'ostatnia_kopia': {'kiedy': '2026-12-20 03:10', 'pobrane': 4, 'bledy': 0}, 'warstwy': [w('tiles/bdot', 'BDOT10k', woj=woj), w('osmv', 'OSM'), w('tiles/nmt', 'NMT', woj=woj), w('osm', 'Obiekty'), w('trasy', 'Trasy'), w('nmt1', 'NMT 1 m')]},
     'restart_wymagany': False, 'konta': {'ok': T - 100, 'konta': 6, 'token': True}, 'ekrany': [{'nazwa': 'tv1', 'kiedy': '2026-12-17', 'temu': 2, 'widok': 'mapa'}, {'nazwa': 'tv2', 'kiedy': '2026-12-17'}, {'nazwa': 'Dowódca', 'typ': 'maly', 'kiedy': 'x', 'temu': 1, 'widok': 'radar', 'rssi': -55, 'fw': '0.1.0'}, {'nazwa': 'Wejście', 'typ': 'maly', 'kiedy': 'x', 'temu': 720, 'widok': 'qr'}],
     'radia': {'czas': T, 'radia': [{'rola': 'przekaźnik', 'nazwa': 'MeSAR RPT', 'vid': '2e8a', 'sn': 'E66AAAA1', 'fw_mesar': '0.5.7', 'freq': '869.618', 'bw': '62.5', 'sf': '6', 'moc': '22', 'uklad': 'RP2040', 'dev': '/dev/ttyACM0', 'zegar': '22:20', 'zegar_roznica': 0, 'stat': {'uptime_secs': 7000, 'recv': 62, 'sent': 41, 'noise_floor': -117, 'last_rssi': -45, 'last_snr': 10.8}},
                                    {'rola': 'companion', 'nazwa': 'MeSAR Baza', 'vid': '2e8a', 'sn': 'E66BBBB2', 'fw_mesar': '0.15.7', 'zegar_roznica': -7200, 'freq': '869.618', 'sf': '6', 'moc': '22 dBm', 'uklad': 'RP2040', 'dev': '/dev/ttyACM1'}]},
     'fw': {'czas': T, 'pliki': {'rpt': {'wersja': '0.5.8', 'plik': 'a', 'wydano': 'x', 'pobrano': T}, 'companion': {'wersja': '0.15.7', 'plik': 'b', 'wydano': 'y', 'pobrano': T}}, 'wgrane': {'E66BBBB2': {'plik': 'b', 'wydano': 'wcześniej', 'kiedy': T}}},
     'radia_log': [{'t': T - 9000, 'proba': 'p1', 'rola': 'rpt', 'sn': 'E66AAAA1', 'krok': 'koniec', 'tekst': 'gotowe', 'ok': True}],
     'most': {'companion': {'jest': True, 'klienci': 2, 'rx': 40, 'tx': 90, 'ostatnia_rx': T - 600}, 'rid': {'jest': False, 'n': 0, 'fw': ''},
              'rpt': {'jest': True, 'odczyt': T, 'blad': '', 'gps': {'fix': True, 'lat': 49.81966, 'lon': 18.98935, 'wys': 359, 'sat': 9, 'wiek': 0}, 'sasiedzi': 'D9009CF6:600:-5',
                      'slyszy': [{'nazwa': 'MeSAR R1', 'nr': 1, 'snr': 10.3, 'rssi': -42, 'wiek': 18, 'ile': 9, 'klucz': '6531'}, {'nazwa': 'MeSAR Baza', 'nr': 0, 'snr': 10.5, 'rssi': -70, 'wiek': 18, 'ile': 9, 'klucz': '3A76'}]}}}
A.stan = lambda: json.dumps(S)
A.radio = lambda p, b=None, timeout=15: (200, json.dumps([] if 'historia' in p else {'jest': False, 'drony': [], 'dni': [], 'woz': None, 'blad': '', 'pominiete': []}).encode())
CTL = []
def ctl(*a, timeout=60): CTL.append(a); return 0, (json.dumps([{'opis': 'Wdrożenie wersji 95a85af', 'czas': T - 4000, 'decyzja': 'tak'}]) if a[0] == 'prosby' else 'wpis dziennika\n' * 5 if a[0] == 'dziennik' else 'log usługi' if a[0] == 'logi' else ''), ''
A.ctl = ctl
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 19304), A.H); srv.daemon_threads = True; threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    c = b.new_context(timezone_id='America/New_York', viewport={'width': 1920, 'height': 1080}, extra_http_headers={'X-Mesar-Panel': 'x'}); g = c.new_page(); g.on('pageerror', lambda e: errs.append(str(e))); g.on('dialog', lambda d: d.accept())
    U = 'http://127.0.0.1:19304/admin/'
    g.goto(U); g.wait_for_selector('.nd'); g.wait_for_timeout(400)
    v = lambda: g.inner_text('#view')
    assert 'Wszystko działa' in v(), v()[:300]
    s = g.inner_text('#schIn'); assert all(x in s for x in ('MeSAR R1', 'D9009CF6', 'Companion', 'Baza', 'działa 2 z 4', 'ostatnia 21.12 03:00', 'komplet')), s
    assert 'wóz' not in (s + v()).lower() and 'wozu' not in g.inner_text('body').lower()
    g.screenshot(path=OUT + '/k4_dom.png')
    z = g.inner_text('#zegar'); import datetime, zoneinfo; pl = datetime.datetime.now(zoneinfo.ZoneInfo('Europe/Warsaw')); assert pl.strftime('%H:') in z and str(pl.year) in z, z
    assert g.locator('#wyk svg').count() == 3 and 'najwięcej' in v() and g.locator('#wyk .wy[data-w=cpu] svg > path[stroke-linejoin]').get_attribute('d').count('M') == 2, 'wykresy albo przerwa po wyłączeniu'
    g.hover('#wyk .wy[data-w=ram] svg', position={'x': 300, 'y': 60}); g.wait_for_timeout(200); assert 'Temperatura procesora:' in g.inner_text('#wykT') and g.locator('.kur:not([hidden])').count() == 3; g.screenshot(path=OUT + '/k4_wykres.png')
    g.click('.nd:has-text("Przekaźnik")'); g.wait_for_timeout(300); t = v(); assert 'zgodne z serwerem' in t and 'GPS bazy' in t and 'jest nowsze: 0.5.8' in t and 'sygnał bardzo dobry, +10,3 dB' in t and 'Wgraj nowe firmware' in t, t
    g.click('summary:has-text("Dane techniczne")'); S['most']['rpt']['gps']['sat'] = 7; g.wait_for_timeout(5800)
    assert '7 sat.' in v() and g.locator('details[data-k=dtrpt]').get_attribute('open') is not None, 'rozwinięcie znikło po odświeżeniu'
    g.screenshot(path=OUT + '/k4_rpt.png')
    g.click('[data-ru=advert]'); g.wait_for_timeout(400); assert ('radio-ust', 'E66AAAA1', 'advert') in CTL, CTL
    g.click('.nd:has-text("Companion")'); g.wait_for_timeout(300); t = v(); assert 'spóźnia się o 2 h 0 min' in t and '0.15.7, aktualne' in t and 'Wgraj nowe firmware' not in t, t   # ta sama wersja, tylko później zbudowana
    for h, sl in (('LoRa', 'Przekaźnik'), ('Mapy offline', 'Lasy, wody, budynki'), ('Zdalne zarządzanie', 'zatwierdzone'), ('Urządzenia', 'Usługi'), ('Sieć i łącza', 'local.mesar.pl'), ('Kopie i aktualizacje', 'mesar-20261221-0300'), ('Companion', 'Ostatnia ramka z radia'), ('Ekrany TV', 'teraz: radar · Wi-Fi: sygnał bardzo dobry'), ('Urządzenia dowódcy', 'app.mesar.pl'), ('Dziennik', 'wpis dziennika'), ('Odbiornik Remote ID', 'Odbiornik na USB'.upper())):
        g.evaluate('h => { location.hash = h; }', h); g.wait_for_timeout(700); assert sl in v(), (h, v()[:300]); g.screenshot(path=f'{OUT}/k4_{h.split()[0]}.png')
        assert g.evaluate("(() => { const e = document.querySelector('#view'); return e.scrollWidth <= e.clientWidth + 1; })()"), 'szerokość ' + h
    g.evaluate("location.hash = 'Serwer'"); g.wait_for_timeout(400); g.click('[data-log=caddy]'); g.wait_for_timeout(600); assert 'log usługi' in v()
    g.wait_for_timeout(5500); assert 'log usługi' in v(), 'logi znikły po odświeżeniu'
    g.click('#szerBtn'); g.wait_for_timeout(300); assert not g.locator('#sch').is_visible(); g.click('#szerBtn'); g.wait_for_timeout(200); assert g.locator('#sch').is_visible()
    # coś nie działa i czeka zgoda
    S['most']['rpt'] = {'jest': False}; S['uslugi'][1]['stan'] = 'exited'; S['siec']['internet_ms'] = None; S['prosby'] = [{'id': 'q1', 'opis': 'Wdrożenie wersji abc1234 na serwer bazy (konfiguracja usług, panel, aplikacja MeSAR)', 'czas': T - 60, 'run': '1'}]
    g.click('.logo'); g.wait_for_timeout(5600); t = v(); assert 'Do sprawdzenia: 3' in t and 'Zatwierdź' in t, t; g.screenshot(path=OUT + '/k4_awaria.png')
    g.click('[data-dec=q1][data-tak="1"]'); g.wait_for_timeout(400); assert ('decyzja', 'q1', 'tak') in CTL
    for wd, hg in ((1366, 768), (820, 1180), (390, 844)):
        g.set_viewport_size({'width': wd, 'height': hg}); g.click('.logo'); g.wait_for_timeout(500); g.screenshot(path=f'{OUT}/k4_{wd}.png')
        assert g.evaluate("document.documentElement.scrollWidth <= innerWidth"), wd
    g.click('.nd:has-text("Mapy")'); g.wait_for_timeout(400); assert not g.locator('#sch').is_visible() and g.evaluate("document.querySelector('.main').scrollTop") == 0; g.screenshot(path=OUT + '/k4_390_mapy.png'); g.click('.wroc'); g.wait_for_timeout(300); assert g.locator('#sch').is_visible()
    assert not errs, errs
print('PANEL SCHEMAT OK'); os._exit(0)
