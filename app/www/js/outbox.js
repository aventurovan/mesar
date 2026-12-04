/* MeSAR — lokalna baza zdarzeń w telefonie (store-and-forward).
 *
 * Wszystko, co ratownik rejestruje w terenie, trafia NAJPIERW tutaj (IndexedDB, zapis transakcyjny — nie ginie przy
 * zamknięciu aplikacji, braku zasięgu ani rozładowaniu), z unikalnym identyfikatorem (UUID) i czasem UTC:
 *   trk — punkty własnego śladu (do końca akcji, bez limitu); s = 1, gdy doszły do serwera internetem,
 *   q   — ramki meldunków / znalezisk / SOS, których nie dało się nadać (brak radia i internetu); wysyłane, gdy łącze wróci,
 *   ph  — pełne zdjęcia znalezisk (1280 px) czekające na stabilny internet.
 * W aplikacji natywnej to samo (jeden kod) — IndexedDB daje to, co SQLite w trybie WAL w opisie z Gemini.
 * Nic stąd nie wychodzi bez szyfrowania kluczem kanału akcji (net.js). */
import { Emitter } from './util.js';

export const outbox = new Emitter();   // change → OB
export const OB = { trk: 0, q: 0, ph: 0 };   // ile czeka: punkty śladu, ramki, pełne zdjęcia

export const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (crypto.getRandomValues(new Uint8Array(1))[0] & 15); return (c === 'x' ? r : (r & 3) | 8).toString(16); }));

let dbp = null;
const db = () => (dbp ||= new Promise((res, rej) => {
  const r = indexedDB.open('mesar-outbox', 1);
  r.onupgradeneeded = () => {
    const d = r.result;
    const t = d.createObjectStore('trk', { keyPath: 'u' }); t.createIndex('a', 'a'); t.createIndex('s', ['a', 's']);
    d.createObjectStore('q', { keyPath: 'u' });
    d.createObjectStore('ph', { keyPath: 'u' });
  };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
}));
function run(store, mode, fn) {
  return db().then((d) => new Promise((res, rej) => {
    const t = d.transaction(store, mode); let out;
    Promise.resolve(fn(t.objectStore(store), (v) => { out = v; })).catch(rej);
    t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  }));
}
const all = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
const changed = () => outbox.emit('change', OB);

/* ---------- ślad ---------- */
/* sent = punkt już poszedł internetem (częsta pozycja) — wtedy nie dosyłamy go drugi raz */
export async function trkAdd(a, p, sent = false) {
  const r = { u: uuid(), a: String(a), t: Date.now(), lat: +p.lat.toFixed(6), lon: +p.lon.toFixed(6), alt: p.alt != null ? Math.round(p.alt) : null, acc: p.acc != null ? Math.round(p.acc) : null, s: sent ? 1 : 0 };
  try { await run('trk', 'readwrite', (s) => { s.put(r); }); if (!sent) { OB.trk++; changed(); } } catch { /* prywatny tryb przeglądarki itp. — ślad zostaje w pamięci */ }
  return r;
}
export const trkAll = (a) => run('trk', 'readonly', async (s, out) => out((await all(s.index('a').getAll(String(a)))).sort((x, y) => x.t - y.t))).catch(() => []);
export const trkPending = (a, n = 30) => run('trk', 'readonly', async (s, out) => out((await all(s.index('s').getAll([String(a), 0], 2000))).sort((x, y) => x.t - y.t).slice(0, n))).catch(() => []);
export async function trkMark(us) {
  await run('trk', 'readwrite', async (s) => { for (const u of us) { const r = await all(s.get(u)); if (r && !r.s) { r.s = 1; s.put(r); } } }).catch(() => {});
  await count();
}

/* ---------- ramki czekające na łącze ---------- */
export async function qAdd(text, info = {}) {
  const r = { u: uuid(), t: Date.now(), text, ...info };
  await run('q', 'readwrite', (s) => { s.put(r); }).catch(() => {});
  OB.q++; changed(); return r;
}
export const qList = () => run('q', 'readonly', async (s, out) => out((await all(s.getAll())).sort((x, y) => x.t - y.t))).catch(() => []);
export async function qDel(u) { await run('q', 'readwrite', (s) => { s.delete(u); }).catch(() => {}); await count(); }

/* ---------- pełne zdjęcia ---------- */
export async function phAdd(key, dataUrl) { await run('ph', 'readwrite', (s) => { s.put({ u: key, t: Date.now(), d: dataUrl }); }).catch(() => {}); await count(); }
export const phList = () => run('ph', 'readonly', async (s, out) => out((await all(s.getAll())).sort((x, y) => x.t - y.t))).catch(() => []);
export async function phDel(key) { await run('ph', 'readwrite', (s) => { s.delete(key); }).catch(() => {}); await count(); }

/* ---------- liczniki, sprzątanie ---------- */
let curA = null;
export const setOutboxAction = (a) => { curA = a == null ? null : String(a); count(); };
export async function count() {
  try {
    const d = await db();
    const n = (st, q) => new Promise((res) => { const r = q ? d.transaction(st).objectStore(st).index('s').count(q) : d.transaction(st).objectStore(st).count(); r.onsuccess = () => res(r.result); r.onerror = () => res(0); });
    OB.trk = curA ? await n('trk', IDBKeyRange.only([curA, 0])) : 0; OB.q = await n('q'); OB.ph = await n('ph');
  } catch { /* brak IndexedDB */ }
  changed(); return OB;
}
/* koniec akcji / nowa akcja: ślad starszy niż 7 dni znika; ramki i zdjęcia zostają, dopóki nie wyjdą */
export async function cleanup(days = 7) {
  const lim = Date.now() - days * 86400e3;
  await run('trk', 'readwrite', async (s) => { for (const r of await all(s.getAll())) if (r.t < lim) s.delete(r.u); }).catch(() => {});
  await count();
}
export const outboxTotal = () => OB.trk + OB.q + OB.ph;
