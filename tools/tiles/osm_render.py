"""MeSAR — standardowa mapa OpenStreetMap (styl OSM Carto) dla obszaru grupy → paczki PMTiles jak ortofotomapa.

Kafelki bierze z lokalnego serwera renderującego (kontener overv/openstreetmap-tile-server, uruchamiany w workflow
„Mapa OSM na serwer”), każde przybliżenie osobno — mapy rysowanej nie wolno zmniejszać jak zdjęcia (napisy).
  python3 tools/tiles/osm_render.py --src http://localhost:8080/tile --bbox 18.82,49.66,19.27,49.96 --zmax 17 --out out --upload '…{file}…{name}…'
Wynik: out/mapa/12-x-y.pmtiles (z12–zmax), base.pmtiles (z8–z11), manifest.json. Dane © autorzy OpenStreetMap (ODbL).
"""
import argparse, json, os, subprocess, sys, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harvest as H

NAME = 'OpenStreetMap (styl standardowy)'

def get(src, z, x, y, tries=40):
    """kafelek z renderera; 404/5xx = jeszcze się rysuje → czekamy"""
    url = f'{src}/{z}/{x}/{y}.png'
    for i in range(tries):
        try:
            with urllib.request.urlopen(url, timeout=120) as r:
                d = r.read()
                if len(d) > 60 and d[:4] == b'\x89PNG': return d
        except Exception: pass
        time.sleep(min(3 + i, 15))
    raise RuntimeError(f'renderer nie oddał kafelka {z}/{x}/{y}')

def grab(src, z, x0, x1, y0, y1, pool):
    """wszystkie kafelki prostokąta; najpierw po jednym z każdego metakafla 8×8 (to uruchamia rysowanie), potem reszta"""
    first = sorted({(x - x % 8, y - y % 8) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)})
    lead = [(max(x, x0), max(y, y0)) for x, y in first]
    out = dict(zip(lead, pool.map(lambda c: get(src, z, *c), lead)))
    rest = [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1) if (x, y) not in out]
    out.update(zip(rest, pool.map(lambda c: get(src, z, *c), rest)))
    return out

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', default='http://localhost:8080/tile')
    ap.add_argument('--bbox', required=True, type=lambda v: tuple(map(float, v.split(','))))
    ap.add_argument('--zmin', type=int, default=8); ap.add_argument('--zmax', type=int, default=17)
    ap.add_argument('--out', default='out'); ap.add_argument('--upload', default=''); ap.add_argument('--threads', type=int, default=8)
    ap.add_argument('--only', default='', help='tylko te paczki (test), np. 12-2264-1391')
    a = ap.parse_args()
    out = os.path.join(a.out, 'mapa'); os.makedirs(out, exist_ok=True)
    w, s, e, n = a.bbox; files = []; total = 0; T0 = time.time()
    def put(name):
        if not a.upload: return
        r = subprocess.run(a.upload.format(file=os.path.join(out, name), name=name), shell=True)
        if r.returncode: raise RuntimeError('wgranie nie powiodło się: ' + name)
        if name.endswith('.pmtiles'): os.remove(os.path.join(out, name))
    with ThreadPoolExecutor(a.threads) as pool:
        rows = []
        for z in range(a.zmin, H.SHARD):
            x0, y0 = H.lonlat_to_tile(w, n, z); x1, y1 = H.lonlat_to_tile(e, s, z)
            rows += [(z, x, y, d) for (x, y), d in grab(a.src, z, x0, x1, y0, y1, pool).items()]
        if not a.only:
            total += H.pm_write(os.path.join(out, 'base.pmtiles'), rows, a.zmin, H.SHARD - 1, a.bbox, 'png', NAME); files.append('base.pmtiles'); put('base.pmtiles')
        shards = H.shard_list(a.bbox)
        for i, (sx, sy) in enumerate(shards):
            spec = f'{H.SHARD}-{sx}-{sy}'
            if a.only and spec not in a.only.split(','): continue
            rows = []
            for z in range(H.SHARD, a.zmax + 1):
                f = 2 ** (z - H.SHARD)
                X0, Y0 = H.lonlat_to_tile(w, n, z); X1, Y1 = H.lonlat_to_tile(e, s, z)
                x0, x1 = max(X0, sx * f), min(X1, sx * f + f - 1); y0, y1 = max(Y0, sy * f), min(Y1, sy * f + f - 1)
                if x0 > x1 or y0 > y1: continue
                rows += [(z, x, y, d) for (x, y), d in grab(a.src, z, x0, x1, y0, y1, pool).items()]
            if not rows: continue
            name = spec + '.pmtiles'; k = H.pm_write(os.path.join(out, name), rows, H.SHARD, a.zmax, a.bbox, 'png', NAME)
            mb = os.path.getsize(os.path.join(out, name)) / 1e6; total += k; files.append(name); put(name)
            print(f'{i + 1}/{len(shards)} {name}: {k} kafelków, {mb:.1f} MB · {(time.time() - T0) / 60:.0f} min', flush=True)
    json.dump({'layer': 'mapa', 'format': 'png', 'zmin': a.zmin, 'zmax': a.zmax, 'shard': H.SHARD, 'bbox': a.bbox, 'files': sorted(files), 'missing': [],
               'attribution': '© autorzy OpenStreetMap', 'updated': time.strftime('%Y-%m-%d')}, open(os.path.join(out, 'manifest.json'), 'w'), indent=1)
    if not a.only: put('manifest.json')
    print(f'GOTOWE: {len(files)} paczek, {total} kafelków, {(time.time() - T0) / 60:.0f} min', flush=True)
    if os.environ.get('GITHUB_STEP_SUMMARY'): open(os.environ['GITHUB_STEP_SUMMARY'], 'a').write(f'Mapa OSM: {len(files)} paczek, {total} kafelków\n')

if __name__ == '__main__': main()
