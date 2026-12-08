"""MeSAR — paczka „Teren” dla obszaru grupy: wysokość (NMT GUGiK 1 m uśredniony do ok. 12 m) i pokrycie terenu (BDOT10k),
z których aplikacja liczy nachylenie, zagrożenia terenu, czas pracy w sektorach, czas dojścia, widoczność i łączność.
Do tego bariery (drogi, ścieżki, cieki) z BDOT10k do automatycznego dzielenia obszaru na sektory.

Siatka: piksele Web Mercator z=13 (ok. 12 m na szerokości Bielska), plik na każdy kafelek z=12 (512 × 512 pikseli):
  'MST1' | u8 wersja=1 | u8 z=12 | u16 0 | u32 x | u32 y | int16[512*512] wysokość w dm (−32768 = brak) | u8[512*512] pokrycie
Pokrycie (COVER): 0 otwarty teren (łąka, pole), 1 las, 2 młodnik / krzewy, 3 woda, 4 bagno, 5 zabudowa, 6 droga, 7 droga gruntowa / ścieżka,
8 nieużytek / skały, 9 ciek, 255 brak danych.
Bariery: osm/bariery_<x>_<y>.json.gz = {"d": [[lon,lat,lon,lat,…], …] drogi i ścieżki, "c": [...] cieki}.

  python3 tools/tiles/teren.py --bbox 18.82,49.66,19.27,49.96 --out out --upload '…{file}…{name}…'
Wymaga: gdal-bin (ogr2ogr, gdal_rasterize, gdalwarp z WCS), numpy, pillow. BDOT10k: paczki powiatowe GPKG z opendata.geoportal.gov.pl
(odpowiadają z serwerów GitHub Actions; z niektórych sieci nie)."""
import argparse, glob, gzip, io, json, math, os, struct, subprocess, sys, time, urllib.request, zipfile
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harvest as H

WCS = 'https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMT/GRID1/WCS/DigitalTerrainModelFormatTIFF'
BDOT = 'https://opendata.geoportal.gov.pl/bdot10k/schemat2021/{fmt}/{woj}/{pow}_{fmt}.zip'
N = 512                     # pikseli na kafelek z12 (= siatka z13)
# klasy BDOT10k → pokrycie; kolejność = kolejność wypalania (późniejsze przykrywają wcześniejsze)
AREA = [('OT_PTTR_A', 0), ('OT_PTUT_A', 0), ('OT_PTKM_A', 0), ('OT_PTPL_A', 0), ('OT_PTGN_A', 8), ('OT_PTSO_A', 8), ('OT_PTWZ_A', 8),
        ('OT_PTLZ_A', 1), ('OT_PTRK_A', 2), ('OT_PTNZ_A', 5), ('OT_PTZB_A', 5), ('OT_PTWP_A', 3), ('OT_OIMK_A', 4)]   # OT_OIMK_A mokradło (bagno, teren podmokły) — na wierzchu
LINE_W = [('OT_SWRS_L', 9), ('OT_SWKN_L', 9), ('OT_SWRM_L', 9)]
LINE_R = [('OT_SKDR_L', 6), ('OT_SKJZ_L', 6), ('OT_SKRP_L', 7), ('OT_SKTR_L', None)]   # SKRP ciąg pieszy i rowerowy; SKTR = tory kolejowe — tylko bariera, bez wypalania
WET = ('bagn', 'bagien', 'mokrad', 'torfow', 'trzcin')     # wartości atrybutów oznaczające bagno (sprawdzane we wszystkich polach tekstowych)
YOUNG = ('zagajnik', 'młodnik', 'mlodnik', 'krzew')
DIRT = ('grunt', 'gruntow', 'ścież', 'sciez', 'leśn', 'lesn', 'polna')

def run(cmd, tries=1):
    for i in range(tries):
        r = subprocess.run(cmd, capture_output=True, text=True)
        if r.returncode == 0: return r
        print(f'  {cmd[0]} ({i + 1}/{tries}): {r.stderr.strip()[:400]}', file=sys.stderr, flush=True); time.sleep(15)
    raise RuntimeError(f'{cmd[0]} nie powiódł się')

def download_bdot(pows, tmp):
    gpkgs = []
    for p in pows:
        woj = p[:2]; ok = False
        for fmt in ('GPKG', 'SHP'):
            url = BDOT.format(fmt=fmt, woj=woj, pow=p); z = os.path.join(tmp, f'{p}_{fmt}.zip')
            try:
                for i in range(4):
                    try: urllib.request.urlretrieve(url, z); break
                    except Exception as e:
                        print(f'  {url}: {e} ({i + 1}/4)', file=sys.stderr, flush=True); time.sleep(20)
                else: continue
                d = os.path.join(tmp, f'{p}_{fmt}'); zipfile.ZipFile(z).extractall(d); os.remove(z)
                found = glob.glob(os.path.join(d, '**', '*.gpkg'), recursive=True) + glob.glob(os.path.join(d, '**', '*.shp'), recursive=True)
                print(f'BDOT10k {p}: {fmt}, {len(found)} plików', flush=True)
                gpkgs += found; ok = True; break
            except Exception as e: print(f'  {p} {fmt}: {e}', file=sys.stderr, flush=True)
        if not ok: print(f'UWAGA: brak BDOT10k dla powiatu {p}', file=sys.stderr, flush=True)
    return gpkgs

def layers_of(path):
    r = subprocess.run(['ogrinfo', '-q', '-so', path], capture_output=True, text=True)
    out = []
    for ln in r.stdout.splitlines():
        ln = ln.strip()
        if ':' in ln and ln.split(':')[0].strip().isdigit(): out.append(ln.split(':', 1)[1].strip().split(' ')[0])
    if not out and path.endswith('.shp'): out = [os.path.splitext(os.path.basename(path))[0]]
    return out

def class_name(layer):
    u = layer.upper()
    for k, _ in AREA + LINE_W + LINE_R:
        if k in u: return k
    return None

def collect(sources, ext, tmp):
    """wybrane klasy z paczek → jeden GPKG w EPSG:3857 przycięty do obszaru (-clipdst, bo -spat_srs nie działa razem z -sql), z polem k (klasa BDOT10k)"""
    out = os.path.join(tmp, 'teren.gpkg')
    if os.path.exists(out): os.remove(out)
    order = {k: i for i, (k, _) in enumerate(AREA + LINE_W + LINE_R)}
    cls = dict(AREA + LINE_W + LINE_R); seen = set()
    for src in sources:
        for lay in layers_of(src):
            k = class_name(lay)
            if not k: continue
            seen.add(k)
            tgt = 'pow' if k.endswith('_A') else 'lin'
            cmd = ['ogr2ogr', *(['-update', '-append'] if os.path.exists(out) else ['-f', 'GPKG']), out, src, '-nln', tgt, '-t_srs', 'EPSG:3857',
                   '-clipdst', *map(str, ext), '-nlt', 'PROMOTE_TO_MULTI' if tgt == 'pow' else 'MULTILINESTRING', '-skipfailures',
                   '-dialect', 'SQLite', '-sql', f'SELECT *, \'{k}\' AS k FROM "{lay}"']
            r = subprocess.run(cmd, capture_output=True, text=True)
            if r.returncode: print(f'  {lay}: {r.stderr.strip()[:200]}', file=sys.stderr, flush=True)
    print('klasy BDOT10k w paczkach:', ', '.join(sorted(seen)) or 'żadnej', flush=True)
    return out, order, cls

def text_fields(path, layer):
    r = subprocess.run(['ogrinfo', '-so', path, layer], capture_output=True, text=True)
    return [ln.split(':')[0].strip() for ln in r.stdout.splitlines() if ln.strip().endswith('(String)') or ': String' in ln]

def rasterize(gpkg, order, cls, ext, w, h, tmp):
    """pokrycie: wypalanie warstw po kolei (wyższa kolejność przykrywa niższą); bagna, młodniki i drogi gruntowe z atrybutów"""
    if not os.path.exists(gpkg): print('  brak warstw BDOT10k po imporcie — pokrycie nieznane', file=sys.stderr); return np.full((h, w), 255, np.uint8)
    ras = os.path.join(tmp, 'cover.tif')
    # tło 255 = nieznane: miejsca bez żadnej klasy BDOT10k (np. poza wybranymi powiatami) nie udają otwartego terenu
    run(['gdal_create', '-of', 'GTiff', '-ot', 'Byte', '-outsize', str(w), str(h), '-a_srs', 'EPSG:3857', '-a_ullr', str(ext[0]), str(ext[3]), str(ext[2]), str(ext[1]), '-burn', '255', ras])
    for tgt in ('pow', 'lin'):
        fields = text_fields(gpkg, tgt)
        def like(words): return ' OR '.join(f'lower(CAST("{f}" AS TEXT)) LIKE \'%{w}%\'' for f in fields for w in words) or '0'
        for k, i in sorted(order.items(), key=lambda kv: kv[1]):
            if (tgt == 'pow') != k.endswith('_A'): continue
            c = cls[k]
            if c is None: continue   # klasa tylko do barier
            sql_base = f'SELECT * FROM {tgt} WHERE k = \'{k}\''
            steps = [(sql_base, c)]
            if k == 'OT_PTLZ_A': steps.append((sql_base + f' AND ({like(YOUNG)})', 2))
            if k in ('OT_PTGN_A', 'OT_PTTR_A', 'OT_PTRK_A', 'OT_PTWP_A'): steps.append((sql_base + f' AND ({like(WET)})', 4))
            if k in ('OT_SKDR_L', 'OT_SKJZ_L'): steps.append((sql_base + f' AND ({like(DIRT)})', 7))
            for sql, val in steps:
                r = subprocess.run(['gdal_rasterize', '-q', '-dialect', 'SQLite', '-sql', sql, '-burn', str(val), *(['-at'] if tgt == 'lin' else []), gpkg, ras], capture_output=True, text=True)
                if r.returncode: print(f'  rasteryzacja {k}: {r.stderr.strip()[:200]}', file=sys.stderr, flush=True)
    Image.MAX_IMAGE_PIXELS = None
    return np.array(Image.open(ras), dtype=np.uint8)

def dem_part(ext, w, h, cov, tmp, tag):
    out = os.path.join(tmp, f'dem-{tag}.tif'); svc = os.path.join(tmp, 'nmt-wcs.xml')
    open(svc, 'w').write(f'<WCS_GDAL><ServiceURL>{WCS}?</ServiceURL><CoverageName>{cov}</CoverageName><Timeout>600</Timeout><BlockXSize>1024</BlockXSize><BlockYSize>1024</BlockYSize></WCS_GDAL>')
    # -srcnodata 0: usługa GUGiK oddaje 0 tam, gdzie blok nie dotarł — bez tego dziury szły do paczki jako teren na 0 m
    run(['gdalwarp', '-q', '-overwrite', '-t_srs', 'EPSG:3857', '-te', *map(str, ext), '-ts', str(w), str(h), '-r', 'average', '-ot', 'Float32', '-of', 'GTiff', '-co', 'COMPRESS=NONE', '-srcnodata', '0', '-dstnodata', '-9999',
         '--config', 'GDAL_HTTP_TIMEOUT', '600', '-wm', '1024', '--config', 'GDAL_HTTP_MAX_RETRY', '5', '--config', 'GDAL_HTTP_RETRY_DELAY', '10', svc, out], tries=3)
    Image.MAX_IMAGE_PIXELS = None
    a = np.array(Image.open(out), dtype=np.float32); os.remove(out)
    a[(a <= 0) | (a > 3000)] = np.nan
    return a

def dem(shards, x0, y0, W, Hh, cov, tmp):
    """wysokość kafelek po kafelku (512 × 512), z powtórką, gdy usługa odda dziury; zostałe dziury → −32768 (aplikacja łata je EU-DEM)"""
    E = np.full((Hh, W), np.nan, np.float32); bad = []
    for sx, sy in shards:
        minx, miny, maxx, maxy = H.tile_bounds_3857(sx, sy, H.SHARD)
        for t in range(4):
            a = dem_part((minx, miny, maxx, maxy), N, N, cov, tmp, f'{sx}_{sy}'); miss = float(np.isnan(a).mean())
            if miss < 0.001: break
            print(f'  {sx}_{sy}: braki {miss * 100:.1f}% — ponawiam ({t + 1}/4)', file=sys.stderr, flush=True); time.sleep(20)
        j, i = (sy - y0) * N, (sx - x0) * N
        E[j:j + N, i:i + N] = np.where(np.isnan(a), E[j:j + N, i:i + N], a)
        print(f'NMT {sx}_{sy}: {np.nanmin(a) if not np.isnan(a).all() else 0:.0f}–{np.nanmax(a) if not np.isnan(a).all() else 0:.0f} m, braki {miss * 100:.1f}%', flush=True)
        if miss >= 0.001: bad.append(f'{sx}_{sy} ({miss * 100:.1f}%)')
    if bad: print('UWAGA: dziury w NMT po powtórkach: ' + ', '.join(bad), flush=True)
    return E

def barriers(gpkg, tmp):
    gj = os.path.join(tmp, 'lin.geojson')
    if os.path.exists(gj): os.remove(gj)
    r = subprocess.run(['ogr2ogr', '-f', 'GeoJSON', gj, gpkg, 'lin', '-t_srs', 'EPSG:4326', '-simplify', '4', '-lco', 'COORDINATE_PRECISION=5', '-explodecollections'], capture_output=True, text=True)
    if r.returncode or not os.path.exists(gj): print('  bariery:', r.stderr.strip()[:200], file=sys.stderr); return []
    out = []
    for f in json.load(open(gj)).get('features', []):
        g = f.get('geometry') or {}; k = (f.get('properties') or {}).get('k', '')
        if g.get('type') != 'LineString' or len(g['coordinates']) < 2: continue
        out.append(('c' if k.startswith('OT_SW') else 'd', [round(v, 5) for p in g['coordinates'] for v in p[:2]]))
    return out

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--bbox', required=True, type=lambda v: tuple(map(float, v.split(','))))
    ap.add_argument('--powiaty', default='2402,2461,2403,2417,1218')
    ap.add_argument('--out', default='out'); ap.add_argument('--upload', default=''); ap.add_argument('--coverage', default='DTM_PL-KRON86-NH_TIFF')
    a = ap.parse_args(); out = os.path.join(a.out, 'teren'); tmp = os.path.join(a.out, 'tmp'); os.makedirs(out, exist_ok=True); os.makedirs(tmp, exist_ok=True)
    shards = H.shard_list(a.bbox); xs = [s[0] for s in shards]; ys = [s[1] for s in shards]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    minx, _, _, maxy = H.tile_bounds_3857(x0, y0, H.SHARD); _, miny, maxx, _ = H.tile_bounds_3857(x1, y1, H.SHARD)
    W, Hh = (x1 - x0 + 1) * N, (y1 - y0 + 1) * N; ext = (minx, miny, maxx, maxy)
    print(f'obszar: {len(shards)} kafelków z12, siatka {W}×{Hh}', flush=True)
    sources = download_bdot([p.strip() for p in a.powiaty.split(',') if p.strip()], tmp)
    cover = np.full((Hh, W), 255, np.uint8); lines = []
    if sources:
        gpkg, order, cls = collect(sources, ext, tmp)
        cover = rasterize(gpkg, order, cls, ext, W, Hh, tmp)
        lines = barriers(gpkg, tmp)
    print('pokrycie (udział klas):', {int(k): round(float(v) / cover.size * 100, 1) for k, v in zip(*np.unique(cover, return_counts=True))}, flush=True)
    E = dem(shards, x0, y0, W, Hh, a.coverage, tmp)
    elev = np.where(np.isfinite(E) & (E > -100) & (E < 3000), np.round(E * 10), -32768).astype('<i2')
    print(f'wysokość: {np.nanmin(np.where(elev > -32768, elev, np.nan)) / 10:.0f}–{np.nanmax(np.where(elev > -32768, elev, np.nan)) / 10:.0f} m', flush=True)
    def put(name, path):
        if not a.upload: return
        r = subprocess.run(a.upload.format(file=path, name=name), shell=True)
        if r.returncode: raise RuntimeError('wgranie nie powiodło się: ' + name)
    names = []
    for sx, sy in shards:
        j, i = (sy - y0) * N, (sx - x0) * N
        e = elev[j:j + N, i:i + N]; c = cover[j:j + N, i:i + N]
        if (e == -32768).all(): continue
        buf = b'MST1' + struct.pack('<BBHII', 1, H.SHARD, 0, sx, sy) + e.tobytes() + c.astype(np.uint8).tobytes()
        name = f'teren/{sx}_{sy}.bin.gz'; p = os.path.join(out, f'{sx}_{sy}.bin.gz')
        with open(p, 'wb') as f: f.write(gzip.compress(buf, 9))
        put(name, p); names.append(f'{sx}_{sy}')
        # bariery w tym kafelku (linia trafia do każdego kafelka, przez który przechodzi)
        w, n_, e_, s_ = tile_lonlat(sx, sy)
        sel = {'d': [], 'c': []}
        for k, cs in lines:
            lo, la = cs[0::2], cs[1::2]
            if max(lo) < w or min(lo) > e_ or max(la) < s_ or min(la) > n_: continue
            sel[k].append(cs)
        bp = os.path.join(out, f'bariery_{sx}_{sy}.json.gz')
        with open(bp, 'wb') as f: f.write(gzip.compress(json.dumps(sel, separators=(',', ':')).encode(), 9))
        put(f'osm/bariery_{sx}_{sy}.json.gz', bp)
    man = {'z': H.SHARD, 'n': N, 'tiles': names, 'bbox': a.bbox, 'bdot': bool(sources), 'cover': ['otwarty', 'las', 'młodnik / krzewy', 'woda', 'bagno', 'zabudowa', 'droga', 'droga gruntowa / ścieżka', 'nieużytek / skały', 'ciek'], 'at': int(time.time())}
    mp = os.path.join(out, 'manifest.json'); json.dump(man, open(mp, 'w'), ensure_ascii=False)
    put('teren/manifest.json', mp)
    print(f'gotowe: {len(names)} kafelków', flush=True)

def tile_lonlat(x, y, z=H.SHARD):
    n = 2 ** z
    def lat(yy): return math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * yy / n))))
    return x / n * 360 - 180, lat(y), (x + 1) / n * 360 - 180, lat(y + 1)

if __name__ == '__main__':
    main()
