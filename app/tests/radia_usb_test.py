"""Odczyt radiów po USB (mesarctl): udawany przekaźnik i udawany companion na parze pty."""
import importlib.machinery, importlib.util, os, pty, struct, threading, time, tty, sys
L = importlib.machinery.SourceFileLoader('mesarctl', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'serwer-bazy', 'bin', 'mesarctl')); spec = importlib.util.spec_from_loader('mesarctl', L); M = importlib.util.module_from_spec(spec); L.exec_module(M)
def para():
    m, s = pty.openpty(); tty.setraw(m); tty.setraw(s); return m, os.ttyname(s)
def rpt(m):
    odp = {'ver': 'v1.11.0-mesar-0.5.0 (Build: 20-Dec-2026)', 'get name': '> RPT-WOZ', 'get radio': '>869.6179809,62.5,6,5', 'get tx': '> 22', 'board': 'RAK 11310', 'clock': '11:08 - 15/5/2024 UTC',
           'neighbors': 'A1B2C3D4:120:8\nE5F6A7B8:300:-3', 'sar gps': 'GPS: fix TAK, 49.771200,18.970500, wys 402 m, sat 9, wiek 0 s, zdania 2, bledy 1, czas 1797781512', 'sar': 'MeSAR 0.5.0: akcja nie (auto), preset SF6, kanal -, tryb osp, budzet 10% (zuzyte 0 ms/h), SAR 0, odrzucone 0', 'stats-core': '{"battery_mv":0,"uptime_secs":120}', 'stats-radio': '{"noise_floor":-112}', 'stats-packets': '{"recv":10,"sent":4}'}
    buf = b''
    while True:
        try: d = os.read(m, 256)
        except OSError: return
        buf += d
        while b'\r' in buf:
            line, buf = buf.split(b'\r', 1); c = line.decode().strip()
            if not c: continue
            if c.startswith('time '): odp['clock'] = 'ustawiony ' + c[5:]; os.write(m, (c + '\n  -> OK - clock set: 14:55 - 20/12/2026 UTC\n').encode()); continue
            os.write(m, (c + '\n  -> ' + odp.get(c, 'Unknown command') + '\n').encode())
ZEG = {'d': -86400 * 900}   # companion po starcie: data z maja 2024
def comp(m):
    buf = b''
    def wyslij(p): os.write(m, b'>' + struct.pack('<H', len(p)) + p)
    while True:
        try: d = os.read(m, 256)
        except OSError: return
        buf += d
        while True:
            i = buf.find(b'<')
            if i < 0 or len(buf) < i + 3: break
            n = struct.unpack('<H', buf[i + 1:i + 3])[0]
            if len(buf) < i + 3 + n: break
            p, buf = buf[i + 3:i + 3 + n], buf[i + 3 + n:]
            if p[0] == 22: wyslij(bytes([13, 9, 50, 8]) + struct.pack('<I', 123456) + b'20 Dec 2026\0' + b'RAK 11310'.ljust(40, b'\0') + b'v1.19.0-sar0.15.1'.ljust(20, b'\0') + bytes([0, 0]))
            elif p[0] == 1: wyslij(bytes([5, 1, 22, 22]) + bytes(range(32)) + struct.pack('<ii', 49771200, 18970500) + bytes([0, 0, 0, 0]) + struct.pack('<II', 869618, 62500) + bytes([6, 5]) + 'Dowódca wóz'.encode())
            elif p[0] == 20: wyslij(bytes([12]) + struct.pack('<HII', 0, 120, 1400))
            elif p[0] == 5: wyslij(bytes([9]) + struct.pack('<I', int(time.time()) + ZEG['d']))
            elif p[0] == 6: ZEG['d'] = struct.unpack('<I', p[1:5])[0] - int(time.time()); wyslij(bytes([0]))
m1, d1 = para(); m2, d2 = para(); m3, d3 = para()
threading.Thread(target=rpt, args=(m1,), daemon=True).start(); threading.Thread(target=comp, args=(m2,), daemon=True).start()
t0 = time.time(); r = M.radio_czytaj({'dev': d1, 'id': 'a', 'vid': '2e8a', 'pid': '', 'sn': 'E66AAAA1', 'model': '', 'uklad': 'RP2040'}); print('rpt', round(time.time() - t0, 1), 's')
assert r['fw_mesar'] == '0.5.0' and 'tryb osp' in r['sar'] and r['gps']['fix'] and abs(r['gps']['lat'] - 49.7712) < 1e-6 and r['gps']['sat'] == 9, r
assert r['rola'] == 'przekaźnik' and r['nazwa'] == 'RPT-WOZ' and r['sf'] == '6' and r['freq'] == '869.618' and r['moc'] == '22 dBm' and 'E5F6A7B8' in r['sasiedzi'] and r['stat']['noise_floor'] == -112 and r['stat']['recv'] == 10 and r.get('zegar_ustawiony') and 'ustawiony' in r['zegar'], r
c = M.radio_czytaj({'dev': d2, 'id': 'b', 'vid': '2e8a', 'pid': '', 'sn': 'E66BBBB2', 'model': '', 'uklad': 'RP2040'})
assert c['rola'] == 'companion' and c['nazwa'] == 'Dowódca wóz' and c['sf'] == '6' and c['freq'] == '869.618' and c['bw'] == '62.5' and c['wersja'] == 'v1.19.0-sar0.15.1' and c['fw_mesar'] == '0.15.1' and c['plytka'] == 'RAK 11310' and abs(c['lat'] - 49.7712) < 1e-6 and c['pamiec_kb'] == [120, 1400], c
assert c['zegar_ustawiony'] and abs(c['zegar_roznica']) <= 2, c
assert M.czas_pl(1797895440) == '22.12.2026 00:24' and M.czas_pl(1784000000).endswith(':33'), M.czas_pl(1797895440)
assert M.rpt_zegar('23:24 - 21/12/2026 UTC') == 1797895440
x = M.radio_czytaj({'dev': d3, 'id': 'c', 'vid': '2e8a', 'pid': '', 'sn': 'E66CCCC3', 'model': '', 'uklad': 'RP2040'}); assert x['rola'] == 'nieznane' and 'nie odpowiada' in x['blad'], x
print(M.radia_md({'czas': 0, 'radia': [r, c, x]})); print('RADIA USB OK')
# --- dziennik wgrywania firmware: próba, w której radio nie przechodzi w tryb wgrywania (dysk RPI-RP2 się nie pojawia) ---
import tempfile, json
T = tempfile.mkdtemp(); M.RADIA_LOG = T + '/log.jsonl'; M.RADIA = T + '/radia.json'; M.log = lambda *a: None; M.zgoda = lambda *a: None; M.radia_zablokuj = lambda **k: True
M.radio_usb = lambda: [{'dev': d1, 'id': 'a', 'vid': '2e8a', 'pid': '', 'sn': 'E66AAAA1', 'model': '', 'uklad': 'RP2040'}]
uf2 = T + '/MeSAR-Repeater-RAK11310-0.5.0.uf2'; open(uf2, 'wb').write(b'UF2\n' + b'\0' * (512 * 400 - 4)); M.fw_pobierz = lambda rola: (uf2, {'plik': 'MeSAR-Repeater-RAK11310-0.5.0.uf2', 'wersja': '0.5.0', 'wydano': '2026-12-20T15:48:00Z'}); M.FW_DIR = T + '/fw'; M.FW_JSON = M.FW_DIR + '/fw.json'
wolane = []; M.rp2040_bootsel = lambda dev, sposob=1: wolane.append(sposob)   # pty nie ma linii DTR — sprawdzamy tylko kolejność prób
M.time_sleep = time.sleep; kody = []
try: M.radio_wgraj('rpt', 'AAAA1')
except SystemExit as e: kody.append(e.code)
W = M.fw_dziennik(); kroki = [(w['krok'], w['ok']) for w in W]
assert wolane == [1, 2, 1], wolane
assert kody == [5] and kroki[0] == ('start', None) and ('pobranie', True) in kroki and ('tryb wgrywania', False) in kroki and kroki[-1] == ('koniec', False) and 'bez zmian' in W[-1]['tekst'] and len({w['proba'] for w in W}) == 1, (kody, kroki)
assert 'RPT-WOZ' in W[0]['tekst'] and '200 kB' in next(w['tekst'] for w in W if w['krok'] == 'pobranie'), W
print(M.fw_dziennik_txt(W)); print('DZIENNIK WGRYWANIA OK')
# --- przekaźnik nie dostaje firmware companiona (i odwrotnie) ---
open(M.RADIA_LOG, 'w').close(); kody = []
try: M.radio_wgraj('companion', 'AAAA1')
except SystemExit as e: kody.append(e.code)
W = M.fw_dziennik(); assert kody == [6] and [w['krok'] for w in W] == ['wybór radia', 'koniec'] and 'przekaźnik' in W[0]['tekst'] and wolane == [1, 2, 1], (kody, W)
print('BLOKADA RÓL OK')
# --- nowe firmware na GitHubie → kopia na serwerze i wpis w dzienniku (udawany GitHub) ---
import io, urllib.request as U
wydane = {'t': '2026-12-20T15:48:00Z', 'v': '0.5.0'}
class R(io.BytesIO):
    def __enter__(self): return self
    def __exit__(self, *a): pass
def udawany(req, timeout=0):
    url = req.full_url
    if 'api.github.com' in url: return R(json.dumps({'assets': [{'name': f"MeSAR-Repeater-RAK11310-{wydane['v']}.uf2", 'updated_at': wydane['t'], 'browser_download_url': 'https://x/rpt'}, {'name': 'MeSAR-Companion-RAK11310-USB-0.15.1.uf2', 'updated_at': '2026-12-20T15:48:00Z', 'browser_download_url': 'https://x/comp'}]}).encode())
    return R(b'UF2\n' + b'\0' * (512 * 300 - 4))
M.urllib.request.urlopen = udawany; open(M.RADIA_LOG, 'w').close()
d = M.fw_sprawdz(); assert d['pliki']['rpt']['wersja'] == '0.5.0' and d['pliki']['companion']['wersja'] == '0.15.1' and not d['blad'] and os.path.exists(M.FW_DIR + '/MeSAR-Repeater-RAK11310-0.5.0.uf2'), d
assert [w['krok'] for w in M.fw_dziennik()] == ['nowe firmware'] * 2
M.fw_sprawdz(); assert len(M.fw_dziennik()) == 2, 'bez zmian na GitHubie — bez nowych wpisów'
wydane['t'] = '2026-12-21T09:00:00Z'; n0 = len(M.fw_dziennik()); M.fw_sprawdz(); assert len(M.fw_dziennik()) == n0 and M.fw_stan()['pliki']['rpt']['wydano'] == wydane['t']   # ta sama wersja zbudowana jeszcze raz: bez wpisu
wydane['v'] = '0.5.1'; d = M.fw_sprawdz(); assert 'nowa wersja 0.5.1 (była 0.5.0)' in M.fw_dziennik()[-1]['tekst'] and not os.path.exists(M.FW_DIR + '/MeSAR-Repeater-RAK11310-0.5.0.uf2') and d['pliki']['rpt']['wersja'] == '0.5.1'
def padl(req, timeout=0): raise U.URLError('brak sieci')
M.urllib.request.urlopen = padl; d = M.fw_sprawdz(); assert 'GitHub' in d['blad'] and d['pliki']['rpt']['wersja'] == '0.5.1', d   # bez internetu zostaje kopia
print('NOWE FIRMWARE OK')
