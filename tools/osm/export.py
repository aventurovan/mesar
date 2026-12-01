#!/usr/bin/env python3
"""Obiekty OSM dla obszaru działania grupy → osm/<kategoria>.json.gz + osm/manifest.json.gz (do kosza R2 mesar-tiles).
Kategorie i filtry są przepisane z app/www/js/osm.js (OSM_CATS) — trzymaj je w zgodzie.
Użycie: export.py --bbox 18.82,49.66,19.27,49.96 --out out/osm [--mock plik.json]"""
import argparse, gzip, json, os, re, sys, time, urllib.parse, urllib.request

def cats_from_js(path):
    src = open(path, encoding='utf-8').read()
    block = src[src.index('export const OSM_CATS'):src.index('];', src.index('export const OSM_CATS'))]
    out = {}
    for m in re.finditer(r"\['(\w+)',.*?\[((?:'[^']*'(?:,\s*)?)+)\]\]", block):
        out[m[1]] = re.findall(r"'([^']*)'", m[2])
    return out

def overpass(q, tries=4):
    data = urllib.parse.urlencode({'data': q}).encode()
    for i in range(tries):
        for host in ('https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'):
            try:
                with urllib.request.urlopen(urllib.request.Request(host, data, {'User-Agent': 'MeSAR (OSP Stare Bielsko)'}), timeout=200) as r:
                    return json.load(r)
            except Exception as e:
                print('  ', host, e, file=sys.stderr); time.sleep(10 * (i + 1))
    raise SystemExit('Overpass nie odpowiada')

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--bbox', default='18.82,49.66,19.27,49.96'); ap.add_argument('--out', default='out/osm')
    ap.add_argument('--js', default=os.path.join(os.path.dirname(__file__), '..', '..', 'app', 'www', 'js', 'osm.js')); ap.add_argument('--mock')
    a = ap.parse_args(); w, s, e, n = map(float, a.bbox.split(',')); os.makedirs(a.out, exist_ok=True)
    cats = cats_from_js(a.js); assert len(cats) >= 10, cats.keys()
    bb = f'({s},{w},{n},{e})'; counts = {}
    for k, filters in cats.items():
        q = f"[out:json][timeout:180];({''.join(f + bb + ';' for f in filters)});out center tags;"
        j = json.load(open(a.mock)) if a.mock else overpass(q)
        rows = []
        for el in j.get('elements', []):
            lat = el.get('lat', (el.get('center') or {}).get('lat')); lon = el.get('lon', (el.get('center') or {}).get('lon'))
            if lat is None: continue
            rows.append({'type': el['type'], 'id': el['id'], 'lat': round(lat, 6), 'lon': round(lon, 6), 'tags': el.get('tags', {})})
        counts[k] = len(rows); print(k, len(rows))
        with gzip.open(os.path.join(a.out, k + '.json.gz'), 'wt', encoding='utf-8') as f: json.dump(rows, f, ensure_ascii=False, separators=(',', ':'))
        if not a.mock: time.sleep(5)
    man = {'bbox': [w, s, e, n], 'date': time.strftime('%Y-%m-%d'), 'counts': counts}
    with gzip.open(os.path.join(a.out, 'manifest.json.gz'), 'wt', encoding='utf-8') as f: json.dump(man, f)
    print(json.dumps(man))

if __name__ == '__main__': main()
