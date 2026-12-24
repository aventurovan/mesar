"""Mapa małego ekranu 3,5" (serwer-bazy/auth/mapa_ekran.py): kadr, noc, zapas ortofoto, RGB565, pobieranie po zmianie. Kafle z próbki mapy okolic Wapienicy."""
import datetime, http.server, io, os, re, sys, tempfile, threading, time
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = HERE + '/out'; os.makedirs(OUT, exist_ok=True); sys.dont_write_bytecode = True
os.environ['MESAR_KAFLE_URL'] = 'http://127.0.0.1:18931/tiles'; sys.path.insert(0, HERE + '/../../serwer-bazy/auth')
import mapa_ekran as M
MAPA = Image.open(HERE + '/../../docs/makiety/demo/wapienica.png').convert('RGB'); X0, Y0 = 9053, 5577; ile = {'mapa': 0, 'orto': 0}; tryb = {'mapa': True}     # próbka: z14, lewy górny kafel
class K(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        m = re.match(r'/tiles/(mapa|orto)/(\d+)/(\d+)/(\d+)\.(png|jpg)$', self.path); w, z, x, y = m[1], int(m[2]), int(m[3]), int(m[4]); ile[w] += 1
        if w == 'mapa' and not tryb['mapa']: self.send_response(404); self.send_header('Content-Length', '0'); self.end_headers(); return
        s = 2.0 ** (14 - z); b = ((x * s - X0) * 256, (y * s - Y0) * 256); o = MAPA.crop((int(b[0]), int(b[1]), int(b[0] + 256 * s), int(b[1] + 256 * s))).resize((256, 256)) if w == 'mapa' else Image.new('RGB', (256, 256), (70, 95, 60))
        f = io.BytesIO(); o.save(f, 'PNG' if m[5] == 'png' else 'JPEG'); self.send_response(200); self.send_header('Content-Length', str(len(f.getvalue()))); self.end_headers(); self.wfile.write(f.getvalue())
threading.Thread(target=http.server.ThreadingHTTPServer(('127.0.0.1', 18931), K).serve_forever, daemon=True).start()
import math
def ll(px, py):     # piksel próbki → współrzędne
    n = 2 ** 14; x, y = X0 + px / 256, Y0 + py / 256; return [math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n)))), x / n * 360 - 180]
SEKT = [('A-01', 2, [(470, 300), (585, 290), (590, 395), (560, 440), (480, 430)]), ('A-04', 6, [(590, 290), (705, 300), (715, 400), (640, 410), (612, 385)]), ('B-02', 1, [(480, 436), (560, 446), (572, 500), (560, 560), (470, 550)]), ('B-03', 0, [(642, 416), (718, 406), (730, 540), (580, 560), (590, 480)])]
snap = {'act': {'base': ll(628, 408)}, 'secs': [{'name': n, 'st': st, 'pts': [ll(*p) for p in ps]} for n, st, ps in SEKT], 'teams': [{'no': i + 1, 'name': f'Z{i + 1}', 'sos': {'at': 1} if i == 1 else None} for i in range(4)] + [{'no': 5, 'name': 'bez GPS'}]}
poz = dict(zip(('Z1', 'Z2', 'Z3', 'Z4'), [ll(520, 345), ll(655, 333), ll(515, 485), ll(665, 465)])); d = M.dane(snap, poz.get)
assert len(d['sek']) == 4 and len(d['zes']) == 4 and d['zes'][1][2] is True, d
k = M.kadr(d); assert 13 <= k[2] <= 15, k; assert all(M._pasuje(k, M._ramka([p])) for _, _, ps in d['sek'] for p in ps), 'cała akcja w kadrze'
o, kom = M.rysuj(d, k, False); assert kom and o.size == (330, 320); o.save(OUT + '/mapa_dzien.png'); open(OUT + '/mapa.raw', 'wb').write(M.rgb565(o)); z = M.paczka(o); open(OUT + '/mapa.z', 'wb').write(z); print('paczka', len(z)); assert 5000 < len(z) < 110000 and len(__import__('zlib').decompress(z)) == 512 + 330 * 320; M.rysuj(d, k, True)[0].save(OUT + '/mapa_noc.png')
# kadr nie skacze przy małym ruchu, a poszerza się, gdy zespół wychodzi poza widok; daleka baza nie pomniejsza mapy
d2 = M.dane(snap, {**poz, 'Z1': ll(530, 350)}.get); assert M.kadr(d2, k) == k; d3 = M.dane(snap, {**poz, 'Z1': ll(100, 100)}.get); k3 = M.kadr(d3, k); assert k3 != k and k3[2] < k[2]; assert M.kadr(d, k3) == k3 or k3[2] < k[2] - .8
s4 = {**snap, 'act': {'base': [49.82, 19.45]}}; assert abs(M.kadr(M.dane(s4, poz.get))[2] - k[2]) < .6, 'baza 30 km dalej'
assert M.kadr(M.dane(None, poz.get, [49.8, 19.0]))[2] == 14 and M.kadr(M.dane({'end': 1}, poz.get)) is None and M.dane({'act': {'base': [None, None]}, 'secs': [{'pts': [[1, 'x'], None]}], 'teams': [{}]}, lambda n: None)['sek'] == []
# noc: Bielsko 24.12 zachód 15:46, świt ok. 7:00
T = lambda h, m: datetime.datetime(2026, 12, 24, h, m, tzinfo=datetime.timezone(datetime.timedelta(hours=1))).timestamp(); assert [M.noc(49.8, 19, T(*x)) for x in ((3, 0), (9, 0), (12, 0), (15, 30), (17, 0), (23, 0))] == [True, False, False, False, True, True]
raw = M.rgb565(Image.new('RGB', (2, 1), (255, 0, 0))); assert raw == b'\x00\xf8' * 2 and M.rgb565(Image.new('RGB', (1, 1), (0, 255, 8))) == b'\xe1\x07'
# numer obrazu zmienia się tylko po zmianie danych; brak mapy → ortofoto z dysku
E = M.MapaEkranu(); assert E.odswiez(d) == ''; t = time.time()
while not E.nr and time.time() - t < 10: time.sleep(.05)
n1 = E.odswiez(d); assert len(n1) == 12 and len(E.raw) == 330 * 320 * 2; E.at = 0; E.odswiez(d); time.sleep(.6); assert E.nr == n1; i0 = ile['mapa']; E.at = 0; E.odswiez(d2); t = time.time()
while E.nr == n1 and time.time() - t < 10: time.sleep(.05)
assert E.nr != n1 and ile['mapa'] == i0, 'ruch zespołu nie czyta kafli od nowa'
assert E.odswiez(M.dane({'end': 1}, poz.get)) == '' and E.raw == b'', 'po akcji mapa znika'
M._KAF.clear(); tryb['mapa'] = False; o, kom = M.rysuj(d, k, False); assert kom and ile['orto'] > 0; o.save(OUT + '/mapa_orto.png')
b = M.rysuj({'baza': None, 'sek': [], 'zes': [('12', tuple(ll(600, 400)), True)]}, (*M.merc(*ll(600, 400)), 15.0), False); print('MAPA EKRANU OK'); os._exit(0)
