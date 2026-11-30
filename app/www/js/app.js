/* MeSAR — interfejs: ratownik (telefon) i dowódca (tablet). Motyw A (noc) / B (dzień), przełączany wg słońca. */
import { ble, connect, disconnect, startScan, stopScan } from './ble.js';
import { session, S, sendChannel, battPct, channelCfg, setChannelCfg } from './session.js';
import {
  sar, A, me, pos, setMyPos, setTransport, onText, startAction, joinOffered, endAction, report, setStatus,
  sos, cancelSos, ack, apel, sendSector, sectorStatus, membersList, silentFor, label, roster, setRoster, setMySector, myAirPct,
} from './sar.js';
import { REPORT, REPORT_LABEL, SECTOR_STATUS, SOS_REASON } from './sarproto.js';
import { demo, startDemo, stopDemo } from './demo.js';
import { gps, G, startPhone, setMode as setGpsMode, enableWioGps, openSettings, status as gpsStatus } from './gps.js';
import { store, esc, ago, distBearing, fmtDist } from './util.js';

const $ = (id) => document.getElementById(id);
const app = $('app'), tabsEl = $('tabs');
let screen = store.get('screen', 'mapa');
const L = window.L;

/* ---------- transport: radio ---------- */
const radioTransport = { send: (text) => sendChannel(text) };
session.on('chmsg', (m) => { if (!demo.on) onText(m.from, m.text, m); });
session.on('change', () => { if (!demo.on) setTransport(S.connected ? radioTransport : null); render(); });
session.on('log', (m) => console.log('[radio]', m));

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
gps.on('change', () => { if (screen === 'menu') render(); });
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
sar.on('alert', (t) => toast(t));
sar.on('sos', (m) => { toast(`SOS: ${label(m.id)}`, 10000); navigator.vibrate?.([500, 200, 500, 200, 500]); });

/* ---------- ikony i pomocnicze ---------- */
const IC = {
  map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/>', msg: '<path d="M4 5h16v11H8l-4 4V5z"/>',
  pin: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', team: '<circle cx="9" cy="8" r="3"/><path d="M3 19c0-3 3-5 6-5s6 2 6 5M16 11a3 3 0 1 0 0-6M18 19c0-2-1-3.5-3-4.5"/>',
  log: '<path d="M6 4h12v16H6zM9 8h6M9 12h6M9 16h4"/>',
};
const svg = (p) => `<svg viewBox="0 0 24 24">${p}</svg>`;
const statusLabel = (m) => (m.status ? REPORT_LABEL[m.status] : '—');
const batTxt = (b) => (b == null ? '—' : b + '%');
const heardTxt = (m) => (m.heard ? ago(m.heard) : 'nie słyszany');
const silentClass = (m) => (m.sos ? 'bad' : silentFor(m) > 5 * 60e3 ? 'warn' : '');
const SECT_COL = ['#e5484d', '#e8b339', '#46c37b', '#2f6fd6', '#5aa9ff', '#111111', '#ffd400'];

function holdButton(el, ms, fn) {
  const fill = document.createElement('div'); fill.className = 'fill'; el.classList.add('hold'); el.prepend(fill);
  let t = 0, start = 0, raf = 0;
  const stop = () => { clearTimeout(t); cancelAnimationFrame(raf); fill.style.width = '0'; };
  const step = () => { fill.style.width = Math.min(100, ((Date.now() - start) / ms) * 100) + '%'; raf = requestAnimationFrame(step); };
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); start = Date.now(); step(); t = setTimeout(() => { stop(); fn(); }, ms); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => el.addEventListener(ev, stop));
}

/* ---------- nawigacja ---------- */
const TABS_R = [['mapa', 'Mapa', IC.map], ['meldunki', 'Meldunki', IC.msg], ['punkt', 'Punkty', IC.pin], ['menu', 'Menu', IC.menu]];
const TABS_D = [['mapa', 'Mapa', IC.map], ['zespol', 'Zespół', IC.team], ['dziennik', 'Dziennik', IC.log], ['menu', 'Menu', IC.menu]];
function go(s) { screen = s; store.set('screen', s); destroyMap(); render(true); }
function renderTabs() {
  const tabs = me.isCmd ? TABS_D : TABS_R;
  if (!tabs.some((t) => t[0] === screen)) screen = 'mapa';
  tabsEl.innerHTML = tabs.map(([k, n, ic]) => `<button data-go="${k}" class="${k === screen ? 'on' : ''}">${svg(ic)}${n}</button>`).join('');
}
tabsEl.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });

/* ---------- pasek górny ---------- */
function topBar() {
  const radio = demo.on ? '<span class="chip acc">DEMO</span>'
    : S.connected ? `<span class="chip ${S.channelOk ? 'acc' : 'bad'}">${S.channelOk ? 'Radio OK' : 'Brak kanału'}</span>`
    : '<span class="chip bad">Radio rozłączone</span>';
  const car = A.members.get(0);
  const carTxt = me.isCmd ? '' : car && car.heard ? `Wóz ${ago(car.heard)}` : 'Wóz —';
  const name = A.action ? esc(A.action.name) : 'Brak akcji';
  const dur = A.action ? fmtDur(Date.now() - A.action.startedAt) : '';
  return `<div class="top">
    <div class="row between"><div><div class="title">${name}</div><div class="sub">${dur} · ${esc(label(me.id))}${me.isCmd ? '' : ' · ' + esc(me.team)}</div></div>${radio}</div>
    <div class="stats">
      <div class="stat"><span>Bateria</span><b>${batTxt(battPct() ?? pos.bat ?? phoneBatt)}</b></div>
      <div class="stat"><span>${pos.src === 'wio' ? 'GPS Wio' : 'GPS'}</span><b>${pos.acc != null ? '±' + Math.round(pos.acc) + ' m' : '—'}</b></div>
      <div class="stat"><span>${me.isCmd ? 'Ludzie' : 'Wóz'}</span><b>${me.isCmd ? membersList().filter((m) => m.id && m.heard).length + '/6' : carTxt.replace('Wóz ', '')}</b></div>
    </div></div>`;
}
const fmtDur = (ms) => { const s = Math.floor(ms / 1000); return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}`; };

/* ---------- mapa ---------- */
let map = null, layers = null, drawPts = null;
function destroyMap() { if (map) { map.remove(); map = null; layers = null; } }
function ensureMap(el) {
  if (map) return;
  const c = A.action ? [A.action.baseLat, A.action.baseLon] : pos.lat != null ? [pos.lat, pos.lon] : [49.8, 19.05];
  map = L.map(el, { zoomControl: false, attributionControl: false }).setView(c, 15);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
  layers = L.layerGroup().addTo(map);
  map.on('click', (e) => { if (drawPts) { drawPts.push({ lat: e.latlng.lat, lon: e.latlng.lng }); updateMap(); renderSectorDraw(); } });
}
function updateMap() {
  if (!map) return;
  layers.clearLayers();
  const css = getComputedStyle(document.documentElement);
  const accent = css.getPropertyValue('--acc').trim(), meCol = css.getPropertyValue('--me').trim(), mate = css.getPropertyValue('--mate').trim();
  for (const s of A.sectors.values()) {
    if (!s.points || s.points.length < 3) continue;
    const col = SECT_COL[s.status] || accent;
    L.polygon(s.points.map((p) => [p.lat, p.lon]), { color: col, weight: 3, fillOpacity: 0.12 }).addTo(layers)
      .bindTooltip(`Sektor ${s.no}${s.pct ? ' · ' + s.pct + '%' : ''}`, { permanent: true, direction: 'center', className: 'lbl' });
  }
  if (drawPts && drawPts.length) L.polyline(drawPts.map((p) => [p.lat, p.lon]), { color: accent, dashArray: '6 6', weight: 3 }).addTo(layers);
  for (const m of A.members.values()) {
    if (m.lat == null) continue;
    const mine = m.id === me.id, car = m.id === 0;
    if (m.track.length > 1 && (mine || me.isCmd)) L.polyline(m.track.map((t) => [t[0], t[1]]), { color: mine ? meCol : mate, weight: mine ? 3 : 2, opacity: 0.7, dashArray: mine ? '6 6' : null }).addTo(layers);
    const col = m.sos ? '#ff2d2d' : mine ? meCol : car ? accent : silentFor(m) > 5 * 60e3 ? '#ffb000' : mate;
    const mk = car && !mine
      ? L.marker([m.lat, m.lon], { icon: L.divIcon({ className: '', html: `<div style="width:30px;height:20px;border-radius:4px;background:${accent};border:2px solid #000"></div>`, iconSize: [30, 20] }) })
      : L.circleMarker([m.lat, m.lon], { radius: mine ? 10 : 8, color: '#000', weight: 3, fillColor: col, fillOpacity: 1 });
    mk.addTo(layers).bindTooltip(`${label(m.id)}${m.sos ? ' · SOS' : silentFor(m) > 5 * 60e3 ? ' · ' + heardTxt(m) : ''}`, { permanent: true, direction: 'right', offset: [10, 0], className: 'lbl' });
  }
  for (const e of A.log) if ((e.code === REPORT.CLUE || e.code === REPORT.NO_ACCESS || e.code === REPORT.FOUND) && e.lat != null)
    L.circleMarker([e.lat, e.lon], { radius: 6, color: accent, weight: 3, fillColor: '#000', fillOpacity: 1 }).addTo(layers).bindTooltip(esc(e.text), { className: 'lbl' });
}
function centerMe() { if (map && pos.lat != null) map.setView([pos.lat, pos.lon], Math.max(map.getZoom(), 16)); }

/* ---------- ekrany: ratownik ---------- */
function scrMapaR() {
  const sec = A.mySector ? A.sectors.get(A.mySector) : null;
  return `${topBar()}<div class="mapwrap"><div id="map" class="map"></div><button class="btn small mebtn" id="meBtn" aria-label="Centruj na mnie">Ja</button></div>
  <div class="panel">
    <div class="row between"><b>${esc(me.team)} · ${esc(REPORT_LABEL[A.myStatus] || '')}${A.mySector ? ' · sektor ' + A.mySector : ''}</b><b>${sec && sec.pct ? sec.pct + '%' : ''}</b></div>
    ${sec && sec.pct ? `<div class="bar"><div style="width:${sec.pct}%"></div></div>` : ''}
    <div class="row"><button class="btn acc" style="flex:1" data-go="meldunki">Meldunek</button><button class="btn" style="flex:1" data-rep="${REPORT.CLUE}">Ślad</button><button class="btn" style="flex:1" data-rep="${REPORT.NEED_HELP}">Wsparcie</button></div>
    <button class="btn sos" id="sosBtn">SOS · przytrzymaj</button>
  </div>`;
}
function scrMeldunki() {
  const st = [REPORT.ST_READY, REPORT.ST_SEARCHING, REPORT.ST_RETURN, REPORT.ST_DONE];
  const mine = A.log.filter((e) => e.id === me.id && (e.kind === 'meldunek' || e.kind === 'status')).slice(-6).reverse();
  return `${topBar()}<div class="pad">
    <div class="h">Status zespołu ${esc(me.team)}</div>
    <div class="grid4">${st.map((c) => `<button class="btn ${A.myStatus === c ? 'on' : ''}" data-st="${c}">${REPORT_LABEL[c]}</button>`).join('')}</div>
    <button class="btn acc" data-rep="${REPORT.FOUND}" style="min-height:68px;font-size:20px">ODNALEZIONO</button>
    <div class="grid2">${[REPORT.SECTOR_DONE, REPORT.NO_ACCESS, REPORT.CLUE, REPORT.NEED_HELP, REPORT.CALL_ME, REPORT.LOW_BATT].map((c) => `<button class="btn" data-rep="${c}">${REPORT_LABEL[c]}</button>`).join('')}</div>
    <label for="repText">Krótki opis (do 12 znaków, dołącza się do następnego meldunku)</label>
    <input id="repText" maxlength="24" placeholder="np. but, rozm. 42">
    <div class="h">Ostatnie</div>
    <div class="list">${mine.map((e) => `<div class="item"><div class="l"><b>${esc(e.text)}</b><span>${new Date(e.ts).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}</span></div><span class="${e.ack === 'dowódca' || e.ack === 'przyjęte' ? 'ok' : e.ack === 'brak potwierdzenia' ? 'bad' : 'warn'}">${e.ack === 'dowódca' || e.ack === 'przyjęte' ? 'Dowódca ✓' : e.ack === 'brak potwierdzenia' ? 'Brak ACK' : 'Czeka'}</span></div>`).join('') || '<div class="sub">Brak meldunków</div>'}</div>
  </div>`;
}
let target = null;
function targets() {
  const t = [];
  const car = A.members.get(0);
  if (car && car.lat != null) t.push({ key: 'w', name: 'Wóz dowódcy', sub: 'miejsce zbiórki', lat: car.lat, lon: car.lon });
  else if (A.action) t.push({ key: 'w', name: 'Punkt bazowy akcji', sub: 'baza', lat: A.action.baseLat, lon: A.action.baseLon });
  A.log.forEach((e, i) => { if ((e.code === REPORT.CLUE || e.code === REPORT.NO_ACCESS || e.code === REPORT.FOUND) && e.lat != null) t.push({ key: 'l' + i, name: e.text, sub: `${label(e.id)} · ${new Date(e.ts).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}`, lat: e.lat, lon: e.lon }); });
  for (const m of A.members.values()) if (m.id && m.id !== me.id && m.lat != null) t.push({ key: 'm' + m.id, name: label(m.id), sub: m.sos ? 'SOS' : heardTxt(m), lat: m.lat, lon: m.lon });
  return t;
}
function scrPunkt() {
  const t = targets();
  if (!target || !t.find((x) => x.key === target)) target = t[0] ? t[0].key : null;
  return `${topBar()}<div class="pad">
    <div class="card"><div class="h">Prowadź do</div><div class="big" id="tgName">—</div>
    <svg class="compass" viewBox="0 0 200 200" role="img" aria-label="Kierunek do celu"><circle cx="100" cy="100" r="92" fill="none" stroke="var(--bord)" stroke-width="3"/><g id="arrow"><path d="M100 26 L124 120 L100 104 L76 120 Z" fill="var(--acc)"/></g><circle cx="100" cy="100" r="6" fill="var(--text)"/></svg>
    <div class="nums"><div><b id="tgDist">—</b><span class="sub">odległość</span></div><div><b id="tgBrg">—</b><span class="sub">azymut</span></div></div>
    <div class="sub" style="text-align:center" id="tgHint"></div></div>
    <div class="h">Punkty akcji</div>
    <div class="list">${t.map((x) => `<button class="item btn" style="min-height:56px;text-align:left" data-tg="${x.key}"><span class="l"><b>${esc(x.name)}</b><span>${esc(x.sub)}</span></span><b>${pos.lat != null ? fmtDist(distBearing(pos, x).dist) : ''}</b></button>`).join('') || '<div class="sub">Brak punktów</div>'}</div>
  </div>`;
}
function drawCompass() {
  const t = targets().find((x) => x.key === target);
  if (!t || pos.lat == null || !$('arrow')) return;
  const { dist, bearing } = distBearing(pos, t);
  $('tgName').textContent = t.name; $('tgDist').textContent = fmtDist(dist); $('tgBrg').textContent = Math.round(bearing) + '°';
  const rot = heading == null ? bearing : bearing - heading;
  $('arrow').setAttribute('transform', `rotate(${rot} 100 100)`);
  $('tgHint').textContent = heading == null ? 'Brak kompasu — strzałka względem północy' : 'Kompas telefonu · trzymaj płasko';
}

/* ---------- ekrany: dowódca ---------- */
function memberRow(m) {
  const cls = silentClass(m);
  return `<div class="item" style="${m.sos ? 'border:2px solid var(--sos)' : ''}"><div class="l"><b>${esc(label(m.id))}${m.sector ? ' · sektor ' + m.sector : ''}${m.sos ? ' · SOS' : ''}</b>
    <span>${esc(statusLabel(m))} · ${heardTxt(m)} · ${batTxt(m.bat)}${m.hops != null ? ' · ' + m.hops + ' hop' : ''}</span></div>
    ${m.sos && !m.sos.acked ? `<button class="btn sos small" style="font-size:14px;letter-spacing:0" data-ack="${m.id}:${m.sos.seq}">Przyjmij</button>` : `<span class="dot ${cls}"></span>`}</div>`;
}
function scrMapaD() {
  const list = membersList().filter((m) => m.id !== 0);
  return `${topBar()}<div id="cmdMain" class="screen">
    <div id="map" class="map"></div>
    <div class="side pad">
      <div class="row"><button class="btn acc small" style="flex:1" id="apelBtn">Apel</button><button class="btn small" style="flex:1" id="secBtn">${drawPts ? 'Rysuję…' : 'Nowy sektor'}</button></div>
      <div id="secDraw"></div>
      <div class="list">${list.map(memberRow).join('') || '<div class="sub">Nikt jeszcze nie nadaje</div>'}</div>
    </div></div>`;
}
function renderSectorDraw() {
  const el = $('secDraw'); if (!el) return;
  if (!drawPts) { el.innerHTML = ''; return; }
  const next = Math.max(0, ...A.sectors.keys()) + 1;
  el.innerHTML = `<div class="card hot"><div class="h">Sektor ${next} · narożniki ${drawPts.length}/5</div><div class="sub">Dotykaj mapy, by dodać narożniki (3–5).</div>
    <label for="secMask">Przydział</label><select id="secMask"><option value="0">nikt</option><option value="14">Z1 (R1–R3)</option><option value="112">Z2 (R4–R6)</option></select>
    <div class="row"><button class="btn acc small" style="flex:1" id="secSend" ${drawPts.length < 3 ? 'disabled' : ''}>Wyślij</button><button class="btn small" style="flex:1" id="secCancel">Anuluj</button></div></div>`;
  $('secSend').onclick = async () => { const pts = drawPts.slice(0, 5); drawPts = null; await act(() => sendSector({ no: next, mask: +$('secMask').value, points: pts })); render(true); };
  $('secCancel').onclick = () => { drawPts = null; render(true); };
}
function scrZespol() {
  const list = membersList().filter((m) => m.id !== 0);
  return `${topBar()}<div class="pad">
    <div class="h">Zespoły</div>
    <table><tr><th>Kto</th><th>Status</th><th>Sektor</th><th>Słyszany</th><th>Bat.</th></tr>
    ${list.map((m) => `<tr><td><b>${esc(label(m.id))}</b>${m.sos ? ' <span class="bad">SOS</span>' : ''}</td><td>${esc(statusLabel(m))}</td><td>${m.sector || '—'}</td><td class="${silentClass(m)}">${heardTxt(m)}</td><td>${batTxt(m.bat)}</td></tr>`).join('')}</table>
    <div class="h">Sektory</div>
    <div class="list">${[...A.sectors.values()].map((s) => `<div class="item"><div class="l"><b>Sektor ${s.no}</b><span>${SECTOR_STATUS[s.status] || ''} · ${s.pct || 0}%</span></div>
      <select data-secst="${s.no}" style="width:auto">${SECTOR_STATUS.map((n, i) => `<option value="${i}" ${i === s.status ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`).join('') || '<div class="sub">Brak sektorów — narysuj na mapie</div>'}</div>
    <div class="sub">Zajętość kanału przez dowódcę (szac.): ${myAirPct().toFixed(1)}%</div>
  </div>`;
}
function scrDziennik() {
  return `${topBar()}<div class="pad"><div class="h">Dziennik</div><div class="list">${A.log.slice().reverse().map((e) => `<div class="item" style="${e.kind === 'sos' && e.ack === 'czeka' ? 'border:2px solid var(--sos)' : ''}"><div class="l"><b>${new Date(e.ts).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })} ${esc(label(e.id))}</b><span>${esc(e.text)}</span></div>${me.isCmd && e.kind === 'sos' && e.ack === 'czeka' ? `<button class="btn sos small" style="font-size:14px;letter-spacing:0" data-ack="${e.id}:${e.seq}">Przyjmij</button>` : ''}</div>`).join('') || '<div class="sub">Pusto</div>'}</div></div>`;
}

/* ---------- menu (start, akcja, ustawienia) ---------- */
let scanList = [];
ble.on('scan', (d) => { if (!scanList.find((x) => x.id === d.id)) { scanList.push(d); if (screen === 'menu') render(true); } });
function scrMenu() {
  const cfg = channelCfg();
  const offer = A.offered && !A.action ? `<div class="card hot"><div class="h">Nowa akcja od dowódcy</div><div class="big">${esc(A.offered.name)}</div><div class="sub">Pozycja co ${A.offered.interval} s</div><button class="btn acc" id="joinBtn">Dołącz do akcji</button></div>` : '';
  const action = A.action ? `<div class="card"><div class="h">Akcja</div><div class="big">${esc(A.action.name)}</div><div class="sub">Start ${new Date(A.action.startedAt).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })} · pozycja co ${A.action.interval} s</div><button class="btn small" id="endBtn">${me.isCmd ? 'Zakończ akcję (dla wszystkich)' : 'Opuść akcję'}</button></div>`
    : me.isCmd ? `<div class="card hot"><div class="h">Nowa akcja</div><label for="acName">Nazwa</label><input id="acName" placeholder="[Nazwa akcji]"><label for="acIv">Pozycja co (s)</label><select id="acIv"><option>30</option><option selected>60</option><option>120</option></select><div class="sub">Punkt bazowy: Twoja pozycja GPS${pos.lat == null ? ' (brak — środek mapy)' : ''}</div><button class="btn acc" id="startBtn">Utwórz akcję i wyślij</button></div>` : '';
  return `<div class="pad">
    <div class="row between"><div class="title" style="font-size:24px">MeSAR</div><span class="sub">${esc(label(me.id))}</span></div>
    ${offer}${action}
    <div class="card"><div class="h">Radio</div>
      <div class="sub">${S.connected ? `Połączono: ${esc(ble.device?.name || '')} · ${S.self ? esc(S.self.name) : ''} · bateria ${batTxt(battPct())}` : demo.on ? 'Tryb demo (bez radia)' : 'Nie połączono'}</div>
      ${S.connected ? '<button class="btn small" id="discBtn">Rozłącz</button>' : `<button class="btn acc" id="connBtn">${ble.native ? 'Szukaj radia' : 'Połącz z radiem'}</button>`}
      ${scanList.map((d) => `<button class="item btn" data-dev="${esc(d.id)}" style="min-height:52px"><span class="l"><b>${esc(d.name || d.id)}</b></span></button>`).join('')}
      <button class="btn small" id="demoBtn">${demo.on ? 'Wyłącz demo' : 'Tryb demo (bez radia)'}</button>
    </div>
    <div class="card"><div class="h">Kim jestem</div>
      <label for="myId">Rola</label><select id="myId">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<option value="${i}" ${i === me.id ? 'selected' : ''}>${i === 0 ? 'Dowódca (wóz)' : 'Ratownik R' + i}</option>`).join('')}</select>
      <label for="myName">Kryptonim</label><input id="myName" value="${esc(roster()[me.id] || '')}">
      ${me.isCmd ? '' : `<label for="myTeam">Zespół</label><select id="myTeam">${['Z1', 'Z2', 'Pies', 'Dron'].map((z) => `<option ${z === me.team ? 'selected' : ''}>${z}</option>`).join('')}</select>`}
    </div>
    <div class="card"><div class="h">Kanał akcji</div><div class="sub">${esc(cfg.name)} ${S.channelOk ? '· w radiu' : ''}</div>
      <label for="chName">Nazwa (#hashtag albo prywatny)</label><input id="chName" value="${esc(cfg.name)}">
      <label for="chKey">Klucz (tylko kanał prywatny, 32 hex)</label><input id="chKey" placeholder="puste dla #hashtag">
      <button class="btn small" id="chSave">Zapisz kanał</button></div>
    <div class="card"><div class="h">Pozycja</div>
      <div class="grid4" style="grid-template-columns:repeat(3,minmax(0,1fr))">${[['auto', 'Auto'], ['wio', 'GPS Wio'], ['telefon', 'Telefon']].map(([k, n]) => `<button class="btn small ${G.mode === k ? 'on' : ''}" data-gps="${k}">${n}</button>`).join('')}</div>
      <div class="sub">${esc(gpsStatus().text)}${G.bg ? ' · śledzenie w tle włączone' : ble.native ? '' : ' · w przeglądarce tylko z włączonym ekranem'}</div>
      <div class="sub">${G.mode === 'telefon' ? 'Pozycja z telefonu. Działa w kieszeni, ale dokładność spada pod kurtką.' : 'GPS Wio jest dokładniejszy tylko z widokiem nieba: radio na zewnątrz – szelka plecaka albo ramię kurtki, antena w górę.'}</div>
      ${S.connected && G.mode !== 'telefon' && G.wioGpsOn === false ? '<button class="btn small acc" id="wioGpsOn">Włącz GPS w radiu</button>' : ''}
      ${G.err ? `<div class="sub" style="color:var(--bad,#e5484d)">${esc(G.err)}</div>${ble.native ? '<button class="btn small" id="gpsSettings">Ustawienia lokalizacji</button>' : ''}` : ''}
    </div>
    <div class="card"><div class="h">Wygląd</div><div class="grid4" style="grid-template-columns:repeat(3,minmax(0,1fr))">${[['auto', 'Auto (słońce)'], ['noc', 'Noc'], ['dzien', 'Dzień']].map(([k, n]) => `<button class="btn small ${store.get('theme', 'auto') === k ? 'on' : ''}" data-theme="${k}">${n}</button>`).join('')}</div></div>
    <div class="sub">MeSAR MVP · protokół 0.1 · transport tekstowy kanału</div>
  </div>`;
}

/* ---------- ekran SOS ---------- */
function renderSos() {
  const el = $('sosScreen');
  if (!A.mySos) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  el.innerHTML = `<div class="h" style="color:#ffb3b6">Alarm aktywny</div><div class="ring"><div class="core">SOS</div></div>
    <div class="title" style="font-size:24px">SOS wysłane</div>
    <div style="color:${A.mySos.acked ? '#7fe0a8' : '#ffd6d8'};font-weight:800">${A.mySos.acked ? 'Dowódca przyjął – pomoc w drodze' : 'Czekam na potwierdzenie dowódcy'}</div>
    <div class="card"><div class="row between"><span>Od</span><b>${ago(A.mySos.since)}</b></div><div class="row between"><span>Pozycja</span><b>${pos.lat != null ? pos.lat.toFixed(5) + ' N · ' + pos.lon.toFixed(5) + ' E' : '—'}</b></div><div class="row between"><span>Ponawianie</span><b>${A.mySos.acked ? 'co 2 min' : 'co 30 s'}</b></div></div>
    <div style="flex:1"></div><button class="btn" id="sosCancel" style="width:100%;background:#2a0a0a;border-color:#666;color:#fff">Odwołaj SOS – przytrzymaj 3 s</button>`;
  holdButton($('sosCancel'), 3000, () => act(() => cancelSos()));
}

/* ---------- render ---------- */
const SCR = { mapa: () => (me.isCmd ? scrMapaD() : scrMapaR()), meldunki: scrMeldunki, punkt: scrPunkt, menu: scrMenu, zespol: scrZespol, dziennik: scrDziennik };
let lastFull = 0;
function render(force) {
  applyTheme(); renderTabs(); renderSos();
  const focus = document.activeElement && ['INPUT', 'SELECT'].includes(document.activeElement.tagName);
  if (screen === 'mapa' && map && !force) {
    updateMap();
    // panel i lista bez ruszania mapy
    const side = document.querySelector('#cmdMain .side .list'), panel = document.querySelector('.panel');
    if (me.isCmd && side) side.innerHTML = membersList().filter((m) => m.id !== 0).map(memberRow).join('');
    const top = document.querySelector('.top'); if (top) top.outerHTML = topBar();
    void panel;
    return;
  }
  if (focus && !force) return;
  if (!force && Date.now() - lastFull < 300) { clearTimeout(render.t); render.t = setTimeout(() => render(), 300); return; }
  lastFull = Date.now();
  destroyMap();
  app.innerHTML = (SCR[screen] || SCR.mapa)();
  bind();
  if ($('map')) { ensureMap($('map')); updateMap(); renderSectorDraw(); setTimeout(() => map && map.invalidateSize(), 50); }
  if (screen === 'punkt') drawCompass();
}
sar.on('change', () => render());

async function act(fn) { try { await fn(); } catch (e) { toast(e.message || String(e)); } }
function bind() {
  app.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => go(b.dataset.go)));
  app.querySelectorAll('[data-rep]').forEach((b) => (b.onclick = () => act(async () => { const t = $('repText') ? $('repText').value : ''; await report(+b.dataset.rep, t); if ($('repText')) $('repText').value = ''; toast('Wysłano: ' + REPORT_LABEL[+b.dataset.rep], 2000); })));
  app.querySelectorAll('[data-st]').forEach((b) => (b.onclick = () => act(() => setStatus(+b.dataset.st))));
  app.querySelectorAll('[data-tg]').forEach((b) => (b.onclick = () => { target = b.dataset.tg; drawCompass(); }));
  app.querySelectorAll('[data-ack]').forEach((b) => (b.onclick = () => { const [id, s] = b.dataset.ack.split(':').map(Number); act(() => ack(id, s)); }));
  app.querySelectorAll('[data-secst]').forEach((s) => (s.onchange = () => act(() => sectorStatus(+s.dataset.secst, +s.value))));
  app.querySelectorAll('[data-theme]').forEach((b) => (b.onclick = () => { store.set('theme', b.dataset.theme); render(true); }));
  app.querySelectorAll('[data-dev]').forEach((b) => (b.onclick = () => act(async () => { const d = scanList.find((x) => x.id === b.dataset.dev); await stopScan(); await connect(d); scanList = []; })));
  if ($('sosBtn')) holdButton($('sosBtn'), 2000, () => act(() => sos(0)));
  if ($('apelBtn')) $('apelBtn').onclick = () => act(() => apel());
  if ($('secBtn')) $('secBtn').onclick = () => { drawPts = drawPts ? null : []; render(true); };
  if ($('joinBtn')) $('joinBtn').onclick = () => { joinOffered(); go('mapa'); };
  if ($('endBtn')) $('endBtn').onclick = () => { if (confirm(me.isCmd ? 'Zakończyć akcję dla wszystkich?' : 'Opuścić akcję?')) act(() => endAction()); };
  if ($('startBtn')) $('startBtn').onclick = () => act(async () => {
    const c = pos.lat != null ? { lat: pos.lat, lon: pos.lon } : { lat: 49.8, lon: 19.05 };
    await startAction({ name: $('acName').value.trim() || 'Akcja', ...c, interval: +$('acIv').value });
    go('mapa');
  });
  if ($('connBtn')) $('connBtn').onclick = () => act(async () => { if (ble.native) { scanList = []; await startScan(); render(true); } else await connect(); });
  if ($('discBtn')) $('discBtn').onclick = () => act(() => disconnect());
  if ($('demoBtn')) $('demoBtn').onclick = () => { if (demo.on) { stopDemo(); setTransport(S.connected ? radioTransport : null); } else startDemo(); render(true); };
  if ($('myId')) $('myId').onchange = () => { me.id = +$('myId').value; render(true); };
  if ($('myName')) $('myName').onchange = () => { const r = roster(); r[me.id] = $('myName').value.trim() || r[me.id]; setRoster(r); };
  if ($('myTeam')) $('myTeam').onchange = () => { me.team = $('myTeam').value; };
  if ($('chSave')) $('chSave').onclick = () => act(async () => { await setChannelCfg($('chName').value.trim(), $('chKey').value.trim().toLowerCase() || null); toast('Kanał zapisany', 2000); render(true); });
  if ($('meBtn')) $('meBtn').onclick = centerMe;
  app.querySelectorAll('[data-gps]').forEach((b) => (b.onclick = () => { setGpsMode(b.dataset.gps); render(true); }));
  if ($('wioGpsOn')) $('wioGpsOn').onclick = () => act(async () => { await enableWioGps(); toast('GPS w radiu włączony – pierwszy fix do kilku minut', 4000); render(true); });
  if ($('gpsSettings')) $('gpsSettings').onclick = () => openSettings();
}

/* ---------- start ---------- */
applyTheme();
startPhone();
render(true);
const last = store.get('device', null);
if (last && ble.native) connect(last).catch(() => {});
setInterval(() => { if (screen !== 'menu') render(); }, 15000); // „x min temu”, czas akcji
