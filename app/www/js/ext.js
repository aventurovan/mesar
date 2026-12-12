/* MeSAR — trackery zewnętrzne przez serwer MeSAR (od 5.12.2026):
 *   • Traccar Client / OsmAnd (pojazdy, quady, telefony spoza grupy) — protokół OsmAnd: adres serwera api.mesar.pl/osmand,
 *     identyfikator urządzenia = kod z tej aplikacji (16 znaków hex),
 *   • Garmin inReach — kanał MapShare (KML); serwer sprawdza go co minutę, gdy dowódca ma otwartą aplikację.
 * Urządzenie nie zna klucza kanału, więc jego pozycje leżą na serwerze jawnie (48 h) — tylko w pokoju akcji tej grupy,
 * bez nazw (nazwy trackerów są tylko w aplikacji dowódcy). Hasło MapShare (jeśli ustawione) trzyma serwer, bo musi
 * odpytywać Garmina; aplikacja go nie zapisuje. */
import { Emitter, store } from './util.js';
import { netRoom, netHttp, netOn } from './net.js';

export const ext = new Emitter();   // change
export const EXT = { list: new Map(), at: 0, err: null };
export const extDevs = () => store.get('extDev', []);
export const extName = (t) => (extDevs().find((d) => d.t === t) || {}).n || 'Tracker ' + t.slice(0, 4);
export const osmandUrl = () => (netHttp() || 'https://api.mesar.pl') + '/osmand';
const tok = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');

async function post(path, body) {
  const room = netRoom(), base = netHttp();
  if (!room || !base) throw new Error('Potrzebny internet (łącze MeSAR)');
  const r = await fetch(`${base}${path}?room=${room}`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(r.status === 409 ? 'Kod zajęty — spróbuj jeszcze raz' : r.status === 429 ? 'Limit 40 trackerów w grupie' : 'Serwer odrzucił: ' + (await r.text()).slice(0, 80));
}
export async function extAdd({ n, kind, ms = '', pw = '' }) {
  const t = tok();
  await post('/ext/reg', { t, kind, ms: ms.trim(), pw });
  store.set('extDev', [...extDevs(), { t, n: n.trim().slice(0, 30) || (kind === 'inreach' ? 'inReach' : 'Pojazd'), kind, ms: ms.trim() }]);
  ext.emit('change'); extPoll().catch(() => {});
  return t;
}
export async function extDel(t) {
  try { await post('/ext/del', { t }); } catch { /* bez sieci: usuń lokalnie, serwer i tak skasuje pozycje po 48 h */ }
  store.set('extDev', extDevs().filter((d) => d.t !== t)); EXT.list.delete(t); ext.emit('change');
}
export function extRename(t, n) { store.set('extDev', extDevs().map((d) => (d.t === t ? { ...d, n: n.slice(0, 30) } : d))); ext.emit('change'); }
export async function extPoll() {
  const room = netRoom(), base = netHttp();
  if (!room || !base || !extDevs().length) return;
  try {
    const r = await fetch(`${base}/ext?room=${room}`, { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const mine = new Set(extDevs().map((d) => d.t));
    EXT.list = new Map((await r.json()).filter((x) => mine.has(x.t)).map((x) => [x.t, x]));
    EXT.at = Date.now(); EXT.err = null;
  } catch (e) { EXT.err = e.message; }
  ext.emit('change');
}
/* aktywne = z pozycją młodszą niż ms */
export const extActive = (ms = 30 * 60e3) => [...EXT.list.values()].filter((x) => x.lat != null && Date.now() - x.at < ms);
let isCmd = () => false;
export const setExtCmd = (fn) => { isCmd = fn; };
/* co 20 s; z aparaturą DJI (wtyczka Pilot 2, rodzaj „dji”) co 6 s, a gdy wtyczka nadaje — co 3 s, żeby dron płynnie szedł po mapie */
const every = () => { const d = extDevs().filter((x) => x.kind === 'dji'); if (!d.length) return 19900; return d.some((x) => { const j = (EXT.list.get(x.t) || {}).j; return j && Date.now() - j.at < 5 * 60e3; }) ? 2900 : 5900; };
let lastPoll = 0;
setInterval(() => { if (isCmd() && netOn() && extDevs().length && Date.now() - lastPoll >= every()) { lastPoll = Date.now(); extPoll(); } }, 1000);
