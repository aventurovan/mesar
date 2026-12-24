"""MeSAR — mapa akcji dla małego ekranu 3,5" (24.12.2026, makieta M3): serwer bazy rysuje obraz 330 × 320 i oddaje go jako surowe RGB565.

- Podkład: kafle „Miasto” (OSM) z usługi kafle: powiat bielski z dysku, reszta z internetu i pamięci. Gdy brakuje więcej niż ćwierci kafli,
  bierze ortofotomapę, która jest na dysku dla całej Polski (działa bez internetu).
- Na mapie: sektory w kolorach statusu z aplikacji, zespoły z numerem (SOS czerwony), baza. Bez imion.
- Kadr sam obejmuje całą akcję i nie skacze przy każdym ruchu zespołu. Po zmroku podkład jest ciemny jak w aplikacji.
Rysowanie idzie w osobnym wątku, najwyżej co 5 s i tylko po zmianie; ekran pobiera obraz, gdy zmieni się jego numer."""
import hashlib, io, math, os, threading, time, urllib.request, zlib
try:
    from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFont
except ImportError:                      # bez python3-pil reszta usługi działa normalnie
    Image = None

W, H, SS = 330, 320, 3                   # SS: nadpróbkowanie, żeby linie i cyfry były gładkie
KAFLE = os.environ.get('MESAR_KAFLE_URL', 'http://127.0.0.1:9102/tiles')
CZCIONKA = os.path.join(os.path.dirname(os.path.realpath(__file__)), 'Inter-ExtraBold.ttf')
ZOL, CZER = (255, 212, 0), (184, 20, 27)
SEK = {1: (255, 23, 68), 2: (0, 168, 84), 3: (0, 130, 220), 4: (200, 50, 215), 5: (120, 130, 140), 6: (240, 150, 0)}   # secCol z aplikacji, przyciemnione na jasną mapę
SEK_N = {1: (255, 23, 68), 2: (0, 230, 118), 3: (64, 196, 255), 4: (224, 64, 251), 5: (154, 163, 173), 6: (255, 171, 0)}
_KAF = {}                                # (warstwa, z, x, y) → obraz; mała pamięć, żeby ruch zespołu nie czytał mapy od nowa


def merc(lat, lon):
    """→ x, y w pikselach mapy świata przy z = 0 (0–256)"""
    s = math.sin(math.radians(max(-85, min(85, lat))))
    return (lon + 180) / 360 * 256, (0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * 256


def noc(lat, lon, t=None):
    """Słońce niżej niż 4° pod horyzontem (wzór NOAA uproszczony, błąd do kilku minut)"""
    t = time.time() if t is None else t
    d = t / 86400 - 10957.5
    g, q = math.radians((357.529 + .98560028 * d) % 360), (280.459 + .98564736 * d) % 360
    l, e = math.radians(q + 1.915 * math.sin(g) + .02 * math.sin(2 * g)), math.radians(23.439)
    ra, de = math.atan2(math.cos(e) * math.sin(l), math.cos(l)), math.asin(math.sin(e) * math.sin(l))
    ha = math.radians((280.46061837 + 360.98564736629 * d + lon) % 360) - ra
    return math.degrees(math.asin(math.sin(math.radians(lat)) * math.sin(de) + math.cos(math.radians(lat)) * math.cos(de) * math.cos(ha))) < -4


def _liczby(p):
    try:
        a, b = float(p[0]), float(p[1])
        return (a, b) if abs(a) <= 85 and abs(b) <= 180 and (a or b) else None
    except (TypeError, ValueError, IndexError, KeyError):
        return None


def dane(snap, poz, baza_gps=None):
    """Co ma być na mapie, z migawki aplikacji dowódcy. poz(nazwa zespołu) → (lat, lon) albo None"""
    act = None if not snap or snap.get('end') else snap.get('act')
    d = {'baza': _liczby((act or {}).get('base')) or _liczby(baza_gps), 'sek': [], 'zes': []}
    if act:
        for s in (snap.get('secs') or [])[:80]:
            p = [q for q in map(_liczby, (s.get('pts') or [])[:40]) if q]
            if len(p) > 2:
                d['sek'].append((str(s.get('name') or '')[:8], int(s.get('st') or 0), p))
        for t in (snap.get('teams') or [])[:40]:
            p = _liczby(poz(t.get('name')))
            if p:
                d['zes'].append((str(t.get('no', ''))[:3], (round(p[0], 5), round(p[1], 5)), bool(t.get('sos'))))
    return d


def _ramka(pts):
    q = [merc(*p) for p in pts]
    x, y = [a for a, _ in q], [b for _, b in q]
    return min(x), min(y), max(x), max(y)


def _pasuje(k, r, m=20):
    """Czy ramka r mieści się w kadrze k (cx, cy, z) z marginesem m pikseli"""
    s = 2 ** k[2]
    return all((abs(a - c) * s <= h / 2 - m) for a, c, h in ((r[0], k[0], W), (r[2], k[0], W), (r[1], k[1], H), (r[3], k[1], H)))


def kadr(d, byl=None):
    akcja = [p for _, _, ps in d['sek'] for p in ps] + [p for _, p, _ in d['zes']]
    if not akcja:
        return (*merc(*d['baza']), 14.0) if d['baza'] else None
    r = _ramka(akcja)
    if d['baza']:                        # baza daleko od miejsca akcji (np. jeszcze w remizie) nie pomniejsza mapy
        z = _ramka(akcja + [d['baza']])
        if max(z[2] - z[0], z[3] - z[1]) <= 2.5 * max(r[2] - r[0], r[3] - r[1], 256 * 800 / 2.6e7):
            r = z
    f = min((W - 60) / max(r[2] - r[0], 1e-9), (H - 60) / max(r[3] - r[1], 1e-9))
    z = max(6.0, min(16.5, math.floor(math.log2(f) * 4) / 4))
    if byl and _pasuje(byl, r) and byl[2] > z - .8:
        return byl                       # wszystko widać i nie jest za małe: kadr stoi w miejscu
    return (r[0] + r[2]) / 2, (r[1] + r[3]) / 2, z


def _kafel(w, z, x, y):
    k = (w, z, x, y)
    if k in _KAF:
        return _KAF[k]
    try:
        with urllib.request.urlopen(f'{KAFLE}/{w}/{z}/{x}/{y}.{"png" if w == "mapa" else "jpg"}', timeout=9) as r:
            o = Image.open(io.BytesIO(r.read())).convert('RGB')
    except Exception:
        return None
    while len(_KAF) > 60:
        _KAF.pop(next(iter(_KAF)))
    _KAF[k] = o
    return o


def podklad(k, ciemno):
    """→ (obraz W × H, warstwa, komplet?)"""
    for w, zmax in (('mapa', 17), ('orto', 16)):
        z = max(5, min(zmax, round(k[2])))
        s, n = 2 ** (k[2] - z), 2 ** z
        x0, y0 = k[0] * n - W / 2 / s, k[1] * n - H / 2 / s
        a, b, c, d = int(x0 // 256), int(y0 // 256), int((x0 + W / s) // 256), int((y0 + H / s) // 256)
        o, brak, ile = Image.new('RGB', ((c - a + 1) * 256, (d - b + 1) * 256), (214, 220, 214)), 0, 0
        for x in range(a, c + 1):
            for y in range(b, d + 1):
                ile += 1
                f = _kafel(w, z, x % n, y)
                if f is None:
                    brak += 1
                    if brak * 4 > ile + 3:
                        break
                else:
                    o.paste(f.resize((256, 256)) if f.size != (256, 256) else f, ((x - a) * 256, (y - b) * 256))
            else:
                continue
            break
        if brak * 4 <= ile:
            break
    o = o.resize((W, H), Image.LANCZOS, box=(x0 - a * 256, y0 - b * 256, x0 - a * 256 + W / s, y0 - b * 256 + H / s))
    if ciemno and w == 'mapa':           # jak filtr CSS aplikacji: invert + hue-rotate(180°) + przyciemnienie
        o = ImageChops.invert(o).convert('RGB', (-.574, 1.43, .144, 0, .426, .43, .144, 0, .426, 1.43, -.856, 0))
        o = ImageEnhance.Brightness(o).enhance(.85)
    elif ciemno:
        o = ImageEnhance.Brightness(o).enhance(.7)
    return o, w, brak == 0


def _w_srodku(x, y, pp):
    w = False
    for (a, b), (c, d) in zip(pp, pp[1:] + pp[:1]):
        if (b > y) != (d > y) and x < (c - a) * (y - b) / (d - b) + a:
            w = not w
    return w


def _podpis(x, y, pp, zaj):
    """Miejsce na nazwę sektora: jak najbliżej środka, w sektorze i nie pod znakiem"""
    def ocena(p):
        kol = sum(abs(a - p[0]) < 42 * SS and abs(b - p[1]) < dy * SS * .93 for a, b, dy in zaj)
        poza = sum(not _w_srodku(p[0] + dx * SS, p[1], pp) for dx in (-18, 18))
        return kol * 1000 + poza * 60 + math.hypot(p[0] - x, p[1] - y) / SS
    return min(((x + a * SS, y + b * SS) for b in range(-56, 57, 7) for a in range(-49, 50, 7)), key=ocena)


def rysuj(d, k, ciemno):
    o, w, komplet = podklad(k, ciemno)
    jasno = not ciemno and w == 'mapa'
    n = 2 ** k[2]
    P = lambda p: tuple(SS * v for v in ((merc(*p)[0] - k[0]) * n + W / 2, (merc(*p)[1] - k[1]) * n + H / 2))
    f = {r: ImageFont.truetype(CZCIONKA, r * SS) for r in (10, 16, 20)}
    g = Image.new('RGBA', (W * SS, H * SS), (0, 0, 0, 0))
    q = ImageDraw.Draw(g)
    kol = lambda st: (SEK if jasno else SEK_N).get(st, (40, 44, 50) if jasno else ZOL)
    for _, st, ps in d['sek']:
        wst = Image.new('RGBA', g.size, (0, 0, 0, 0))
        pp = [P(p) for p in ps]
        ImageDraw.Draw(wst).polygon(pp, fill=(*kol(st), 90 if st == 5 else 24 if st == 0 else 50))
        g.alpha_composite(wst)
        q.line(pp + pp[:2], fill=(*kol(st), 255), width=3 * SS + 1, joint='curve')
    zes = [(nr, P(p), sos) for nr, p, sos in d['zes']]
    dom = P(d['baza']) if d['baza'] else None
    zaj = [(*p, 40 if sos else 30) for _, p, sos in zes] + ([(*dom, 28)] if dom else [])
    for nazwa, st, ps in d['sek']:       # podpis w środku sektora, a gdy stoi tam zespół albo baza — w najbliższym wolnym miejscu sektora
        pp = [P(p) for p in ps]
        x, y = sum(a for a, _ in pp) / len(pp), sum(b for _, b in pp) / len(pp)
        if max(a for a, _ in pp) - min(a for a, _ in pp) < 34 * SS:
            continue                     # sektor węższy niż podpis
        x, y = _podpis(x, y, pp, zaj)
        q.text((x, y), nazwa, font=f[16], anchor='mm', fill=(0, 0, 0, 255) if jasno else (255, 255, 255, 255), stroke_width=2 * SS, stroke_fill=(255, 255, 255, 235) if jasno else (0, 0, 0, 235))
    if dom:
        x, y = dom
        q.polygon([(x + a * SS, y + b * SS) for a, b in ((0, -16), (17, -2), (17, 13), (-17, 13), (-17, -2))], fill=(255, 255, 255, 255), outline=(0, 0, 0, 255), width=3 * SS)
    for nr, (x, y), sos in sorted(zes, key=lambda z: z[2]):
        if sos:
            r = 27 * SS
            q.ellipse((x - r, y - r, x + r, y + r), outline=(*CZER, 255), width=5 * SS)
        r = 17 * SS
        q.ellipse((x - r, y - r, x + r, y + r), fill=(*(CZER if sos else ZOL), 255), outline=(255, 255, 255, 255) if sos else (0, 0, 0, 255), width=3 * SS)
        q.text((x, y), nr, font=f[20 if len(nr) < 2 else 16], anchor='mm', fill=(255, 255, 255, 255) if sos else (0, 0, 0, 255))
    q.text((4 * SS, (H - 3) * SS), '© OpenStreetMap' if w == 'mapa' else 'GUGiK', font=f[10], anchor='lb', fill=(40, 40, 40, 255) if jasno else (225, 225, 225, 255), stroke_width=SS, stroke_fill=(255, 255, 255, 190) if jasno else (0, 0, 0, 190))
    o = o.convert('RGBA')
    o.alpha_composite(g.resize((W, H), Image.LANCZOS))
    return o.convert('RGB'), komplet


def rgb565(o):
    b = o.tobytes()
    w = bytearray(len(b) // 3 * 2)
    r, g, l = b[0::3], b[1::3], b[2::3]
    w[0::2] = bytes(((y << 3) & 0xE0) | (z >> 3) for y, z in zip(g, l))
    w[1::2] = bytes((x & 0xF8) | (y >> 5) for x, y in zip(r, g))
    return bytes(w)


def paczka(o):
    """Mapa dla programu od 0.2.1: zlib(paleta 256 × RGB565 + numery kolorów). Kilka razy mniejsza niż surowa, a zlib sam sprawdza, czy doszła cała"""
    p = o.quantize(256, dither=Image.Dither.NONE)
    pal = (p.getpalette() or [])[:768]
    return zlib.compress(rgb565(Image.frombytes('RGB', (256, 1), bytes(pal + [0] * (768 - len(pal))))) + p.tobytes(), 9)


class MapaEkranu:
    """Wspólny obraz dla wszystkich małych ekranów"""
    def __init__(self):
        self.lock = threading.Lock()
        self.nr, self.raw, self.z = '', b'', {}     # z: numer → paczka; sześć ostatnich, bo ekran pobiera mapę po kawałku
        self.k, self.slad, self.at, self.trwa, self.komplet = None, None, 0.0, False, True

    def odswiez(self, d):
        """Szybko: porównuje dane i w razie zmiany zleca rysowanie. → numer obrazu, który już jest gotowy"""
        if Image is None:
            return ''
        with self.lock:
            k = kadr(d, self.k if d['sek'] or d['zes'] else None)
            if not k:                    # po akcji, bez pozycji bazy: stara mapa z zespołami nie zostaje na ekranie
                self.nr, self.raw, self.k, self.slad, self.z = '', b'', None, None, {}
                return ''
            c = noc(*(d['baza'] or (d['zes'][0][1] if d['zes'] else d['sek'][0][2][0])))
            slad = (repr(d), k, c)
            t = time.time()
            if not self.trwa and ((slad != self.slad and t - self.at > 5) or (not self.komplet and t - self.at > 30)):
                self.k, self.trwa = k, True
                threading.Thread(target=self._rysuj, args=(d, k, c, slad), daemon=True).start()
            return self.nr

    def _rysuj(self, d, k, c, slad):
        try:
            o, kom = rysuj(d, k, c)
            raw, z = rgb565(o), paczka(o)
            nr = hashlib.sha1(raw).hexdigest()[:12]
            with self.lock:
                self.z.pop(nr, None)
                self.z[nr] = z
                while len(self.z) > 6:
                    self.z.pop(next(iter(self.z)))
                self.raw, self.nr, self.komplet, self.slad = raw, nr, kom, slad
        except Exception as e:
            print('mapa ekranu:', repr(e)[:200], flush=True)
            with self.lock:
                self.komplet = False
        finally:
            with self.lock:
                self.at, self.trwa = time.time(), False
