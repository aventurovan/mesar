/* MeSAR — zdjęcia znalezisk: zmniejszone w telefonie (JPEG ok. 25 kB), zapisane w IndexedDB,
 * wysyłane tylko internetem (radio ich nie uniesie). Klucz = „id:seq” meldunku znaleziska. */
import { net, netSendPhoto, netOn } from './net.js';
import { Emitter, store } from './util.js';

export const photos = new Emitter(); // zdarzenie: change(key)
let dbp = null;
const db = () => (dbp ||= new Promise((res, rej) => {
  const r = indexedDB.open('mesar-photos', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('p');
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
}));
const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('p', mode); const q = fn(t.objectStore('p')); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };
const cache = new Map();
export async function getPhoto(key) {
  if (cache.has(key)) return cache.get(key);
  try { const v = await tx('readonly', (s) => s.get(key)); if (v) cache.set(key, v); return v || null; } catch { return null; }
}
export async function putPhoto(key, dataUrl) { cache.set(key, dataUrl); try { await tx('readwrite', (s) => s.put(dataUrl, key)); } catch { /* tylko w pamięci */ } photos.emit('change', key); }
export const hasPhoto = (key) => cache.has(key);
export const photoSync = (key) => cache.get(key) || '';
export async function clearPhotos() { cache.clear(); try { await tx('readwrite', (s) => s.clear()); } catch { /* nic */ } }
/* wczytaj zapisane klucze do pamięci (miniatury pokazujemy synchronicznie) */
export async function warmPhotos(keys) { for (const k of keys) if (!cache.has(k)) await getPhoto(k); }

/* plik z aparatu → JPEG maks. 640 px, jakość dobierana do ok. 30 kB (miniatura); pełne: shrink(f, 1280, 240000) ≈ 180 kB */
export function shrink(file, max = 640, maxLen = 40000) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      let q = 0.7, d = c.toDataURL('image/jpeg', q);
      while (d.length > maxLen && q > 0.3) { q -= 0.1; d = c.toDataURL('image/jpeg', q); }
      res(d);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Nie udało się odczytać zdjęcia')); };
    img.src = url;
  });
}

/* kolejka wysyłki: zdjęcia czekają na internet */
const queue = new Map(); // key → dataUrl
const saveQ = () => store.set('photoQ', [...queue.keys()]);
export function sendPhoto(key, dataUrl) { queue.set(key, dataUrl); saveQ(); flush(); }
let busy = false;
async function flush() {
  if (busy || !netOn()) return;
  busy = true;
  for (const [k, d] of [...queue]) { if (await netSendPhoto(k, d)) { queue.delete(k); saveQ(); } else break; }
  busy = false;
}
net.on('change', () => { if (queue.size) flush(); });
(async () => { for (const k of store.get('photoQ', [])) { const d = await getPhoto(k); if (d) queue.set(k, d); } flush(); })();
export const pendingPhotos = () => queue.size;

/* odbiór: składanie kawałków */
const parts = new Map(); // key → {n, got:[]}
net.on('photo', (o) => {
  if (typeof o.id !== 'string' || typeof o.c !== 'string' || !(o.n > 0 && o.n <= 60)) return;
  const p = parts.get(o.id) || { n: o.n, got: [] };
  p.got[o.i] = o.c; parts.set(o.id, p);
  if (p.got.filter((x) => x != null).length === p.n) { parts.delete(o.id); const d = p.got.join(''); if (d.startsWith('data:image/jpeg;base64,')) putPhoto(o.id, d); }
});
