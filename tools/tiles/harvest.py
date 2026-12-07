#!/usr/bin/env python3
"""MeSAR — ściąga podkład GUGiK (otwarte dane, „dowolne wykorzystanie”) dla wybranego obszaru i pakuje w paczki PMTiles.

Pobiera z usługi WMS GUGiK bloki 1024×1024 px w EPSG:3857 (4×4 kafelki najwyższego przybliżenia), spokojnie —
jedno zapytanie naraz, z ponowieniami. Niższe przybliżenia liczy sam (zmniejszanie 2×2 → 1). Wynik:
  out/<warstwa>/base.pmtiles           — przybliżenia zmin … shard-1
  out/<warstwa>/<shard>-<x>-<y>.pmtiles — przybliżenia shard … zmax dla jednego kafelka przybliżenia „shard” (≤ ~300 MB)
Serwer MeSAR (Worker /tiles/<warstwa>/<z>/<x>/<y>) wybiera paczkę po współrzędnych.

Praca dzielona na paczki (kafelki przybliżenia 12), żeby kilka zadań GitHub Actions szło równolegle i każde mieściło się w czasie:
  python3 harvest.py plan  --bbox 18.82,49.66,19.27,49.96 --groups 12          → JSON: lista grup paczek (macierz zadań)
  python3 harvest.py shard --layer orto --bbox … --zmax 18 --shards 12-2264-1392,12-2265-1392 --out out
  python3 harvest.py base  --layer orto --bbox … --zmin 8 --out out            → base.pmtiles z kafelków z12 wszystkich paczek
  --mock: test bez sieci (kolorowe kafelki)
"""
import argparse, io, json, math, os, sqlite3, subprocess, sys, time, urllib.request, urllib.error
from PIL import Image
from pmtiles.writer import Writer
from pmtiles.tile import zxy_to_tileid, TileType, Compression

LAYERS = {
    'orto': {'url': 'https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMS/StandardResolution', 'layers': 'Raster', 'fmt': 'jpeg', 'name': 'Ortofotomapa GUGiK'},
    'topo': {'url': 'https://mapy.geoportal.gov.pl/wss/service/img/guest/TOPO/MapServer/WMSServer', 'layers': 'Raster', 'fmt': 'jpeg', 'name': 'Mapa topograficzna GUGiK'},
}
R = 6378137.0
ORIGIN = math.pi * R

def lonlat_to_tile(lon, lat, z):
    n = 2 ** z
    x = (lon + 180.0) / 360.0 * n
    y = (1.0 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2.0 * n
    return int(x), int(y)

def tile_bounds_3857(x, y, z):
    size = 2 * ORIGIN / (2 ** z)
    minx = -ORIGIN + x * size; maxy = ORIGIN - y * size
    return minx, maxy - size, minx + size, maxy

def encode(img, fmt):
    b = io.BytesIO()
    if fmt == 'jpeg': img.convert('RGB').save(b, 'JPEG', quality=80, optimize=True, progressive=False)
    else: img.save(b, 'PNG', optimize=True)
    return b.getvalue()

def blank(img):
    """kafelek bez danych (poza zasięgiem usługi): jednolicie biały / przezroczysty"""
    ex = img.convert('RGBA').getextrema()
    if ex[3][1] == 0: return True
    return all(lo >= 250 for lo, hi in ex[:3]) and all(hi >= 250 for lo, hi in ex[:3])

def fetch(url, tries=6):
    delay = 3
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'MeSAR/1.0 (GPR OSP Stare Bielsko; kontakt@mesar.pl)'})
            with urllib.request.urlopen(req, timeout=90) as r:
                data = r.read(); ct = r.headers.get('Content-Type', '')
                if not ct.startswith('image/'): raise ValueError('nie obraz: ' + data[:200].decode('utf-8', 'replace'))
                return data
        except Exception as e:
            print(f'  ponawiam ({i + 1}/{tries}): {e}', file=sys.stderr, flush=True)
            time.sleep(delay); delay = min(delay * 2, 120)
    raise RuntimeError('nie udało się pobrać: ' + url)


SHARD = 12

POLY = None   # obrys kraju (--poly, GeoJSON): paczki poza nim pomijamy (od 7.12.2026, ortofoto dla całej Polski)

def tile_bounds(x, y, z):
    n = 2 ** z
    lon = lambda t: t / n * 360.0 - 180.0
    lat = lambda t: math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * t / n))))
    return lon(x), lat(y + 1), lon(x + 1), lat(y)

def load_poly(path, buf=0.02):
    """pierwszy obiekt GeoJSON (Polygon/MultiPolygon) → lista pierścieni zewnętrznych; bufor w stopniach przez rozszerzenie testu"""
    d = json.load(open(path)); f = d['features'][0] if 'features' in d else d
    g = f.get('geometry', f); polys = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
    return {'rings': [p[0] for p in polys], 'buf': buf}

def _in_ring(x, y, r):
    c = False
    for i in range(len(r)):
        (x1, y1), (x2, y2) = r[i][:2], r[i - 1][:2]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: c = not c
    return c

def touches_poly(x, y, z=SHARD):
    if not POLY: return True
    w, s, e, n = tile_bounds(x, y, z); b = POLY['buf']
    pts = [(w, s), (e, s), (w, n), (e, n), ((w + e) / 2, (s + n) / 2)]
    if any(_in_ring(px, py, r) for px, py in pts for r in POLY['rings']): return True
    # wierzchołek obrysu w kafelku (kafelki na granicy kraju) — z buforem
    return any(w - b <= v[0] <= e + b and s - b <= v[1] <= n + b for r in POLY['rings'] for v in r)

def shard_list(bbox):
    w, s, e, n = bbox
    x0, y0 = lonlat_to_tile(w, n, SHARD); x1, y1 = lonlat_to_tile(e, s, SHARD)
    return [(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1) if touches_poly(x, y)]

def pm_write(path, rows, zlo, zhi, bbox, fmt, name):
    entries = sorted(((zxy_to_tileid(z, x, y), d) for z, x, y, d in rows), key=lambda r: r[0])
    if not entries: return 0
    w, s, e, n = bbox
    with open(path, 'wb') as f:
        wr = Writer(f)
        for tid, d in entries: wr.write_tile(tid, d)
        wr.finalize({'tile_type': TileType.JPEG if fmt == 'jpeg' else TileType.PNG, 'tile_compression': Compression.NONE,
                     'min_zoom': zlo, 'max_zoom': zhi, 'min_lon_e7': int(w * 1e7), 'min_lat_e7': int(s * 1e7), 'max_lon_e7': int(e * 1e7), 'max_lat_e7': int(n * 1e7),
                     'center_zoom': zlo, 'center_lon_e7': int((w + e) / 2 * 1e7), 'center_lat_e7': int((s + n) / 2 * 1e7)},
                    {'name': name, 'attribution': 'GUGiK (geoportal.gov.pl)'})
    return len(entries)

def downscale(tiles, fmt):
    """tiles: {(x, y): bytes} na przybliżeniu z → {(x//2, y//2): bytes} na z-1"""
    groups = {}
    for (x, y), d in tiles.items(): groups.setdefault((x // 2, y // 2), []).append((x, y, d))
    out = {}
    for (px, py), kids in groups.items():
        canvas = Image.new('RGBA', (512, 512), (0, 0, 0, 0))
        for x, y, d in kids: canvas.paste(Image.open(io.BytesIO(d)).convert('RGBA'), ((x - px * 2) * 256, (y - py * 2) * 256))
        small = canvas.resize((256, 256), Image.LANCZOS)
        if fmt == 'jpeg':
            bg = Image.new('RGB', (256, 256), (255, 255, 255)); bg.paste(small, mask=small.split()[3]); small = bg
        out[(px, py)] = encode(small, fmt)
    return out

def cmd_plan(a):
    sh = shard_list(a.bbox)
    g = max(1, math.ceil(len(sh) / a.groups))
    groups = [','.join(f'{SHARD}-{x}-{y}' for x, y in sh[i:i + g]) for i in range(0, len(sh), g)]
    print(json.dumps(groups))
    print(f'{len(sh)} paczek w {len(groups)} grupach', file=sys.stderr)

def have_tile(base, z, x, y, fmt):
    """kafelek z naszego serwera (None, gdy go nie ma) — do wznawiania i do budowy niższych przybliżeń"""
    url = f'{base}/{z}/{x}/{y}.{"jpg" if fmt == "jpeg" else fmt}?t={int(time.time())}'
    for i in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'MeSAR-harvest'}), timeout=30) as r:
                d = r.read(); return d if len(d) > 100 else None
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
        except Exception: pass
        time.sleep(3)
    return None

def cmd_shard(a):
    T0 = time.time(); skipped = failed = done = left = 0
    L = LAYERS[a.layer]; fmt = L['fmt']; z = a.zmax; B = a.block; px = 256 * B
    w, s, e, n = a.bbox
    out = os.path.join(a.out, a.layer); os.makedirs(os.path.join(out, 'z12'), exist_ok=True)
    X0, Y0 = lonlat_to_tile(w, n, z); X1, Y1 = lonlat_to_tile(e, s, z)
    f = 2 ** (z - SHARD)
    for spec in a.shards.split(','):
        _, sx, sy = map(int, spec.split('-'))
        x0, x1 = max(X0, sx * f), min(X1, sx * f + f - 1); y0, y1 = max(Y0, sy * f), min(Y1, sy * f + f - 1)
        if x0 > x1 or y0 > y1: continue
        if a.have and have_tile(a.have, SHARD, sx, sy, fmt): print(f'paczka {spec}: już na serwerze — pomijam', flush=True); skipped += 1; continue
        if a.budget and (time.time() - T0) / 60 > a.budget: left += 1; continue
        tiles = {}; bad = False
        blocks = [(bx, by) for by in range(y0 // B, y1 // B + 1) for bx in range(x0 // B, x1 // B + 1)]
        t0 = time.time()
        print(f'paczka {spec}: {len(blocks)} zapytań', flush=True)
        for i, (bx, by) in enumerate(blocks):
            minx, _, _, maxy = tile_bounds_3857(bx * B, by * B, z)
            _, miny, maxx, _ = tile_bounds_3857(bx * B + B - 1, by * B + B - 1, z)
            if a.mock: img = Image.new('RGB', (px, px), ((bx * 37) % 255, (by * 59) % 255, 120))
            else:
                q = (f'{L["url"]}?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS={L["layers"]}&STYLES=&CRS=EPSG:3857'
                     f'&BBOX={minx:.3f},{miny:.3f},{maxx:.3f},{maxy:.3f}&WIDTH={px}&HEIGHT={px}&FORMAT=image/jpeg')
                try: img = Image.open(io.BytesIO(fetch(q, 8))); img.load(); time.sleep(a.pause)
                except Exception as ex: print(f'  paczka {spec} PRZERWANA: {ex}', file=sys.stderr, flush=True); bad = True; break
            for j in range(B):
                for k in range(B):
                    tx, ty = bx * B + k, by * B + j
                    if not (x0 <= tx <= x1 and y0 <= ty <= y1): continue
                    part = img.crop((k * 256, j * 256, k * 256 + 256, j * 256 + 256))
                    if not blank(part): tiles[(tx, ty)] = encode(part, fmt)
            if (i + 1) % 25 == 0:
                el = time.time() - t0; print(f'  {i + 1}/{len(blocks)} · {el / 60:.1f} min · zostało ok. {el / (i + 1) * (len(blocks) - i - 1) / 60:.0f} min', flush=True)
        if bad: failed += 1; time.sleep(60); continue   # niepełnej paczki nie wgrywamy — następne uruchomienie ją powtórzy
        rows = [(z, x, y, d) for (x, y), d in tiles.items()]
        cur = tiles
        for zz in range(z - 1, SHARD - 1, -1):
            cur = downscale(cur, fmt); rows += [(zz, x, y, d) for (x, y), d in cur.items()]
        if not rows: print('  pusta (poza zasięgiem)'); continue
        if (sx, sy) in cur: open(os.path.join(out, 'z12', f'{sx}-{sy}.{fmt}'), 'wb').write(cur[(sx, sy)])
        name = os.path.join(out, f'{spec}.pmtiles')
        pm_write(name, rows, SHARD, z, a.bbox, fmt, L['name'])
        print(f'  zapisano {name}: {len(rows)} kafelków, {os.path.getsize(name) / 1e6:.0f} MB', flush=True)
        done += 1
        if a.upload:   # wgraj od razu i zwolnij dysk — przerwane zadanie nie traci gotowych paczek
            r = subprocess.run(a.upload.format(file=name, name=os.path.basename(name)), shell=True)
            if r.returncode == 0: os.remove(name)
            else: print(f'  wgranie {name} nie powiodło się', file=sys.stderr, flush=True); failed += 1; done -= 1
    print(f'PODSUMOWANIE: nowe {done}, pominięte (były) {skipped}, nieudane {failed}, nie zdążyłem {left}', flush=True)
    if os.environ.get('GITHUB_STEP_SUMMARY'): open(os.environ['GITHUB_STEP_SUMMARY'], 'a').write(f'nowe {done} · były {skipped} · nieudane {failed} · zostało {left}\n')

def cmd_base(a):
    L = LAYERS[a.layer]; fmt = L['fmt']
    out = os.path.join(a.out, a.layer); zdir = os.path.join(out, 'z12')
    cur = {}
    if a.have:   # z12 bierzemy z serwera: obejmuje też paczki z poprzednich uruchomień
        os.makedirs(zdir, exist_ok=True)
        for (x, y) in shard_list(a.bbox):
            d = have_tile(a.have, SHARD, x, y, fmt)
            if d: open(os.path.join(zdir, f'{x}-{y}.{fmt}'), 'wb').write(d)
    all_sh = shard_list(a.bbox)
    for fn in os.listdir(zdir) if os.path.isdir(zdir) else []:
        x, y = fn.split('.')[0].split('-'); cur[(int(x), int(y))] = open(os.path.join(zdir, fn), 'rb').read()
    missing = [f'{SHARD}-{x}-{y}' for (x, y) in all_sh if (x, y) not in cur]
    rows = []
    for zz in range(SHARD - 1, a.zmin - 1, -1):
        cur = downscale(cur, fmt); rows += [(zz, x, y, d) for (x, y), d in cur.items()]
    n = pm_write(os.path.join(out, 'base.pmtiles'), rows, a.zmin, SHARD - 1, a.bbox, fmt, L['name'])
    files = (['base.pmtiles'] if n else []) + sorted(f'{SHARD}-' + fn.split('.')[0] + '.pmtiles' for fn in (os.listdir(zdir) if os.path.isdir(zdir) else []))
    # obszary o różnej szczegółowości (np. powiat bielski z18, cała Polska z16): zachowujemy poprzednie z manifestu na serwerze
    zones, bb, zmax = [], list(a.bbox), a.zmax
    if a.have:
        try:
            with urllib.request.urlopen(f'{a.have}/manifest.json?t={int(time.time())}', timeout=30) as r: old = json.load(r)
            zones = old.get('zones') or [{'bbox': old['bbox'], 'zmax': old['zmax']}]
            ob = old['bbox']; bb = [min(bb[0], ob[0]), min(bb[1], ob[1]), max(bb[2], ob[2]), max(bb[3], ob[3])]; zmax = max(zmax, old['zmax'])
        except Exception: pass
    zones = [z for z in zones if list(z['bbox']) != list(a.bbox)] + [{'bbox': list(a.bbox), 'zmax': a.zmax}]
    json.dump({'layer': a.layer, 'format': fmt, 'zmin': a.zmin, 'zmax': zmax, 'shard': SHARD, 'bbox': bb, 'zones': zones, 'files': files, 'missing': missing, 'updated': time.strftime('%Y-%m-%d')},
              open(os.path.join(out, 'manifest.json'), 'w'), indent=1)
    print(f'base.pmtiles: {n} kafelków; paczek razem: {len(files)}; brakuje: {len(missing)} z {len(all_sh)}')

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd', choices=['plan', 'shard', 'base'])
    ap.add_argument('--layer', default='orto', choices=list(LAYERS))
    ap.add_argument('--bbox', required=True, type=lambda v: tuple(map(float, v.split(','))), help='lon_min,lat_min,lon_max,lat_max (WGS84)')
    ap.add_argument('--zmin', type=int, default=8); ap.add_argument('--zmax', type=int, default=18)
    ap.add_argument('--shards', default=''); ap.add_argument('--groups', type=int, default=12)
    ap.add_argument('--block', type=int, default=4, help='kafelki w boku jednego zapytania WMS (4 → 1024 px)')
    ap.add_argument('--pause', type=float, default=0.3, help='przerwa między zapytaniami [s]')
    ap.add_argument('--out', default='out'); ap.add_argument('--mock', action='store_true')
    ap.add_argument('--have', default='', help='adres warstwy na naszym serwerze, np. https://api.mesar.pl/tiles/orto — pomijaj paczki, które już tam są')
    ap.add_argument('--upload', default='', help='polecenie wgrania jednej paczki; {file} = ścieżka, {name} = nazwa pliku')
    ap.add_argument('--budget', type=float, default=0, help='po tylu minutach nie zaczynaj kolejnych paczek')
    ap.add_argument('--poly', default='', help='GeoJSON z obrysem obszaru (np. Polski) — paczki poza nim pomijane')
    a = ap.parse_args()
    global POLY
    if a.poly: POLY = load_poly(a.poly)
    {'plan': cmd_plan, 'shard': cmd_shard, 'base': cmd_base}[a.cmd](a)

if __name__ == '__main__':
    main()
