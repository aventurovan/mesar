/* ---------- Dziennik diagnostyczny (do sprawdzania działania aplikacji) ----------
 * Pierścień ostatnich zdarzeń zapisany w telefonie/przeglądarce. Eksport: plik JSONL (pierwsza linia = nagłówek urządzenia).
 * Rekord: {t: ms epoch, k: rodzaj, ...dane}. Rodzaje:
 *   rx    ramka odebrana (via radio/net, snr, hops, raw, dup, dekodowane pola)    rxerr  ramka nie do odczytania
 *   tx    ramka wysłana przez aplikację (dekodowane pola, raw, queued)           out    droga wysyłki (r: radio ok, n: internet ok)
 *   retry ponowienie ramki z potwierdzeniem                                      brg    most internet → radio (dowódca)
 *   ble   zdarzenia radia Bluetooth (log sesji, połączenie, zmienne sar_*)        net    stan internetu (state, peers, err)
 *   dz    wpis w Dzienniku akcji        alert  komunikat dla użytkownika        toast  dymek na ekranie
 *   nav   zmiana ekranu                 st     zmiana stanu (akcja, preset, uprawnienia, połączenia)
 *   snap  pełny obraz stanu co 60 s     err    błąd JS / odrzucona obietnica     op     polecenie zastępcy
 * Klucza kanału i danych SARIA tu nie ma — tylko ramki MeSAR (te same, co idą w eter) i stan aplikacji. */
const KEY = 'mesar.diag', MAX = 25000, MAX_BYTES = 3.8e6;   // ok. 4 MB w pamięci przeglądarki; przy przepełnieniu odpadają najstarsze
let buf = [];
try { buf = JSON.parse(localStorage.getItem(KEY) || '[]'); if (!Array.isArray(buf)) buf = []; } catch { buf = []; }
const isOn = () => { try { return JSON.parse(localStorage.getItem('mesar.diagOn') ?? 'true') !== false; } catch { return true; } };
let dirty = false, saveT = null;
function save() {
  saveT = null; if (!dirty) return; dirty = false;
  let s = JSON.stringify(buf);
  while (s.length > MAX_BYTES && buf.length > 100) { buf = buf.slice(Math.floor(buf.length / 3)); s = JSON.stringify(buf); }
  try { localStorage.setItem(KEY, s); } catch { buf = buf.slice(Math.floor(buf.length / 2)); try { localStorage.setItem(KEY, JSON.stringify(buf)); } catch { /* pełna pamięć */ } }
}
addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
/* dane: płaskie, krótkie; tablice obiektów zamieniane na liczbę elementów, długie teksty przycinane */
function slim(v, d = 0) {
  if (v == null || typeof v === 'number' || typeof v === 'boolean') return v;
  if (typeof v === 'string') return v.length > 300 ? v.slice(0, 300) + '…' : v;
  if (Array.isArray(v)) return v.length > 12 || (v.length && typeof v[0] === 'object') ? (v.length && typeof v[0] === 'object' && v.length <= 12 && d < 1 ? v.map((x) => slim(x, d + 1)) : { n: v.length }) : v.map((x) => slim(x, d + 1));
  if (v instanceof Map || v instanceof Set) return { n: v.size };
  if (typeof v === 'object') { if (d > 2) return '{…}'; const o = {}; for (const k in v) { if (typeof v[k] !== 'function') o[k] = slim(v[k], d + 1); } return o; }
  return String(v);
}
export function dlog(k, d = {}) {
  if (!isOn()) return;
  try { buf.push({ t: Date.now(), k, ...slim(d) }); } catch { return; }
  if (buf.length > MAX) buf.splice(0, buf.length - MAX);
  dirty = true; if (!saveT) saveT = setTimeout(save, 4000);
}
export const diagOn = isOn;
export function setDiagOn(v) { localStorage.setItem('mesar.diagOn', JSON.stringify(!!v)); if (v) dlog('st', { diag: 'on' }); }
export const diagInfo = () => ({ n: buf.length, from: buf.length ? buf[0].t : null, to: buf.length ? buf[buf.length - 1].t : null, bytes: (localStorage.getItem(KEY) || '').length });
export function diagClear() { buf = []; dirty = true; save(); }
export function diagText(header = {}) { save(); return [JSON.stringify({ k: 'hdr', fmt: 'mesar-diag-1', exportedAt: Date.now(), tzOffset: new Date().getTimezoneOffset(), ua: navigator.userAgent, screen: `${innerWidth}x${innerHeight}@${devicePixelRatio}`, online: navigator.onLine, ...header }), ...buf.map((x) => JSON.stringify(x))].join('\n') + '\n'; }
addEventListener('error', (e) => dlog('err', { msg: e.message, src: (e.filename || '').split('/').pop(), line: e.lineno, col: e.colno, stack: e.error && e.error.stack }));
addEventListener('unhandledrejection', (e) => dlog('err', { msg: 'promise: ' + (e.reason && (e.reason.message || e.reason)), stack: e.reason && e.reason.stack }));
