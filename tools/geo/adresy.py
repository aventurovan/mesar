#!/usr/bin/env python3
"""MeSAR — punkty adresowe PRG (GUGiK) całej Polski do wyszukiwarki bez internetu (10.12.2026).

Czyta pliki SHP/GML z paczki PRG (np. PRG_PunktyAdresowe_POLSKA.shp, układ PUWG 1992) przez ogr2ogr (przeliczenie na WGS84),
rozpoznaje pola miejscowości, ulicy i numeru po nazwach (GUGiK zmieniał strukturę — nazwy pól wypisuje do logu;
stan 12.2026: ID_IIP, NUMER_PORZ, KOD_POCZT, DATA_NAD, NAZWA_ULC, ID_ULIC, NAZWA_GMI, TERYT_GMI, NAZWA_MSC, ID_SIMC) i tnie na kafle:
  out/adr/adr_<x>_<y>.json.gz = {"v":1,"m":[miejscowości],"u":[ulice],"a":[[i_miejsc, i_ulicy|-1, "numer", lon·1e5, lat·1e5], …]}
  out/adr/adr.json.gz         = {"v":1,"grid":10,"cells":[…],"count":…,"date":…,"source":"PRG (GUGiK)"}
Pliki trafiają do R2 pod osm/ (ta sama trasa serwera co obiekty OSM: /tiles/osm/<nazwa>.json) i na Dysk Google.
  python3 tools/geo/adresy.py --src prg/ --out out/adr"""
import argparse, csv, gzip, io, json, math, os, re, subprocess, sys, time

Z = 10
def tile(lon, lat):
    n = 2 ** Z; r = math.radians(lat)
    return int((lon + 180) / 360 * n), int((1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * n)

def fields(path):
    out = subprocess.run(['ogrinfo', '-ro', '-so', '-al', path], capture_output=True, text=True).stdout
    return [m[1] for m in re.finditer(r'^(\w[\w:]*): (?:String|Integer|Integer64|Real|Date|DateTime)', out, re.M)], out

def pick(names, pats, avoid=()):
    for p in pats:
        for n in names:
            u = n.upper()
            if re.search(p, u) and not any(re.search(a, u) for a in avoid): return n
    return None

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--src', required=True); ap.add_argument('--out', default='out/adr')
    ap.add_argument('--min', type=int, default=1000000, help='mniej adresów = błąd (cała Polska ma ok. 8 mln)')
    a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
    files = []
    for root, _, fs in os.walk(a.src):
        for f in fs:
            if f.lower().endswith(('.shp', '.gml')) and 'adres' in f.lower(): files.append(os.path.join(root, f))
    if not files:
        for root, _, fs in os.walk(a.src): files += [os.path.join(root, f) for f in fs if f.lower().endswith(('.shp', '.gml'))]
    assert files, 'brak plików SHP/GML w ' + a.src
    cells = {}; total = skipped = 0
    for path in sorted(files):
        names, info = fields(path)
        print('plik', path, '\n  pola:', ', '.join(names), flush=True)
        f_m = pick(names, [r'^NAZWA_MSC', r'^MIEJSCOWOSC$', r'MIEJSC.*NAZW', r'^MIEJSC', r'MIEJSC', r'MSC'], avoid=[r'ID', r'IIP', r'SIMC', r'TERYT'])
        f_u = pick(names, [r'^NAZWA_UL', r'^ULICA$', r'ULIC.*NAZW', r'^ULIC', r'ULIC', r'ULC'], avoid=[r'ID', r'IIP', r'ULIC_TERYT', r'SYM'])
        f_n = pick(names, [r'^NUMER$', r'NUMER_?PORZ', r'NR_?PORZ', r'^NUMER', r'NUMER'], avoid=[r'ID', r'KOD'])
        print(f'  miejscowość={f_m} ulica={f_u} numer={f_n}', flush=True)
        if not f_m or not f_n:
            print('::warning::nie rozpoznałem pól adresu w', path, file=sys.stderr); continue
        sel = ','.join(x for x in (f_m, f_u, f_n) if x)
        p = subprocess.Popen(['ogr2ogr', '-f', 'CSV', '/vsistdout/', path, '-select', sel, '-t_srs', 'EPSG:4326', '-lco', 'GEOMETRY=AS_XY'],
                             stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        rd = csv.DictReader(io.TextIOWrapper(p.stdout, encoding='utf-8', errors='replace'))
        for row in rd:
            try: lon, lat = float(row['X']), float(row['Y'])
            except (KeyError, ValueError): skipped += 1; continue
            m = (row.get(f_m) or '').strip(); num = (row.get(f_n) or '').strip(); u = (row.get(f_u) or '').strip() if f_u else ''
            if not m or not num or not (14 <= lon <= 24.3 and 49 <= lat <= 55): skipped += 1; continue
            c = cells.setdefault(tile(lon, lat), {'m': {}, 'u': {}, 'a': []})
            mi = c['m'].setdefault(m, len(c['m'])); ui = c['u'].setdefault(u, len(c['u'])) if u else -1
            c['a'].append([mi, ui, num, round(lon * 1e5), round(lat * 1e5)]); total += 1
            if total % 1000000 == 0: print('  ', total, 'adresów', flush=True)
        p.wait()
    names = []
    for (x, y), c in sorted(cells.items()):
        nm = f'adr_{x}_{y}'; names.append(nm)
        with gzip.open(os.path.join(a.out, nm + '.json.gz'), 'wt', encoding='utf-8') as f:
            json.dump({'v': 1, 'z': Z, 'm': list(c['m']), 'u': list(c['u']), 'a': c['a']}, f, ensure_ascii=False, separators=(',', ':'))
    man = {'v': 1, 'grid': Z, 'cells': names, 'count': total, 'date': time.strftime('%Y-%m-%d'), 'source': 'PRG — punkty adresowe (GUGiK)'}
    with gzip.open(os.path.join(a.out, 'adr.json.gz'), 'wt', encoding='utf-8') as f: json.dump(man, f, separators=(',', ':'))
    print(f'adresy: {total} w {len(names)} kaflach, pominięte {skipped}', flush=True)
    if os.environ.get('GITHUB_STEP_SUMMARY'): open(os.environ['GITHUB_STEP_SUMMARY'], 'a').write(f'### Adresy PRG: {total} w {len(names)} kaflach (pominięte {skipped})\n')
    if total < a.min: sys.exit(f'za mało adresów ({total}) — sprawdź pola w logu')

if __name__ == '__main__': main()
