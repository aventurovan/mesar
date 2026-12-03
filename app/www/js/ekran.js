/* MeSAR — ekran sztabowy (telewizor, laptop, link dla innych służb). Tylko podgląd — nic nie wysyła do zespołów.
 * Widoki: Tablica zespołów, Mapa sztabowa, Łączność. Dane: migawka z aplikacji dowódcy (screens.js):
 *   ?okno=1      — drugie okno tej samej przeglądarki (BroadcastChannel), działa bez internetu;
 *   #k=<klucz>   — przez internet (pokój ekranu na serwerze, szyfrowane kluczem z linku);
 *   bez klucza   — parowanie: ekran pokazuje 6-cyfrowy kod, dowódca wpisuje go w aplikacji (Zespoły → Ekrany sztabowe).
 * Klawisze: 1 / 2 / 3 — widok, F — pełny ekran. */
import { store, esc } from './util.js';
import { BASES, makeTileLayer } from './maps.js';
import { linkKeys, openSnap, pairKeys, unbox, KEY_RE } from './scrwire.js';

const L = window.L;
const $ = (id) => document.getElementById(id);
const root = $('root'), ctl = $('ctl'), staleEl = $('stale');
const ROLES = [['tablica', 'Tablica zespołów'], ['mapa', 'Mapa sztabowa'], ['lacznosc', 'Łączność']];
const roleName = (r) => (ROLES.find((x) => x[0] === r) || ROLES[0])[1];

/* ---------- adres serwera ---------- */
const host = location.hostname;
const API = (window.MESAR_SCR_API || (store.get('netUrl', '') ? store.get('netUrl', '').replace(/^ws/, 'http') : /^app\./.test(host) ? 'https://api.' + host.slice(4) : /\.[a-z]{2,}$/i.test(host) ? 'https://api.' + host.replace(/^www\./, '') : '')).replace(/\/$/, '');
const WS = API.replace(/^http/, 'ws');

/* ---------- stan ---------- */
const P = new URLSearchParams(location.hash.slice(1)), Q = new URLSearchParams(location.search);
const S = { mode: null, role: P.get('r') || Q.get('r') || store.get('scrRole', 'tablica'), snap: null, rxAt: 0, conn: 'connecting', end: null, err: null, base: store.get('scrBase', 'mapa') };
if (!ROLES.some((x) => x[0] === S.role)) S.role = 'tablica';

/* ---------- pomocnicze ---------- */
const hhmm = (ts) => new Date(ts).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
const ago = (ms) => (ms < 60e3 ? Math.max(1, Math.round(ms / 1000)) + ' s' : ms < 3600e3 ? Math.round(ms / 60e3) + ' min' : Math.floor(ms / 3600e3) + ' h ' + String(Math.round(ms / 60e3) % 60).padStart(2, '0') + ' min');
const dur = (ms) => { const m = Math.max(0, Math.floor(ms / 60e3)); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') + ' min'; };
const now = () => Date.now();
/* status zespołu: 0x20 gotowość, 0x21 przeszukuje, 0x22 powrót, 0x23 zakończył */
const ST = { 32: ['W gotowości', 'var(--ok)'], 33: ['Przeszukuje', 'var(--acc)'], 34: ['Powrót', 'var(--vio)'], 35: ['Zakończył', 'var(--grey)'] };
const SEC_COL = ['#e5484d', '#ff9b14', '#7ee2a0', '#5aa9ff', '#5aa9ff', '#6b7078', '#ffd400'];
const PT_COL = ['#ffd400', '#e5484d', '#ff9b14', '#7ee2a0', '#5aa9ff', '#ff2d2d', '#aab0b6', '#aab0b6'];

/* ostrzeżenia na kaflu zespołu */
function teamState(t, n) {
  if (t.sos) return 'sos';
  if (t.lost) return 'lost';
  if (t.due && n > t.due) return 'late';
  if (t.due && t.due - n < 15 * 60e3) return 'soon';
  return '';
}
const ORDER = { sos: 0, lost: 1, late: 2, soon: 3, '': 4 };

/* ---------- nagłówek i liczniki ---------- */
function header() {
  const s = S.snap, n = now();
  const src = S.mode === 'okno' ? ['Drugie okno · bez internetu', 'ok'] : S.conn === 'on' ? ['Internet', 'ok'] : S.conn === 'connecting' ? ['Łączę…', 'warn'] : ['Brak internetu', 'bad'];
  const radio = s && s.link ? (s.link.demo ? ['Demo', 'warn'] : s.link.radio ? ['Radio dowódcy: połączone', 'ok'] : ['Radio dowódcy: brak', 'warn']) : null;
  return `<div id="top"><div class="t">${esc(s && s.act ? s.act.name : 'MeSAR')}</div><div class="r">${roleName(S.role)}</div><div class="sp"></div>
    <span class="pill ${src[1]}">● ${src[0]}</span>${radio ? `<span class="pill ${radio[1]}">${radio[0]}</span>` : ''}
    <div id="clock"><b>${hhmm(n)}</b><span>${s && s.act && s.act.start ? 'akcja trwa ' + dur(n - s.act.start) : 'MeSAR'}</span></div></div>`;
}
const cnt = (v, l, col = '') => `<div class="cnt"><b style="${col ? 'color:' + col : ''}">${v}</b><span>${l}</span></div>`;

/* ---------- Tablica zespołów ---------- */
function tile(t, n) {
  const w = teamState(t, n), st = ST[t.st] || ['—', 'var(--grey)'];
  const tot = t.start && t.due ? t.due - t.start : 0, el = t.start ? n - t.start : 0;
  const frac = tot > 0 ? Math.min(100, Math.max(2, (el / tot) * 100)) : 0;
  const barCol = w === 'late' ? 'var(--red)' : w === 'soon' ? 'var(--warn)' : st[1];
  const timeTxt = t.start ? `${dur(el)}${t.due ? ' / ' + hhmm(t.due) : ''}` : t.st === 32 ? 'w bazie' : '—';
  const heard = t.radio ? (t.heard ? ago(n - t.heard) + ' temu' + (t.hops != null && t.hops < 9 ? ' · ' + t.hops + ' sk.' : '') : 'nie słyszany') : 'bez radia';
  const hc = !t.radio ? '' : !t.heard || n - t.heard > 10 * 60e3 ? 'var(--red-t)' : n - t.heard > 3 * 60e3 ? 'var(--warn-t)' : 'var(--ok)';
  const note = w === 'sos' ? `<div class="note" style="color:var(--red-t)">SOS ${hhmm(t.sos.at)}${t.sos.acked ? ' · przyjęte przez dowódcę' : ' · CZEKA NA DOWÓDCĘ'}</div>`
    : w === 'lost' ? '<div class="note" style="color:var(--warn-t)">Brak kontaktu — ostatnia pozycja na mapie</div>'
    : w === 'late' ? `<div class="note" style="color:var(--red-t)">Po czasie powrotu (${hhmm(t.due)})</div>`
    : w === 'soon' ? `<div class="note" style="color:var(--warn-t)">Powrót za ${dur(t.due - n)}${t.secPct ? ' — sektor ' + t.secPct + '%' : ''}</div>` : '';
  const badge = w === 'sos' ? ['SOS', 'var(--red)'] : w === 'lost' ? ['Brak kontaktu', 'var(--warn)'] : st;
  return `<div class="tile ${w === 'sos' ? 'sos' : w ? 'warn' : ''}" data-team="${t.no}">
    <div class="h"><b>${esc(t.name.toUpperCase())}</b><span>${esc(t.kind.toLowerCase())}</span></div>
    <div class="st"><span class="b" style="background:${badge[1]}">${badge[0]}</span><span class="s">${t.sec ? esc(t.sec) : '—'}${t.secPct ? ' · ' + t.secPct + '%' : ''}</span></div>
    <div class="bar"><div class="l"><span>W terenie / powrót</span><b>${timeTxt}</b></div><div class="tr"><div style="width:${frac}%;background:${barCol}"></div></div></div>
    <div class="kv"><div><span>Kontakt</span><b style="color:${hc}">${heard}</b></div><div><span>Bateria</span><b>${t.bat != null ? Math.round(t.bat) + '%' : '—'}</b></div><div><span>Skład</span><b>${t.n} os.</b></div></div>${note}</div>`;
}
function feedLines(n) {
  const s = S.snap;
  const al = s.alarms.filter((a) => a.k !== 'found' || true).sort((a, b) => b.at - a.at).slice(0, 4).map((a) => `${hhmm(a.at)} ${a.k === 'sos' ? 'SOS ' + esc(a.team || '') : a.k === 'kontakt' ? esc(a.team || '') + ' bez kontaktu ' + ago(n - a.at) : a.k === 'powrot' ? esc(a.sec) + ' po czasie powrotu' : 'ODNALEZIONO · ' + esc(a.team || '')}${a.sec && a.k !== 'powrot' ? ' (' + esc(a.sec) + ')' : ''}`);
  const cl = s.clues.filter((c) => !c.found).slice(-4).reverse().map((c) => `${hhmm(c.ts)} ${esc(c.k.toLowerCase())}${c.imp ? ' ★' : ''} (${esc(c.team)}${c.sec ? ', ' + esc(c.sec) : ''})`);
  return { al, cl };
}
function viewTablica() {
  const s = S.snap, n = now();
  if (!s.teams.length) return `<div class="empty"><b>Brak zespołów</b>Dowódca dodaje zespoły w zakładce Zespoły.</div>`;
  const teams = [...s.teams].sort((a, b) => ORDER[teamState(a, n)] - ORDER[teamState(b, n)] || a.no - b.no);
  const inField = teams.filter((t) => t.st === 33 || t.st === 34).length, ready = teams.filter((t) => t.st === 32).length;
  const sos = teams.filter((t) => t.sos).length + s.alarms.filter((a) => a.k === 'sos' && !s.teams.some((t) => t.name === a.team)).length;
  const lost = teams.filter((t) => !t.sos && t.lost).length;
  const work = s.secs.filter((x) => x.st === 6 || x.team && x.st !== 2).length, done = s.secs.filter((x) => x.st === 2);
  const ha = s.secs.reduce((a, x) => a + x.ha, 0), haDone = done.reduce((a, x) => a + x.ha, 0);
  const found = s.alarms.find((a) => a.k === 'found');
  const cols = teams.length <= 4 ? Math.max(2, teams.length) : teams.length <= 8 ? 4 : teams.length <= 15 ? 5 : 6;
  const { al, cl } = feedLines(n);
  return `${found ? `<div class="cnts"><div class="cnt" style="flex:1;border-color:var(--ok);text-align:left"><b style="color:var(--ok)">ODNALEZIONO</b><span>${hhmm(found.at)} · ${esc(found.team)}${found.sec ? ' · ' + esc(found.sec) : ''}</span></div></div>` : ''}
    <div class="cnts">${cnt(inField, 'w terenie')}${cnt(ready, 'w gotowości')}${cnt(lost, 'brak kontaktu', lost ? 'var(--warn-t)' : '')}${cnt(sos, 'SOS', sos ? 'var(--red-t)' : '')}${cnt(`${work} / ${s.secs.length}`, 'sektorów w pracy')}${cnt(ha ? Math.round((haDone / ha) * 100) + '%' : '—', 'przeszukane (pow.)')}${cnt(s.clues.filter((c) => !c.found).length, 'tropy')}</div>
    <div class="grid ${teams.length > 8 ? 'dense' : ''}" style="--cols:${cols}">${teams.map((t) => tile(t, n)).join('')}</div>
    <div class="feed"><div><b style="color:var(--red-t)">Alarmy</b> · ${al.join(' · ') || 'brak'}</div><div><b style="color:var(--acc)">Tropy</b> · ${cl.join(' · ') || 'brak'}</div></div>`;
}

/* ---------- Mapa sztabowa ---------- */
let map = null, inset = null, lay = null, insLay = null, baseL = null, manualAt = 0, fitted = false;
function mapShell() {
  return `<div id="map" aria-label="Mapa sztabowa"></div>
    <div class="box legend"><b>Legenda</b><span><i style="background:#ffd400"></i>sektor w pracy</span><span><i style="background:#7ee2a0"></i>przeszukany</span><span><i style="background:#e5484d"></i>do przeszukania</span><span><i style="background:#ff9b14"></i>do ponownego</span><span><i style="background:#5aa9ff"></i>woda / dron</span><span><i style="background:#fff;border-radius:50%;width:.75rem"></i>ratownik (zespół)</span><span><i style="background:#ff2d2d;border-radius:50%;width:.75rem"></i>SOS / brak kontaktu</span><span><i style="background:#c9b8ff;transform:rotate(45deg);width:.75rem"></i>trop</span></div>
    <div class="box sosbox hidden" id="sosBox"><div class="hd"><b id="sosT"></b><span id="sosA"></span></div><div id="inset"></div><div id="sosD" style="font-size:1.2rem"></div></div>
    <button class="box manual hidden" id="manBtn">Wróć do całej akcji</button>`;
}
function setBase() {
  if (!map) return;
  if (baseL) map.removeLayer(baseL);
  baseL = makeTileLayer(S.base === 'orto' ? BASES.ortom : BASES.osmm);
  if (baseL) baseL.addTo(map);
}
function initMap() {
  if (map) { map.remove(); map = null; }
  if (inset) { inset.remove(); inset = null; }
  map = L.map('map', { zoomControl: false, attributionControl: false });
  map.setView(S.snap && S.snap.act ? S.snap.act.base : [49.8, 19.0], 14);
  setBase();
  lay = L.layerGroup().addTo(map);
  map.on('dragstart zoomstart', (e) => { if (e.originalEvent || e.type === 'dragstart') { manualAt = now(); $('manBtn')?.classList.remove('hidden'); } });
  $('manBtn').onclick = () => { manualAt = 0; $('manBtn').classList.add('hidden'); fitAll(); };
  fitted = false;
}
function fitAll() {
  const s = S.snap; if (!map || !s) return;
  const pts = [...s.secs.flatMap((x) => x.pts), ...s.members.map((m) => [m.lat, m.lon]), ...(s.act ? [s.act.base] : [])].filter((p) => p && p[0] != null);
  if (pts.length > 1) map.fitBounds(L.latLngBounds(pts).pad(0.12), { animate: false, maxZoom: 16 }); else if (pts.length) map.setView(pts[0], 15, { animate: false });
}
const label = (ll, text, cls = '', dir = 'right') => L.tooltip({ permanent: true, direction: dir, className: 'ml ' + cls, offset: dir === 'right' ? [10, 0] : [0, 0], interactive: false }).setLatLng(ll).setContent(text);
function drawLayers(g, s, small = false) {
  const n = now();
  for (const x of s.secs) {
    if (x.pts.length < 3) continue;
    const col = x.team && x.st !== 2 && x.st !== 5 ? '#ffd400' : SEC_COL[x.st] || '#e5484d';
    L.polygon(x.pts, { color: col, weight: small ? 2 : 3, fillColor: col, fillOpacity: 0.14, interactive: false }).addTo(g);
    if (!small) g.addLayer(label(L.polygon(x.pts).getBounds().getCenter(), `${esc(x.name)}${x.team ? ' · ' + esc(x.team) : ''}${x.pct ? ' · ' + x.pct + '%' : ''}`, 'sec', 'center'));
  }
  for (const p of s.pts) {
    if (p.rad) L.circle([p.lat, p.lon], { radius: p.rad, color: PT_COL[p.kind] || '#aab0b6', weight: 2, dashArray: '6 6', fill: false, interactive: false }).addTo(g);
    L.circleMarker([p.lat, p.lon], { radius: 7, color: PT_COL[p.kind] || '#aab0b6', weight: 3, fillColor: '#0b0d11', fillOpacity: 1, interactive: false }).addTo(g);
    if (!small) g.addLayer(label([p.lat, p.lon], esc(p.k), 'small'));
  }
  for (const c of s.clues) {
    const col = c.found ? '#7ee2a0' : '#c9b8ff';
    if (c.lat == null) continue;
    L.marker([c.lat, c.lon], { interactive: false, icon: L.divIcon({ className: '', iconSize: [16, 16], html: `<div style="width:14px;height:14px;background:${col};border:2px solid #000;transform:rotate(45deg)"></div>` }) }).addTo(g);
  }
  const seenTeam = new Set();
  for (const m of s.members) {
    if (m.lat == null) continue;
    const bad = m.sos || m.lost, stale = m.heard && n - m.heard > 3 * 60e3;
    if (m.sos) L.circleMarker([m.lat, m.lon], { radius: small ? 16 : 20, color: '#ff2d2d', weight: 3, fill: false, interactive: false, className: 'ring' }).addTo(g);
    L.circleMarker([m.lat, m.lon], { radius: small ? 7 : 8, color: '#fff', weight: 3, fillColor: bad ? '#ff2d2d' : m.g ? '#5aa9ff' : stale ? '#ff9b14' : '#ffd400', fillOpacity: 1, interactive: false }).addTo(g);
    const key = m.t || m.r;
    if (!small && (m.nav || !seenTeam.has(key))) { seenTeam.add(key); g.addLayer(label([m.lat, m.lon], `${esc(m.t || m.r)}${m.sos ? ' · SOS' : m.lost ? ' · brak kontaktu' : ''}`, '')); }
  }
}
function updMap() {
  const s = S.snap; if (!map || !s) return;
  lay.clearLayers(); drawLayers(lay, s);
  if (!fitted || (!manualAt || now() - manualAt > 120e3)) { if (manualAt && now() - manualAt > 120e3) { manualAt = 0; $('manBtn').classList.add('hidden'); } fitAll(); fitted = true; }
  // zbliżenie przy alarmie: najnowszy SOS (nieprzyjęty ma pierwszeństwo)
  const sos = s.alarms.filter((a) => a.k === 'sos' && a.lat != null).sort((a, b) => (a.acked - b.acked) || b.at - a.at)[0];
  const box = $('sosBox');
  if (!sos) { box.classList.add('hidden'); if (inset) { inset.remove(); inset = null; } return; }
  box.classList.remove('hidden');
  $('sosT').textContent = 'SOS · ' + (sos.team || '').toUpperCase();
  $('sosA').textContent = hhmm(sos.at) + ' · ' + ago(now() - sos.at) + ' temu';
  const near = s.members.filter((m) => !m.sos && m.lat != null && m.t !== sos.team).map((m) => ({ m, d: L.latLng(m.lat, m.lon).distanceTo([sos.lat, sos.lon]) })).sort((a, b) => a.d - b.d)[0];
  $('sosD').innerHTML = `${sos.sec ? esc(sos.sec) + ' · ' : ''}${sos.lat.toFixed(5)}, ${sos.lon.toFixed(5)}${near ? ` · najbliżej: <b>${esc(near.m.t || near.m.r)} ${Math.round(near.d)} m</b>` : ''}${sos.acked ? '<div style="color:var(--ok)">Dowódca przyjął alarm</div>' : '<div style="color:var(--warn-t)">Czeka na przyjęcie przez dowódcę</div>'}`;
  if (!inset) { inset = L.map('inset', { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, touchZoom: false }); makeTileLayer(S.base === 'orto' ? BASES.ortom : BASES.osmm)?.addTo(inset); insLay = L.layerGroup().addTo(inset); }
  inset.setView([sos.lat, sos.lon], 16, { animate: false });
  insLay.clearLayers(); drawLayers(insLay, s, true);
}
function mapTicker() {
  const s = S.snap, n = now();
  const ev = [...s.alarms.map((a) => ({ at: a.at, t: a.k === 'sos' ? 'SOS ' + esc(a.team || '') : a.k === 'kontakt' ? esc(a.team || '') + ' bez kontaktu' : a.k === 'powrot' ? esc(a.sec) + ' po czasie' : 'ODNALEZIONO' })),
    ...s.clues.filter((c) => !c.found).map((c) => ({ at: c.ts, t: 'trop: ' + esc(c.k.toLowerCase()) + ' (' + esc(c.team) + ')' }))].sort((a, b) => b.at - a.at).slice(0, 6);
  return `<b style="color:var(--acc)">Ostatnie</b>${ev.map((e) => `<span>${hhmm(e.at)} ${e.t}</span>`).join('') || '<span class="muted">brak zdarzeń</span>'}<span class="muted" style="margin-left:auto">${s.secs.length} sekt. · ${s.members.length} na mapie · ${ago(n - S.rxAt)} temu</span>`;
}

/* ---------- Łączność ---------- */
function viewLacznosc() {
  const s = S.snap, n = now(), li = s.link || {};
  const heard = s.radio.filter((r) => r.heard && n - r.heard < 5 * 60e3).length;
  const net = { on: ['połączony', 'var(--ok)'], connecting: ['łączę', 'var(--warn-t)'], off: ['wyłączony', 'var(--muted)'], offline: ['brak sieci', 'var(--red-t)'] }[li.net] || [li.net || '—', 'var(--muted)'];
  const rows = s.radio.map((r) => {
    const sil = r.heard ? n - r.heard : Infinity, c = r.sos || r.lost || sil > 10 * 60e3 ? 'bad' : sil > 3 * 60e3 ? 'warn' : 'ok';
    return `<tr><td><b>${esc(r.r)}</b></td><td>${esc(r.t || '—')}</td><td class="${c}">${r.sos ? 'SOS' : r.heard ? ago(sil) + ' temu' : 'nie słyszany'}</td><td>${r.hops == null ? '—' : r.hops === 0 ? 'bezpośr.' : r.hops}</td><td>${r.snr == null ? '—' : Math.round(r.snr) + ' dB'}</td><td>${r.bat != null && r.bat > 0 ? Math.round(r.bat) + '%' : '—'}</td></tr>`;
  });
  const half = Math.ceil(rows.length / 2), head = '<tr><th>Radio</th><th>Zespół</th><th>Ostatnio słyszany</th><th>Skoki</th><th>SNR</th><th>Bateria</th></tr>';
  return `<div class="cnts">${cnt(li.demo ? 'demo' : li.radio ? 'tak' : 'nie', 'radio dowódcy' + (li.radioName ? ' · ' + esc(li.radioName) : ''), li.radio || li.demo ? 'var(--ok)' : 'var(--warn-t)')}${cnt(net[0], 'internet akcji' + (li.peers ? ' · ' + li.peers + ' urządz.' : ''), net[1])}${cnt(`${heard} / ${s.radio.length}`, 'słyszani w 5 min')}${cnt(li.air != null ? (Math.round(li.air * 10) / 10).toLocaleString('pl-PL') + '%' : '—', 'zajętość eteru (nadawanie dowódcy)')}</div>
    <div class="lac">${s.radio.length ? `<div style="display:grid;grid-template-columns:repeat(${rows.length > 14 ? 2 : 1},minmax(0,1fr));gap:2rem"><table>${head}${rows.slice(0, rows.length > 14 ? half : rows.length).join('')}</table>${rows.length > 14 ? `<table>${head}${rows.slice(half).join('')}</table>` : ''}</div>` : '<div class="empty"><b>Brak ratowników z radiem</b></div>'}
    <div class="muted" style="font-size:1.05rem">Numer radia (R…) zamiast imion — ekran widzą osoby postronne. Skoki i SNR z ostatniej ramki odebranej przez radio dowódcy.</div></div>`;
}

/* ---------- składanie widoku ---------- */
let lastRole = null;
function render(full = false) {
  if (S.end) { lastRole = null; root.innerHTML = `<div class="empty"><b>${S.end === 'koniec' ? 'Akcja zakończona' : 'Link do ekranu został zamknięty'}</b>${S.end === 'koniec' ? 'Dowódca zakończył akcję. Dane zniknęły z ekranu.' : 'Dowódca zamknął ten link. Poproś o nowy, jeśli ekran ma dalej działać.'}</div>`; return; }
  if (!S.snap) { lastRole = null; root.innerHTML = header() + `<div class="empty"><b>${S.err ? esc(S.err) : 'Czekam na dane od dowódcy…'}</b>${S.mode === 'okno' ? 'Aplikacja dowódcy musi być otwarta w tej samej przeglądarce.' : 'Ekran pokaże akcję, gdy aplikacja dowódcy wyśle stan (co kilka sekund).'}</div>`; return; }
  if (!S.snap.act) { lastRole = null; root.innerHTML = header() + '<div class="empty"><b>Brak aktywnej akcji</b>Ekran jest połączony z dowódcą — pokaże akcję po jej rozpoczęciu.</div>'; return; }
  if (S.role === 'mapa') {
    if (lastRole !== 'mapa' || full) { root.innerHTML = header() + `<div id="view">${mapShell()}</div><div class="ticker" id="tick"></div>`; initMap(); lastRole = 'mapa'; }
    else $('top').outerHTML = header();
    $('tick').innerHTML = mapTicker();
    return;
  }
  lastRole = S.role;
  if (map) { map.remove(); map = null; } if (inset) { inset.remove(); inset = null; }
  root.innerHTML = header() + `<div id="view" style="display:flex;flex-direction:column">${S.role === 'lacznosc' ? viewLacznosc() : viewTablica()}</div>`;
}
function onSnap(snap) {
  if (!snap) return;
  if (snap.end) { S.end = snap.end; S.snap = null; stopNet(); render(); return; }
  S.snap = snap; S.rxAt = now(); S.err = null;
  render();
  if (S.role === 'mapa') updMap();
}
setInterval(() => {
  if (S.snap && !S.end) { if (S.role === 'mapa') { const t = $('top'); if (t) t.outerHTML = header(); const k = $('tick'); if (k) k.innerHTML = mapTicker(); } else render(); }
  const late = S.snap && !S.end ? now() - S.rxAt : 0;
  staleEl.classList.toggle('hidden', !(late > 60e3));
  if (late > 60e3) staleEl.textContent = `Brak nowych danych od ${ago(late)} — ${S.mode === 'okno' ? 'czy aplikacja dowódcy jest otwarta?' : 'sprawdź internet w wozie i aplikację dowódcy'}`;
}, 1000);

/* ---------- panel sterowania ---------- */
function controls() {
  if (!S.mode || S.mode === 'pair') { ctl.innerHTML = ''; return; }
  ctl.innerHTML = ROLES.map(([k, n], i) => `<button data-role="${k}" class="${S.role === k ? 'on' : ''}" aria-pressed="${S.role === k}" title="klawisz ${i + 1}">${n}</button>`).join('')
    + (S.role === 'mapa' ? `<button data-base class="${S.base === 'orto' ? 'on' : ''}">${S.base === 'orto' ? 'Ortofoto' : 'Mapa'}</button>` : '')
    + `<button data-fs>${document.fullscreenElement ? 'Zamknij pełny ekran' : 'Pełny ekran'}</button>${S.mode === 'net' && store.get('scrPaired', null) ? '<button data-unpair>Rozłącz</button>' : ''}`;
  ctl.querySelectorAll('[data-role]').forEach((b) => (b.onclick = () => setRole(b.dataset.role)));
  const bb = ctl.querySelector('[data-base]'); if (bb) bb.onclick = () => { S.base = S.base === 'orto' ? 'mapa' : 'orto'; store.set('scrBase', S.base); setBase(); if (inset) { inset.remove(); inset = null; updMap(); } controls(); };
  ctl.querySelector('[data-fs]').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}).finally(() => setTimeout(controls, 300));
  const up = ctl.querySelector('[data-unpair]'); if (up) up.onclick = () => { if (confirm('Odłączyć ten ekran od akcji? Trzeba będzie sparować go ponownie.')) { store.del('scrPaired'); location.replace(location.pathname); } };
}
function setRole(r) {
  S.role = r; store.set('scrRole', r);
  const p = new URLSearchParams(location.hash.slice(1)); p.set('r', r); history.replaceState(null, '', location.pathname + location.search + '#' + p.toString());
  render(true); if (r === 'mapa') updMap(); controls();
}
let idle; const wake = () => { ctl.classList.remove('idle'); document.body.style.cursor = ''; clearTimeout(idle); idle = setTimeout(() => { ctl.classList.add('idle'); document.body.style.cursor = 'none'; }, 4000); };
addEventListener('mousemove', wake); addEventListener('touchstart', wake, { passive: true });
addEventListener('keydown', (e) => { if (!S.mode || S.mode === 'pair' || e.target.tagName === 'INPUT') return; const i = ['1', '2', '3'].indexOf(e.key); if (i >= 0) setRole(ROLES[i][0]); if (e.key === 'f' || e.key === 'F') ctl.querySelector('[data-fs]')?.click(); });
/* ekran ma nie gasnąć */
let lock = null; const keepAwake = async () => { try { if ('wakeLock' in navigator && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch { /* nie szkodzi */ } };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(); });

/* ---------- źródło: drugie okno ---------- */
function startOkno() {
  S.mode = 'okno'; S.conn = 'on';
  if (typeof BroadcastChannel !== 'function') { S.err = 'Ta przeglądarka nie obsługuje drugiego okna'; render(); return; }
  const bc = new BroadcastChannel('mesar-ekran');
  bc.onmessage = (e) => { if (e.data && e.data.t === 'snap') onSnap(e.data.snap); };
  const hello = () => bc.postMessage({ t: 'hello' });
  hello(); setInterval(() => { if (!S.snap || now() - S.rxAt > 20e3) hello(); }, 5000);
}

/* ---------- źródło: internet ---------- */
let sock = null, keys = null, retry = 2000, stopped = false;
function stopNet() { stopped = true; if (sock) { try { sock.onclose = null; sock.close(); } catch { /* nic */ } sock = null; } }
async function startNet(k) {
  S.mode = 'net';
  if (!WS) { S.err = 'Brak adresu serwera'; render(); return; }
  keys = await linkKeys(k);
  const go = () => {
    if (stopped) return;
    S.conn = 'connecting';
    const s = sock = new WebSocket(`${WS}/ws?room=${keys.room}&kind=s`);
    s.onopen = () => { S.conn = 'on'; retry = 2000; if (!S.snap) render(); };
    s.onmessage = async (e) => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t !== 'm') return;
      try { onSnap(await openSnap(keys.aes, m.d)); } catch { S.err = 'Nie da się odczytać danych — sprawdź, czy link jest kompletny.'; render(); }
    };
    s.onclose = () => { if (sock !== s || stopped) return; S.conn = navigator.onLine === false ? 'offline' : 'off'; setTimeout(go, retry); retry = Math.min(30000, retry * 2); };
    setTimeout(() => { if (s.readyState === 1) try { s.send('{"t":"ping"}'); } catch { /* nic */ } }, 25000);
  };
  setInterval(() => { if (sock && sock.readyState === 1) try { sock.send('{"t":"ping"}'); } catch { /* nic */ } }, 25000);
  go();
}

/* ---------- parowanie ---------- */
async function startPair() {
  S.mode = 'pair'; controls();
  let role = S.role, code = null, exp = 0, kp = null, err = '';
  const sameApp = /^app\./.test(host) || /localhost|127\.0\.0\.1/.test(host);
  const draw = () => {
    root.innerHTML = `<div class="pair"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:1rem;flex-wrap:wrap"><h1>Ten ekran</h1><span class="muted" style="font-size:1.1rem">MeSAR · ekran sztabowy — tylko podgląd</span></div>
      <div class="cols"><div style="display:flex;flex-direction:column;gap:1.2rem">
        <div><div class="lbl" id="lblRole">Co ma pokazywać</div><div class="opts" role="radiogroup" aria-labelledby="lblRole">${[['tablica', 'Tablica zespołów', 'kafle zespołów, alarmy, tropy'], ['mapa', 'Mapa sztabowa', 'sektory, zespoły, zbliżenie przy SOS'], ['lacznosc', 'Łączność', 'kto słyszany, skoki, SNR, bateria']].map(([k, n, d]) => `<button class="opt ${role === k ? 'on' : ''}" role="radio" aria-checked="${role === k}" data-prole="${k}"><b>${n}</b><span>${d}</span></button>`).join('')}</div></div>
        ${sameApp ? '<div><div class="lbl">Ten sam komputer co aplikacja dowódcy?</div><button class="opt" id="useOkno" style="width:100%"><b>Drugie okno — bez internetu</b><span>Obraz na telewizor przez HDMI z tego laptopa. Aplikacja dowódcy musi być otwarta w tej przeglądarce.</span></button></div>' : ''}
        <div class="muted" style="font-size:1.1rem">Ekran tylko pokazuje — nie wysyła nic do zespołów. Nie ma na nim danych osobowych z wywiadu ani imion ratowników.</div></div>
      <div class="code" aria-live="polite"><div style="font-weight:800;font-size:1.5rem">Sparuj z dowódcą</div>${code ? `<div class="n">${code.slice(0, 3)} ${code.slice(3)}</div><p>W aplikacji dowódcy: <b>Zespoły → Ekrany sztabowe → Sparuj ekran</b> i wpisz ten kod.</p><p style="color:var(--ok)">Kod ważny do ${hhmm(exp)}</p>` : err ? `<p style="color:var(--red-t);font-size:1.3rem">${esc(err)}</p><button class="big" id="retry">Spróbuj ponownie</button>` : '<p>Pobieram kod…</p>'}
        <p style="margin-top:1rem">Masz link od dowódcy? Otwórz go na tym komputerze — parowanie nie jest potrzebne.</p></div></div></div>`;
    root.querySelectorAll('[data-prole]').forEach((b) => (b.onclick = () => { role = b.dataset.prole; S.role = role; store.set('scrRole', role); draw(); }));
    const o = $('useOkno'); if (o) o.onclick = () => location.replace(location.pathname + '?okno=1#r=' + role);
    const r = $('retry'); if (r) r.onclick = () => newCode();
  };
  const newCode = async () => {
    err = ''; code = null; draw();
    try {
      kp = await pairKeys();
      const r = await fetch(API + '/scr/pair', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pub: kp.pub }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.message || 'Serwer nie dał kodu');
      code = j.code; exp = j.exp; draw();
    } catch (e) { err = navigator.onLine === false ? 'Brak internetu — parowanie wymaga sieci. Bez sieci użyj drugiego okna na laptopie dowódcy.' : e.message || 'Nie udało się pobrać kodu'; draw(); }
  };
  await newCode();
  const poll = setInterval(async () => {
    if (!code) return;
    if (now() > exp - 5000) { await newCode(); return; }
    try {
      const r = await fetch(API + '/scr/pair/' + code, { cache: 'no-store' }); const j = await r.json();
      if (j.box) {
        clearInterval(poll);
        const v = await unbox(kp.priv, j.epub, j.box);
        if (!KEY_RE.test(v.k || '')) throw new Error('zły link');
        store.set('scrPaired', { k: v.k, n: v.n || '', at: now() });
        location.replace(location.pathname + '#k=' + v.k + '&r=' + role);
        location.reload();
      } else if (r.status === 404) await newCode();
    } catch { /* spróbujemy za chwilę */ }
  }, 2000);
}

/* ---------- start ---------- */
(function boot() {
  keepAwake();
  const k = P.get('k');
  if (Q.get('okno')) startOkno();
  else if (k && KEY_RE.test(k)) startNet(k);
  else { const p = store.get('scrPaired', null); if (p && KEY_RE.test(p.k || '')) { history.replaceState(null, '', location.pathname + '#k=' + p.k + '&r=' + S.role); startNet(p.k); } else { startPair(); return; } }
  render(); controls(); wake();
})();
