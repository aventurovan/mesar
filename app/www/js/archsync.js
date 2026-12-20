/* MeSAR — archiwum akcji na koncie dowódcy (20.12.2026): zakończone akcje widoczne na każdym urządzeniu konta.
 *
 * Archiwum (archive.js) leży w IndexedDB przeglądarki. Tutaj: każda zakończona akcja idzie na konto jako jedna paczka — spakowana (gzip)
 * i zaszyfrowana w przeglądarce kluczem konta (AES-GCM) — a akcje z innych urządzeń są pobierane w tle do lokalnego archiwum, więc działają
 * potem także bez sieci. Usunięcie akcji usuwa ją na wszystkich urządzeniach. Pokaz („demo”) i akcja, która jeszcze trwa, nie są wysyłane.
 * Paczka nie zawiera wywiadu — tylko to, co archiwum: nazwę, czasy, sektory, zespoły, zadania, punkty, dziennik, ślady i współrzędne LKP. */
import { store } from './util.js';
import { A } from './sar.js';
import { apiCall, apiReady, canCommand } from './account.js';
import { listArchive, getArchive, delArchive, putArchive } from './archive.js';

const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); };
const unb64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
const pipe = async (u8, ts) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(ts)).arrayBuffer());
export const AS = { on: false, busy: false, err: '', up: 0, down: 0, at: 0, left: 0 };

async function pack(key, obj) {
  let raw = enc.encode(JSON.stringify(obj)), z = 0;
  if (typeof CompressionStream === 'function') { try { raw = await pipe(raw, new CompressionStream('gzip')); z = 1; } catch { /* bez pakowania */ } }
  const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, raw));
  return JSON.stringify({ v: 1, z, iv: b64(iv), ct: b64(ct) });
}
async function unpack(key, body) {
  const f = JSON.parse(body); let raw = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(f.iv) }, key, unb64(f.ct)));
  if (f.z) raw = await pipe(raw, new DecompressionStream('gzip'));
  return JSON.parse(dec.decode(raw));
}
/* ślady co drugi punkt, aż paczka zmieści się w limicie serwera */
function thin(s) { return { ...s, members: s.members.map((m) => ({ ...m, track: m.track.filter((_, i) => i % 2 === 0 || i === m.track.length - 1) })) }; }
const curKey = () => (A.action ? 'a' + A.action.id + '-' + A.action.startedAt : '');
const delQ = () => store.get('archDel', []);

/** usunięcie akcji z archiwum: tutaj od razu, na koncie przy najbliższej synchronizacji */
export async function archDelete(key) { await delArchive(key); if (key !== 'demo') { store.set('archDel', [...delQ().filter((x) => x[0] !== key), [key, Date.now()]].slice(-100)); archSync().catch(() => {}); } }

/** jedno uzgodnienie archiwum z kontem; onChange — po każdej pobranej albo usuniętej akcji (odświeżenie listy) */
export async function archSync(onChange = () => {}) {
  if (AS.busy || !apiReady() || !canCommand() || navigator.onLine === false) return;
  AS.busy = true;
  try {
    const r = await apiCall('/auth/arch');
    if (!r.ok) { AS.err = r.status === 403 ? 'tylko konto dowódcy' : r.message || 'serwer ' + r.status; if (r.status === 401 || r.status === 403 || r.status === 404) AS.on = false; return; }
    AS.on = true; AS.err = '';
    const key = await crypto.subtle.importKey('raw', unb64(r.key), 'AES-GCM', false, ['encrypt', 'decrypt']);
    const remote = new Map(r.items.map((x) => [x.k, x]));
    for (const [k, t] of delQ()) {   // usunięcia z tego urządzenia
      const x = remote.get(k);
      if (!x || !x.del) { const d = await apiCall('/auth/arch', { method: 'POST', body: { k, t: Math.max(t, x ? x.t + 1 : 0), del: true } }); if (!d.ok) continue; remote.set(k, { k, t, del: 1 }); }
      store.set('archDel', delQ().filter((y) => y[0] !== k));
    }
    const local = (await listArchive()).filter((s) => s && s.key && s.key !== 'demo' && !s.demo);
    for (const x of remote.values()) if (x.del && local.some((s) => s.key === x.k && (s.savedAt || 0) <= x.t)) { await delArchive(x.k); onChange(); }   // usunięte na innym urządzeniu
    for (const s of local) {   // wysyłka: zakończone akcje, których konto nie ma albo ma starsze
      const x = remote.get(s.key), t = s.endedAt || s.savedAt || 0;
      if (!s.endedAt || s.key === curKey() || (x && (x.del ? x.t >= t : x.t >= t))) continue;
      let o = s, body = await pack(key, o);
      for (let i = 0; i < 4 && body.length > 1800000; i++) { o = thin(o); body = await pack(key, o); }
      if (body.length > 1800000) { AS.err = `akcja „${s.name}” jest za duża`; continue; }
      const u = await apiCall('/auth/arch', { method: 'POST', body: { k: s.key, t, ended: true, body } });
      if (u.ok && !u.kept) AS.up++; else if (!u.ok) AS.err = u.message || 'serwer ' + u.status;
    }
    const want = [...remote.values()].filter((x) => { if (x.del) return false; const s = local.find((y) => y.key === x.k); return x.k !== curKey() && (!s || (s.endedAt || s.savedAt || 0) < x.t); }).sort((a, b) => b.t - a.t);
    AS.left = want.length;
    for (const x of want) {   // pobieranie w tle, od najnowszej
      const g = await apiCall('/auth/arch/item?k=' + encodeURIComponent(x.k));
      if (g.ok && g.body) { try { const s = await unpack(key, g.body); if (s && s.key === x.k) { await putArchive(s); AS.down++; onChange(); } } catch { AS.err = 'nie udało się odczytać akcji z konta'; } }
      AS.left--;
    }
    AS.at = Date.now();
  } catch (e) { AS.err = e.message || String(e); }
  finally { AS.busy = false; }
}
