#!/usr/bin/env python3
"""Obiekty OSM → osm/<kategoria>.json.gz + osm/manifest.json.gz (do kosza R2 mesar-tiles).
Z --grid Z (cała Polska, 10.12.2026): osm/<kategoria>_<x>_<y>.json.gz w kaflach z=Z, a w spisie {"grid": Z, "cells": {kategoria: [nazwy]}}.
Kategorie i filtry czyta z app/www/js/osm.js (OSM_CATS), więc są zawsze zgodne z aplikacją.
Źródło: pliki .osm.pbf z Geofabrik (--pbf, można kilka; szybkie i pewne) albo Overpass (bez --pbf; publiczny serwer bywa przeciążony).
Użycie: export.py --bbox 18.82,49.66,19.27,49.96 --out out/osm --pbf slaskie.osm.pbf malopolskie.osm.pbf
        export.py --bbox 14.07,48.99,24.16,54.84 --grid 9 --out out/osm --pbf poland.osm.pbf"""
import argparse, gzip, json, math, os, re, sys, time, urllib.parse, urllib.request

# znaczniki, które zostają przy obiekcie (aplikacja: nazwa, kategoria, okienko szczegółów); reszta odpada — cała Polska jest duża
KEEP = {'name', 'name:pl', 'ref', 'ele', 'operator', 'description', 'note', 'height', 'access', 'opening_hours', 'phone', 'contact:phone',
        'capacity', 'fee', 'shelter_type', 'backrest', 'covered', 'religion', 'denomination', 'tower:type', 'water', 'intermittent', 'wetland',
        'voltage', 'location', 'brand', 'website', 'railway:position', 'crossing', 'crossing:barrier', 'level', 'start_date', 'heritage', 'memorial'}
def tile(lon, lat, z):
    n = 2 ** z; r = math.radians(lat)
    return int((lon + 180) / 360 * n), int((1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * n)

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

FILTER_RE = re.compile(r'^(nwr|node|way|rel)((?:\["[^"]+"(?:(?:=|!=|~)"[^"]*")?\])+)$')
COND_RE = re.compile(r'\["([^"]+)"(?:(=|!=|~)"([^"]*)")?\]')

def compile_filters(filters):
    out = []
    for f in filters:
        m = FILTER_RE.match(f); assert m, f
        conds = []
        for k, op, v in COND_RE.findall(m[2]):
            conds.append((k, op, re.compile(v) if op == '~' else v))
        out.append(({'nwr': 'nw', 'node': 'n', 'way': 'w', 'rel': ''}[m[1]], conds))
    return out

def matches(kind, tags, compiled):
    for types, conds in compiled:
        if kind not in types: continue
        ok = True
        for k, op, v in conds:
            t = tags.get(k)
            if op == '': ok = t is not None
            elif op == '=': ok = t == v
            elif op == '!=': ok = t != v
            else: ok = t is not None and v.search(t) is not None
            if not ok: break
        if ok: return True
    return False

def from_pbf(paths, cats, w, s, e, n, slim=False):
    import osmium
    comp = {k: compile_filters(f) for k, f in cats.items()}
    keys = {c[0] for fl in comp.values() for _, conds in fl for c in conds}
    keep = KEEP | keys
    res = {k: {} for k in cats}
    def put(kind, oid, lat, lon, tags):
        if not (s <= lat <= n and w <= lon <= e): return
        for k, fl in comp.items():
            if matches(kind, tags, fl):
                if slim: tags = {t: v for t, v in tags.items() if t in keep}
                res[k][kind + str(oid)] = {'type': 'node' if kind == 'n' else 'way', 'id': oid, 'lat': round(lat, 6), 'lon': round(lon, 6), 'tags': tags}
    class H(osmium.SimpleHandler):
        def node(self, o):
            if not any(k in o.tags for k in keys): return
            put('n', o.id, o.location.lat, o.location.lon, {t.k: t.v for t in o.tags})
        def way(self, o):
            if not any(k in o.tags for k in keys): return
            pts = [(nd.lat, nd.lon) for nd in o.nodes if nd.location.valid()]
            if not pts: return
            put('w', o.id, sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts), {t.k: t.v for t in o.tags})
    for p in paths:
        print('czytam', p, flush=True); H().apply_file(p, locations=True)
    return {k: list(v.values()) for k, v in res.items()}

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--bbox', default='18.82,49.66,19.27,49.96'); ap.add_argument('--out', default='out/osm')
    ap.add_argument('--js', default=os.path.join(os.path.dirname(__file__), '..', '..', 'app', 'www', 'js', 'osm.js')); ap.add_argument('--mock'); ap.add_argument('--pbf', nargs='*')
    ap.add_argument('--grid', type=int, default=0, help='kafle z=GRID zamiast jednego pliku na kategorię (cała Polska)')
    a = ap.parse_args(); w, s, e, n = map(float, a.bbox.split(',')); os.makedirs(a.out, exist_ok=True)
    cats = cats_from_js(a.js); assert len(cats) >= 10, cats.keys()
    bb = f'({s},{w},{n},{e})'; counts = {}
    pre = from_pbf(a.pbf, cats, w, s, e, n, slim=bool(a.grid)) if a.pbf else None
    if a.grid:
        assert pre is not None, '--grid tylko z --pbf'
        cells = {}
        for k, rows in pre.items():
            by = {}
            for r in rows: by.setdefault(tile(r['lon'], r['lat'], a.grid), []).append(r)
            cells[k] = []
            for (x, y), part in sorted(by.items()):
                nm = f'{k}_{x}_{y}'; cells[k].append(nm)
                with gzip.open(os.path.join(a.out, nm + '.json.gz'), 'wt', encoding='utf-8') as f: json.dump(part, f, ensure_ascii=False, separators=(',', ':'))
            counts[k] = len(rows); print(k, len(rows), 'w', len(by), 'kaflach', flush=True)
        man = {'bbox': [w, s, e, n], 'grid': a.grid, 'cells': cells, 'date': time.strftime('%Y-%m-%d'), 'source': 'Geofabrik', 'counts': counts}
        with gzip.open(os.path.join(a.out, 'manifest.json.gz'), 'wt', encoding='utf-8') as f: json.dump(man, f, separators=(',', ':'))
        print(json.dumps(counts)); return
    for k, filters in cats.items():
        if pre is not None:
            rows = pre[k]; counts[k] = len(rows); print(k, len(rows), flush=True)
            with gzip.open(os.path.join(a.out, k + '.json.gz'), 'wt', encoding='utf-8') as f: json.dump(rows, f, ensure_ascii=False, separators=(',', ':'))
            continue
        q = f"[out:json][timeout:180];({''.join(f + bb + ';' for f in filters)});out center tags;"
        j = json.load(open(a.mock)) if a.mock else overpass(q)
        rows = []
        for el in j.get('elements', []):
            lat = el.get('lat', (el.get('center') or {}).get('lat')); lon = el.get('lon', (el.get('center') or {}).get('lon'))
            if lat is None: continue
            rows.append({'type': el['type'], 'id': el['id'], 'lat': round(lat, 6), 'lon': round(lon, 6), 'tags': el.get('tags', {})})
        counts[k] = len(rows); print(k, len(rows), flush=True)
        with gzip.open(os.path.join(a.out, k + '.json.gz'), 'wt', encoding='utf-8') as f: json.dump(rows, f, ensure_ascii=False, separators=(',', ':'))
        if not a.mock: time.sleep(5)
    man = {'bbox': [w, s, e, n], 'date': time.strftime('%Y-%m-%d'), 'source': 'Geofabrik' if a.pbf else 'Overpass', 'counts': counts}
    with gzip.open(os.path.join(a.out, 'manifest.json.gz'), 'wt', encoding='utf-8') as f: json.dump(man, f)
    print(json.dumps(man))

if __name__ == '__main__': main()
