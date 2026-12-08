"""Kontrola paczki „Teren” na serwerze: dla każdego kafelka z manifestu — zakres wysokości, braki danych i skok wysokości
na styku z sąsiadem z prawej i z dołu (średnia różnica ostatniej i pierwszej kolumny / wiersza). Duży skok = kafelki z różnych danych.
  python3 tools/tiles/teren_check.py [--url https://api.mesar.pl/tiles/teren]"""
import argparse, json, urllib.request, numpy as np
ap = argparse.ArgumentParser(); ap.add_argument('--url', default='https://api.mesar.pl/tiles/teren'); a = ap.parse_args()
N = 512
def get(u):
    with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'mesar-check'}), timeout=120) as r: return r.read()
man = json.loads(get(a.url + '/manifest.json')); T = {}
for k in man['tiles']:
    b = get(f'{a.url}/{k}.bin')
    if b[:4] != b'MST1': print(k, 'ZŁY NAGŁÓWEK', b[:8]); continue
    e = np.frombuffer(b[16:16 + N * N * 2], '<i2').reshape(N, N).astype(np.float32); e[(e == -32768) | (e <= 0)] = np.nan; T[k] = e / 10
    print(f'{k}: {np.nanmin(T[k]) if not np.isnan(T[k]).all() else 0:.1f}–{np.nanmax(T[k]) if not np.isnan(T[k]).all() else 0:.1f} m, braki (w tym 0 m) {np.isnan(T[k]).mean() * 100:.1f}%', flush=True)
for k, e in T.items():
    x, y = map(int, k.split('_'))
    for nk, a_, b_ in ((f'{x + 1}_{y}', e[:, -1], None), (f'{x}_{y + 1}', e[-1, :], None)):
        if nk not in T: continue
        o = T[nk][:, 0] if nk.endswith(f'_{y}') else T[nk][0, :]
        d = o - a_; print(f'styk {k} → {nk}: średnio {np.nanmean(d):+.2f} m, |max| {np.nanmax(np.abs(d)):.1f} m')
