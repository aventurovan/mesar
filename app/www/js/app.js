/* MeSAR — interfejs: ratownik (telefon) i dowódca (tablet). Motyw A (noc) / B (dzień), przełączany wg słońca. */
import { ble, connect, connectSerial, disconnect, startScan, stopScan } from './ble.js';
import { session, S, sendChannel, battPct, channelCfg, setChannelCfg, pushSarVars } from './session.js';
import {
  sar, A, me, pos, setMyPos, setTransport, onText, startAction, joinOffered, endAction, report, setStatus,
  sos, cancelSos, ack, apel, sendSector, sectorStatus, membersList, silentFor, label, roster, setRoster, setMySector, myAirPct,
  broadcast, TEAMS, teamOf, teamMask,
} from './sar.js';
import { REPORT, REPORT_LABEL, SECTOR_STATUS, SOS_REASON } from './sarproto.js';
import { demo, startDemo, stopDemo } from './demo.js';
import { gps, G, startPhone, setMode as setGpsMode, enableWioGps, openSettings, status as gpsStatus } from './gps.js';
import { store, esc, ago, distBearing, fmtDist } from './util.js';
import { exportMyGpx, exportAllGpx, exportReport } from './export.js';
import { BASES, OVERLAYS, mapCfg, setMapCfg, mapyKey, applyLayers, tileCount, tileClear, downloadArea, estimateTiles, OFFLINE_KEYS } from './maps.js';
import { net, NS, netSend, netOn, startNet, setNet, netUrl, netEnabled } from './net.js';
import { loadConditions, lastConditions, windChill, dirName, sunInfo } from './imgw.js';
import { car, C, setCarRpt, loadRepeaters, pingCar, startCarLink, snrClass, fmtDb } from './carlink.js';

const $ = (id) => document.getElementById(id);
const app = $('app'), tabsEl = $('tabs');
let screen = store.get('screen', 'mapa'); // ratownik: mapa | meldunki | punkt | start | ustawienia
if (screen === 'menu') screen = 'start';
let dtab = store.get('dtab', 'mapa'); // dowódca: wywiad | mapa | zespoly | sektory | pokrycie | ustawienia
const L = window.L;

/* ---------- transport: radio ---------- */
/* ---------- dwa łącza: radio MeshCore i internet ----------
 * Każda ramka idzie radiem (gdy radio połączone) i internetem (gdy jest łącze). Odbiorca odrzuca duplikaty po numerze ramki.
 * Dowódca robi z wozu most: ramki usłyszane tylko w radiu wysyła do internetu, a tylko z internetu — do radia. */
const heard = new Map(); // tekst ramki → {radio: czas, net: czas}
const mark = (text, via) => { const h = heard.get(text) || {}; h[via] = Date.now(); heard.set(text, h); if (heard.size > 2000) heard.delete(heard.keys().next().value); return h; };
const myName = () => roster()[me.id] || label(me.id);
const dualTransport = {
  async send(text) {
    mark(text, 'radio'); mark(text, 'net');
    let ok = false;
    if (S.connected) { try { await sendChannel(text); ok = true; } catch { /* spróbuj internetem */ } }
    if (await netSend(text, myName())) ok = true;
    if (!ok) throw new Error(S.connected ? 'Nie wysłano' : 'Brak radia i internetu');
  },
};
const updTransport = () => { if (!demo.on) setTransport(S.connected || netOn() ? dualTransport : null); };
let bridgeQ = [], bridgeT = null;
function bridgeToRadio(text) { // kolejka do radia: odstęp 1,5 s, pozycje odrzucane przy zatorze
  if (bridgeQ.length > 8) bridgeQ = bridgeQ.filter((x, i) => i < 4);
  bridgeQ.push(text);
  if (bridgeT) return;
  const step = () => { const t = bridgeQ.shift(); if (!t) { bridgeT = null; return; } const h = heard.get(t) || {}; if (!h.radio && S.connected) { mark(t, 'radio'); sendChannel(t).catch(() => {}); } bridgeT = setTimeout(step, 1500); };
  step();
}
session.on('chmsg', (m) => {
  if (demo.on) return;
  const h = mark(m.text, 'radio');
  onText(m.from, m.text, m);
  if (me.isCmd && !h.net && m.text.startsWith('§') && netOn()) { mark(m.text, 'net'); netSend(m.text, m.from); } // most: radio → internet
});
net.on('text', ({ from, text }) => {
  if (demo.on) return;
  const h = mark(text, 'net');
  onText(from, text, { via: 'net' });
  if (me.isCmd && !h.radio && S.connected) setTimeout(() => { if (!(heard.get(text) || {}).radio) bridgeToRadio(text); }, 3000); // most: internet → radio
});
let netState = null;
net.on('change', () => { updTransport(); if (NS.state !== netState || screen === 'ustawienia' || dtab === 'ustawienia') { netState = NS.state; render(); } });
session.on('change', () => { updTransport(); render(); });
(async () => { let c = channelCfg(); if (!c.secret && c.name.startsWith('#')) { await setChannelCfg(c.name); c = channelCfg(); } startNet(c.secret); })();
session.on('log', (m) => console.log('[radio]', m));
session.on('ready', () => pushSarVars(me.id));

/* ---------- motyw: noc / dzień ---------- */
function sunTimes(lat, lon, d = new Date()) {
  const r = Math.PI / 180, sin = (x) => Math.sin(x * r), cos = (x) => Math.cos(x * r);
  const n = Math.ceil(d.getTime() / 864e5 + 2440587.5 - 2451545 + 0.0008), js = n - lon / 360;
  const M = (357.5291 + 0.98560028 * js) % 360, C = 1.9148 * sin(M) + 0.02 * sin(2 * M) + 0.0003 * sin(3 * M);
  const lam = (M + C + 282.9372) % 360, jt = 2451545 + js + 0.0053 * sin(M) - 0.0069 * sin(2 * lam);
  const decl = Math.asin(sin(lam) * sin(23.44)) / r, cw = (sin(-0.833) - sin(lat) * sin(decl)) / (cos(lat) * cos(decl));
  if (cw > 1) return { rise: null, set: null, polar: 'noc' }; if (cw < -1) return { rise: null, set: null, polar: 'dzien' };
  const w = Math.acos(cw) / r, ms = (j) => (j - 2440587.5) * 864e5;
  return { rise: ms(jt - w / 360), set: ms(jt + w / 360) };
}
function applyTheme() {
  const mode = store.get('theme', 'auto');
  let t = mode;
  if (mode === 'auto') {
    const lat = pos.lat ?? 49.8, lon = pos.lon ?? 19.0, s = sunTimes(lat, lon), now = Date.now();
    t = s.polar || (now > s.rise && now < s.set ? 'dzien' : 'noc');
  }
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name=theme-color]').content = t === 'dzien' ? '#ffffff' : '#000000';
}
setInterval(applyTheme, 60000);

/* ---------- pozycja: GPS telefonu (także w tle) albo GPS radia Wio — patrz gps.js ---------- */
gps.on('fix', (p) => {
  if (demo.on) return;
  setMyPos({ lat: p.lat, lon: p.lon, alt: p.alt || 0, acc: p.acc, src: p.src, bat: battPct() ?? phoneBatt });
});
gps.on('change', () => { if (screen === 'ustawienia' || dtab === 'ustawienia') render(); });
let phoneBatt = null;
navigator.getBattery?.().then((b) => { const f = () => { phoneBatt = Math.round(b.level * 100); }; f(); b.addEventListener('levelchange', f); });

/* kompas */
let heading = null;
function onOrient(e) {
  if (e.webkitCompassHeading != null) heading = e.webkitCompassHeading;
  else if (e.absolute && e.alpha != null) heading = 360 - e.alpha;
  if (screen === 'punkt') drawCompass();
}
window.addEventListener('deviceorientationabsolute', onOrient);
window.addEventListener('deviceorientation', onOrient);

/* ---------- komunikaty ---------- */
let toastT = 0;
function toast(text, ms = 4000) {
  const t = $('toast'); t.textContent = text; t.classList.remove('hidden');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), ms);
  navigator.vibrate?.([200, 100, 200]);
}
sar.on('alert', (t) => { if (!A.mySos) toast(t); });
sar.on('sos', (m) => { toast(`SOS: ${label(m.id)}`, 10000); navigator.vibrate?.([500, 200, 500, 200, 500]); });


/* ---------- ikony (obrys 24×24, jak na makiecie) ---------- */
const IC = {
  map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14"/>', msg: '<path d="M4 5h16v11H8l-4 4V5z"/>',
  pin: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', me: '<circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  layers: '<path d="M12 3 2 8l10 5 10-5-10-5z"/><path d="M2 13l10 5 10-5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>', route: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.5 6H16a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h7.5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  warn: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17v.5"/>',
  [REPORT.SECTOR_DONE]: '<path d="M4 20V9l8-5 8 5v11"/><path d="M9 20v-6h6v6"/>',
  [REPORT.NO_ACCESS]: '<path d="M5 12l5 5 9-11"/>',
  [REPORT.CLUE]: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  [REPORT.NEED_HELP]: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M19 8v6M16 11h6"/>',
  [REPORT.CALL_ME]: '<path d="M3 13h13l3-4h2v8h-2"/><circle cx="7" cy="17" r="2"/><circle cx="16" cy="17" r="2"/>',
  [REPORT.LOW_BATT]: '<rect x="2" y="7" width="18" height="10" rx="2"/><path d="M22 11v2M6 11v2"/>',
};
const svg = (p) => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const batTxt = (b) => (b == null ? '—' : Math.round(b) + '%');
const hhmm = (ts) => new Date(ts).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
const shortAgo = (ms) => (ms < 60e3 ? Math.max(1, Math.round(ms / 1000)) + ' s' : ms < 3600e3 ? Math.round(ms / 60e3) + ' min' : Math.round(ms / 3600e3) + ' h');
const heardTxt = (m) => (m.heard ? shortAgo(silentFor(m)) : '—');
const isSilent = (m) => m.heard && silentFor(m) > 3 * 60e3;
const fmtClock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((v) => String(v).padStart(2, '0')).join(':'); };
const hopTxt = (n) => (n == null ? '' : n === 1 ? '1 hop' : n + (n < 5 ? ' hopy' : ' hopów'));
const secName = (no) => 'S-' + String(no).padStart(2, '0');
/* kolory statusów sektora: 0 do przeszukania, 1 do ponownego, 2 przeszukany, 3 nad wodą, 4 dron, 5 zakaz, 6 w trakcie */
const SEC_VAR = ['--red', '--warn', '--ok', '--blue', '--blue', '--bord2', '--acc'];
const SEC_CLS = ['bad', 'warn', 'ok', '', '', '', 'acc'];
const cssv = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const secCol = (st) => cssv(SEC_VAR[st] || '--red');
const radioName = () => (demo.on ? 'Demo' : S.connected ? (ble.device?.name || 'Radio').replace(/^MeshCore-?/i, '') || 'Radio' : 'Radio');

function holdButton(el, ms, fn) {
  const fill = document.createElement('div'); fill.className = 'fill'; el.classList.add('hold'); el.prepend(fill);
  let t = 0, start = 0, raf = 0;
  const stop = () => { clearTimeout(t); cancelAnimationFrame(raf); fill.style.width = '0'; };
  const step = () => { fill.style.width = Math.min(100, ((Date.now() - start) / ms) * 100) + '%'; raf = requestAnimationFrame(step); };
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); start = Date.now(); step(); t = setTimeout(() => { stop(); fn(); }, ms); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => el.addEventListener(ev, stop));
}

/* ---------- nawigacja ---------- */
const TABS_R = [['mapa', 'Mapa', IC.map], ['meldunki', 'Meldunki', IC.msg], ['punkt', 'Punkty', IC.pin], ['start', 'Menu', IC.menu]];
const DTABS = [['wywiad', 'Wywiad'], ['mapa', 'Mapa'], ['zespoly', 'Zespoły'], ['sektory', 'Sektory'], ['pokrycie', 'Pokrycie'], ['warunki', 'Warunki']];
function go(s) { if (me.isCmd) { dtab = s; store.set('dtab', s); } else { screen = s; store.set('screen', s); } destroyMap(); render(true); }
function renderTabs() {
  // pasek dolny tylko na mapie ratownika (podstrony mają przycisk „wstecz”, jak na makiecie)
  if (me.isCmd) { tabsEl.classList.add('hidden'); return; }
  tabsEl.classList.remove('hidden');
  tabsEl.innerHTML = TABS_R.map(([k, n, ic]) => `<button data-go="${k}" class="${k === screen || (k === 'start' && ['ustawienia', 'slady'].includes(screen)) ? 'on' : ''}">${svg(ic)}${n}</button>`).join('');
}
tabsEl.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });
const subHeader = (title, sub, to = null) => `<div class="hdr">${to ? `<button class="back" data-go="${to}" aria-label="Wróć">${svg(IC.back)}</button>` : ''}<div class="col"><div class="t20">${title}</div>${sub ? `<div class="t12 muted">${sub}</div>` : ''}</div></div>`;

/* ---------- mapa (wspólna) ---------- */
let map = null, layers = null, drawPts = null, mapLayers = {}, selSector = null;
function destroyMap() { if (map) { map.remove(); map = null; layers = null; mapLayers = {}; fittedSector = null; fittedAll = 0; } }
function ensureMap(el) {
  if (map) return;
  const c = A.action ? [A.action.baseLat, A.action.baseLon] : pos.lat != null ? [pos.lat, pos.lon] : [49.8, 19.05];
  map = L.map(el, { zoomControl: false, attributionControl: false }).setView(c, me.isCmd ? 15 : 16);
  applyLayers(map, mapLayers);
  layers = L.layerGroup().addTo(map);
  map.on('click', (e) => {
    if (drawPts && drawPts.length < 5) { drawPts.push({ lat: e.latlng.lat, lon: e.latlng.lng }); updateMap(); renderSide(); }
    else if (me.isCmd && dtab === 'wywiad') { wyw.lkp = { lat: e.latlng.lat, lon: e.latlng.lng }; store.set('wywiad', wyw); updateMap(); }
  });
  if (!me.isCmd && pos.lat != null && !A.action) map.setView([pos.lat, pos.lon], 16);
}
/* wybór podkładu i nakładek (arkusz na dole ekranu) */
function layerSheet() {
  const cfg = mapCfg(), key = mapyKey();
  const el = document.createElement('div'); el.id = 'sheet';
  const draw = () => {
    const c = mapCfg();
    el.innerHTML = `<div class="sheetbox"><div class="row between"><div class="t17">Mapa</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
      <div class="sec">Podkład</div><div class="grid2" style="gap:8px">${Object.entries(BASES).map(([k, b]) => `<button class="stbtn ${c.base === k ? 'on' : ''}" style="font-size:13px" data-base="${k}" ${b.needsKey && !key ? 'disabled title="wpisz klucz w Ustawieniach"' : ''}>${b.name}${b.needsKey && !key ? ' (klucz)' : ''}</button>`).join('')}</div>
      <div class="sec">Nakładki</div><div class="grid2" style="gap:8px">${Object.entries(OVERLAYS).map(([k, o]) => `<button class="stbtn ${(c.over || []).includes(k) ? 'on' : ''}" style="font-size:13px" data-over="${k}">${o.name}</button>`).join('')}</div>
      <div class="t12 muted">GUGiK, OpenStreetMap, OpenTopoMap, RainViewer, Seznam (Mapy.com). Obejrzane kafelki zostają w telefonie i działają bez zasięgu.</div></div>`;
    el.querySelector('[data-x]').onclick = () => el.remove();
    el.querySelectorAll('[data-base]').forEach((b) => (b.onclick = () => { const x = mapCfg(); x.base = b.dataset.base; setMapCfg(x); if (map) applyLayers(map, mapLayers); draw(); }));
    el.querySelectorAll('[data-over]').forEach((b) => (b.onclick = () => { const x = mapCfg(); const o = new Set(x.over || []); o.has(b.dataset.over) ? o.delete(b.dataset.over) : o.add(b.dataset.over); x.over = [...o]; setMapCfg(x); if (map) applyLayers(map, mapLayers); draw(); }));
  };
  el.onclick = (e) => { if (e.target === el) el.remove(); };
  draw(); document.body.appendChild(el); void cfg;
}

/* potwierdzenie przycisków meldunków i statusów (łatwo nacisnąć przypadkiem); znika po 3 s */
function confirmAct(label, fn, danger = false) {
  document.getElementById('confirm')?.remove();
  const el = document.createElement('div'); el.id = 'confirm';
  el.innerHTML = `<div class="confbox"><div class="t13 muted">Wysłać do dowódcy?</div><div class="t20" style="text-align:center">${esc(label)}</div>
    <button class="btn ${danger ? 'sos' : 'acc'} big" style="width:100%;font-size:18px" data-ok>POTWIERDŹ</button>
    <button class="btn small" style="width:100%" data-no>Anuluj</button><div class="confbar"><div></div></div></div>`;
  const close = () => { clearTimeout(t); el.remove(); };
  const t = setTimeout(close, 3000);
  el.querySelector('[data-ok]').onclick = () => { close(); fn(); };
  el.querySelector('[data-no]').onclick = close;
  el.onclick = (e) => { if (e.target === el) close(); };
  document.body.appendChild(el);
  requestAnimationFrame(() => { el.querySelector('.confbar > div').style.width = '0%'; });
}
const tip = (layer, text, cls = 'ml', dir = 'right', off = [8, 0]) => layer.bindTooltip(text, { permanent: true, direction: dir, offset: off, className: cls });
function meIcon() {
  const c = cssv('--me'), rot = heading == null ? null : heading;
  return L.divIcon({ className: '', iconSize: [44, 44], iconAnchor: [22, 22], html: `<svg width="44" height="44" viewBox="0 0 44 44"><circle cx="22" cy="22" r="16" fill="${c}" opacity=".25"/>${rot == null ? '' : `<path d="M22 3 L27 12 L17 12 Z" fill="${c}" transform="rotate(${rot} 22 22)"/>`}<circle cx="22" cy="22" r="8" fill="${c}" stroke="${cssv('--bg')}" stroke-width="3"/></svg>` });
}
const carIcon = () => L.divIcon({ className: '', iconSize: [28, 20], iconAnchor: [14, 10], html: `<svg width="28" height="20"><rect x="1" y="1" width="26" height="18" rx="4" fill="${cssv('--acc')}"/><rect x="5" y="6" width="18" height="8" rx="2" fill="${cssv('--bg')}"/></svg>` });
function drawSectors(mine) {
  for (const s of A.sectors.values()) {
    if (!s.points || s.points.length < 3) continue;
    const col = secCol(s.status), dashed = [0, 1, 6].includes(s.status);
    const isMine = mine && s.no === A.mySector, sel = me.isCmd && selSector === s.no;
    const pg = L.polygon(s.points.map((p) => [p.lat, p.lon]), { color: sel ? cssv('--text') : col, weight: sel ? 3 : 2, dashArray: dashed ? '7 6' : null, fillColor: col, fillOpacity: s.status === 5 ? 0.35 : 0.13 }).addTo(layers);
    if (me.isCmd) {
      pg.on('click', (e) => { if (dtab === 'sektory' && !drawPts) { L.DomEvent.stop(e); selSector = s.no; edit = null; render(true); } });
      tip(pg, `${secName(s.no)}${s.pct ? ' · ' + s.pct + '%' : ''}`, 'mlbox', 'center', [0, 0]);
    } else if (isMine) {
      const top = s.points.reduce((a, p) => (p.lat > a.lat ? p : a), s.points[0]);
      tip(L.circleMarker([top.lat, top.lon], { radius: 0, opacity: 0 }).addTo(layers), `SEKTOR ${s.no} · ${(SECTOR_STATUS[s.status] || '').toUpperCase()}`, `ml ${SEC_CLS[s.status] || 'bad'}`, 'top', [0, -6]);
    }
  }
}
function drawMembers() {
  const ok = cssv('--ok'), warn = cssv('--warn'), sosC = cssv('--sos'), bg = cssv('--bg');
  for (const m of A.members.values()) {
    if (m.lat == null) continue;
    const mine = m.id === me.id;
    if (mine && !me.isCmd) continue; // ja: osobny znacznik
    if (m.id === 0) { tip(L.marker([m.lat, m.lon], { icon: carIcon() }).addTo(layers), me.isCmd ? 'Wóz (Ty)' : 'Wóz', 'ml acc', 'bottom', [0, 10]); continue; }
    const silent = isSilent(m);
    const col = m.sos ? sosC : silent ? warn : ok;
    if (m.sos) L.circleMarker([m.lat, m.lon], { radius: 14, color: sosC, weight: 3, fill: false }).addTo(layers);
    const mk = L.circleMarker([m.lat, m.lon], { radius: 7, color: bg, weight: 2, fillColor: col, fillOpacity: 1 }).addTo(layers);
    tip(mk, `${esc(label(m.id))}${m.sos ? ' · SOS' : silent ? ' · ' + heardTxt(m) : ''}`, `ml ${m.sos ? 'bad' : silent ? 'warn' : ''}`);
  }
}
function drawMe() {
  if (pos.lat == null) return;
  const t = (A.members.get(me.id) || {}).track || [];
  if (t.length > 1) {
    const ll = t.map((x) => [x[0], x[1]]), c = cssv('--track');
    L.polyline(ll, { color: c, weight: 16, opacity: 0.22, lineCap: 'round', lineJoin: 'round' }).addTo(layers);
    L.polyline(ll, { color: c, weight: 3, dashArray: '6 7' }).addTo(layers);
  }
  L.marker([pos.lat, pos.lon], { icon: meIcon(), interactive: false }).addTo(layers);
}
function drawClues() {
  const acc = cssv('--acc');
  for (const e of A.log) if ((e.code === REPORT.CLUE || e.code === REPORT.NO_ACCESS || e.code === REPORT.FOUND) && e.lat != null)
    L.circleMarker([e.lat, e.lon], { radius: 6, color: acc, weight: 3, fillColor: cssv('--bg'), fillOpacity: 1 }).addTo(layers).bindTooltip(esc(e.text), { className: 'mlbox' });
}
function updateMap() {
  if (!map) return;
  layers.clearLayers();
  if (me.isCmd && dtab === 'wywiad') return drawLkp();
  if (me.isCmd && dtab === 'pokrycie') return drawCoverage();
  drawSectors(!me.isCmd);
  if (me.isCmd) for (const m of A.members.values()) if (m.id && m.track.length > 1) L.polyline(m.track.map((x) => [x[0], x[1]]), { color: cssv('--muted'), weight: 10, opacity: 0.28, lineCap: 'round', lineJoin: 'round' }).addTo(layers);
  if (!me.isCmd) { // ślady innych ratowników: cienkie i przygaszone, własny zespół wyraźniej
    const mine = TEAMS[me.team] || [], c = cssv('--muted');
    for (const m of A.members.values()) if (m.id && m.id !== me.id && m.track.length > 1) {
      const own = mine.includes(m.id);
      L.polyline(m.track.map((x) => [x[0], x[1]]), { color: c, weight: own ? 3 : 2, opacity: own ? 0.6 : 0.3, dashArray: own ? null : '4 6', lineJoin: 'round' }).addTo(layers);
    }
  }
  if (drawPts && drawPts.length) {
    const c = cssv('--text');
    L.polygon(drawPts.map((p) => [p.lat, p.lon]), { color: c, weight: 2, fillColor: cssv('--red'), fillOpacity: 0.15 }).addTo(layers);
    drawPts.forEach((p) => L.circleMarker([p.lat, p.lon], { radius: 7, color: '#fff', weight: 3, fillColor: cssv('--red'), fillOpacity: 1 }).addTo(layers));
  }
  drawMembers(); drawClues();
  if (!me.isCmd) { drawMe(); fitMySector(); } else fitAll();
}
let fittedAll = 0;
function fitAll() { // dowódca: pokaż sektory i ludzi (gdy pojawi się coś nowego do pokazania)
  const pts = [];
  for (const s of A.sectors.values()) (s.points || []).forEach((p) => pts.push([p.lat, p.lon]));
  for (const m of A.members.values()) if (m.lat != null) pts.push([m.lat, m.lon]);
  const key = A.sectors.size * 100 + A.members.size;
  if (pts.length < 2 || key === fittedAll || drawPts) return;
  fittedAll = key;
  map.fitBounds(L.latLngBounds(pts), { padding: [60, 60], maxZoom: 17 });
}
let fittedSector = null;
function fitMySector() { // po przydziale sektora pokaż go w całości (raz)
  const s = A.mySector && A.sectors.get(A.mySector);
  if (!s || !s.points || s.points.length < 3 || fittedSector === s.no) return;
  fittedSector = s.no;
  const b = L.latLngBounds(s.points.map((p) => [p.lat, p.lon]));
  if (pos.lat != null) b.extend([pos.lat, pos.lon]);
  map.fitBounds(b, { paddingTopLeft: [20, 130], paddingBottomRight: [70, 190] });
}
function centerMe() { if (map && pos.lat != null) map.setView([pos.lat, pos.lon], Math.max(map.getZoom(), 16)); }

/* ---------- ekrany: ratownik ---------- */
function carChip() {
  // „Wóz 12 s · 7,5 dB”: czas od ostatniego kontaktu z wozem (ramka SAR albo odpowiedź przekaźnika) i SNR, z jakim słyszymy wóz
  const cm = A.members.get(0);
  const heard = Math.max(cm && cm.heard ? cm.heard : 0, C.lastOk || 0);
  if (!heard) return `<span class="chip"><span class="d"></span>Wóz —${C.rpt ? '' : ''}</span>`;
  const a = Date.now() - heard, snr = C.last && C.last.ok ? C.last.snrDown : null;
  const cls = a > 300e3 ? 'bad' : a > 120e3 ? 'warn' : snr != null && snr < -7 ? 'warn' : 'ok';
  return `<span class="chip ${cls}"><span class="d"></span>Wóz ${shortAgo(a)}${snr != null ? ' · ' + fmtDb(snr) + ' dB' : ''}</span>`;
}
const noiseTxt = () => (C.noise != null ? String(C.noise).replace('-', '−') + ' dBm' : '—');
function myTeamLine() {
  const ids = TEAMS[me.team] || [];
  const nav = ids[0] === me.id ? 'Ty (nawigator)' : 'Ty';
  const others = ids.filter((i) => i !== me.id).map((i) => label(i));
  return [nav, ...others].join(', ');
}
function scrMapaR() {
  const act = A.action, sec = A.mySector ? A.sectors.get(A.mySector) : null;
  const head = act
    ? `<div class="col"><div class="t12 muted">Akcja aktywna · <span data-clock="${act.startedAt}">${fmtClock(Date.now() - act.startedAt)}</span></div><div class="t17">${esc(act.name)}</div></div>`
    : `<div class="col"><div class="t12 muted">${A.offered ? 'Nowa akcja od dowódcy' : 'Brak akcji'}</div><div class="t17">${A.offered ? esc(A.offered.name) : 'Menu → dołącz do akcji'}</div></div>`;
  const bat = battPct() ?? pos.bat ?? phoneBatt;
  const net = demo.on ? 'Tryb · <b>DEMO</b>' : S.connected ? `Sieć · <b>${S.self?.sf ? 'SF' + S.self.sf : 'OK'}</b>` : 'Radio · <b>brak</b>';
  const status = REPORT_LABEL[A.myStatus] || 'W gotowości';
  const pct = sec && sec.pct ? sec.pct : 0;
  return `<div class="screen">
    <div class="mapfull"><div id="map" class="map"></div></div>
    <div class="ov-top">
      <div class="card row between" style="padding:12px 14px;flex-direction:row;align-items:center">${head}${carChip()}</div>
      <div class="row"><div class="pill">${esc(radioName())} · <b>${batTxt(bat)}</b></div><div class="pill">Szum · <b>${demo.on ? "−112" : C.noise != null ? String(C.noise).replace("-", "−") : "—"}</b></div><div class="pill">${pos.src === 'wio' ? 'GPS Wio' : 'GPS'} · <b>${pos.acc != null ? '±' + Math.round(pos.acc) + ' m' : '—'}</b></div></div>
    </div>
    <div class="ov-right"><button class="ibtn" id="meBtn" aria-label="Centruj na mnie">${svg(IC.me)}</button><button class="ibtn" data-layers aria-label="Warstwy mapy">${svg(IC.layers)}</button></div>
    <div class="ov-bottom">
      <div class="row between"><div class="col"><div class="t16">${esc(me.team)} · ${A.myStatus === REPORT.ST_SEARCHING && A.mySector ? 'Sprawdzanie sektora ' + A.mySector : esc(status) + (A.mySector ? ' · sektor ' + A.mySector : '')}</div><div class="t12 muted">${esc(myTeamLine())}${sec ? ' · pokrycie ' + pct + '%' : ''}</div></div>${sec ? `<div class="prog"><div style="width:${pct}%"></div></div>` : ''}</div>
      <div class="row" style="align-items:stretch">
        <button class="btn tint grow" data-rep="${REPORT.CLUE}">Ślad</button>
        <button class="btn tint grow" data-rep="${REPORT.NEED_HELP}">Wsparcie</button>
        <button class="btn dark grow" data-go="meldunki">Meldunek…</button>
        <button class="btn sos" id="sosBtn" style="width:64px;padding:0" aria-label="SOS – przytrzymaj 2 s">SOS</button>
      </div>
    </div>
  </div>`;
}
function scrMeldunki() {
  const st = [REPORT.ST_READY, REPORT.ST_SEARCHING, REPORT.ST_RETURN, REPORT.ST_DONE];
  const mine = A.log.filter((e) => e.id === me.id && (e.kind === 'meldunek' || e.kind === 'status')).slice(-6).reverse();
  const ackTxt = (e) => (e.ack === 'dowódca' || e.ack === 'przyjęte' ? '<span class="ok t13" style="font-weight:700">✓ Dowódca</span>' : e.ack === 'brak potwierdzenia' ? '<span class="bad t13" style="font-weight:700">Brak ACK</span>' : '<span class="warn t13" style="font-weight:700">Czeka na ACK</span>');
  return `${subHeader('Meldunek', `Do dowódcy · pozycja dołączona${pos.acc != null ? ' ±' + Math.round(pos.acc) + ' m' : ''}`)}
  <div class="scroll"><div class="pad">
    <div class="sec">Status zespołu ${esc(me.team)}</div>
    <div class="grid4">${st.map((c) => `<button class="stbtn ${A.myStatus === c ? 'on' : ''}" data-st="${c}">${REPORT_LABEL[c]}</button>`).join('')}</div>
    <button class="found" data-rep="${REPORT.FOUND}">ODNALEZIONO<span>pozycja idzie do dowódcy</span></button>
    <div class="grid2">${[REPORT.SECTOR_DONE, REPORT.NO_ACCESS, REPORT.CLUE, REPORT.NEED_HELP, REPORT.CALL_ME, REPORT.LOW_BATT].map((c) => `<button class="repbtn" data-rep="${c}">${svg(IC[c])}${REPORT_LABEL[c]}</button>`).join('')}</div>
    <label for="repText">Krótki opis (opcjonalnie, do 12 znaków)</label>
    <input id="repText" maxlength="24" placeholder="np. but, rozm. 42">
    <div class="sec" style="margin-top:6px">Ostatnie</div>
    <div class="list">${mine.map((e) => `<div class="item"><div class="col"><b>${esc(e.text)}</b><span class="s">${hhmm(e.ts)}</span></div>${ackTxt(e)}</div>`).join('') || '<div class="t13 muted">Brak meldunków</div>'}</div>
  </div></div>`;
}
let target = null;
function targets() {
  const t = [];
  const car = A.members.get(0), acc = cssv('--acc');
  if (car && car.lat != null) t.push({ key: 'w', name: 'Wóz dowódcy', sub: 'miejsce zbiórki', lat: car.lat, lon: car.lon, col: acc });
  else if (A.action) t.push({ key: 'w', name: 'Punkt bazowy akcji', sub: 'baza', lat: A.action.baseLat, lon: A.action.baseLon, col: acc });
  A.log.forEach((e, i) => { if ((e.code === REPORT.CLUE || e.code === REPORT.NO_ACCESS || e.code === REPORT.FOUND) && e.lat != null) t.push({ key: 'l' + i, name: e.text, sub: `${e.code === REPORT.NO_ACCESS ? 'niedostępne' : 'znalezisko'} · ${label(e.id)} · ${hhmm(e.ts)}`, lat: e.lat, lon: e.lon, col: e.code === REPORT.NO_ACCESS ? cssv('--muted') : cssv('--warn') }); });
  for (const m of A.members.values()) if (m.id && m.id !== me.id && m.lat != null) t.push({ key: 'm' + m.id, name: label(m.id), sub: m.sos ? 'SOS' : 'słyszany ' + heardTxt(m) + ' temu', lat: m.lat, lon: m.lon, col: m.sos ? cssv('--sos') : cssv('--ok') });
  return t;
}
function scrPunkt() {
  const t = targets();
  if (!target || !t.find((x) => x.key === target)) target = t[0] ? t[0].key : null;
  const cur = t.find((x) => x.key === target);
  const ticks = [0, 90, 180, 270].map((a) => `<line x1="100" y1="8" x2="100" y2="20" stroke="var(--muted)" stroke-width="2" transform="rotate(${a} 100 100)"/>`).join('');
  return `${subHeader('Prowadź do punktu', cur ? esc(cur.name) + ' · ' + esc(cur.sub) : 'Brak punktów')}
  <div class="scroll"><div class="pad">
    <div class="card" style="padding:18px 14px">
      <svg class="compass" viewBox="0 0 200 200" role="img" aria-label="Kierunek do celu"><circle cx="100" cy="100" r="92" fill="none" stroke="var(--bord)" stroke-width="2"/><circle cx="100" cy="100" r="70" fill="none" stroke="var(--bord)" stroke-width="1"/>${ticks}<g id="arrow"><path d="M100 34 L122 128 L100 110 L78 128 Z" fill="var(--acc)"/></g><circle cx="100" cy="100" r="6" fill="var(--text)"/></svg>
      <div class="nums"><div><b id="tgDist">—</b><span>odległość</span></div><div><b id="tgBrg">—</b><span>azymut</span></div></div>
      <div class="t13 muted" style="text-align:center" id="tgHint"></div>
    </div>
    <div class="sec">Punkty akcji</div>
    <div class="list">${t.map((x) => `<button class="item ${x.key === target ? 'sel' : ''}" data-tg="${x.key}"><span class="row" style="gap:12px;min-width:0"><span class="sq" style="background:${x.col}"></span><span class="col"><b>${esc(x.name)}</b><span class="s">${esc(x.sub)}</span></span></span><b>${pos.lat != null ? fmtDist(distBearing(pos, x).dist) : ''}</b></button>`).join('') || '<div class="t13 muted">Brak punktów</div>'}</div>
  </div></div>
  <div style="padding:12px 16px 16px"><button class="btn tint big" style="width:100%;font-size:16px" data-rep="${REPORT.CLUE}" data-text="punkt">Oznacz punkt w moim miejscu</button></div>`;
}
function drawCompass() {
  const t = targets().find((x) => x.key === target);
  if (!t || pos.lat == null || !$('arrow')) return;
  const { dist, bearing } = distBearing(pos, t);
  $('tgDist').textContent = fmtDist(dist); $('tgBrg').textContent = Math.round(bearing) + '°';
  const rot = heading == null ? bearing : bearing - heading;
  $('arrow').setAttribute('transform', `rotate(${rot} 100 100)`);
  $('tgHint').textContent = heading == null ? 'Brak kompasu — strzałka względem północy' : 'Kompas telefonu · trzymaj płasko';
}
function scrStart() {
  const bat = battPct() ?? pos.bat ?? phoneBatt;
  const car = A.members.get(0);
  const offer = A.offered && !A.action ? `<div class="card acc"><div class="sec" style="color:var(--acc)">Nowa akcja od dowódcy</div><div class="t20">${esc(A.offered.name)}</div><div class="t13 muted">Pozycja co ${A.offered.interval} s · Twój zespół: ${esc(me.team)}${(TEAMS[me.team] || [])[0] === me.id ? ' (nawigator)' : ''}</div><button class="btn acc big" id="joinBtn" style="font-size:17px">Dołącz do akcji</button></div>` : '';
  const action = A.action ? `<div class="card"><div class="sec">Akcja</div><div class="t17">${esc(A.action.name)}</div><div class="t13 muted">Start ${hhmm(A.action.startedAt)} · pozycja co ${A.action.interval} s</div><button class="btn small" id="endBtn">Opuść akcję</button></div>` : '';
  const android = window.Capacitor?.getPlatform?.() === 'android';
  return `<div class="scroll"><div class="pad" style="padding-top:16px">
    <div class="row between"><div class="t20" style="font-size:24px;font-weight:800">MeSAR</div><span class="t13 muted">${esc(label(me.id))} · ${esc(me.team === 'Z1' ? 'Zespół 1' : me.team === 'Z2' ? 'Zespół 2' : me.team)}</span></div>
    <div class="card"><div class="sec">Radio</div><div class="kv">
      <span>${esc(radioName())} <b class="${S.connected || demo.on ? 'ok' : 'bad'}">${demo.on ? 'demo' : S.connected ? 'połączony' : 'rozłączony'}</b></span><span>Bateria <b>${batTxt(bat)}</b></span>
      <span>Sieć <b>${S.self?.sf ? 'SF' + S.self.sf : '—'} · ${esc(channelCfg().name)}</b></span><span>GPS <b>${pos.acc != null ? '±' + Math.round(pos.acc) + ' m' : '—'}</b></span>
      <span>Pozycja z <b>${pos.src === 'wio' ? 'Wio' : 'telefonu'}</b></span><span>Szum <b>${noiseTxt()}</b></span>
      <span>Internet <b class="${NS.state === 'on' ? 'ok' : ''}">${NS.state === 'on' ? 'połączono' : netEnabled() ? 'brak' : 'wyłączony'}</b></span><span></span>
    </div>${carLinkLine()}</div>
    ${offer}${action}
    <button class="menuitem" data-go="mapa">${svg(IC.map)}MAPA</button>
    <button class="menuitem" data-go="slady">${svg(IC.route)}MOJE ŚLADY</button>
    <button class="menuitem" data-go="ustawienia">${svg(IC.gear)}USTAWIENIA</button>
  </div></div>
  ${android ? `<div style="padding:12px 16px 16px"><div class="banner">${svg(IC.warn).replace('<svg', '<svg width="18" height="18" style="fill:none;stroke:currentColor;stroke-width:2;flex:none"')}Android: wyłącz optymalizację baterii dla MeSAR, inaczej telefon zatrzyma śledzenie</div></div>` : ''}`;
}
function carLinkLine() {
  if (!C.rpt) return `<div class="t13 muted">Przekaźnik wozu: nie wybrano (Ustawienia → Przekaźnik wozu)</div>`;
  const l = C.last;
  if (!l) return `<div class="t13 muted">Przekaźnik wozu ${esc(C.rpt.name)}: jeszcze nie sprawdzano</div>`;
  if (!l.ok) return `<div class="t13 warn">Przekaźnik wozu ${esc(C.rpt.name)}: brak odpowiedzi ${hhmm(l.at)}${l.err ? ' · ' + esc(l.err) : ''}</div>`;
  return `<div class="t13">Wóz <b class="${snrClass(l.snrDown)}">↓ ${fmtDb(l.snrDown)} dB</b> · <b class="${snrClass(l.snrUp)}">↑ ${fmtDb(l.snrUp)} dB</b> · ${l.hops ? l.hops + ' hop · ' + l.ms + ' ms' : 'bezpośrednio'} · ${hhmm(l.at)}</div>`;
}
function scrSlady() {
  const t = (A.members.get(me.id) || {}).track || [];
  let d = 0; for (let i = 1; i < t.length; i++) d += distBearing({ lat: t[i - 1][0], lon: t[i - 1][1] }, { lat: t[i][0], lon: t[i][1] }).dist;
  return `${subHeader('Moje ślady', 'bieżąca akcja', 'start')}<div class="scroll"><div class="pad">
    <div class="card"><div class="kv"><span>Punkty śladu <b>${t.length}</b></span><span>Długość <b>${fmtDist(d)}</b></span><span>Od <b>${t[0] ? hhmm(t[0][2]) : '—'}</b></span><span>Ostatni <b>${t.length ? hhmm(t[t.length - 1][2]) : '—'}</b></span></div></div>
    <button class="btn acc" id="gpxBtn" ${t.length > 1 ? '' : 'disabled'}>Zapisz mój ślad (GPX)</button>
    <div class="t13 muted">Plik GPX otworzysz w mapach (np. Locus, OsmAnd, Mapy.com) albo wyślesz dowódcy. Przez radio idą tylko punkty co ${A.action ? A.action.interval : 60} s — w telefonie ślad jest gęstszy.</div>
  </div></div>`;
}

/* ---------- ustawienia (ratownik i dowódca) ---------- */
let scanList = [], rptList = null, offN = null;
tileCount().then((n) => { offN = n; });
ble.on('scan', (d) => { if (!scanList.find((x) => x.id === d.id)) { scanList.push(d); if (screen === 'ustawienia' || dtab === 'ustawienia') render(true); } });
function settingsBody() {
  const cfg = channelCfg();
  return `<div class="card"><div class="sec">Radio</div>
      <div class="t13 muted">${S.connected ? `Połączono: ${esc(ble.device?.name || '')}${S.self ? ' · ' + esc(S.self.name) : ''} · bateria ${batTxt(battPct())}` : demo.on ? 'Tryb demo (bez radia)' : 'Nie połączono'}</div>
      ${S.connected ? '<button class="btn small" id="discBtn">Rozłącz</button>' : `<div class="row">${ble.serialAvailable() ? '<button class="btn acc grow" id="usbBtn">Połącz przez USB</button>' : ''}<button class="btn ${ble.serialAvailable() ? '' : 'acc'} grow" id="connBtn">${ble.native ? 'Szukaj radia' : 'Bluetooth'}</button></div>`}
      ${scanList.map((d) => `<button class="item" data-dev="${esc(d.id)}"><b>${esc(d.name || d.id)}</b></button>`).join('')}
      <button class="btn small" id="demoBtn">${demo.on ? 'Wyłącz demo' : 'Tryb demo (bez radia)'}</button>
    </div>
    <div class="card"><div class="sec">Kim jestem</div>
      <div class="field"><label for="myId">Rola</label><select id="myId">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<option value="${i}" ${i === me.id ? 'selected' : ''}>${i === 0 ? 'Dowódca (wóz)' : 'Ratownik R' + i}</option>`).join('')}</select></div>
      <div class="field"><label for="myName">Kryptonim</label><input id="myName" value="${esc(roster()[me.id] || '')}"></div>
      ${me.isCmd ? '<button class="btn small" id="pinBtn">Zmień PIN dowódcy</button>' : ''}
      ${me.isCmd ? '' : `<div class="field"><label for="myTeam">Zespół</label><select id="myTeam">${['Z1', 'Z2'].map((z) => `<option ${z === me.team ? 'selected' : ''}>${z}</option>`).join('')}</select></div>`}
    </div>
    <div class="card"><div class="sec">Przekaźnik wozu</div>
      <div class="t13 muted">Repeater w wozie musi być zapisany w kontaktach radia. Aplikacja co minutę sprawdza go discovery (SNR w obie strony), a gdy jest dalej — trace po zapamiętanej trasie.</div>
      <div class="t13">${C.rpt ? `Wybrany: <b>${esc(C.rpt.name)}</b> <span class="muted">${esc(C.rpt.pk.slice(0, 8).toUpperCase())}</span>` : 'Nie wybrano'}</div>
      ${carLinkLine()}
      <div class="row"><button class="btn small grow" id="rptLoad" ${S.connected ? '' : 'disabled'}>${rptList ? 'Odśwież listę' : 'Wybierz z kontaktów radia'}</button>${C.rpt ? `<button class="btn small grow" id="rptPing" ${S.connected && !C.busy ? '' : 'disabled'}>${C.busy ? 'Sprawdzam…' : 'Sprawdź teraz'}</button>` : ''}</div>
      ${rptList ? (rptList.length ? `<div class="list">${rptList.map((c) => `<button class="item ${C.rpt && C.rpt.pk === c.pubKey ? 'sel' : ''}" data-rpt="${c.pubKey}"><span class="col"><b>${esc(c.name)}</b><span class="s">${c.pubKey.slice(0, 8).toUpperCase()} · ${c.outPathLen < 0 ? 'trasa nieznana' : c.outPathLen === 0 ? 'bezpośrednio' : (c.outPathLen & 63) + ' hop'}</span></span></button>`).join('')}</div>` : '<div class="t13 muted">Brak repeaterów w kontaktach radia — dodaj RPT wozu w MeshSpeed albo poczekaj na jego advert.</div>') : ''}
      ${C.rpt ? '<button class="btn small" id="rptClear">Usuń wybór</button>' : ''}
    </div>
    <div class="card"><div class="sec">Łącze internetowe</div>
      <div class="t13 muted">Drugie łącze obok radia: gdy jest zasięg komórkowy, ramki idą też przez internet (szyfrowane kluczem kanału akcji). ${me.isCmd ? 'Dowódca przekazuje ramki między radiem a internetem (most w wozie).' : ''}</div>
      <div class="t13">Stan: <b class="${NS.state === 'on' ? 'ok' : NS.state === 'off' ? '' : 'warn'}">${{ on: 'połączono', off: 'wyłączone', connecting: 'łączę…', reconnecting: 'łączę ponownie…', offline: 'brak internetu', 'brak serwera': 'brak adresu serwera' }[NS.state] || NS.state}</b>${NS.state === 'on' ? ` · w akcji online: ${NS.peers}` : ''}${NS.lastRx ? ' · ostatnia ramka ' + hhmm(NS.lastRx) : ''}</div>
      ${channelCfg().name.startsWith('#') ? '<div class="t12 warn">Kanał #hashtag: każdy, kto zna jego nazwę, odczyta ramki (radiem i internetem). Na akcje użyj kanału prywatnego z kluczem.</div>' : ''}
      <div class="field"><label for="netUrlIn">Adres serwera</label><div class="row"><input id="netUrlIn" value="${esc(store.get('netUrl', ''))}" placeholder="${esc(netUrl() || 'wss://api.<domena>')}"><button class="btn small" id="netSave">Zapisz</button></div></div>
      <button class="btn small ${netEnabled() ? '' : 'acc'}" id="netOnBtn">${netEnabled() ? 'Wyłącz łącze internetowe' : 'Włącz łącze internetowe'}</button>
    </div>
    <div class="card"><div class="sec">Kanał akcji</div><div class="t13 muted">${esc(cfg.name)} ${S.channelOk ? '· w radiu' : ''}</div>
      <div class="field"><label for="chName">Nazwa (#hashtag albo prywatny)</label><input id="chName" value="${esc(cfg.name)}"></div>
      <div class="field"><label for="chKey">Klucz (tylko kanał prywatny, 32 hex)</label><input id="chKey" placeholder="puste dla #hashtag"></div>
      <button class="btn small" id="chSave">Zapisz kanał</button></div>
    <div class="card"><div class="sec">Pozycja</div>
      <div class="grid4" style="grid-template-columns:repeat(3,minmax(0,1fr))">${[['auto', 'Auto'], ['wio', 'GPS Wio'], ['telefon', 'Telefon']].map(([k, n]) => `<button class="stbtn ${G.mode === k ? 'on' : ''}" style="font-size:13px" data-gps="${k}">${n}</button>`).join('')}</div>
      <div class="t13 muted">${esc(gpsStatus().text)}${G.bg ? ' · śledzenie w tle włączone' : ble.native ? '' : ' · w przeglądarce tylko z włączonym ekranem'}</div>
      <div class="t13 muted">${G.mode === 'telefon' ? 'Pozycja z telefonu. Działa w kieszeni, ale dokładność spada pod kurtką.' : 'GPS Wio jest dokładniejszy tylko z widokiem nieba: radio na zewnątrz – szelka plecaka albo ramię kurtki, antena w górę.'}</div>
      ${S.connected && G.mode !== 'telefon' && G.wioGpsOn === false ? '<button class="btn small acc" id="wioGpsOn">Włącz GPS w radiu</button>' : ''}
      ${G.err ? `<div class="t13 bad">${esc(G.err)}</div>${ble.native ? '<button class="btn small" id="gpsSettings">Ustawienia lokalizacji</button>' : ''}` : ''}
    </div>
    <div class="card"><div class="sec">Mapy</div>
      <div class="t13 muted">Podkład i nakładki wybierasz przyciskiem warstw na mapie. Obejrzane kafelki zostają w telefonie (teraz: ${offN == null ? '…' : offN}).</div>
      <div class="field"><label>Pobierz obszar akcji offline (topograficzna, orto, cieniowanie GUGiK)</label><div class="row"><select id="offR" style="width:40%"><option value="1">1 km</option><option value="2" selected>2 km</option><option value="3">3 km</option><option value="5">5 km</option></select><button class="btn small grow" id="offGet">Pobierz (~${estimateTiles(2, OFFLINE_KEYS)} kafelków)</button></div></div>
      <div class="t12 muted">Pobieraj na Wi-Fi przed wyjazdem albo w wozie. OpenStreetMap i Mapy.com nie pozwalają pobierać obszarów — tylko to, co obejrzysz.</div>
      <div class="field"><label for="mapyKey">Klucz API Mapy.com (mapa turystyczna, opcjonalnie)</label><div class="row"><input id="mapyKey" value="${esc(mapyKey())}" placeholder="z developer.mapy.com"><button class="btn small" id="mapyKeySave">Zapisz</button></div></div>
      <button class="btn small" id="offClear">Usuń zapisane mapy</button>
    </div>
    <div class="card"><div class="sec">Wygląd</div><div class="grid4" style="grid-template-columns:repeat(3,minmax(0,1fr))">${[['auto', 'Auto (słońce)'], ['noc', 'Noc'], ['dzien', 'Dzień']].map(([k, n]) => `<button class="stbtn ${store.get('theme', 'auto') === k ? 'on' : ''}" style="font-size:13px" data-thm="${k}">${n}</button>`).join('')}</div></div>
    <div class="t12 muted">MeSAR MVP · protokół 0.1 · transport tekstowy kanału</div>`;
}
function scrUstawienia() { return `${subHeader('Ustawienia', '', 'start')}<div class="scroll"><div class="pad">${settingsBody()}</div></div>`; }

/* ---------- dowódca: wspólny nagłówek ---------- */
const DSUB = { warunki: 'pogoda IMGW, słońce, ostrzeżenia', wywiad: 'przygotowanie akcji', zespoly: 'zespoły i sektory', sektory: 'rysowanie sektora', pokrycie: 'pokrycie terenu ze śladów', ustawienia: 'ustawienia' };
function dHeader() {
  const act = A.action;
  const sub = dtab === 'mapa' && act ? `<span data-clock="${act.startedAt}">${fmtClock(Date.now() - act.startedAt)}</span> · ${S.self?.sf ? 'SF' + S.self.sf : 'SF6'} · ${esc(channelCfg().name)} · tryb akcji` : act && dtab !== 'wywiad' ? DSUB[dtab] || '' : DSUB[dtab] || 'brak akcji';
  const radio = demo.on ? '<span class="chip acc">DEMO</span>' : S.connected ? `<span class="chip ${S.channelOk ? 'ok' : 'warn'}"><span class="d"></span>${S.channelOk ? 'Radio · kanał OK' : 'Radio · brak kanału'}</span>` : '<span class="chip bad"><span class="d"></span>Radio rozłączone</span>';
  const noise = S.connected && C.noise != null ? `<span class="chip">Szum ${noiseTxt()}</span>` : '';
  const inet = netEnabled() ? `<span class="chip ${NS.state === 'on' ? 'ok' : 'warn'}"><span class="d"></span>${NS.state === 'on' ? 'Internet' + (NS.peers ? ' · ' + NS.peers : '') : 'Internet —'}</span>` : '';
  return `<div class="dhead"><div class="row" style="gap:14px;min-width:0"><h1>${act ? esc(act.name) : '[Nazwa akcji]'}</h1><span class="t13 muted" style="white-space:nowrap">${sub}</span></div>
    <div class="row">${noise}${inet}${radio}<button class="ibtn" data-go="ustawienia" aria-label="Ustawienia">${svg(IC.gear)}</button><button class="btn small" id="sf9Btn" style="min-height:44px">Tryb awaryjny SF9</button><button class="btn acc small" id="apelBtn" style="min-height:44px;min-width:80px">Apel</button></div></div>
    <div class="dtabs">${DTABS.map(([k, n]) => `<button data-go="${k}" class="${dtab === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
}

/* ---------- dowódca: Wywiad ---------- */
const wyw = store.get('wywiad', { profile: 'senior' });
const PROFILES = [['senior', 'Senior / demencja'], ['dziecko', 'Dziecko'], ['turysta', 'Grzybiarz / turysta'], ['kryzys', 'Osoba w kryzysie'], ['inny', 'Inny']];
const wf = (k, lbl, ph) => `<div class="field"><label for="w_${k}">${lbl}</label><input id="w_${k}" data-w="${k}" value="${esc(wyw[k] || '')}" placeholder="${ph}"></div>`;
function scrWywiad() {
  const obsada = Object.entries(TEAMS).map(([t, ids]) => `${t}: ${ids.map((i, n) => esc(label(i)) + (n === 0 ? ' (nawigator)' : '')).join(', ')}`).join('<br>');
  return `${dHeader()}<div class="dgrid c3">
    <div class="card"><div class="sec">Osoba zaginiona</div>
      <div class="row" style="align-items:flex-end">${wf('kto', 'Imię lub kryptonim', 'np. Pan Jan').replace('class="field"', 'class="field grow"')}${wf('wiek', 'Wiek', 'np. 78').replace('class="field"', 'class="field" style="width:40%"')}</div>
      ${wf('ubior', 'Ubiór i wygląd', 'kurtka czerwona, czapka, laska')}${wf('zdrowie', 'Zdrowie, leki, ograniczenia', 'np. demencja, cukrzyca')}${wf('tel', 'Telefon zaginionego', 'przekazać Policji (lokalizacja)')}
      <div class="sec" style="margin-top:4px">Profil</div>
      <div class="row" style="flex-wrap:wrap">${PROFILES.map(([k, n]) => `<button class="chipsel ${wyw.profile === k ? 'on' : ''}" data-prof="${k}">${n}</button>`).join('')}</div>
    </div>
    <div class="card"><div class="sec">Ostatnie znane miejsce</div>
      <div style="height:260px;border-radius:14px;overflow:hidden;position:relative"><div id="map" class="map"></div><div style="position:absolute;left:10px;bottom:10px;z-index:600" class="chip">${wyw.lkp ? 'Kręgi: promienie z profilu (do ustalenia z OSP)' : 'Dotknij mapy, by wskazać miejsce'}</div></div>
      <div class="row">${wf('kiedy', 'Kiedy widziany', 'dziś 08:30').replace('class="field"', 'class="field grow"')}${wf('ktoWidzial', 'Kto widział', 'sąsiadka').replace('class="field"', 'class="field grow"')}</div>
      ${wf('kierunek', 'Kierunek / cel wyjścia', 'do lasu na grzyby')}
    </div>
    <div class="card"><div class="sec">Zgłoszenie i start</div>
      ${wf('zglaszajacy', 'Zgłaszający', 'imię, telefon')}${wf('swd', 'Nr zdarzenia / SWD', 'z dyspozytorni')}
      <div class="sec" style="margin-top:4px">Obsada</div><div class="t13" style="line-height:1.7">${obsada}<br>Dowódca: wóz, companion</div>
      <div style="flex:1"></div>
      ${A.action ? `<div class="note-ok">Akcja „${esc(A.action.name)}” trwa od ${hhmm(A.action.startedAt)}.</div><button class="btn big" data-go="mapa">Przejdź do mapy</button>`
        : `<div class="row"><div class="field grow"><label for="acName">Nazwa akcji</label><input id="acName" placeholder="[Nazwa akcji]" value="${esc(wyw.nazwa || '')}"></div><div class="field" style="width:34%"><label for="acIv">Pozycja co</label><select id="acIv"><option value="30">30 s</option><option value="60" selected>60 s</option><option value="120">120 s</option></select></div></div>
        <div class="t12 muted">Dane osobowe usuwane po zamknięciu akcji. Do radiów idzie tylko punkt bazowy${wyw.lkp ? ' (ostatnie znane miejsce)' : ' (pozycja wozu)'} i numer akcji.</div>
        <button class="btn acc big" id="startBtn" style="font-size:17px">Utwórz akcję i wyślij do zespołów</button>`}
    </div></div>`;
}
const LKP_R = { senior: [800, 1600], dziecko: [500, 1000], turysta: [1500, 3000], kryzys: [1000, 2000], inny: [1000, 2000] };
function drawLkp() {
  if (!wyw.lkp) return;
  const p = [wyw.lkp.lat, wyw.lkp.lon], acc = cssv('--acc');
  const [r1, r2] = LKP_R[wyw.profile] || LKP_R.inny;
  L.circle(p, { radius: r2, color: acc, weight: 1.5, dashArray: '6 6', fill: false }).addTo(layers);
  L.circle(p, { radius: r1, color: acc, weight: 2, dashArray: '6 6', fillColor: acc, fillOpacity: 0.1 }).addTo(layers);
  L.circleMarker(p, { radius: 10, color: '#fff', weight: 3, fillColor: cssv('--red'), fillOpacity: 1 }).addTo(layers);
  if (!drawLkp.fit) { drawLkp.fit = true; map.fitBounds(L.circle(p, { radius: r2 }).addTo(layers).getBounds()); }
}

/* ---------- dowódca: Mapa ---------- */
function obsadaItem(m) {
  const sec = m.sector ? ` · sektor ${secName(m.sector)}` : '';
  if (m.sos) return `<div class="ditem sos"><div class="col"><b>${esc(label(m.id))} · SOS</b><span class="s">${esc((SOS_REASON[m.sos.reason] || 'SOS').toLowerCase())} · ${shortAgo(Date.now() - m.sos.since)} temu</span></div>${m.sos.acked ? '<span class="t12 ok" style="font-weight:700">przyjęte</span>' : `<button class="btn sos small" style="font-size:13px;letter-spacing:0" data-ack="${m.id}:${m.sos.seq}">Przyjmij</button>`}</div>`;
  if (isSilent(m)) return `<div class="ditem warn"><div class="col"><b>${esc(label(m.id))}${sec}</b><span class="s">${heardTxt(m)} bez sygnału · ${batTxt(m.bat)}</span></div><span class="dot warn"></span></div>`;
  return `<div class="ditem"><div class="col"><b>${esc(label(m.id))}${sec}</b><span class="s">${m.heard ? heardTxt(m) : 'nie słyszany'} · ${batTxt(m.bat)}${m.hops != null ? ' · ' + hopTxt(m.hops) : ''}</span></div><span class="dot ${m.heard ? '' : 'off'}"></span></div>`;
}
function logItem(e) {
  const sosWait = e.kind === 'sos' && e.ack === 'czeka';
  return `<div class="ditem ${sosWait ? 'sos' : ''}" style="justify-content:flex-start"><div class="t13"><b>${hhmm(e.ts)}${e.id ? ' ' + esc(label(e.id)) : ''}</b> · ${esc(e.text)}</div>${sosWait && me.isCmd ? `<button class="btn sos small" style="margin-left:auto;font-size:12px;letter-spacing:0;min-height:34px" data-ack="${e.id}:${e.seq}">Przyjmij</button>` : ''}</div>`;
}
const secChips = () => [...A.sectors.values()].map((s) => `<span class="chip ${SEC_CLS[s.status] || ''}" style="${SEC_CLS[s.status] ? '' : `border-color:${secCol(s.status)}`}">${secName(s.no)} · ${(SECTOR_STATUS[s.status] || '').toLowerCase()}${s.pct ? ' · ' + s.pct + '%' : ''}</span>`).join('');
const apelTxt = (list) => (A.apel ? `Ostatni apel ${hhmm(A.apel.at)} · ${A.apel.replies.size}/${list.filter((m) => m.heard).length} odpowiedzi` : 'Apel: jeszcze nie było');
function scrMapaD() {
  const list = membersList().filter((m) => m.id !== 0);
  return `${dHeader()}<div class="dbody">
    <div class="dcol l"><div class="sec" id="obsN">Obsada · ${list.length}</div><div class="list" id="obsada">${list.map(obsadaItem).join('') || '<div class="t13 muted">Nikt jeszcze nie nadaje</div>'}</div>
      <div style="flex:1"></div><div class="t12 muted" id="apelInfo" style="border:1px dashed var(--bord);border-radius:12px;padding:10px 12px">${apelTxt(list)}</div></div>
    <div class="dmap"><div id="map" class="map"></div>
      <div class="chips" id="secChips">${secChips()}</div>
      <div style="position:absolute;right:12px;top:12px;z-index:601"><button class="ibtn" data-layers aria-label="Warstwy mapy">${svg(IC.layers)}</button></div>
      <div class="br"><span class="chip" id="airChip" style="border-radius:10px;padding:8px 12px">Kanał zajęty ${myAirPct().toFixed(1)}% · ostatnia godzina</span></div>
    </div>
    <div class="dcol r"><div class="sec">Dziennik</div><div class="list" id="dziennik">${A.log.slice(-40).reverse().map(logItem).join('') || '<div class="t13 muted">Pusto</div>'}</div>
      <div style="flex:1"></div>
      <label for="bcText">Wiadomość do wszystkich (do 12 znaków)</label>
      <div class="row"><input id="bcText" maxlength="24" placeholder="np. zbiórka przy wozie"><button class="btn acc small" id="bcBtn" style="min-height:48px">Wyślij</button></div>
      <div class="row"><button class="btn grow" data-report ${A.action ? '' : 'disabled'}>Raport + GPX</button><button class="btn grow" id="endBtn" ${A.action ? '' : 'disabled'}>Zakończ akcję</button></div>
    </div></div>`;
}

/* ---------- dowódca: Zespoły ---------- */
let assignFor = null;
function teamSector(t) { const mask = teamMask(t); return [...A.sectors.values()].find((s) => s.mask && (s.mask & mask) === mask) || null; }
function scrZespoly() {
  const rows = Object.entries(TEAMS).map(([t, ids]) => {
    const ms = ids.map((i) => A.members.get(i)).filter(Boolean);
    const nav = A.members.get(ids[0]);
    const sec = teamSector(t);
    const heard = ms.filter((m) => m.heard).map((m) => silentFor(m));
    const minAgo = heard.length ? Math.min(...heard) : null;
    const lastRep = A.log.filter((e) => ids.includes(e.id) && e.kind === 'meldunek').slice(-1)[0];
    const silentOne = ms.find(isSilent);
    const st = nav && nav.status ? REPORT_LABEL[nav.status] : 'W gotowości';
    const stCls = nav && nav.status === REPORT.ST_SEARCHING ? 'color:var(--acc)' : 'color:var(--ok-t)';
    const comment = silentOne ? `${label(silentOne.id)} bez sygnału` : lastRep ? `${lastRep.text.replace(/^Ślad \/ przedmiot /, '')} ${hhmm(lastRep.ts)}` : '—';
    const unassigned = [...A.sectors.values()];
    return `<tr><td><b>${t}</b><div class="t12 muted">pieszy</div></td><td>${sec ? `<span class="stag">${secName(sec.no)}</span>` : '—'}</td><td>${esc(label(ids[0]))}</td><td>${ids.map((i) => esc(label(i))).join(', ')}</td>
      <td style="font-weight:700;${stCls}">${esc(st)}</td><td>${minAgo == null ? '—' : shortAgo(minAgo)}</td><td class="t13">${esc(comment)}</td>
      <td>${assignFor === t ? `<select data-assign="${t}" style="min-height:40px;width:auto"><option value="">wybierz…</option>${unassigned.map((s) => `<option value="${s.no}">${secName(s.no)}</option>`).join('')}<option value="0">zdejmij</option></select>` : `<button class="btn small" data-assignbtn="${t}" ${A.sectors.size ? '' : 'disabled'}>Przydziel</button>`}</td></tr>`;
  }).join('');
  const free = [...A.sectors.values()].filter((s) => !s.mask);
  const groups = [[[2], 'przeszukane', '--ok'], [[1], 'do ponownego', '--warn'], [[0], 'do przeszukania', '--red'], [[6], 'w trakcie', '--acc'], [[3, 4, 5], 'dron / woda / zakaz', '--blue']];
  const teamsOf = (s) => Object.keys(TEAMS).filter((t) => s.mask && (s.mask & teamMask(t)) === teamMask(t));
  return `${dHeader()}<div class="dgrid" style="grid-template-columns:minmax(0,1fr) minmax(0,2fr);grid-template-rows:auto 1fr">
    <div class="card" style="grid-column:1/3"><div class="sec">Zespoły</div>
      <div style="overflow-x:auto"><table class="tbl"><tr><th>Kryptonim</th><th>Sektor</th><th>Nawigator</th><th>Skład</th><th>Status</th><th>Ostatnio słyszany</th><th>Komentarz</th><th>Akcja</th></tr>${rows}</table></div></div>
    <div class="card"><div class="sec">Sektory nieprzypisane</div>
      <div class="row" style="flex-wrap:wrap">${free.map((s) => `<span class="stag" style="padding:8px 12px">${secName(s.no)}</span>`).join('') || '<span class="t13 muted">Brak</span>'}</div>
      <div class="t13 muted">Użyj „Przydziel” przy zespole. Zespół dostaje ramkę SEKTOR przez radio.</div></div>
    <div class="card"><div class="sec">Status sektorów</div>
      <div class="scols">${groups.map(([sts, name, v]) => `<div class="scol" style="border-color:var(${v});color:var(--text)"><div>${[...A.sectors.values()].filter((s) => sts.includes(s.status)).map((s) => `<div>${secName(s.no)}${teamsOf(s).length ? ' · ' + teamsOf(s).join(', ') : ''}</div>`).join('')}</div><div class="f" style="color:var(${v})">${name}</div></div>`).join('')}</div></div>
  </div>`;
}

/* ---------- dowódca: Sektory (rysowanie i edycja) ---------- */
let edit = null; // {status, team}
function areaHa(pts) {
  if (!pts || pts.length < 3) return 0;
  const lat0 = pts[0].lat * Math.PI / 180, k = 111320;
  const xy = pts.map((p) => [p.lon * k * Math.cos(lat0), p.lat * k]);
  let a = 0; for (let i = 0; i < xy.length; i++) { const [x1, y1] = xy[i], [x2, y2] = xy[(i + 1) % xy.length]; a += x1 * y2 - x2 * y1; }
  return Math.abs(a) / 2 / 10000;
}
function scrSektory() {
  return `${dHeader()}<div class="dbody">
    <div class="dmap"><div id="map" class="map"></div>
      <div style="position:absolute;right:12px;top:12px;z-index:601"><button class="ibtn" data-layers aria-label="Warstwy mapy">${svg(IC.layers)}</button></div>
      <div class="chips"><button class="btn small ${drawPts ? 'on' : ''}" id="drawBtn" style="background:${drawPts ? '' : 'var(--surf)'}">${drawPts ? `Rysuję… ${drawPts.length}/5` : 'Rysuj wielokąt'}</button>${drawPts && drawPts.length ? '<button class="btn small" id="undoBtn">Cofnij punkt</button>' : ''}</div>
    </div>
    <div class="dcol r" style="width:330px" id="side"></div></div>`;
}
function renderSide() {
  const el = $('side'); if (!el) return;
  const drawing = !!drawPts, s = selSector ? A.sectors.get(selSector) : null;
  if (drawPts) { const btn = $('drawBtn'); if (btn) btn.textContent = `Rysuję… ${drawPts.length}/5`; }
  if (!drawing && !s) {
    el.innerHTML = `<div class="sec">Sektory</div><div class="list">${[...A.sectors.values()].map((x) => `<button class="item" data-selsec="${x.no}"><span class="row" style="gap:10px"><span class="sq" style="background:${secCol(x.status)}"></span><b>${secName(x.no)}</b></span><span class="s">${(SECTOR_STATUS[x.status] || '').toLowerCase()}</span></button>`).join('') || '<div class="t13 muted">Brak sektorów.</div>'}</div><div class="t13 muted">„Rysuj wielokąt” i dotknij mapy 3–5 razy. Istniejący sektor wybierzesz dotykając go na mapie.</div>`;
    return;
  }
  const no = drawing ? Math.max(0, ...A.sectors.keys()) + 1 : s.no;
  const pts = drawing ? drawPts : s.points;
  if (!edit) edit = { status: drawing ? 0 : s.status, team: drawing ? '' : (Object.keys(TEAMS).find((t) => s.mask && (s.mask & teamMask(t)) === teamMask(t)) || '') };
  el.innerHTML = `<div class="field"><label>Nazwa</label><input value="${secName(no)}" readonly></div>
    <div class="row"><div class="kpi grow"><span>Powierzchnia</span><b>${areaHa(pts).toLocaleString('pl-PL', { maximumFractionDigits: 1 })} ha</b></div><div class="kpi grow"><span>Punkty</span><b>${pts.length} / 5</b></div></div>
    <div class="sec">Status</div>
    <div class="grid2" style="gap:8px">${SECTOR_STATUS.map((n, i) => `<button class="statbtn ${edit.status === i ? 'on' : ''}" data-edst="${i}"><span class="sq" style="background:${secCol(i)}"></span>${n}</button>`).join('')}</div>
    <div class="sec">Przydziel</div>
    <div class="row">${['Z1', 'Z2', ''].map((t) => `<button class="btn small grow ${edit.team === t ? 'on' : ''}" data-edteam="${t}">${t || 'Nikt'}</button>`).join('')}</div>
    <div style="flex:1"></div>
    <div class="t12 muted">Przez radio idzie maks. 5 narożników.</div>
    <div class="row"><button class="btn small" id="secCancel">Anuluj</button><button class="btn acc grow" id="secSend" ${pts.length < 3 ? 'disabled' : ''}>Zapisz i wyślij do zespołu</button></div>`;
  el.querySelectorAll('[data-edst]').forEach((b) => (b.onclick = () => { edit.status = +b.dataset.edst; renderSide(); }));
  el.querySelectorAll('[data-edteam]').forEach((b) => (b.onclick = () => { edit.team = b.dataset.edteam; renderSide(); }));
  $('secCancel').onclick = () => { drawPts = null; selSector = null; edit = null; render(true); };
  $('secSend').onclick = () => act(async () => {
    const mask = edit.team ? teamMask(edit.team) : 0, st = edit.status;
    if (drawing) { const p = drawPts.slice(0, 5); drawPts = null; await sendSector({ no, mask, points: p }); }
    else if (mask !== (s.mask || 0)) await sendSector({ ...s, mask });
    if (st !== (drawing ? 0 : s.status)) await sectorStatus(no, st, A.sectors.get(no)?.pct || 0);
    else if (drawing && st) await sectorStatus(no, st);
    selSector = null; edit = null; toast(`Wysłano ${secName(no)}`, 2000); render(true);
  });
}

/* ---------- dowódca: Pokrycie (szacunek ze śladów) ---------- */
let covR = store.get('covR', 15), covT = store.get('covT', 0);
function coverage(s) {
  if (!s.points || s.points.length < 3) return 0;
  const lat0 = s.points[0].lat * Math.PI / 180, k = 111320, kx = k * Math.cos(lat0);
  const P = s.points.map((p) => [p.lon * kx, p.lat * k]);
  const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const step = Math.max(covR / 1.5, Math.sqrt(((x1 - x0) * (y1 - y0)) / 2500));
  const since = covT ? Date.now() - covT * 3600e3 : 0;
  const segs = [];
  for (const m of A.members.values()) { if (!m.id) continue; const t = m.track.filter((x) => x[2] >= since); for (let i = 1; i < t.length; i++) segs.push([t[i - 1][1] * kx, t[i - 1][0] * k, t[i][1] * kx, t[i][0] * k]); }
  const inPoly = (x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  const near = (x, y) => segs.some(([ax, ay, bx, by]) => { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy; let t = l ? ((x - ax) * dx + (y - ay) * dy) / l : 0; t = Math.max(0, Math.min(1, t)); const ex = ax + t * dx - x, ey = ay + t * dy - y; return ex * ex + ey * ey <= covR * covR; });
  let n = 0, c = 0;
  for (let x = x0 + step / 2; x < x1; x += step) for (let y = y0 + step / 2; y < y1; y += step) if (inPoly(x, y)) { n++; if (near(x, y)) c++; }
  return n ? Math.round((c / n) * 100) : 0;
}
function drawCoverage() {
  drawSectors(false); fitAll();
  const since = covT ? Date.now() - covT * 3600e3 : 0, ok = cssv('--ok'), tr = cssv('--acc');
  const mpp = map ? 40075016 * Math.cos(map.getCenter().lat * Math.PI / 180) / 2 ** (map.getZoom() + 8) : 1;
  for (const m of A.members.values()) {
    if (!m.id) continue;
    const ll = m.track.filter((x) => x[2] >= since).map((x) => [x[0], x[1]]);
    if (ll.length < 2) continue;
    L.polyline(ll, { color: ok, weight: Math.max(4, (2 * covR) / mpp), opacity: 0.55, lineCap: 'round', lineJoin: 'round' }).addTo(layers);
    L.polyline(ll, { color: tr, weight: 1.5 }).addTo(layers);
  }
}
function scrPokrycie() {
  const secs = [...A.sectors.values()].map((s) => ({ s, pct: coverage(s) }));
  return `${dHeader()}<div class="dbody">
    <div class="dmap"><div id="map" class="map"></div><div class="bl legend"><span class="row" style="gap:6px"><span class="sq" style="background:var(--ok)"></span>pokryte</span><span class="row" style="gap:6px"><span style="width:14px;height:2px;background:var(--acc)"></span>ślad</span></div></div>
    <div class="dcol r" style="width:330px">
      <div class="sec">Promień wykrywania</div>
      <div class="t13">${covR} m (las gęsty: mniej, łąka: więcej)</div>
      <input type="range" id="covR" min="5" max="50" step="5" value="${covR}">
      <div class="sec">Zakres czasu</div>
      <div class="row">${[[1, '1 h'], [3, '3 h'], [0, 'cała akcja']].map(([v, n]) => `<button class="btn small grow ${covT === v ? 'on' : ''}" data-covt="${v}">${n}</button>`).join('')}</div>
      <div class="sec">Sektory</div>
      <div class="list">${secs.map(({ s, pct }) => `<div class="ditem" style="flex-direction:column;align-items:stretch;gap:8px"><div class="row between"><b>${secName(s.no)}</b><b style="color:${pct >= 90 ? 'var(--ok-t)' : pct >= 50 ? 'var(--acc)' : 'var(--warn)'}">${pct}%</b></div><div class="bar"><div style="width:${pct}%;background:${pct >= 90 ? 'var(--ok)' : pct >= 50 ? 'var(--acc)' : 'var(--warn)'}"></div></div><span class="s">${(SECTOR_STATUS[s.status] || '').toLowerCase()}</span></div>`).join('') || '<div class="t13 muted">Brak sektorów</div>'}</div>
      <div style="flex:1"></div>
      <div class="t12 muted">Szacunek z punktów pozycji, które doszły przez radio (co ${A.action ? A.action.interval : 60} s). Gęsty ślad z telefonów dojdzie po powrocie do wozu.</div>
      <div class="row"><button class="btn grow" data-report ${A.action ? '' : 'disabled'}>Raport + GPX</button><button class="btn grow" id="endBtn" ${A.action ? '' : 'disabled'}>Zakończ akcję</button></div>
    </div></div>`;
}
/* ---------- dowódca: Warunki (IMGW, słońce) ---------- */
function wxPoint() { return A.action ? { lat: A.action.baseLat, lon: A.action.baseLon } : wyw.lkp || (pos.lat != null ? { lat: pos.lat, lon: pos.lon } : null); }
const nf1 = (v, d = 1) => (v == null ? '—' : v.toLocaleString('pl-PL', { maximumFractionDigits: d }).replace('-', '−'));
function scrWarunki() {
  const c = wxPoint(), w = lastConditions(), st = w && w.station;
  const noon = new Date(); noon.setHours(12, 0, 0, 0);
  const sun = c ? sunInfo(c.lat, c.lon, noon) : null, now = Date.now();
  const toDark = sun && sun.dusk ? sun.dusk - now : null;
  const chill = st ? windChill(st.temp, st.wind) : null;
  const kpi = (l, v, sub = '') => `<div class="kpi"><span>${l}</span><b>${v}</b>${sub ? `<div class="t12 muted">${sub}</div>` : ''}</div>`;
  return `${dHeader()}<div class="dgrid c3">
    <div class="card"><div class="row between"><div class="sec">Pogoda teraz · IMGW</div><button class="btn small" id="wxBtn" ${c ? '' : 'disabled'}>${w ? 'Odśwież' : 'Pobierz'}</button></div>
      ${st ? `<div class="t13 muted">Stacja ${esc(st.name)} · ${fmtDist(st.dist)} od punktu akcji${st.alt != null ? ' · ' + st.alt + ' m n.p.m.' : ''} · odczyt ${esc((st.tempAt || '').slice(11, 16))}</div>
      <div class="grid2" style="gap:8px">${kpi('Temperatura', nf1(st.temp) + ' °C', chill != null && st.temp != null && Math.abs(chill - st.temp) >= 1 ? 'odczuwalna ' + nf1(chill) + ' °C' : '')}${kpi('Wiatr', nf1(st.wind) + ' m/s ' + dirName(st.dir), st.gust != null ? 'porywy ' + nf1(st.gust) + ' m/s' : '')}${kpi('Opad (10 min)', nf1(st.rain10) + ' mm')}${kpi('Wilgotność', nf1(st.hum, 0) + ' %')}${st.ground != null ? kpi('Grunt', nf1(st.ground) + ' °C') : ''}</div>`
        : `<div class="t13 muted">${c ? 'Pobierz dane, gdy jest internet. Ostatni odczyt zostaje w telefonie.' : 'Wskaż ostatnie znane miejsce w Wywiadzie albo załóż akcję.'}</div>`}
      ${w && w.err ? `<div class="t12 warn">${esc(w.err)}</div>` : ''}
      ${w ? `<div class="t12 muted">Pobrano ${hhmm(w.at)} · dane IMGW-PIB</div>` : ''}
    </div>
    <div class="card"><div class="sec">Słońce i zmrok</div>
      ${sun ? `<div class="grid2" style="gap:8px">${kpi('Wschód', sun.rise ? hhmm(sun.rise) : '—')}${kpi('Zachód', sun.set ? hhmm(sun.set) : '—')}${kpi('Koniec zmierzchu', sun.dusk ? hhmm(sun.dusk) : '—', 'potem latarki')}${kpi('Do zmroku', toDark == null ? '—' : toDark > 0 ? Math.floor(toDark / 3600e3) + ' h ' + Math.round((toDark % 3600e3) / 60e3) + ' min' : 'po zmroku')}</div>` : '<div class="t13 muted">Brak punktu akcji.</div>'}
      <div class="sec" style="margin-top:6px">Na co uważać</div>
      <div class="t13" style="line-height:1.6">${[
        st && chill != null && chill <= 0 ? '• Mróz odczuwalny — ryzyko wychłodzenia zaginionego i ratowników; zmiany zespołów, ciepłe napoje.' : '',
        st && st.temp != null && st.temp >= 28 ? '• Upał — ryzyko odwodnienia; woda dla zespołów.' : '',
        st && st.gust != null && st.gust >= 15 ? '• Silne porywy — uwaga na drzewa w lesie, dron może nie polecieć.' : '',
        st && st.rain10 ? '• Pada — ślady szybko znikają, psy tropiące mają trudniej.' : '',
        toDark != null && toDark > 0 && toDark < 2 * 3600e3 ? '• Mniej niż 2 h do zmroku — zaplanuj oświetlenie i powrót zespołów.' : '',
      ].filter(Boolean).join('<br>') || '<span class="muted">Brak szczególnych zagrożeń z dostępnych danych.</span>'}</div>
    </div>
    <div class="card"><div class="sec">Ostrzeżenia IMGW${w && w.county ? ' · powiat ' + esc(w.county.name) : ''}</div>
      ${w ? (w.warnings.length ? w.warnings.map((x) => `<div class="ditem warn" style="flex-direction:column;align-items:flex-start"><b>${esc(x.name)} · stopień ${esc(x.level)}</b><span class="s">${esc((x.from || '').slice(0, 16))} → ${esc((x.to || '').slice(0, 16))}${x.prob ? ' · ' + esc(x.prob) + '%' : ''}</span><span class="t12">${esc(x.text || '')}</span></div>`).join('') : `<div class="t13 muted">${w.county ? 'Brak ostrzeżeń dla powiatu.' : 'Nie ustalono powiatu — ostrzeżeń nie pokazuję.'}</div>`) : '<div class="t13 muted">Pobierz dane.</div>'}
      <div class="t12 muted">Powiat z usługi ULDK GUGiK.</div>
    </div></div>`;
}
function scrDUst() { return `${dHeader()}<div class="scroll"><div class="pad" style="max-width:640px;margin:0 auto;width:100%;padding-top:16px">${settingsBody()}</div></div>`; }

/* ---------- PIN dowódcy (zabezpieczenie przed przypadkowym przełączeniem roli) ---------- */
const PIN_SALT = 'mesar-pin:';
async function pinHash(pin) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(PIN_SALT + pin)); return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join(''); }
async function storedPinHash() { return store.get('cmdPin', null) || pinHash('7896'); }
function askPin(title, sub = '') {
  return new Promise((resolve) => {
    let v = '';
    const el = document.createElement('div'); el.id = 'pinScreen';
    const draw = (err) => {
      el.innerHTML = `<div class="pinbox"><div class="t20">${esc(title)}</div><div class="t13 muted">${esc(sub)}</div>
        <div class="pindots">${[0, 1, 2, 3].map((i) => `<span class="${i < v.length ? 'on' : ''}"></span>`).join('')}</div>
        <div class="t13 bad" style="min-height:18px">${err || ''}</div>
        <div class="pinpad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', 'x', '0', '<'].map((k) => `<button data-k="${k}" aria-label="${k === 'x' ? 'Anuluj' : k === '<' ? 'Usuń' : k}">${k === 'x' ? 'Anuluj' : k === '<' ? '⌫' : k}</button>`).join('')}</div></div>`;
      el.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => {
        const k = b.dataset.k;
        if (k === 'x') { el.remove(); return resolve(null); }
        if (k === '<') { v = v.slice(0, -1); return draw(); }
        if (v.length < 4) v += k;
        draw();
        if (v.length === 4) setTimeout(() => { el.remove(); resolve(v); }, 120);
      }));
    };
    draw(); document.body.appendChild(el);
  });
}
async function checkCmdPin() {
  for (let i = 0; i < 3; i++) {
    const p = await askPin('PIN dowódcy', i ? 'Błędny PIN — spróbuj ponownie' : 'Podaj PIN, aby przełączyć na dowódcę');
    if (p == null) return false;
    if ((await pinHash(p)) === (await storedPinHash())) return true;
    navigator.vibrate?.(300);
  }
  toast('Trzy błędne próby — rola bez zmian', 3000);
  return false;
}
async function changeCmdPin() {
  if (!(await checkCmdPin())) return;
  const a = await askPin('Nowy PIN', '4 cyfry'); if (a == null) return;
  const b = await askPin('Powtórz nowy PIN', ''); if (b == null) return;
  if (a !== b) return toast('PIN-y się różnią — bez zmian', 3000);
  store.set('cmdPin', await pinHash(a)); toast('PIN dowódcy zmieniony', 2500);
}

/* ---------- ekran SOS ---------- */
function renderSos() {
  const el = $('sosScreen');
  if (!A.mySos) { el.classList.add('hidden'); el.innerHTML = ''; return; }
  el.classList.remove('hidden');
  const s = A.mySos, next = s.nextAt ? Math.max(0, Math.round((s.nextAt - Date.now()) / 1000)) : null;
  el.innerHTML = `<div class="lbl">ALARM AKTYWNY</div><div class="ring"><div class="core">SOS</div></div>
    <div style="font-size:24px;font-weight:800">SOS wysłane</div>
    <div style="font-size:15px;font-weight:${s.acked ? 800 : 400};color:${s.acked ? '#7fe0a8' : '#ffd6d8'}">${s.acked ? 'Dowódca przyjął – pomoc w drodze' : 'Czekam na potwierdzenie dowódcy'}</div>
    <div class="srow"><span>Kolejne nadanie</span><b data-sosnext>${next == null ? '—' : 'za ' + next + ' s'}</b></div>
    <div class="srow"><span>Nadano</span><b>${s.sent || 1} ${(s.sent || 1) === 1 ? 'raz' : 'razy'}</b></div>
    <div class="srow"><span>Pozycja</span><b>${pos.lat != null ? pos.lat.toFixed(5) + ' N · ' + pos.lon.toFixed(5) + ' E' : '—'}</b></div>
    <div class="srow"><span>Przyczyna</span><b>${esc((SOS_REASON[s.reason || 0] || '').toLowerCase())}</b></div>
    ${s.acked ? '' : '<div class="note">Po potwierdzeniu: „Dowódca przyjął – pomoc w drodze” i nadawanie co 2 min</div>'}
    <div style="flex:1"></div><button class="btn" id="sosCancel" style="width:100%;min-height:60px;background:#2a1414;border-color:#5a3a3a;color:#fff;font-size:16px">Odwołaj SOS – przytrzymaj 3 s</button>`;
  holdButton($('sosCancel'), 3000, () => act(() => cancelSos()));
}

/* ---------- render ---------- */
const SCR_R = { mapa: scrMapaR, meldunki: scrMeldunki, punkt: scrPunkt, start: scrStart, ustawienia: scrUstawienia, slady: scrSlady };
const SCR_D = { warunki: scrWarunki, wywiad: scrWywiad, mapa: scrMapaD, zespoly: scrZespoly, sektory: scrSektory, pokrycie: scrPokrycie, ustawienia: scrDUst };
let lastFull = 0, sosShown = false;
function render(force) {
  applyTheme(); renderTabs();
  if (!!A.mySos !== sosShown || A.mySos) { sosShown = !!A.mySos; renderSos(); }
  const focus = document.activeElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName);
  if (map && !force && ((!me.isCmd && screen === 'mapa') || (me.isCmd && dtab === 'mapa'))) {
    updateMap(); // odśwież bez przebudowy mapy
    if (me.isCmd) {
      const list = membersList().filter((m) => m.id !== 0);
      const o = $('obsada'); if (o) o.innerHTML = list.map(obsadaItem).join('');
      if ($('obsN')) $('obsN').textContent = 'Obsada · ' + list.length;
      if ($('apelInfo')) $('apelInfo').textContent = apelTxt(list);
      if ($('secChips')) $('secChips').innerHTML = secChips();
      if ($('airChip')) $('airChip').textContent = `Kanał zajęty ${myAirPct().toFixed(1)}% · ostatnia godzina`;
      const d = $('dziennik'); if (d) d.innerHTML = A.log.slice(-40).reverse().map(logItem).join('');
      bindAcks();
    } else if (!focus) {
      const keep = app.querySelector('.ov-top'), fresh = document.createElement('div'); fresh.innerHTML = scrMapaR();
      const nt = fresh.querySelector('.ov-top'), nb = fresh.querySelector('.ov-bottom'), ob = app.querySelector('.ov-bottom');
      if (keep && nt) keep.replaceWith(nt);
      if (ob && nb) { ob.replaceWith(nb); bind(); }
    }
    return;
  }
  if (focus && !force) return;
  if (!force && Date.now() - lastFull < 300) { clearTimeout(render.t); render.t = setTimeout(() => render(), 300); return; }
  lastFull = Date.now();
  destroyMap();
  const SCR = me.isCmd ? SCR_D : SCR_R;
  const key = me.isCmd ? dtab : screen;
  const oldSc = app.querySelector('.scroll, .dgrid'), keepTop = oldSc && render.key === key ? oldSc.scrollTop : 0;
  render.key = key;
  app.innerHTML = (SCR[key] || SCR.mapa)();
  const newSc = app.querySelector('.scroll, .dgrid'); if (newSc && keepTop) newSc.scrollTop = keepTop;
  app.classList.toggle('cmd', me.isCmd);
  bind();
  if ($('map')) { ensureMap($('map')); updateMap(); setTimeout(() => { if (!map) return; map.invalidateSize(); fittedAll = 0; fittedSector = null; updateMap(); }, 60); }
  if (me.isCmd && dtab === 'sektory') renderSide();
  if (!me.isCmd && screen === 'punkt') drawCompass();
}
sar.on('change', () => render());
setInterval(() => { // zegar akcji i licznik SOS co sekundę, bez przebudowy ekranu
  document.querySelectorAll('[data-clock]').forEach((e) => { e.textContent = fmtClock(Date.now() - +e.dataset.clock); });
  const n = document.querySelector('[data-sosnext]'); if (n && A.mySos?.nextAt) n.textContent = 'za ' + Math.max(0, Math.round((A.mySos.nextAt - Date.now()) / 1000)) + ' s';
}, 1000);

async function act(fn) { try { await fn(); } catch (e) { toast(e.message || String(e)); } }
function bindAcks() { app.querySelectorAll('[data-ack]').forEach((b) => (b.onclick = () => { const [id, s] = b.dataset.ack.split(':').map(Number); act(() => ack(id, s)); })); }
function bind() {
  app.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => go(b.dataset.go)));
  app.querySelectorAll('[data-rep]').forEach((b) => (b.onclick = () => {
    const code = +b.dataset.rep, t = b.dataset.text || ($('repText') ? $('repText').value : '');
    confirmAct(REPORT_LABEL[code] + (t ? ` „${t}”` : ''), () => act(async () => {
      await report(code, t); if ($('repText')) $('repText').value = '';
      toast('Wysłano: ' + REPORT_LABEL[code], 2000);
    }), code === REPORT.FOUND);
  }));
  app.querySelectorAll('[data-st]').forEach((b) => (b.onclick = () => { const c = +b.dataset.st; if (c === A.myStatus) return; confirmAct('Status: ' + REPORT_LABEL[c], () => act(() => setStatus(c))); }));
  app.querySelectorAll('[data-tg]').forEach((b) => (b.onclick = () => { target = b.dataset.tg; render(true); }));
  bindAcks();
  app.querySelectorAll('[data-thm]').forEach((b) => (b.onclick = () => { store.set('theme', b.dataset.thm); render(true); }));
  app.querySelectorAll('[data-dev]').forEach((b) => (b.onclick = () => act(async () => { const d = scanList.find((x) => x.id === b.dataset.dev); await stopScan(); await connect(d); scanList = []; })));
  app.querySelectorAll('[data-gps]').forEach((b) => (b.onclick = () => { setGpsMode(b.dataset.gps); render(true); }));
  app.querySelectorAll('[data-prof]').forEach((b) => (b.onclick = () => { wyw.profile = b.dataset.prof; store.set('wywiad', wyw); drawLkp.fit = false; render(true); }));
  app.querySelectorAll('[data-w]').forEach((i) => (i.oninput = () => { wyw[i.dataset.w] = i.value; store.set('wywiad', wyw); }));
  app.querySelectorAll('[data-assignbtn]').forEach((b) => (b.onclick = () => { assignFor = b.dataset.assignbtn; render(true); }));
  app.querySelectorAll('[data-assign]').forEach((sel) => (sel.onchange = () => act(async () => {
    const t = sel.dataset.assign, v = sel.value; assignFor = null;
    if (v === '') return render(true);
    const mask = teamMask(t);
    for (const s of A.sectors.values()) if (s.mask && (s.mask & mask) === mask && s.no !== +v) await sendSector({ ...s, mask: s.mask & ~mask });
    if (+v) { const s = A.sectors.get(+v); await sendSector({ ...s, mask: (s.mask || 0) | mask }); }
    render(true);
  })));
  app.querySelectorAll('[data-selsec]').forEach((b) => (b.onclick = () => { selSector = +b.dataset.selsec; edit = null; render(true); }));
  app.querySelectorAll('[data-covt]').forEach((b) => (b.onclick = () => { covT = +b.dataset.covt; store.set('covT', covT); render(true); }));
  if ($('covR')) $('covR').onchange = () => { covR = +$('covR').value; store.set('covR', covR); render(true); };
  if ($('sosBtn')) holdButton($('sosBtn'), 2000, () => act(() => sos(0)));
  if ($('apelBtn')) $('apelBtn').onclick = () => act(() => apel());
  if ($('sf9Btn')) $('sf9Btn').onclick = () => toast('Przełączanie na SF9 wymaga firmware MeSAR RPT (etap 2)', 3500);
  if ($('drawBtn')) $('drawBtn').onclick = () => { drawPts = drawPts ? null : []; selSector = null; edit = null; render(true); };
  if ($('undoBtn')) $('undoBtn').onclick = () => { drawPts.pop(); render(true); };
  if ($('bcBtn')) $('bcBtn').onclick = () => act(async () => { const t = $('bcText').value.trim(); if (!t) return; await broadcast(t); $('bcText').value = ''; toast('Wysłano do wszystkich', 2000); });
  if ($('joinBtn')) $('joinBtn').onclick = () => { joinOffered(); go('mapa'); };
  if ($('endBtn')) $('endBtn').onclick = () => {
    if (!confirm(me.isCmd ? 'Zakończyć akcję dla wszystkich?\n\nZapisz najpierw „Raport + GPX” — po zakończeniu dane osoby zaginionej zostaną usunięte z telefonu.' : 'Opuścić akcję?')) return;
    act(async () => {
      await endAction();
      if (me.isCmd) { for (const k of Object.keys(wyw)) if (k !== 'profile') delete wyw[k]; store.set('wywiad', wyw); render(true); }
    });
  };
  if ($('startBtn')) $('startBtn').onclick = () => act(async () => {
    const car = pos.lat != null ? { lat: pos.lat, lon: pos.lon } : null;
    const c = wyw.lkp || car || { lat: 49.8, lon: 19.05 };
    const name = $('acName').value.trim() || 'Akcja';
    wyw.nazwa = name; store.set('wywiad', wyw);
    await startAction({ name, ...c, interval: +$('acIv').value });
    go('mapa');
  });
  if ($('connBtn')) $('connBtn').onclick = () => act(async () => { if (ble.native) { scanList = []; await startScan(); render(true); } else await connect(); });
  if ($('usbBtn')) $('usbBtn').onclick = () => act(() => connectSerial());
  if ($('discBtn')) $('discBtn').onclick = () => act(() => disconnect());
  if ($('demoBtn')) $('demoBtn').onclick = () => { if (demo.on) { stopDemo(); updTransport(); } else startDemo(); render(true); };
  if ($('myId')) $('myId').onchange = async () => {
    const v = +$('myId').value;
    if (v === 0 && !me.isCmd && !(await checkCmdPin())) { $('myId').value = String(me.id); return; }
    me.id = v; if (teamOf(v)) me.team = teamOf(v); pushSarVars(v); destroyMap(); render(true);
  };
  if ($('pinBtn')) $('pinBtn').onclick = () => changeCmdPin();
  if ($('myName')) $('myName').onchange = () => { const r = roster(); r[me.id] = $('myName').value.trim() || r[me.id]; setRoster(r); };
  if ($('myTeam')) $('myTeam').onchange = () => { me.team = $('myTeam').value; };
  if ($('chSave')) $('chSave').onclick = () => act(async () => { await setChannelCfg($('chName').value.trim(), $('chKey').value.trim().toLowerCase() || null); startNet(channelCfg().secret); toast('Kanał zapisany', 2000); render(true); });
  if ($('netOnBtn')) $('netOnBtn').onclick = () => { setNet(!netEnabled(), null); render(true); };
  if ($('netSave')) $('netSave').onclick = () => { setNet(true, $('netUrlIn').value); toast('Adres serwera zapisany', 2000); render(true); };
  if ($('meBtn')) $('meBtn').onclick = centerMe;
  if ($('rptLoad')) $('rptLoad').onclick = () => act(async () => { rptList = await loadRepeaters(); render(true); });
  if ($('rptPing')) $('rptPing').onclick = () => act(async () => { await pingCar(); render(true); });
  if ($('rptClear')) $('rptClear').onclick = () => { setCarRpt(null); render(true); };
  app.querySelectorAll('[data-rpt]').forEach((b) => (b.onclick = () => { const c = rptList.find((x) => x.pubKey === b.dataset.rpt); setCarRpt(c); rptList = null; toast('Przekaźnik wozu: ' + c.name, 2000); pingCar(); render(true); }));
  if ($('gpxBtn')) $('gpxBtn').onclick = () => act(() => exportMyGpx());
  app.querySelectorAll('[data-report]').forEach((b) => (b.onclick = () => act(async () => {
    await exportReport({ wywiad: { ...wyw, profileName: (PROFILES.find((x) => x[0] === wyw.profile) || [])[1] }, coverage, secName });
    await exportAllGpx();
  })));
  app.querySelectorAll('[data-layers]').forEach((b) => (b.onclick = () => layerSheet()));
  if ($('mapyKeySave')) $('mapyKeySave').onclick = () => { store.set('mapyKey', $('mapyKey').value.trim()); toast('Klucz Mapy.com zapisany', 2000); render(true); };
  if ($('offClear')) $('offClear').onclick = () => act(async () => { if (!confirm('Usunąć wszystkie zapisane kafelki map?')) return; await tileClear(); offN = 0; render(true); });
  if ($('offGet')) $('offGet').onclick = () => act(async () => {
    const r = +$('offR').value, c = A.action ? { lat: A.action.baseLat, lon: A.action.baseLon } : pos.lat != null ? { lat: pos.lat, lon: pos.lon } : null;
    if (!c) throw new Error('Brak punktu: dołącz do akcji albo poczekaj na GPS');
    const b = $('offGet'); b.disabled = true;
    const res = await downloadArea(c, r, OFFLINE_KEYS, (d, n, f) => { b.textContent = `Pobieram ${d}/${n}${f ? ' · błędy ' + f : ''}`; });
    offN = await tileCount(); toast(`Zapisano ${res.ok} kafelków${res.fail ? ', nie udało się ' + res.fail : ''}`, 3500); render(true);
  });
  if ($('wxBtn')) $('wxBtn').onclick = () => act(async () => { const c = wxPoint(); if (!c) throw new Error('Brak punktu akcji i GPS'); $('wxBtn').textContent = 'Pobieram…'; await loadConditions(c.lat, c.lon); render(true); });
}

/* ---------- pierwsze uruchomienie: kim jesteś? ---------- */
function roleChooser() {
  if (store.get('roleChosen', false)) return;
  const el = document.createElement('div'); el.id = 'pinScreen';
  el.innerHTML = `<div class="pinbox" style="max-width:380px"><div class="t20">Kim jesteś?</div><div class="t13 muted">Każdy telefon w akcji musi mieć inny numer. Zmienisz to później w Ustawieniach.</div>
    <button class="btn acc big" style="width:100%" data-role="0">Dowódca (wóz)</button>
    <div class="sec" style="align-self:flex-start">Zespół 1</div><div class="grid4" style="grid-template-columns:repeat(3,1fr);width:100%">${[1, 2, 3].map((i) => `<button class="btn" data-role="${i}">R${i}${i === 1 ? ' ★' : ''}</button>`).join('')}</div>
    <div class="sec" style="align-self:flex-start">Zespół 2</div><div class="grid4" style="grid-template-columns:repeat(3,1fr);width:100%">${[4, 5, 6].map((i) => `<button class="btn" data-role="${i}">R${i}${i === 4 ? ' ★' : ''}</button>`).join('')}</div>
    <div class="t12 muted">★ nawigator zespołu</div></div>`;
  el.querySelectorAll('[data-role]').forEach((b) => (b.onclick = async () => {
    const v = +b.dataset.role;
    if (v === 0) { el.style.display = 'none'; const ok = await checkCmdPin(); el.style.display = ''; if (!ok) return; }
    me.id = v; if (teamOf(v)) me.team = teamOf(v);
    store.set('roleChosen', true); el.remove(); destroyMap(); render(true);
  }));
  document.body.appendChild(el);
}

/* ---------- start ---------- */
applyTheme();
startPhone();
startCarLink(() => !!A.action && !me.isCmd);
car.on('change', () => render());
render(true);
roleChooser();
const last = store.get('device', null);
if (last && ble.native) connect(last).catch(() => {});
// komputer (PWA): radio USB, na które użytkownik już raz pozwolił, łączy się samo po otwarciu aplikacji
if (last && last.id === 'usb' && ble.serialAvailable()) navigator.serial.getPorts().then((p) => { if (p.length === 1) connect({ id: 'usb', name: last.name, serial: p[0] }).catch(() => {}); });
setInterval(() => { if (screen !== 'ustawienia' && dtab !== 'ustawienia') render(); }, 15000); // „x min temu”
