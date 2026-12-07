#!/usr/bin/env python3
"""MeSAR — kopia paczek map z kosza R2 (mesar-tiles/tiles/<warstwa>/…) na Dysk Google (rclone, gdrive:MeSAR-mapy/<warstwa>/…).

Listę plików bierze ze spisów na serwerze (api.<domena>/tiles/<warstwa>/manifest.json; bdot: części województw), plik pobiera
z R2 przez wrangler (`r2 object get`), wgrywa rclone i usuwa z dysku zadania. Pomija pliki, które są już na Dysku.
  python3 tools/drive/r2_to_drive.py --api https://api.mesar.pl --warstwy bdot,orto,nmt --budzet 320
"""
import argparse, json, os, subprocess, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

def jget(url):
    with urllib.request.urlopen(urllib.request.Request(url + f'?t={int(time.time())}', headers={'User-Agent': 'MeSAR-dysk'}), timeout=60) as r:
        return json.load(r)

def files_of(api, layer):
    """[(plik, opis)] + surowy spis (wgrywany jako manifest.json)"""
    try: m = jget(f'{api}/tiles/{layer}/manifest.json')
    except Exception:   # warstwa bez trasy na serwerze (np. ortofoto tylko dla serwera bazy) — spis prosto z R2
        loc = os.path.join(os.environ.get('RUNNER_TEMP', '/tmp'), f'{layer}-m.json')
        subprocess.run(['wrangler', 'r2', 'object', 'get', f'mesar-tiles/tiles/{layer}/manifest.json', '--file', loc, '--remote'], capture_output=True)
        m = json.load(open(loc))
    if layer == 'bdot':
        out = [p['file'] for w in m.get('woj', {}).values() for p in w.get('parts', [])]
        out += [f'raport-{w}.json' for w in m.get('woj', {})]
    elif layer == 'nmt':
        sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tiles'))
        import harvest as H; from nmt import WOJ_BBOX   # paczki NMT liczone z prostokąta województwa (jak w nmt.py)
        out = sorted({f'{H.SHARD}-{x}-{y}.pmtiles' for w in m.get('woj', {}) for x, y in H.shard_list(WOJ_BBOX[w])})
    else:
        out = list(m.get('files', []))
    return out, m

def on_drive(layer):
    r = subprocess.run(['rclone', 'lsf', '--files-only', f'gdrive:MeSAR-mapy/{layer}'], capture_output=True, text=True)
    return set(r.stdout.split()) if r.returncode == 0 else set()

def copy(layer, f, tmp):
    loc = os.path.join(tmp, layer + '__' + f)
    for i in range(3):
        g = subprocess.run(['wrangler', 'r2', 'object', 'get', f'mesar-tiles/tiles/{layer}/{f}', '--file', loc, '--remote'], capture_output=True, text=True)
        if g.returncode == 0 and os.path.exists(loc):
            u = subprocess.run(['rclone', 'copyto', loc, f'gdrive:MeSAR-mapy/{layer}/{f}', '--retries', '5'], capture_output=True, text=True)
            size = os.path.getsize(loc); os.remove(loc)
            if u.returncode == 0: return size
            print(f'  {layer}/{f}: rclone {u.stderr.strip()[:200]}', file=sys.stderr, flush=True)
        else:
            if 'not found' in g.stderr.lower() or 'does not exist' in g.stderr.lower(): return 0   # pusta paczka (poza danymi) — nie ma pliku
            print(f'  {layer}/{f}: wrangler {g.stderr.strip()[:200]} ({i + 1}/3)', file=sys.stderr, flush=True)
        time.sleep(10)
    return -1

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--api', required=True); ap.add_argument('--warstwy', default='bdot,orto,nmt')
    ap.add_argument('--budzet', type=float, default=320, help='minuty; potem nie zaczynaj nowych plików'); ap.add_argument('--rownolegle', type=int, default=6)
    a = ap.parse_args(); t0 = time.time(); tmp = os.environ.get('RUNNER_TEMP', '/tmp'); summary = []
    for layer in [x.strip() for x in a.warstwy.split(',') if x.strip()]:
        try: files, man = files_of(a.api, layer)
        except Exception as e: print(f'{layer}: brak spisu ({e})', flush=True); summary.append(f'{layer}: brak spisu'); continue
        have = on_drive(layer); todo = [f for f in files if f not in have]
        print(f'{layer}: {len(files)} plików, na Dysku {len(files) - len(todo)}, do skopiowania {len(todo)}', flush=True)
        done = failed = 0; mb = 0
        def job(f):
            if (time.time() - t0) / 60 > a.budzet: return None
            return copy(layer, f, tmp)
        with ThreadPoolExecutor(a.rownolegle) as ex:
            for f, r in zip(todo, ex.map(job, todo)):
                if r is None: continue
                if r < 0: failed += 1
                else: done += 1; mb += r / 1e6
        mp = os.path.join(tmp, f'{layer}-manifest.json'); json.dump(man, open(mp, 'w'), ensure_ascii=False)
        subprocess.run(['rclone', 'copyto', mp, f'gdrive:MeSAR-mapy/{layer}/manifest.json'])
        left = len(todo) - done - failed
        line = f'{layer}: skopiowano {done} ({mb:.0f} MB), nieudane {failed}, nie zdążyłem {left}'
        print(line, flush=True); summary.append(line)
    if os.environ.get('GITHUB_STEP_SUMMARY'): open(os.environ['GITHUB_STEP_SUMMARY'], 'a').write('\n'.join(summary) + '\n\nPozostałe pliki: uruchom workflow ponownie.\n')

if __name__ == '__main__':
    main()
