#!/usr/bin/env python3
"""MeSAR — NMT (model terenu GUGiK) co 5 m dla serwera bazy: jedno województwo → GeoTIFF COG w EPSG:2180 (PUWG 1992).

Do rzutowania stożka kamery drona na teren i misji WPML „Terrain Follow” (docs/serwer-bazy/ARCHITEKTURA-SERWERA.md).
Źródło: WCS GUGiK NMT GRID1 (siatka 1 m), uśredniane do 5 m po kawałkach 10×10 km, sklejane w jeden plik.
  python3 tools/tiles/nmt5.py --woj 24 --out out            → out/nmt5/24.tif (Float32, LZW, kafelki 512, podglądy)
  python3 tools/tiles/nmt5.py --woj 24 --bbox 18.82,49.66,19.27,49.96 --out out   (wycinek, np. powiat bielski)
Wznawialne: gotowe kawałki w out/nmt5/tmp-<woj>/ są pomijane. Wymaga: gdal-bin. Rozmiar: ok. 30–40 GB dla całej Polski.
"""
import argparse, os, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nmt import WCS, COVERAGE, WOJ_BBOX

def run(cmd, tries=4):
    for i in range(tries):
        r = subprocess.run(cmd, capture_output=True, text=True)
        if r.returncode == 0: return True
        print(f'  ({i + 1}/{tries}) {r.stderr.strip()[:200]}', file=sys.stderr, flush=True); time.sleep(20 * (i + 1))
    return False

def to2180(lon, lat):
    r = subprocess.run(['gdaltransform', '-s_srs', 'EPSG:4326', '-t_srs', 'EPSG:2180', '-output_xy'], input=f'{lon} {lat}\n', capture_output=True, text=True)
    x, y = r.stdout.split()[:2]; return float(x), float(y)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--woj', required=True, help='kod TERYT województwa, np. 24'); ap.add_argument('--bbox', default='', help='lon_min,lat_min,lon_max,lat_max (domyślnie całe województwo)')
    ap.add_argument('--res', type=float, default=5.0, help='rozdzielczość w metrach'); ap.add_argument('--chunk', type=float, default=10000, help='kawałek w metrach')
    ap.add_argument('--out', default='out'); ap.add_argument('--nazwa', default='', help='nazwa pliku i kawałków (domyślnie kod województwa)'); ap.add_argument('--folder', default='nmt5', help='podkatalog wyniku (nmt5 albo nmt1)'); ap.add_argument('--budget', type=float, default=0, help='minuty; potem przerwij (wznowienie przy następnym uruchomieniu)')
    a = ap.parse_args(); t0 = time.time()   # 19.12.2026: gdalwarp do pliku .part potrzebuje -of GTiff (bez tego każdy kawałek „Cannot guess driver”)
    w, s, e, n = [float(v) for v in a.bbox.split(',')] if a.bbox else WOJ_BBOX[a.woj]
    xs = [to2180(lo, la) for lo, la in [(w, s), (w, n), (e, s), (e, n)]]
    x0, x1 = min(p[0] for p in xs), max(p[0] for p in xs); y0, y1 = min(p[1] for p in xs), max(p[1] for p in xs)
    nazwa = a.nazwa or a.woj
    tmp = os.path.join(a.out, a.folder, f'tmp-{nazwa}'); os.makedirs(tmp, exist_ok=True)
    svc = os.path.join(tmp, 'wcs.xml')
    open(svc, 'w').write(f'<WCS_GDAL><ServiceURL>{WCS}?</ServiceURL><CoverageName>{COVERAGE}</CoverageName><Timeout>600</Timeout><BlockXSize>2048</BlockXSize><BlockYSize>2048</BlockYSize></WCS_GDAL>')
    c = a.chunk; px = int(c / a.res); parts = []; done = 0; total = 0
    xx = x0
    while xx < x1:
        yy = y0
        while yy < y1:
            total += 1; f = os.path.join(tmp, f'{int(xx)}_{int(yy)}.tif'); parts.append(f)
            if not os.path.exists(f):
                if a.budget and (time.time() - t0) / 60 > a.budget: print('budżet czasu — przerywam, uruchom ponownie', flush=True); return 2
                ok = run(['gdalwarp', '-q', '-overwrite', '-of', 'GTiff', '-t_srs', 'EPSG:2180', '-te', str(xx), str(yy), str(xx + c), str(yy + c), '-ts', str(px), str(px),
                          '-r', 'average', '-ot', 'Float32', '-dstnodata', '-9999', '-co', 'COMPRESS=LZW', '-co', 'PREDICTOR=3', svc, f + '.part'])
                if ok: os.replace(f + '.part', f); done += 1
                print(f'  {len(parts)}/? {os.path.basename(f)} {"OK" if ok else "BŁĄD"}', flush=True)
            yy += c
        xx += c
    have = [p for p in parts if os.path.exists(p)]
    print(f'kawałki: {len(have)}/{total} (nowe {done})', flush=True)
    vrt = os.path.join(tmp, 'all.vrt'); run(['gdalbuildvrt', '-q', vrt, *have], 1)
    out = os.path.join(a.out, a.folder, f'{nazwa}.tif')
    run(['gdal_translate', '-q', '-of', 'COG', '-co', 'COMPRESS=LZW', '-co', 'PREDICTOR=FLOATING_POINT', '-co', 'BLOCKSIZE=512', '-co', 'BIGTIFF=YES', '-co', 'OVERVIEWS=AUTO', vrt, out], 1)
    print(f'{out}: {os.path.getsize(out) / 1e6:.0f} MB, {(time.time() - t0) / 60:.0f} min', flush=True)
    return 0 if len(have) == total else 2

if __name__ == '__main__':
    sys.exit(main())
