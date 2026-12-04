#!/usr/bin/env python3
"""MeSAR — kafelki wysokości (Terrarium PNG) z NMT GUGiK dla województwa → paczki PMTiles w R2 (tiles/nmt/12-x-y.pmtiles).

Do cieniowania rzeźby i widoku 3D w mapie MapLibre (źródło raster-dem, kodowanie terrarium: h = R·256 + G + B/256 − 32768).
NMT GUGiK (siatka 1 m, WCS) uśredniany do przybliżenia zmax (13 ≈ 12 m, 14 ≈ 6 m w Polsce). Paczka = jeden kafelek z12
(przybliżenia 12…zmax). Niższych przybliżeń nie robimy — aplikacja bierze wtedy kafelki Terrarium z AWS (adres zapasowy).
Wysokość zaokrąglana do 0,1 m (mniejsze pliki, bez widocznych schodków w cieniowaniu).

  python3 nmt.py plan  --woj 24 --groups 6                     → JSON: grupy paczek (macierz zadań)
  python3 nmt.py shard --woj 24 --shards 12-2264-1392,… --zmax 13 --out out --have https://api.mesar.pl/tiles/nmt --upload '…{file}…{name}…'
Wymaga: gdal-bin (gdalwarp z WCS), numpy, pillow, pmtiles."""
import argparse, io, json, math, os, subprocess, sys, time
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harvest as H

WCS = 'https://mapy.geoportal.gov.pl/wss/service/PZGIK/NMT/GRID1/WCS/DigitalTerrainModelFormatTIFF'
COVERAGE = 'DTM_PL-KRON86-NH_TIFF'
# prostokąty województw (lon_min, lat_min, lon_max, lat_max) z zapasem; tak samo w server/src/mapy.js
WOJ_BBOX = {'02': (14.8, 50.1, 17.8, 51.85), '04': (17.2, 52.3, 19.8, 53.8), '06': (21.6, 50.25, 24.15, 52.3), '08': (14.5, 51.35, 16.45, 53.15),
            '10': (18.05, 50.85, 20.7, 52.4), '12': (19.05, 49.15, 21.45, 50.55), '14': (19.25, 51.0, 23.15, 53.5), '16': (16.9, 49.95, 18.75, 51.2),
            '18': (21.1, 49.0, 23.6, 50.85), '20': (21.55, 52.25, 23.95, 54.45), '22': (16.7, 53.45, 19.7, 54.85), '24': (18.0, 49.35, 19.98, 51.1),
            '26': (19.7, 50.15, 21.9, 51.35), '28': (19.1, 53.1, 22.9, 54.5), '30': (15.75, 51.05, 19.1, 53.7), '32': (14.1, 52.6, 17.0, 54.6)}

def terrarium(h):
    """h (256×256, metry, NaN = brak) → PNG; brak danych = 0 m z przezroczystością nie da się — dajemy 0, ale cały pusty kafelek pomijamy"""
    v = np.where(np.isfinite(h), np.round(h * 10) / 10, 0.0) + 32768.0
    r = np.floor(v / 256); g = np.floor(v - r * 256); b = np.round((v - np.floor(v)) * 256)
    img = np.stack([r, g, np.clip(b, 0, 255)], -1).astype(np.uint8)
    o = io.BytesIO(); Image.fromarray(img, 'RGB').save(o, 'PNG', optimize=True); return o.getvalue()

def fetch_block(ext, px, tmp, tries=4):
    svc = os.path.join(tmp, 'wcs.xml')
    open(svc, 'w').write(f'<WCS_GDAL><ServiceURL>{WCS}?</ServiceURL><CoverageName>{COVERAGE}</CoverageName><Timeout>300</Timeout></WCS_GDAL>')
    out = os.path.join(tmp, 'blk.tif')
    for i in range(tries):
        r = subprocess.run(['gdalwarp', '-q', '-overwrite', '-t_srs', 'EPSG:3857', '-te', *map(str, ext), '-ts', str(px), str(px), '-r', 'average',
                            '-ot', 'Float32', '-dstnodata', '-9999', '--config', 'GDAL_HTTP_TIMEOUT', '300', '--config', 'GDAL_HTTP_MAX_RETRY', '4', svc, out], capture_output=True, text=True)
        if r.returncode == 0:
            a = np.array(Image.open(out), dtype=np.float32); a[(a < -100) | (a > 3000)] = np.nan; return a
        print(f'  WCS ({i + 1}/{tries}): {r.stderr.strip()[:200]}', file=sys.stderr, flush=True); time.sleep(20 * (i + 1))
    return None

def down2(a):   # średnia 2×2 z pominięciem braków
    s = a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2)
    with np.errstate(invalid='ignore'): return np.nanmean(np.nanmean(s, axis=3), axis=1)

def cmd_plan(a):
    sh = H.shard_list(WOJ_BBOX[a.woj]); g = max(1, math.ceil(len(sh) / a.groups))
    print(json.dumps([','.join(f'{H.SHARD}-{x}-{y}' for x, y in sh[i:i + g]) for i in range(0, len(sh), g)]))
    print(f'{len(sh)} paczek', file=sys.stderr)

def cmd_shard(a):
    T0 = time.time(); out = os.path.join(a.out, 'nmt'); tmp = os.path.join(a.out, 'tmp'); os.makedirs(out, exist_ok=True); os.makedirs(tmp, exist_ok=True)
    done = skipped = failed = empty = left = 0; px = 256 * 2 ** (a.zmax - H.SHARD)
    for spec in a.shards.split(','):
        _, sx, sy = map(int, spec.split('-'))
        if a.have and H.have_tile(a.have, H.SHARD, sx, sy, 'png'): skipped += 1; continue
        if a.budget and (time.time() - T0) / 60 > a.budget: left += 1; continue
        ext = H.tile_bounds_3857(sx, sy, H.SHARD)
        h = fetch_block(ext, px, tmp)
        if h is None: failed += 1; continue
        if not np.isfinite(h).any(): empty += 1; continue   # poza Polską
        rows = []; cur = h
        for z in range(a.zmax, H.SHARD - 1, -1):
            n = 2 ** (z - H.SHARD)
            for j in range(n):
                for i in range(n):
                    t = cur[j * 256:(j + 1) * 256, i * 256:(i + 1) * 256]
                    if np.isfinite(t).any(): rows.append((z, sx * n + i, sy * n + j, terrarium(t)))
            if z > H.SHARD: cur = down2(cur)
        name = os.path.join(out, f'{spec}.pmtiles')
        w, s, e, n_ = ext; R = 6378137.0
        bb = (w / R * 180 / math.pi, math.degrees(math.atan(math.sinh(s / R))), e / R * 180 / math.pi, math.degrees(math.atan(math.sinh(n_ / R))))
        H.pm_write(name, rows, H.SHARD, a.zmax, bb, 'png', 'NMT GUGiK (Terrarium)')
        done += 1
        if done % 20 == 0: print(f'  {done} paczek · {(time.time() - T0) / 60:.0f} min', flush=True)
        if a.upload:
            r = subprocess.run(a.upload.format(file=name, name=os.path.basename(name)), shell=True, capture_output=True, text=True)
            if r.returncode == 0: os.remove(name)
            else: print(f'  wgranie {name}: {r.stderr[-300:]}', file=sys.stderr, flush=True); failed += 1; done -= 1
    msg = f'NMT: nowe {done}, były {skipped}, puste (poza Polską) {empty}, nieudane {failed}, nie zdążyłem {left}'
    print(msg, flush=True)
    if os.environ.get('GITHUB_STEP_SUMMARY'): open(os.environ['GITHUB_STEP_SUMMARY'], 'a').write(msg + '\n')
    if failed: sys.exit(1)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('cmd', choices=['plan', 'shard'])
    ap.add_argument('--woj', required=True); ap.add_argument('--groups', type=int, default=6); ap.add_argument('--shards', default='')
    ap.add_argument('--zmax', type=int, default=13); ap.add_argument('--out', default='out'); ap.add_argument('--have', default='')
    ap.add_argument('--upload', default=''); ap.add_argument('--budget', type=float, default=330)
    a = ap.parse_args(); a.woj = a.woj.zfill(2)
    {'plan': cmd_plan, 'shard': cmd_shard}[a.cmd](a)

if __name__ == '__main__':
    main()
