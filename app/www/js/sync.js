/* MeSAR — dwutorowa synchronizacja (dual-pipe).
 *
 * Tor lekki (radio LoRa + internet, sar.js): pozycje, meldunki, znaleziska bez załączników — jak dotąd. Ramki, które nie
 * wyszły, czekają w lokalnej bazie (outbox.js) i wychodzą same, gdy wróci radio albo internet.
 * Tor ciężki (tylko internet, ten plik):
 *   • ślad — punkty zapisane, gdy nie było internetu (szły tylko radiem co interwał akcji albo wcale), dosyłamy paczkami
 *     po 25 (ramka „tr”), dowódca wstawia je w ślad ratownika wg czasu (sar.mergeTrack) — „pokrycie śladem” bez dziur;
 *   • pełne zdjęcia (1280 px, ok. 180 kB) — miniatura idzie od razu (photos.js), pełne czeka na stabilny internet:
 *     zaszyfrowane kluczem kanału w telefonie, wysyłane HTTP do pokoju akcji na serwerze MeSAR (48 h), dowódca dostaje
 *     ramkę „phf” i pobiera je sam. Serwer nie zna klucza — widzi tylko zaszyfrowane bajty.
 * „Stabilny” = trzy szybkie odpowiedzi serwera z rzędu (telefon nie mówi wiarygodnie, czy to LTE). */
import { net, netOn, netSendObj, netSeal, netOpen, netRoom, netHttp } from './net.js';
import { A, me, mergeTrack, actionKey, flushQueue } from './sar.js';
import { putPhoto, photos } from './photos.js';
import { trkPending, trkMark, phAdd, phList, phDel, count, OB } from './outbox.js';

let busy = false, stableAt = 0, demoOn = () => false;
export const setSyncDemo = (fn) => { demoOn = fn; };

async function stable() {
  if (Date.now() - stableAt < 60000) return true;
  const base = netHttp(); if (!base) return false;
  for (let i = 0; i < 3; i++) {
    const t0 = performance.now();
    try { const r = await fetch(base + '/health', { cache: 'no-store' }); if (!r.ok || performance.now() - t0 > 1500) return false; } catch { return false; }
  }
  stableAt = Date.now(); return true;
}

async function pushTrack() {
  if (!A.action || !A.action.joined || me.isCmd) return;
  for (let round = 0; round < 8; round++) {
    const pts = await trkPending(actionKey(), 25); if (!pts.length) return;
    const ok = await netSendObj({ k: 'tr', i: me.id, a: A.action.id, p: pts.map((r) => [r.t, r.lat, r.lon]) });
    if (!ok) return;
    await trkMark(pts.map((r) => r.u));
  }
}

async function pushPhotos() {
  const list = await phList(); if (!list.length || !(await stable())) return;
  const room = netRoom(), base = netHttp(); if (!room || !base) return;
  for (const p of list) {
    if (!netOn()) return;
    try {
      const body = await netSeal({ k: 'pf', id: p.u, d: p.d });
      const r = await fetch(`${base}/ph?room=${room}&id=${encodeURIComponent(p.u)}`, { method: 'POST', body });
      if (r.status === 413) { await phDel(p.u); continue; }   // za duże — nie zapchamy kolejki
      if (!r.ok) return;
      if (!(await netSendObj({ k: 'phf', id: p.u }))) return;
      await phDel(p.u);
    } catch { stableAt = 0; return; }
  }
}

export async function syncTick() {
  if (busy || demoOn() || !netOn()) return;
  busy = true;
  try { await flushQueue(); await pushTrack(); await pushPhotos(); } finally { busy = false; }
}
setInterval(() => syncTick().catch(() => {}), 20000);
net.on('change', () => { if (netOn()) setTimeout(() => syncTick().catch(() => {}), 1500); });

/* pełne zdjęcie z telefonu ratownika: najpierw do lokalnej bazy, potem w tle */
export async function queueFull(key, dataUrl) { await phAdd(key, dataUrl); syncTick().catch(() => {}); }

/* dowódca (i każdy w akcji): dosłany ślad, pełne zdjęcie gotowe na serwerze */
const fetching = new Set();
export async function fetchFull(key) {
  if (fetching.has(key)) return false;
  fetching.add(key);
  try {
    const r = await fetch(`${netHttp()}/ph?room=${netRoom()}&id=${encodeURIComponent(key)}`, { cache: 'no-store' });
    if (!r.ok) return false;
    const o = await netOpen(await r.text());
    if (o && o.k === 'pf' && o.id === key && typeof o.d === 'string' && o.d.startsWith('data:image/jpeg;base64,')) { await putPhoto(key + ':full', o.d); return true; }
    return false;
  } catch { return false; } finally { fetching.delete(key); }
}
net.on('obj', (o) => {
  if (demoOn() || !A.action) return;
  if (o.k === 'tr' && Number.isInteger(o.i) && o.i !== me.id && Array.isArray(o.p) && (o.a == null || o.a === A.action.id)) {
    mergeTrack(o.i, o.p.filter((q) => Array.isArray(q) && q.length === 3 && q.every(Number.isFinite)).slice(0, 50));
  } else if (o.k === 'phf' && typeof o.id === 'string' && /^\d{1,5}:\d{1,5}$/.test(o.id) && me.isCmd) fetchFull(o.id);
});
export { OB, count, photos };
