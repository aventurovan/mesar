"""MeSAR — sieć dróg i ścieżek z OpenStreetMap dla narzędzia „Cele i trasy” (trasy liczy aplikacja, także bez zasięgu).
Od 10.12.2026 dla całej Polski (--bbox 14.07,48.99,24.16,54.84, wyciąg poland-latest.osm.pbf).

Z wyciągów Geofabrik wybiera drogi, którymi da się iść (bez autostrad), i tnie je na paczki wg kafli z12:
out/osm/drogi_<x>_<y>.json.gz = {"v":1,"cls":[…],"ways":[[id, klasa, [lon·1e6, lat·1e6, …]], …]}
Droga przechodząca przez kilka kafli jest w każdym z nich w całości (aplikacja łączy po id). Wspólne węzły OSM mają
identyczne współrzędne, więc skrzyżowania odtwarzają się same.
  python3 tools/osm/roads.py --bbox 18.82,49.66,19.27,49.96 --out out/osm --pbf slaskie.osm.pbf malopolskie.osm.pbf"""
import argparse, gzip, json, math, os
from array import array
CLS = ['path', 'footway', 'track', 'steps', 'bridleway', 'cycleway', 'pedestrian', 'service', 'living_street', 'residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'trunk',
       'tertiary_link', 'secondary_link', 'primary_link', 'trunk_link', 'road', 'platform', 'corridor']
Z = 12
def tile(lon, lat):
    n = 2 ** Z; r = math.radians(lat)
    return int((lon + 180) / 360 * n), int((1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * n)

def collect(paths, w, s, e, n):
    import osmium
    idx = {c: i for i, c in enumerate(CLS)}; tiles = {}; seen = set()
    class H(osmium.SimpleHandler):
        def way(self, o):
            hw = o.tags.get('highway')
            if hw not in idx or o.id in seen: return
            pts = [(nd.lon, nd.lat) for nd in o.nodes if nd.location.valid()]
            if len(pts) < 2 or not any(w <= x <= e and s <= y <= n for x, y in pts): return
            seen.add(o.id); flat = array('i')   # cała Polska: zwarte tablice zamiast list liczb (pamięć)
            for x, y in pts: flat.append(round(x * 1e6)); flat.append(round(y * 1e6))
            row = (o.id, idx[hw], flat)
            for t in {tile(x, y) for x, y in pts}: tiles.setdefault(t, []).append(row)
    for p in paths:
        print('drogi: czytam', p, flush=True); H().apply_file(p, locations=True)
    return tiles

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--bbox', default='18.82,49.66,19.27,49.96'); ap.add_argument('--out', default='out/osm'); ap.add_argument('--pbf', nargs='+', required=True)
    a = ap.parse_args(); w, s, e, n = map(float, a.bbox.split(',')); os.makedirs(a.out, exist_ok=True)
    tiles = collect(a.pbf, w, s, e, n); x0, y0 = tile(w, n); x1, y1 = tile(e, s); total = 0; names = []
    for (x, y), ways in sorted(tiles.items()):
        if not (x0 <= x <= x1 and y0 <= y <= y1): continue     # kafle poza obszarem pomijamy (drogi wystające za granicę są w kaflu brzegowym)
        name = f'drogi_{x}_{y}'; names.append(name); total += len(ways)
        with gzip.open(os.path.join(a.out, name + '.json.gz'), 'wt', encoding='utf-8') as f: json.dump({'v': 1, 'z': Z, 'cls': CLS, 'ways': [[i, c, list(fl)] for i, c, fl in ways]}, f, separators=(',', ':'))
        if len(names) % 500 == 1 or len(tiles) < 400: print(name, len(ways), 'dróg,', os.path.getsize(os.path.join(a.out, name + '.json.gz')) // 1024, 'kB', flush=True)
    with gzip.open(os.path.join(a.out, 'drogi.json.gz'), 'wt', encoding='utf-8') as f: json.dump({'v': 1, 'z': Z, 'bbox': [w, s, e, n], 'tiles': names, 'cls': CLS}, f)
    print(f'drogi: {len(names)} paczek, {total} wpisów', flush=True)

if __name__ == '__main__': main()
