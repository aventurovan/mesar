#!/usr/bin/env python3
"""MeSAR — wysokość Copernicus GLO-30 (model POWIERZCHNI: z drzewami i budynkami, ok. 30 m) dla całej Polski
→ kafelki Terrarium PNG w paczkach PMTiles w R2 (tiles/cop/8-x-y.pmtiles, przybliżenia 8…12; z12 ≈ 24 m w Polsce).

Do zasięgu radiowego z punktu (tryb „Teren” → „Zasięg RPT”, 8.12.2026): przy łączności liczą się korony drzew i zabudowa,
więc model powierzchni (DSM) jest właściwszy niż NMT GUGiK (goły grunt). Źródło: otwarte pliki COG na AWS
(s3://copernicus-dem-30m, „Copernicus DEM — Global and European Digital Elevation Model”, © DLR e.V. 2010–2014
i © Airbus Defence and Space GmbH 2014–2018, licencja Copernicus — dowolne użycie z podaniem źródła).

  python3 cop.py plan --groups 4                    → JSON: grupy paczek z8 dla prostokąta Polski
  python3 cop.py shard --shards 8-141-86,… --out out --have https://api.mesar.pl/tiles/cop --upload '…{file}…{name}…'
Wymaga: gdal-bin, numpy, pillow, pmtiles."""
import argparse, json, math, os, subprocess, sys, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harvest as H
from nmt import terrarium, down2

PL = (14.07, 48.99, 24.15, 54.84)   # lon_min, lat_min, lon_max, lat_max
SH, ZMAX = 8, 12
COG = 'https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_{ns}{la:02d}_00_{ew}{lo:03d}_00_DEM/Copernicus_DSM_COG_10_{ns}{la:02d}_00_{ew}{lo:03d}_00_DEM.tif'

def shards():
    def t(lon, lat, z):
        n = 2 ** z; x = int((lon + 180) / 360 * n); s = math.sin(math.radians(lat)); y = int((0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * n); return x, y
    x0, y0 = t(PL[0], PL[3], SH); x1, y1 = t(PL[2], PL[1], SH)
    return [(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]

def cmd_plan(a):
    sh = shards(); g = max(1, math.ceil(len(sh) / a.groups))
    print(json.dumps([','.join(f'{SH}-{x}-{y}' for x, y in sh[i:i + g]) for i in range(0, len(sh), g)]))
    print(f'{len(sh)} paczek', file=sys.stderr)

def vrt_for(bb, tmp):
    """plik VRT ze wszystkich kafelków 1°×1° COG, które zachodzą na prostokąt (lon/lat)"""
    srcs = []
    for la in range(math.floor(bb[1]), math.ceil(bb[3])):
        for lo in range(math.floor(bb[0]), math.ceil(bb[2])):
            srcs.append('/vsicurl/' + COG.format(ns='N' if la >= 0 else 'S', la=abs(la), ew='E' if lo >= 0 else 'W', lo=abs(lo)))
    v = os.path.join(tmp, 'cop.vrt')
    r = subprocess.run(['gdalbuildvrt', '-q', '-overwrite', v, *srcs], capture_output=True, text=True)   # brakujące pliki (morze, poza zasięgiem) GDAL pomija z ostrzeżeniem
    return v if os.path.exists(v) else None

def cmd_shard(a):
    T0 = time.time(); out = os.path.join(a.out, 'cop'); tmp = os.path.join(a.out, 'tmp'); os.makedirs(out, exist_ok=True); os.makedirs(tmp, exist_ok=True)
    done = skipped = empty = failed = 0; px = 256 * 2 ** (ZMAX - SH)   # 4096
    for spec in a.shards.split(','):
        _, sx, sy = map(int, spec.split('-'))
        if a.have and H.have_tile(a.have, SH, sx, sy, 'png'): skipped += 1; continue
        ext = H.tile_bounds_3857(sx, sy, SH); w, s, e, n_ = ext; R = 6378137.0
        bb = (w / R * 180 / math.pi, math.degrees(math.atan(math.sinh(s / R))), e / R * 180 / math.pi, math.degrees(math.atan(math.sinh(n_ / R))))
        v = vrt_for(bb, tmp); blk = os.path.join(tmp, 'blk.tif'); h = None
        for i in range(3):
            if not v: break
            r = subprocess.run(['gdalwarp', '-q', '-overwrite', '-t_srs', 'EPSG:3857', '-te', *map(str, ext), '-ts', str(px), str(px), '-r', 'bilinear',
                                '-ot', 'Float32', '-dstnodata', '-9999', '-wo', 'NUM_THREADS=ALL_CPUS', '--config', 'GDAL_HTTP_MAX_RETRY', '4',
                                '--config', 'GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR', '--config', 'CPL_VSIL_CURL_ALLOWED_EXTENSIONS', '.tif', v, blk], capture_output=True, text=True)
            if r.returncode == 0:
                from PIL import Image
                h = np.array(Image.open(blk), dtype=np.float32); h[(h < -100) | (h > 3000)] = np.nan; break
            print(f'  {spec} ({i + 1}/3): {r.stderr.strip()[:200]}', file=sys.stderr, flush=True); time.sleep(20 * (i + 1))
        if h is None: failed += 1; continue
        if not np.isfinite(h).any(): empty += 1; continue
        rows = []; cur = h
        for z in range(ZMAX, SH - 1, -1):
            k = 2 ** (z - SH)
            for j in range(k):
                for i in range(k):
                    t = cur[j * 256:(j + 1) * 256, i * 256:(i + 1) * 256]
                    if np.isfinite(t).any(): rows.append((z, sx * k + i, sy * k + j, terrarium(t)))
            if z > SH: cur = down2(cur)
        name = os.path.join(out, f'{spec}.pmtiles')
        H.pm_write(name, rows, SH, ZMAX, bb, 'png', 'Copernicus GLO-30 DSM (Terrarium)')
        mb = os.path.getsize(name) / 1e6; done += 1
        print(f'  {spec}: {len(rows)} kafelków, {mb:.0f} MB, {(time.time() - T0) / 60:.0f} min', flush=True)
        if a.upload:
            r = subprocess.run(a.upload.format(file=name, name=os.path.basename(name)), shell=True, capture_output=True, text=True)
            if r.returncode == 0: os.remove(name)
            else: print(f'  wgranie {name}: {r.stderr[-300:]}', file=sys.stderr, flush=True); failed += 1; done -= 1
    msg = f'Copernicus: nowe {done}, były {skipped}, puste {empty}, nieudane {failed}'
    print(msg, flush=True)
    if os.environ.get('GITHUB_STEP_SUMMARY'): open(os.environ['GITHUB_STEP_SUMMARY'], 'a').write(msg + '\n')
    if failed: sys.exit(1)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('cmd', choices=['plan', 'shard'])
    ap.add_argument('--groups', type=int, default=4); ap.add_argument('--shards', default=''); ap.add_argument('--out', default='out')
    ap.add_argument('--have', default=''); ap.add_argument('--upload', default='')
    a = ap.parse_args(); {'plan': cmd_plan, 'shard': cmd_shard}[a.cmd](a)

if __name__ == '__main__':
    main()
