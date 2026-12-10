#!/usr/bin/env python3
"""MeSAR — nazwy geograficzne do wyszukiwarki bez internetu (10.12.2026): miejscowości i ich części, przysiółki, szczyty,
przełęcze, doliny, potoki i rzeki, jeziora i stawy, lasy i uroczyska, schroniska, punkty widokowe — z OpenStreetMap.
Wynik: out/osm/nazwy.json.gz = {"v":1,"date":…,"kinds":[…],"n":[[nazwa, rodzaj, lon·1e5, lat·1e5], …]}
Długie obiekty (potoki, rzeki, grzbiety) dostają kilka punktów co ok. 3 km, żeby wyszukiwanie trafiało w okolicę.
  python3 tools/osm/names.py --pbf poland.osm.pbf --out out/osm"""
import argparse, gzip, json, math, os, time

KINDS = ['miasto', 'wieś', 'część', 'przysiółek', 'osiedle', 'szczyt', 'przełęcz', 'grzbiet', 'dolina', 'źródło', 'jaskinia', 'skała',
         'potok', 'rzeka', 'jezioro', 'staw', 'las', 'uroczysko', 'polana', 'bagno', 'schronisko', 'widok']
K = {k: i for i, k in enumerate(KINDS)}
PLACE = {'city': 'miasto', 'town': 'miasto', 'village': 'wieś', 'hamlet': 'przysiółek', 'isolated_dwelling': 'przysiółek', 'farm': 'przysiółek',
         'suburb': 'osiedle', 'quarter': 'osiedle', 'neighbourhood': 'osiedle', 'locality': 'uroczysko', 'allotments': 'osiedle'}
NATURAL = {'peak': 'szczyt', 'hill': 'szczyt', 'volcano': 'szczyt', 'saddle': 'przełęcz', 'ridge': 'grzbiet', 'arete': 'grzbiet', 'valley': 'dolina',
           'gorge': 'dolina', 'spring': 'źródło', 'cave_entrance': 'jaskinia', 'rock': 'skała', 'stone': 'skała', 'cliff': 'skała', 'wood': 'las',
           'wetland': 'bagno', 'grassland': 'polana', 'heath': 'polana'}

def kind_of(t):
    if t.get('place') in PLACE: return PLACE[t['place']]
    if t.get('mountain_pass') == 'yes': return 'przełęcz'
    if t.get('natural') in NATURAL: return NATURAL[t['natural']]
    if t.get('natural') == 'water': return 'staw' if t.get('water') in ('pond', 'basin', 'fishpond') else 'jezioro'
    w = t.get('waterway')
    if w in ('stream', 'brook', 'ditch', 'drain', 'canal'): return 'potok'
    if w == 'river': return 'rzeka'
    if t.get('landuse') == 'forest': return 'las'
    if t.get('landuse') == 'meadow': return 'polana'
    if t.get('tourism') in ('alpine_hut', 'wilderness_hut'): return 'schronisko'
    if t.get('tourism') == 'viewpoint': return 'widok'
    return None

def dist_km(a, b):
    return math.hypot((a[0] - b[0]) * 71.6, (a[1] - b[1]) * 111.2)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--pbf', nargs='+', required=True); ap.add_argument('--out', default='out/osm')
    ap.add_argument('--bbox', default='14.07,48.99,24.16,54.84')
    a = ap.parse_args(); W, S, E, N = map(float, a.bbox.split(',')); os.makedirs(a.out, exist_ok=True)
    import osmium
    pts = {}   # (nazwa, rodzaj) → [(lon, lat)]
    def add(name, kind, lon, lat, spread=False):
        if not (W <= lon <= E and S <= lat <= N): return
        lst = pts.setdefault((name, kind), [])
        lim = 3.0 if spread or kind in ('potok', 'rzeka', 'grzbiet', 'dolina', 'las') else 0.8
        if any(dist_km(p, (lon, lat)) < lim for p in lst): return
        lst.append((lon, lat))
    class H(osmium.SimpleHandler):
        def node(self, o):
            nm = o.tags.get('name')
            if not nm: return
            k = kind_of(o.tags)
            if k: add(nm, k, o.location.lon, o.location.lat)
        def way(self, o):
            nm = o.tags.get('name')
            if not nm: return
            k = kind_of(o.tags)
            if not k: return
            ll = [(nd.lon, nd.lat) for nd in o.nodes if nd.location.valid()]
            if not ll: return
            if k in ('potok', 'rzeka', 'grzbiet', 'dolina'):   # linia: punkty co ok. 3 km wzdłuż
                acc, last = 0.0, None
                for p in ll:
                    if last is not None: acc += dist_km(last, p)
                    if last is None or acc >= 3: add(nm, k, *p, spread=True); acc = 0.0
                    last = p
            else:
                add(nm, k, sum(p[0] for p in ll) / len(ll), sum(p[1] for p in ll) / len(ll))
    for p in a.pbf:
        print('nazwy: czytam', p, flush=True); H().apply_file(p, locations=True)
    rows = [[nm, K[k], round(lon * 1e5), round(lat * 1e5)] for (nm, k), lst in pts.items() for lon, lat in lst]
    rows.sort(key=lambda r: (r[0].lower(), r[1]))
    with gzip.open(os.path.join(a.out, 'nazwy.json.gz'), 'wt', encoding='utf-8') as f:
        json.dump({'v': 1, 'date': time.strftime('%Y-%m-%d'), 'source': 'OpenStreetMap (Geofabrik)', 'kinds': KINDS, 'n': rows}, f, ensure_ascii=False, separators=(',', ':'))
    by = {}
    for r in rows: by[KINDS[r[1]]] = by.get(KINDS[r[1]], 0) + 1
    print('nazwy:', len(rows), json.dumps(by, ensure_ascii=False), os.path.getsize(os.path.join(a.out, 'nazwy.json.gz')) // 1024, 'kB', flush=True)

if __name__ == '__main__': main()
