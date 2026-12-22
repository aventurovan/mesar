/* MeSAR — ekran sztabowy (telewizor, laptop, link dla innych służb). Tylko podgląd — nic nie wysyła do zespołów.
 * Widoki: mapa, tablica zespołów, mapa z zespołami, drony, pogoda i zmrok albo na zmianę (22.12.2026).
 * Telewizor w bazie (bez adresu z kluczem, z ciasteczkiem ekranu): obraz i ustawienia daje serwer bazy (/ekrany/moj), bez internetu. Dane: migawka z aplikacji dowódcy (screens.js):
 *   ?okno=1      — drugie okno tej samej przeglądarki (BroadcastChannel), działa bez internetu;
 *   #k=<klucz>   — przez internet (pokój ekranu na serwerze, szyfrowane kluczem z linku);
 *   bez klucza   — parowanie: ekran pokazuje 6-cyfrowy kod, dowódca wpisuje go w aplikacji (Ekrany).
 * Klawisze: 1 / 2 — widok, F — pełny ekran. */
import { askConfirm } from './dialog.js';
import { store, esc } from './util.js';
import { BASES, baseTileLayer } from './maps.js';
import { glMap } from './glmap.js';
import { MK, kindCol, teamSvg, pointSvg, TEAM_S, spread } from './symbols.js';
import { BAZA } from './config.js';
import { linkKeys, openSnap, pairKeys, unbox, KEY_RE } from './scrwire.js';

const L = window.L;
/* mapa: MapLibre (nowa mapa, obrót, 3D na telewizorze), gdy przeglądarka ma WebGL; inaczej Leaflet */
const webgl = () => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } };
const GL = !!window.maplibregl && webgl() && store.get('scrGl', true);
const $ = (id) => document.getElementById(id);
const root = $('root'), ctl = $('ctl'), staleEl = $('stale');
const ROLES = [['tablica', 'Tablica zespołów'], ['mapa', 'Mapa sztabowa'], ['podzial', 'Mapa i zespoły'], ['drony', 'Drony'], ['pogoda', 'Pogoda i zmrok']];
const MAPOWE = ['mapa', 'podzial', 'drony'];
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
let przes = 0;   // telewizor w bazie: różnica zegara serwera i Raspberry (Raspberry nie ma własnego zegara z podtrzymaniem)
const now = () => Date.now() + przes;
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
  const src = S.mode === 'baza' ? (S.conn === 'on' ? ['Serwer bazy', 'ok'] : ['Brak serwera bazy', 'bad']) : S.mode === 'okno' ? ['Drugie okno · bez internetu', 'ok'] : S.conn === 'on' ? ['Internet', 'ok'] : S.conn === 'connecting' ? ['Łączę…', 'warn'] : ['Brak internetu', 'bad'];
  const radio = s && s.link && s.link.demo ? ['Demo', 'warn'] : null;
  return `<div id="top"><div class="t">${esc(s && s.act ? s.act.name : 'MeSAR')}</div><div class="r">${S.nazwa ? esc(S.nazwa.toUpperCase()) + ' · ' : ''}${roleName(rola())}${S.ust && S.ust.widok === 'auto' && !S.man ? ' · na zmianę' : ''}</div><div class="sp"></div>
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
    : w === 'soon' ? `<div class="note" style="color:var(--warn-t)">Powrót za ${dur(t.due - n)}${t.secPct ? ' — sektor ' + t.secPct + '%' : ''}</div>`
    : t.work && t.work.level && (t.work.inField || t.work.level === 'total') ? `<div class="note" style="color:${t.work.level === 'warn' ? 'var(--warn-t)' : 'var(--red-t)'}">${t.work.level === 'total' ? 'Łącznie ' + dur(t.work.total) + ' w terenie — do zmiany' : dur(t.work.cont) + ' w terenie bez przerwy'}</div>` : '';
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
let map = null, inset = null, lay = null, insLay = null, baseL = null, baseL_k = '', manualAt = 0, fitted = false;
function mapShell() {
  return `<div id="map" aria-label="Mapa sztabowa"></div>
    <div class="box legend"><b>Legenda</b><span><i style="background:none;border:2px dashed #e8e8e8"></i>do przeszukania</span><span><i style="background:none;border:2px solid ${MK.am}"></i>w trakcie</span><span><i style="background:${MK.gr}"></i>przeszukany</span><span><i style="background:none;border:2px dashed ${MK.rd}"></i>do ponownego</span><span><i style="background:${MK.cy};transform:rotate(45deg);width:.75rem"></i>zespół pieszy</span><span><i style="background:${MK.am};border-radius:50%;width:.75rem"></i>pies / dron</span><span><i style="background:${MK.bl};border-radius:.25rem"></i>quad / 4x4</span><span><i style="background:none;border:2px solid ${MK.rd};border-radius:50%;width:.75rem"></i>SOS / brak kontaktu</span><span><i style="background:${MK.am};border-radius:50% 50% 50% 0;transform:rotate(-45deg);width:.75rem"></i>trop</span><span><i style="background:${MK.mg};transform:rotate(45deg);width:.75rem"></i>odnalezienie</span></div>
    <div class="box sosbox hidden" id="sosBox"><div class="hd"><b id="sosT"></b><span id="sosA"></span></div><div id="inset"></div><div id="sosD" style="font-size:1.2rem"></div></div>
    <button class="box manual hidden" id="manBtn">Wróć do całej akcji</button>`;
}
function setBase() {
  if (!map) return;
  if (baseL) map.removeLayer(baseL);
  baseL = baseTileLayer(podklad()); baseL_k = baza();
  if (baseL) baseL.addTo(map);
}
function initMap() {
  if (map) { map.remove(); map = null; }
  if (inset) { inset.remove(); inset = null; }
  map = GL ? glMap('map') : L.map('map', { zoomControl: false, attributionControl: false });
  if (GL && d3on()) map.set3D(true);
  map.setView(S.snap && S.snap.act ? S.snap.act.base : [49.8, 19.0], 14);
  setBase();
  lay = L.layerGroup().addTo(map);
  map.on('dragstart zoomstart', (e) => { if (e.originalEvent || e.type === 'dragstart') { manualAt = now(); $('manBtn')?.classList.remove('hidden'); } });
  $('manBtn').onclick = () => { manualAt = 0; $('manBtn').classList.add('hidden'); fitAll(); };
  map.on('zoomend', () => { if (S.snap && lay) { lay.clearLayers(); drawLayers(lay, S.snap); } });
  fitted = false;
}
function fitAll() {
  const s = S.snap; if (!map || !s) return;
  const u = S.ust && !S.man ? S.ust : null;
  if (u && u.sledz === 'miejsce' && u.m && !sosTeraz() && rola() !== 'drony') { map.setView([u.m[0], u.m[1]], u.m[2], { animate: false }); return; }
  if (u && u.sledz === 'zespol' && !sosTeraz() && rola() !== 'drony') {   // pilnujemy jednego zespołu: jego radia i sektor
    const p = [...s.members.filter((m) => m.t === u.zesp && m.lat != null).map((m) => [m.lat, m.lon]), ...s.secs.filter((x) => x.team === u.zesp).flatMap((x) => x.pts)].filter((q) => q[0] != null);
    if (p.length > 1) { map.fitBounds(L.latLngBounds(p).pad(0.2), { animate: false, maxZoom: 17 }); return; } if (p.length) { map.setView(p[0], 16, { animate: false }); return; }
  }
  const pts = [...(rola() === 'drony' ? (s.dr || []).map((d) => [d.lat, d.lon]) : []), ...s.secs.flatMap((x) => x.pts), ...s.members.map((m) => [m.lat, m.lon]), ...(s.act ? [s.act.base] : [])].filter((p) => p && p[0] != null);
  if (pts.length > 1) map.fitBounds(L.latLngBounds(pts).pad(0.12), { animate: false, maxZoom: 16 }); else if (pts.length) map.setView(pts[0], 15, { animate: false });
}
const label = (ll, text, cls = '', dir = 'right') => L.tooltip({ permanent: true, direction: dir, className: 'ml ' + cls, offset: dir === 'right' ? [10, 0] : [0, 0], interactive: false }).setLatLng(ll).setContent(text);
/* styl sektora jak na mapie dowódcy: 0 do przeszukania (biały, kreski), 1 w trakcie (czerwony), 2 zamknięty (zielony), 5 wyłączony, 6 do powtórki */
const secStyle = (st) => (st === 6 ? { c: MK.am, w: 3, d: null, f: 0.10 } : st === 2 ? { c: MK.gr, w: 2.5, d: null, f: 0.14 } : st === 1 ? { c: MK.rd, w: 3, d: '10 4', f: 0.18 }
  : st === 0 ? { c: '#e8e8e8', w: 2, d: '6 6', f: 0.03 } : { c: SEC_COL[st] || '#5aa9ff', w: 2.5, d: st === 5 ? null : '7 6', f: st === 5 ? 0.35 : 0.13 });
const clueSvg = (n, found) => (found
  ? L.divIcon({ className: '', iconSize: [44, 44], iconAnchor: [22, 22], html: `<svg width="44" height="44" viewBox="-22 -22 44 44" aria-hidden="true"><polygon points="${Array.from({ length: 16 }, (_, i) => { const r = i % 2 ? 9 : 18, a = (i * 22.5 - 90) * Math.PI / 180; return (r * Math.cos(a)).toFixed(1) + ',' + (r * Math.sin(a)).toFixed(1); }).join(' ')}" fill="${MK.mg}" stroke="${MK.halo}" stroke-width="1.5"/><circle r="8" fill="#000" stroke="#fff" stroke-width="2.5"/><text y="4" font-size="11" font-weight="800" text-anchor="middle" fill="#fff" font-family="Inter,sans-serif">!</text></svg>` })
  : L.divIcon({ className: '', iconSize: [32, 42], iconAnchor: [16, 40], html: `<svg width="32" height="42" viewBox="0 0 32 42" aria-hidden="true"><path d="M16 40C7 27 3 23 3 16a13 13 0 0 1 26 0c0 7-4 11-13 24z" fill="${MK.am}" stroke="${MK.halo}" stroke-width="2"/><text x="16" y="21" font-size="12" font-weight="800" text-anchor="middle" fill="#000" font-family="Inter,sans-serif">${n}</text></svg>` }));
/* te same symbole co na mapie dowódcy (symbols.js): kształt według rodzaju zespołu, pierścień łączności, stożek kursu.
   Ratownicy jednego zespołu stojący razem to jeden znacznik z liczbą osób; znaczniki, które na siebie zachodzą, rozsuwają się. */
function drawLayers(g, s, small = false) {
  const n = now(), mp = small ? inset : map, K = small ? 0.7 : 1;
  for (const x of s.secs) {
    if (x.pts.length < 3) continue;
    const ss = secStyle(x.st);
    L.polygon(x.pts, { color: ss.c, weight: small ? ss.w - 0.5 : ss.w, dashArray: ss.d, fillColor: ss.c, fillOpacity: ss.f, interactive: false }).addTo(g);
    if (!small) g.addLayer(label(L.polygon(x.pts).getBounds().getCenter(), `${esc(x.name)}${x.team ? ' · ' + esc(x.team) : ''}${x.pct ? ' · ' + x.pct + '%' : ''}`, 'sec', 'center'));
  }
  for (const p of s.pts) {
    const col = p.kind === 1 ? MK.mg : PT_COL[p.kind] || '#aab0b6', sym = pointSvg(p.kind);
    if (p.rad) L.circle([p.lat, p.lon], { radius: p.rad, color: col, weight: 2, dashArray: '6 6', fill: false, interactive: false }).addTo(g);
    if (sym) L.marker([p.lat, p.lon], { interactive: false, icon: L.divIcon({ className: '', iconSize: [34, 34], iconAnchor: [17, 17], html: sym }) }).addTo(g);
    else L.circleMarker([p.lat, p.lon], { radius: 8, color: col, weight: 3, fillColor: '#0b0d11', fillOpacity: 1, interactive: false }).addTo(g);
    if (!small) g.addLayer(label([p.lat, p.lon], esc(p.k), 'small'));
  }
  let ci = 0;
  for (const c of s.clues) {
    if (!c.found) ci++;
    if (c.lat == null) continue;
    L.marker([c.lat, c.lon], { interactive: false, icon: clueSvg(ci, c.found), zIndexOffset: c.found ? 500 : 0 }).addTo(g);
  }
  const ringOf = (m) => (m.sos || m.lost ? 'lost' : m.heard && n - m.heard > 3 * 60e3 ? 'late' : 'ok');
  const mks = [], byTeam = new Map(), done = new Set();
  for (const m of s.members) if (m.lat != null && m.t && !m.g && !m.sos && !m.lost) { if (!byTeam.has(m.t)) byTeam.set(m.t, []); byTeam.get(m.t).push(m); }
  if (mp) for (const [t, ms] of byTeam) {
    if (ms.length < 2) continue;
    const pts = ms.map((m) => mp.latLngToLayerPoint([m.lat, m.lon])), cx = pts.reduce((a, q) => a + q.x, 0) / pts.length, cy = pts.reduce((a, q) => a + q.y, 0) / pts.length;
    if (pts.some((q) => Math.hypot(q.x - cx, q.y - cy) > 34)) continue;
    ms.forEach((m) => done.add(m)); const lead = ms.find((m) => m.nav) || ms[0], at = mp.layerPointToLatLng(L.point(cx, cy));
    mks.push({ ll: [at.lat, at.lng], z: 320, col: kindCol(lead.kd || 0), html: teamSvg({ kind: lead.kd || 0, text: '×' + ms.length, heading: lead.hd, ring: ms.some((m) => ringOf(m) === 'late') ? 'late' : 'ok', pill: small ? '' : `${esc(t)} · ${ms.length} os.`, k: K }) });
  }
  for (const m of s.members) {
    if (m.lat == null || done.has(m)) continue;
    const bad = m.sos || m.lost;
    if (m.sos) L.circleMarker([m.lat, m.lon], { radius: small ? 18 : 28, color: MK.rd, weight: 3, fill: false, interactive: false, className: 'ring' }).addTo(g);
    mks.push({ ll: [m.lat, m.lon], z: m.sos ? 900 : 300, col: bad ? MK.rd : kindCol(m.kd || 0), html: teamSvg({ kind: m.kd || 0, text: m.g ? 'G' : String(m.r || '').replace(/^R/, ''), heading: m.hd, ring: ringOf(m), grey: !!m.g && !bad, pill: small ? '' : `${esc(m.t || m.r)}${m.t && !m.g ? ' · ' + esc(m.r) : ''}${m.sos ? ' · SOS' : m.lost ? ' · brak kontaktu' : ''}`, bad, k: K }) });
  }
  if (!small) for (const d of s.dr || []) {
    const c = d.cz === 'nasz' ? MK.gr : d.cz === 'obcy' ? MK.am : '#5aa9ff';
    L.marker([d.lat, d.lon], { interactive: false, zIndexOffset: 700, icon: L.divIcon({ className: '', iconSize: [40, 40], iconAnchor: [20, 20], html: `<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.2" style="filter:drop-shadow(0 0 2px #000)">${DRON}</svg>` }) }).addTo(g);
    g.addLayer(label([d.lat, d.lon], `${esc(d.n)}${d.h != null ? ' · ' + d.h + ' m' : ''}`, 'small'));
  }
  if (!mks.length) return;
  const sp = mp ? spread(mp, mks.map((x) => x.ll), (small ? 50 : 124) * K, (small ? 50 : 64) * K, (small ? 54 : 68) * K, (small ? 58 : 176) * K) : mks.map((x) => ({ ll: x.ll, moved: false }));
  mks.forEach((x, i) => {
    if (sp[i].moved) { L.polyline([x.ll, sp[i].ll], { color: x.col, weight: 1.5, opacity: 0.75, interactive: false }).addTo(g); L.circleMarker(x.ll, { radius: 3.5, color: MK.halo, weight: 1.5, fillColor: x.col, fillOpacity: 1, interactive: false }).addTo(g); }
    L.marker(sp[i].ll, { interactive: false, zIndexOffset: x.z, icon: L.divIcon({ className: 'mkteam', iconSize: [TEAM_S, TEAM_S], iconAnchor: [TEAM_S / 2, TEAM_S / 2], html: x.html }) }).addTo(g);
  });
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
  if (!inset) { inset = GL ? glMap('inset', { flat: true, still: true }) : L.map('inset', { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, touchZoom: false }); baseTileLayer(podklad())?.addTo(inset); insLay = L.layerGroup().addTo(inset); }
  inset.setView([sos.lat, sos.lon], 16, { animate: false });
  insLay.clearLayers(); drawLayers(insLay, s, true);
}
function mapTicker() {
  const s = S.snap, n = now();
  const ev = [...s.alarms.map((a) => ({ at: a.at, t: a.k === 'sos' ? 'SOS ' + esc(a.team || '') : a.k === 'kontakt' ? esc(a.team || '') + ' bez kontaktu' : a.k === 'powrot' ? esc(a.sec) + ' po czasie' : 'ODNALEZIONO' })),
    ...s.clues.filter((c) => !c.found).map((c) => ({ at: c.ts, t: 'trop: ' + esc(c.k.toLowerCase()) + ' (' + esc(c.team) + ')' }))].sort((a, b) => b.at - a.at).slice(0, 6);
  return `<b style="color:var(--acc)">Ostatnie</b>${ev.map((e) => `<span>${hhmm(e.at)} ${e.t}</span>`).join('') || '<span class="muted">brak zdarzeń</span>'}<span class="muted" style="margin-left:auto">${s.secs.length} sekt. · ${s.members.length} na mapie · ${ago(n - S.rxAt)} temu</span>`;
}

/* ---------- co teraz pokazać ---------- */
/* ustawienie z aplikacji dowódcy (S.ust); wybór na samym ekranie (S.man) działa do następnej zmiany w aplikacji; nieprzyjęty SOS zawsze na mapie */
const sosTeraz = () => !!(S.ust && S.ust.sos !== false && S.snap && !S.end && S.snap.alarms.some((a) => a.k === 'sos' && !a.acked && a.lat != null));
function rola() {
  if (sosTeraz()) return 'mapa';
  if (S.man && S.man.role) return S.man.role;
  const u = S.ust; if (!u) return S.role;
  if (u.widok !== 'auto') return ROLES.some((x) => x[0] === u.widok) ? u.widok : 'mapa';
  const l = (u.auto || []).filter((w) => ROLES.some((x) => x[0] === w)); return l.length ? l[Math.floor(now() / 1000 / (u.co || 30)) % l.length] : 'mapa';
}
const baza = () => (S.man && S.man.base) || (S.ust ? S.ust.base : S.base) || 'mapa';
const podklad = () => (baza() === 'orto' ? (BAZA ? BASES.ortom : BASES.orto) : baza() === 'topo' ? BASES.topom : BASES.osmm);
const d3on = () => (S.man && S.man.d3 != null ? S.man.d3 : S.ust ? !!S.ust.d3 : store.get('scrD3', false));
function setUst(u) {
  if (!u || JSON.stringify(u) === JSON.stringify(S.ust)) return;
  const sl = S.ust && (S.ust.sledz !== u.sledz || S.ust.zesp !== u.zesp || JSON.stringify(S.ust.m) !== JSON.stringify(u.m));
  const r = P.get('r');   // widok wybrany na samym ekranie (przy parowaniu albo w adresie) obowiązuje do pierwszej zmiany w aplikacji
  if (!S.ust && r && ROLES.some((x) => x[0] === r)) S.man = { role: r };
  else { S.man = null; if (S.ust && r) { P.delete('r'); store.del('scrRole'); history.replaceState(null, '', location.pathname + location.search + '#' + P.toString()); } }
  S.ust = u; if (sl) { fitted = false; manualAt = 0; }
  if (map) { if (baseL_k !== baza()) { setBase(); if (inset) { inset.remove(); inset = null; } } if (GL && map.is3D() !== d3on()) map.set3D(d3on()); }
  controls();
}

/* ---------- mapa z zespołami: lista z boku ---------- */
function viewLista() {
  const n = now(), t = [...S.snap.teams].sort((a, b) => ORDER[teamState(a, n)] - ORDER[teamState(b, n)] || a.no - b.no);
  if (!t.length) return '<div class="empty"><b>Brak zespołów</b></div>';
  return `<div class="lst">${t.map((x) => { const w = teamState(x, n), st = w === 'sos' ? ['SOS', 'var(--red)'] : w === 'lost' ? ['Brak kontaktu', 'var(--warn)'] : w === 'late' ? ['Po czasie', 'var(--red)'] : ST[x.st] || ['—', 'var(--grey)'];
    return `<div class="li ${w === 'sos' ? 'sos' : w ? 'warn' : ''}"><b>${esc(x.name)}</b><span class="b" style="background:${st[1]}">${st[0]}</span><span>${x.sec ? esc(x.sec) + (x.secPct ? ' · ' + x.secPct + '%' : '') : 'bez sektora'} · ${x.n} os.${x.due ? ' · powrót ' + hhmm(x.due) : ''}</span><em>${x.radio ? (x.heard ? ago(n - x.heard) + ' temu' : 'nie słyszany') : 'bez radia'}</em></div>`; }).join('')}</div>`;
}
/* ---------- drony ---------- */
const DRON = '<circle cx="5.5" cy="5.5" r="2.8"/><circle cx="18.5" cy="5.5" r="2.8"/><circle cx="5.5" cy="18.5" r="2.8"/><circle cx="18.5" cy="18.5" r="2.8"/><path d="M7.5 7.5l9 9M16.5 7.5l-9 9"/>';
function viewDrony() {
  const d = S.snap.dr || [], b = S.snap.act && S.snap.act.base;
  if (!d.length) return '<div class="empty" style="font-size:1.3rem"><b style="font-size:1.8rem">Nic nie leci</b>Gdy odbiornik usłyszy drona, pojawi się tutaj i na mapie.</div>';
  return `<div class="lst">${[...d].sort((x, y) => (x.cz === 'obcy' ? 0 : 1) - (y.cz === 'obcy' ? 0 : 1)).map((x) => { const st = x.cz === 'nasz' ? ['nasz', 'var(--ok)'] : x.cz === 'obcy' ? ['obcy', 'var(--warn)'] : ['nieoznaczony', 'var(--blue)'], od = b && b[0] != null ? L.latLng(x.lat, x.lon).distanceTo(b) : null;
    return `<div class="li ${x.h > 120 ? 'warn' : ''}"><b>${esc(x.n)}</b><span class="b" style="background:${st[1]}">${st[0]}</span><span>${x.h != null ? x.h + ' m' + (x.h > 120 ? ' (powyżej 120 m)' : '') : 'wysokość nieznana'}${x.v != null ? ' · ' + Math.round(x.v * 3.6) + ' km/h' : ''}${x.bat != null ? ' · bateria ' + x.bat + '%' : ''}</span><em>${od != null ? (od < 1000 ? Math.round(od) + ' m' : (od / 1000).toFixed(1).replace('.', ',') + ' km') + ' od bazy' : ''}</em></div>`; }).join('')}</div>`;
}
/* ---------- pogoda i czas do zmroku ---------- */
const fst = (v) => String(Math.round(v) || 0).replace('-', '−');
function viewPogoda() {
  const p = S.snap.pog, n = now();
  if (!p) return '<div class="empty"><b>Brak danych o pogodzie</b>Aplikacja dowódcy pobiera pogodę przez internet i wysyła ją na ekran.</div>';
  const do_ = (t) => { const m = Math.floor((t - n) / 60e3); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`; };
  const sl = p.dusk == null ? null : n < p.dawn ? ['Do świtu', do_(p.dawn), `świt ${hhmm(p.dawn)}, wschód ${hhmm(p.rise)}`, ''] : n < p.set ? ['Do zachodu słońca', do_(p.set), `zachód ${hhmm(p.set)}, ciemno od ${hhmm(p.dusk)}`, p.set - n < 3600e3 ? 'var(--warn-t)' : ''] : n < p.dusk ? ['Do ciemności', do_(p.dusk), `ciemno od ${hhmm(p.dusk)}`, 'var(--warn-t)'] : ['Jest ciemno', 'od ' + hhmm(p.dusk), p.dawn2 ? `świt ${hhmm(p.dawn2)}` : '', 'var(--warn-t)'];
  const k = (t, v, d, c = '') => (v == null ? '' : `<div class="pg"><span>${t}</span><b style="${c ? 'color:' + c : ''}">${v}</b><em>${d || ''}</em></div>`);
  return `<div class="pog"><div class="pgs">${sl ? k(...sl) : ''}${k('Temperatura', p.t != null ? fst(p.t) + '°C' : null, p.odcz != null ? `odczuwalna ${fst(p.odcz)}°C` : '')}${k('Wiatr', p.w != null ? Math.round(p.w * 3.6) + ' km/h' : null, [p.kier, p.por != null ? `porywy ${Math.round(p.por * 3.6)} km/h` : ''].filter(Boolean).join(', '))}${k('Lot dronem', p.bsp ? p.bsp[0] : null, p.bsp ? esc(p.bsp[2] || '') : '', p.bsp ? ['var(--ok)', 'var(--warn-t)', 'var(--red-t)'][p.bsp[1]] : '')}</div>
    ${p.godz && p.godz.length ? `<div class="pgh">${p.godz.map((g) => `<div><span>${hhmm(g.t)}</span><b>${g.te == null ? '—' : fst(g.te) + '°'}</b><em>${g.w == null ? '' : Math.round(g.w * 3.6) + ' km/h'}</em><i>${g.op > 0 ? String(Math.round(g.op * 10) / 10).replace('.', ',') + ' mm' : 'sucho'}</i></div>`).join('')}</div>` : ''}
    <div class="muted" style="font-size:1.1rem">${esc(p.zr || '')}${p.at ? ` · dane z ${hhmm(p.at)}` : ''}</div></div>`;
}

/* ---------- składanie widoku ---------- */
let lastRole = null;
const mapOff = () => { lastRole = null; if (map) { map.remove(); map = null; } if (inset) { inset.remove(); inset = null; } };
function render(full = false) {
  if (S.end) { mapOff(); root.innerHTML = `<div class="empty"><b>${S.end === 'koniec' ? 'Akcja zakończona' : 'Link do ekranu został zamknięty'}</b>${S.end === 'koniec' ? 'Dowódca zakończył akcję. Dane zniknęły z ekranu.' : 'Dowódca zamknął ten link. Poproś o nowy, jeśli ekran ma dalej działać.'}</div>`; return; }
  if (!S.snap) { mapOff(); root.innerHTML = header() + `<div class="empty"><b>${S.err ? esc(S.err) : 'Czekam na dane od dowódcy…'}</b>${S.mode === 'okno' ? 'Aplikacja dowódcy musi być otwarta w tej samej przeglądarce.' : 'Ekran pokaże akcję, gdy dowódca otworzy aplikację MeSAR.'}</div>`; return; }
  if (!S.snap.act) { mapOff(); root.innerHTML = header() + '<div class="empty"><b>Brak aktywnej akcji</b>Ekran jest połączony z dowódcą — pokaże akcję po jej rozpoczęciu.</div>'; return; }
  const r = rola(), zm = r !== lastRole || full;
  if (zm) {
    const zMapa = MAPOWE.includes(r);
    if (!$('mapHost')) root.innerHTML = header() + `<div id="view"><div id="mapHost">${mapShell()}</div><div id="bok"></div></div><div class="ticker" id="tick"></div>`;
    $('view').className = 'v-' + r;   // mapa zostaje w pamięci także pod innym widokiem, więc zmiana widoku nie ładuje jej od nowa
    lastRole = r; $('bok').innerHTML = '';
    if (zMapa) { if (!map) initMap(); else map.invalidateSize(); fitted = false; }
    controls();
  }
  const t = $('top'); if (t) t.outerHTML = header();
  const b = $('bok'), h = r === 'tablica' ? viewTablica() : r === 'podzial' ? viewLista() : r === 'drony' ? viewDrony() : r === 'pogoda' ? viewPogoda() : '';
  if (b._h !== h || zm) { b._h = h; b.innerHTML = h; }
  const k = $('tick'); k.classList.toggle('hidden', !MAPOWE.includes(r)); if (MAPOWE.includes(r)) k.innerHTML = mapTicker();
  if (zm && MAPOWE.includes(r)) updMap();
}
function onSnap(snap) {
  if (!snap) return;
  if (snap.end && !(snap.st || S.mode === 'baza')) { S.end = snap.end; S.snap = null; stopNet(); render(); return; }
  if (snap.end) { S.end = snap.end; S.snap = null; render(); if (snap.end !== 'koniec') stopNet(); return; }   // stały ekran czeka na następną akcję
  if (snap.ust) setUst(snap.ust);
  S.end = null; S.snap = snap; S.rxAt = now(); S.err = null;
  render();
  if (MAPOWE.includes(rola())) updMap();
}
setInterval(() => {
  if (S.snap && !S.end) render();
  const late = S.snap && S.snap.act && !S.end ? now() - S.rxAt : 0;
  staleEl.classList.toggle('hidden', !(late > 60e3));
  if (late > 60e3) staleEl.textContent = `Brak nowych danych od ${ago(late)} — ${S.mode === 'okno' ? 'czy aplikacja dowódcy jest otwarta?' : S.mode === 'baza' ? (S.conn === 'on' ? 'otwórz aplikację MeSAR u dowódcy' : 'serwer bazy nie odpowiada') : 'sprawdź internet w bazie i aplikację dowódcy'}`;
}, 1000);

/* ---------- panel sterowania ---------- */
function controls() {
  if (!S.mode || S.mode === 'pair') { ctl.innerHTML = ''; return; }
  ctl.innerHTML = ROLES.map(([k, n], i) => `<button data-role="${k}" class="${rola() === k ? 'on' : ''}" aria-pressed="${rola() === k}" title="klawisz ${i + 1}">${n}</button>`).join('')
    + (MAPOWE.includes(rola()) ? `<button data-base class="${baza() === 'orto' ? 'on' : ''}">${baza() === 'orto' ? 'Ortofoto' : 'Mapa'}</button>` : '')
    + (MAPOWE.includes(rola()) && GL ? `<button data-d3 class="${map && map.is3D && map.is3D() ? 'on' : ''}" title="Widok 3D: teren i budynki">3D</button><button data-north title="Północ u góry">N</button>` : '')
    + `<button data-fs>${document.fullscreenElement ? 'Zamknij pełny ekran' : 'Pełny ekran'}</button>${S.mode === 'net' && store.get('scrPaired', null) ? '<button data-unpair>Rozłącz</button>' : ''}`;
  ctl.querySelectorAll('[data-role]').forEach((b) => (b.onclick = () => setRole(b.dataset.role)));
  const bb = ctl.querySelector('[data-base]'); if (bb) bb.onclick = () => { const b = baza() === 'orto' ? 'mapa' : 'orto'; if (S.ust) S.man = { ...S.man, base: b }; else { S.base = b; store.set('scrBase', b); } setBase(); if (inset) { inset.remove(); inset = null; updMap(); } controls(); };
  const d3 = ctl.querySelector('[data-d3]'); if (d3) d3.onclick = () => { const on = !(map && map.is3D()); if (S.ust) S.man = { ...S.man, d3: on }; else store.set('scrD3', on); if (map) map.set3D(on); controls(); };
  const nb = ctl.querySelector('[data-north]'); if (nb) nb.onclick = () => { if (map && map.resetNorth) map.resetNorth(); };
  ctl.querySelector('[data-fs]').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}).finally(() => setTimeout(controls, 300));
  const up = ctl.querySelector('[data-unpair]'); if (up) up.onclick = async () => { if (await askConfirm('Odłączyć ten ekran od akcji? Trzeba będzie sparować go ponownie.')) { store.del('scrPaired'); location.replace(location.pathname); } };
}
function setRole(r) {
  if (S.ust) { S.man = { ...S.man, role: r }; render(true); controls(); return; }
  S.role = r; store.set('scrRole', r);
  const p = new URLSearchParams(location.hash.slice(1)); p.set('r', r); history.replaceState(null, '', location.pathname + location.search + '#' + p.toString());
  render(true); controls();
}
let idle; const wake = () => { ctl.classList.remove('idle'); document.body.style.cursor = ''; clearTimeout(idle); idle = setTimeout(() => { ctl.classList.add('idle'); document.body.style.cursor = 'none'; }, 4000); };
addEventListener('mousemove', wake); addEventListener('touchstart', wake, { passive: true });
addEventListener('keydown', (e) => { if (!S.mode || S.mode === 'pair' || e.target.tagName === 'INPUT') return; const i = ['1', '2', '3', '4', '5'].indexOf(e.key); if (i >= 0) setRole(ROLES[i][0]); if (e.key === 'f' || e.key === 'F') ctl.querySelector('[data-fs]')?.click(); });
/* ekran ma nie gasnąć */
let lock = null; const keepAwake = async () => { try { if ('wakeLock' in navigator && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch { /* nie szkodzi */ } };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(); });

/* ---------- źródło: serwer bazy (telewizor w bazie, bez internetu) ---------- */
async function startBaza(j) {
  S.mode = 'baza'; let nr = 0, nie = 0;
  const wez = (r) => { S.conn = 'on'; nie = 0; przes = r.czas - Date.now(); S.nazwa = r.nazwa; setUst(r.ust); if (r.snap) { nr = r.nr; onSnap(r.snap); } if (r.wiek != null) S.rxAt = now() - r.wiek * 1000; if (r.wiek == null && !S.end) { S.snap = null; nr = 0; } if (!S.snap) render(); };
  wez(j);
  const go = async () => {
    try {
      const r = await fetch(`/ekrany/moj?nr=${nr}&w=${S.snap && S.snap.act && !S.end ? rola() : ''}`, { cache: 'no-store', signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined });
      if (r.status === 401) { location.reload(); return; }   // odebrany dostęp
      if (!r.ok) throw new Error(r.status);
      wez(await r.json());
    } catch { if (++nie > 3 && S.conn === 'on') { S.conn = 'off'; if (!S.snap) render(); } }
    setTimeout(go, 1500);
  };
  setTimeout(go, 1500);
}
/* czy to telewizor dodany w panelu serwera bazy (ciasteczko z adresu /tv/…) */
async function pytajBaze() { if (!BAZA) return null; try { const r = await fetch('/ekrany/moj?nr=0', { cache: 'no-store' }); return r.ok && /json/.test(r.headers.get('content-type') || '') ? await r.json() : null; } catch { return null; } }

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
        <div><div class="lbl" id="lblRole">Co ma pokazywać</div><div class="opts" role="radiogroup" aria-labelledby="lblRole">${[['tablica', 'Tablica zespołów', 'kafle zespołów, alarmy, tropy'], ['mapa', 'Mapa sztabowa', 'sektory, zespoły, zbliżenie przy SOS']].map(([k, n, d]) => `<button class="opt ${role === k ? 'on' : ''}" role="radio" aria-checked="${role === k}" data-prole="${k}"><b>${n}</b><span>${d}</span></button>`).join('')}</div></div>
        ${sameApp ? '<div><div class="lbl">Ten sam komputer co aplikacja dowódcy?</div><button class="opt" id="useOkno" style="width:100%"><b>Drugie okno — bez internetu</b><span>Obraz na telewizor przez HDMI z tego laptopa. Aplikacja dowódcy musi być otwarta w tej przeglądarce.</span></button></div>' : ''}
        <div class="muted" style="font-size:1.1rem">Ekran tylko pokazuje — nie wysyła nic do zespołów. Nie ma na nim danych osobowych z wywiadu ani imion ratowników.</div></div>
      <div class="code" aria-live="polite"><div style="font-weight:800;font-size:1.5rem">Sparuj z dowódcą</div>${code ? `<div class="n">${code.slice(0, 3)} ${code.slice(3)}</div><p>W aplikacji dowódcy: <b>ikona telewizora u góry → Sparuj ekran kodem</b> i wpisz ten kod.</p><p style="color:var(--ok)">Kod ważny do ${hhmm(exp)}</p>` : err ? `<p style="color:var(--red-t);font-size:1.3rem">${esc(err)}</p><button class="big" id="retry">Spróbuj ponownie</button>` : '<p>Pobieram kod…</p>'}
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
(async function boot() {
  keepAwake(); let tv = null;
  const k = P.get('k');
  if (Q.get('okno')) startOkno();
  else if (k && KEY_RE.test(k)) startNet(k);
  else if (P.get('b') !== '0' && (tv = await pytajBaze())) await startBaza(tv);
  else { const p = store.get('scrPaired', null); if (p && KEY_RE.test(p.k || '')) { history.replaceState(null, '', location.pathname + '#k=' + p.k + (store.get('scrRole', '') ? '&r=' + S.role : '')); if (store.get('scrRole', '')) P.set('r', S.role); startNet(p.k); } else { startPair(); return; } }
  render(); controls(); wake();
})();
