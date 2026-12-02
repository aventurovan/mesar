"""MeSAR — „Zagłębienia terenu” (doły, rowy, wyrobiska, wąskie jary) z numerycznego modelu terenu GUGiK (siatka 1 m, dane otwarte).

Dla każdej paczki z12 pobiera model przez WCS (GDAL, od razu w układzie kafelków, ok. 1,5 m/piksel na z16), liczy
głębokość zagłębienia względem otoczenia (domknięcie morfologiczne oknem ok. 30 m minus teren) i zapisuje przezroczyste
kafelki PNG z12–z16 w paczkach PMTiles jak ortofotomapa (warstwa „doly”). Wykrywa formy węższe niż ok. 30 m;
nie wykrywa wszystkiego (zarośnięte, zalane, zmienione po nalocie) — to podpowiedź, nie mapa zagrożeń.
  python3 tools/tiles/depressions.py --bbox 18.82,49.66,19.27,49.96 --out out --only 12-2264-1391 --upload '…{file}…{name}…'
Wymaga: gdal-bin (sterownik WCS), numpy, scipy, pillow, pmtiles."""
import argparse, io, json, os, subprocess, sys, time
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harvest as H

WCS = 'https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMT/GRID1/WCS/DigitalTerrainModelFormatTIFF'
ZMAX, PAD, WIN = 16, 32, 21          # okno domknięcia 21 px ≈ 32 m
CLASSES = [(0.6, (230, 215, 30, 160)), (1.0, (255, 155, 20, 190)), (2.0, (240, 50, 30, 210)), (3.0, (140, 35, 185, 225))]   # płytsze niż 0,6 m to w zabudowie głównie szum
LEGEND = [['0,6–1 m', '#e6d71e'], ['1–2 m', '#ff9b14'], ['2–3 m', '#f0321e'], ['3 m i więcej', '#8c23b9']]

def dem_for(sx, sy, cov, tmp):
    f = 2 ** (ZMAX - H.SHARD); n = 256 * f
    minx, _, _, maxy = H.tile_bounds_3857(sx * f, sy * f, ZMAX); _, miny, maxx, _ = H.tile_bounds_3857(sx * f + f - 1, sy * f + f - 1, ZMAX)
    px = (maxx - minx) / n; out = os.path.join(tmp, f'dem-{sx}-{sy}.tif')
    # opis usługi dla sterownika WCS: dłuższy czas na odpowiedź i pobieranie blokami (domyślne 30 s nie wystarcza na cały obszar naraz)
    svc = os.path.join(tmp, 'nmt-wcs.xml')
    open(svc, 'w').write(f'<WCS_GDAL><ServiceURL>{WCS}?</ServiceURL><CoverageName>{cov}</CoverageName><Timeout>600</Timeout><BlockXSize>1024</BlockXSize><BlockYSize>1024</BlockYSize></WCS_GDAL>')
    cmd = ['gdalwarp', '-q', '-overwrite', '-t_srs', 'EPSG:3857', '-te', str(minx - PAD * px), str(miny - PAD * px), str(maxx + PAD * px), str(maxy + PAD * px),
           '-ts', str(n + 2 * PAD), str(n + 2 * PAD), '-r', 'bilinear', '-ot', 'Float32', '-of', 'GTiff', '-co', 'COMPRESS=NONE', '-dstnodata', '-9999',
           '--config', 'GDAL_HTTP_TIMEOUT', '600', '-wm', '1024', '--config', 'GDAL_HTTP_MAX_RETRY', '5', '--config', 'GDAL_HTTP_RETRY_DELAY', '10', svc, out]
    for i in range(3):
        r = subprocess.run(cmd, capture_output=True, text=True)
        if r.returncode == 0 and os.path.exists(out): break
        print(f'  gdalwarp ({i + 1}/3): {r.stderr.strip()[:300]}', file=sys.stderr, flush=True); time.sleep(20)
        if os.path.exists(svc): open(svc, 'w').write(f'<WCS_GDAL><ServiceURL>{WCS}?</ServiceURL><CoverageName>{cov}</CoverageName><Timeout>600</Timeout><BlockXSize>1024</BlockXSize><BlockYSize>1024</BlockYSize></WCS_GDAL>')
    else: raise RuntimeError('nie udało się pobrać modelu terenu')
    Image.MAX_IMAGE_PIXELS = None
    a = np.array(Image.open(out), dtype=np.float32); os.remove(out)
    return a

def classify(dem):
    bad = ~np.isfinite(dem) | (dem < -100) | (dem > 3000)
    if bad.all(): return None
    d = np.where(bad, np.nanmax(np.where(bad, np.nan, dem)), dem)
    depth = ndimage.grey_closing(d, size=(WIN, WIN)) - d
    depth[ndimage.binary_dilation(bad, iterations=WIN)] = 0
    cls = np.zeros(dem.shape, np.uint8)
    for i, (t, _) in enumerate(CLASSES): cls[depth >= t] = i + 1
    # pojedyncze piksele to szum modelu — zostają tylko plamy od ok. 20 m² wzwyż
    lab, n = ndimage.label(cls > 0)
    if n:
        sizes = ndimage.sum(cls > 0, lab, range(1, n + 1)); cls[np.isin(lab, np.nonzero(sizes < 8)[0] + 1)] = 0
    return cls[PAD:-PAD, PAD:-PAD]

PAL = np.array([(0, 0, 0, 0)] + [c for _, c in CLASSES], np.uint8)
def tiles_of(cls, z, x0, y0):
    out = {}
    for j in range(cls.shape[0] // 256):
        for i in range(cls.shape[1] // 256):
            t = cls[j * 256:(j + 1) * 256, i * 256:(i + 1) * 256]
            if not t.any(): continue
            b = io.BytesIO(); Image.fromarray(PAL[t], 'RGBA').save(b, 'PNG', optimize=True); out[(z, x0 + i, y0 + j)] = b.getvalue()
    return out

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--bbox', required=True, type=lambda v: tuple(map(float, v.split(','))))
    ap.add_argument('--out', default='out'); ap.add_argument('--upload', default=''); ap.add_argument('--only', default='')
    ap.add_argument('--coverage', default='DTM_PL-KRON86-NH_TIFF'); ap.add_argument('--mock', action='store_true')
    a = ap.parse_args(); out = os.path.join(a.out, 'doly'); os.makedirs(out, exist_ok=True); T0 = time.time(); files = []; failed = []
    def put(name):
        if not a.upload: return
        r = subprocess.run(a.upload.format(file=os.path.join(out, name), name=name), shell=True)
        if r.returncode: raise RuntimeError('wgranie nie powiodło się: ' + name)
    shards = H.shard_list(a.bbox)
    for k, (sx, sy) in enumerate(shards):
        spec = f'{H.SHARD}-{sx}-{sy}'
        if a.only and spec not in a.only.split(','): continue
        try:
            if a.mock:
                n = 4096 + 2 * PAD; yy, xx = np.mgrid[0:n, 0:n]; dem = (400 + yy * 0.05).astype(np.float32)
                dem[1000:1010, 500:1500] -= 1.5; dem[2000:2040, 2000:2040] -= 3; dem[3000:3003, 3000:3200] -= 0.4
            else: dem = dem_for(sx, sy, a.coverage, out)
            cls = classify(dem)
        except Exception as e:
            print(f'{spec}: BŁĄD {e}', file=sys.stderr, flush=True); failed.append(spec); continue
        if cls is None: print(f'{spec}: brak danych', flush=True); continue
        rows = {}; f = 2 ** (ZMAX - H.SHARD); cur = cls
        for z in range(ZMAX, H.SHARD - 1, -1):
            g = 2 ** (z - H.SHARD); rows.update(tiles_of(cur, z, sx * g, sy * g))
            if z > H.SHARD: cur = cur.reshape(cur.shape[0] // 2, 2, cur.shape[1] // 2, 2).max(axis=(1, 3))   # przy oddalaniu zostaje najgłębsza klasa
        share = float((cls > 0).mean()) * 100
        if not rows: print(f'{spec}: bez zagłębień', flush=True); continue
        name = spec + '.pmtiles'; H.pm_write(os.path.join(out, name), [(z, x, y, d) for (z, x, y), d in rows.items()], H.SHARD, ZMAX, a.bbox, 'png', 'Zagłębienia terenu (NMT GUGiK)')
        mb = os.path.getsize(os.path.join(out, name)) / 1e6; files.append(name); put(name)
        if a.upload: os.remove(os.path.join(out, name))
        print(f'{k + 1}/{len(shards)} {name}: {len(rows)} kafelków, {mb:.1f} MB, zagłębienia {share:.1f}% powierzchni · {(time.time() - T0) / 60:.0f} min', flush=True)
    if not a.only:
        json.dump({'layer': 'doly', 'format': 'png', 'zmin': H.SHARD, 'zmax': ZMAX, 'shard': H.SHARD, 'bbox': a.bbox, 'files': sorted(files), 'missing': failed, 'legend': LEGEND,
                   'attribution': 'NMT: GUGiK', 'updated': time.strftime('%Y-%m-%d')}, open(os.path.join(out, 'manifest.json'), 'w'), indent=1)
        put('manifest.json')
    print(f'GOTOWE: {len(files)} paczek, nieudane {len(failed)}, {(time.time() - T0) / 60:.0f} min', flush=True)
    if os.environ.get('GITHUB_STEP_SUMMARY'): open(os.environ['GITHUB_STEP_SUMMARY'], 'a').write(f'Zagłębienia: {len(files)} paczek, nieudane: {", ".join(failed) or "brak"}\n')
    if failed and not files: sys.exit(1)

if __name__ == '__main__': main()
