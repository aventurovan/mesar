/* MeSAR — DEMO z samouczkiem (demo.<domena>): pięciominutowa akcja bez sterowania.
 * Prawdziwa aplikacja dowódcy; scenariusz klika ją sam (sztuczny kursor), a symulowani ratownicy nadają ramki
 * tą samą drogą co radio (demo.js inject). Klik i klawiatura widza są zablokowane, dane są zmyślone.
 * Miejsce: zapora w Wapienicy (jezioro Wielka Łąka). Plan: docs/makiety/demo/PLAN.md.
 * Testy: ?tour&x=10 — dziesięć razy szybciej. */
import { T, REPORT } from './sarproto.js';
import { A, sendSector, saveTeam, sendTask, savePoint, nextPointNo } from './sar.js';
import { inject, m2ll, lawn } from './demo.js';
import { GS, guests } from './guests.js';
import { SCR } from './screens.js';
import { onLine as droneLine } from './drones.js';
import { MESAR_TILES } from './maps.js';
import { store } from './util.js';

const Q = new URLSearchParams(location.search);
const X = Math.max(1, +(Q.get('x') || 1));      // przyspieszenie (testy)
const LEN = 300;                                  // 5:00
const DAM = { lat: 49.77295, lon: 18.97133 };    // zapora (korona), punkt ostatnio widziany: parking przy zaporze
const LKP = m2ll(DAM, 40, 45);
const ll = (e, n) => m2ll(LKP, e, n);
const CHAP = ['Start', 'Akcja', 'SARIA', 'Wywiad', 'Mapa', 'Łączność', 'Zespoły', 'Zadania', 'Ekran', 'Szukanie', 'Koniec'];
const NAME = 'Ćwiczenie — zaginiony senior, zapora w Wapienicy';

/* sektory (metry od punktu ostatnio widziany: wschód, północ) */
const SEC = {
  1: [[-1000, 80], [-180, 80], [-180, 720], [-1000, 720]],          // S-01 Alfa — las pod Palenicą
  2: [[-1150, -1250], [-560, -1250], [-560, 40], [-1150, 40]],      // S-02 Bravo — stoki Jaworzyny
  3: [[-520, -1350], [120, -1350], [120, -620], [-520, -620]],      // S-03 K9 — potok powyżej jeziora
  4: [[-460, -600], [160, -600], [160, 60], [-460, 60]],            // S-04 dron — jezioro i brzegi
};
const TEAMS = [
  { no: 1, name: 'ALFA', kind: 8, ids: [11, 12, 13], sec: 1 },
  { no: 2, name: 'BRAVO', kind: 7, ids: [14, 15], sec: 2 },
  { no: 3, name: 'K9', kind: 9, ids: [16], sec: 3 },
];
const PEOPLE = [[11, 'Żbik', 1], [12, 'Ryś', 1], [13, 'Borsuk', 1], [14, 'Wilk', 2], [15, 'Sokół', 2], [16, 'Kuna', 3]];
const DOG = [[0, -40], [70, -260], [-60, -520], [-190, -640], [-230, -800], [-260, -960], [-300, -1120]];   // pies wzdłuż potoku
const CAP = [-205, -705], FOUND = [-290, -1100];

let api, T0 = 0, sims = [], simSpeed = 1, running = false, lastSim = 0, phoneMap = null, phoneOwner = 11, clockT = null;
const now = () => ((performance.now() - T0) * X) / 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms / X));
const until = (s) => sleep(Math.max(0, (s - now()) * 1000));
const $ = (sel) => (typeof sel === 'string' ? document.querySelector(sel) : sel);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/* ---------- warstwa samouczka ---------- */
const CSS = `
#tourBlock{position:fixed;inset:0;z-index:99990;cursor:default;background:transparent}
#tourCur{position:fixed;z-index:100005;left:0;top:0;width:30px;height:30px;pointer-events:none;transform:translate(-3px,-2px);filter:drop-shadow(0 2px 4px rgba(0,0,0,.6))}
#tourCur i{position:absolute;left:-13px;top:-13px;width:30px;height:30px;border-radius:50%;border:3px solid #ffd400;opacity:0;transform:scale(.4)}
#tourCur.clk i{animation:tclk .5s ease-out}
@keyframes tclk{0%{opacity:1;transform:scale(.4)}100%{opacity:0;transform:scale(1.4)}}
#tourSpot{position:fixed;z-index:99995;pointer-events:none;border:2px solid #ffd400;border-radius:12px;box-shadow:0 0 0 9999px rgba(0,0,0,.36),0 0 24px rgba(255,212,0,.5);transition:all .45s ease;opacity:0}
#tourCap{position:fixed;left:50%;transform:translateX(-50%);bottom:22px;width:min(880px,calc(100vw - 420px));z-index:100000;background:rgba(10,10,10,.96);border:1px solid #333;border-radius:16px;padding:16px 20px 14px;box-shadow:0 12px 40px rgba(0,0,0,.6);color:#eee;font-family:inherit;pointer-events:none;transition:bottom .3s}
#tourCap.top{bottom:auto;top:62px}
#tourCap .h{display:flex;align-items:center;gap:12px}#tourCap .n{background:#ffd400;color:#000;font-weight:800;font-size:13px;border-radius:7px;padding:3px 8px}
#tourCap b.t{font-size:19px;font-weight:800}#tourCap .tm{margin-left:auto;font-size:12px;color:#8a8a8a;font-weight:700;font-variant-numeric:tabular-nums}
#tourCap p{font-size:15px;line-height:1.45;color:#dcdcdc;margin:8px 0 0}
#tourCap .bar{display:grid;grid-template-columns:repeat(11,1fr);gap:4px;margin-top:12px}#tourCap .bar i{height:5px;border-radius:3px;background:#2a2a2a}#tourCap .bar i.d{background:#ffd400}
#tourCap .chap{display:grid;grid-template-columns:repeat(11,1fr);gap:4px;margin-top:5px;font-size:10px;color:#777;font-weight:700;text-align:center}#tourCap .chap span.on{color:#ffd400}
#tourBadge{position:fixed;top:54px;left:50%;transform:translateX(-50%);z-index:100000;background:#ffd400;color:#000;font-weight:800;font-size:12px;border-radius:20px;padding:4px 12px;letter-spacing:.04em;pointer-events:none}
#tourPhone{position:fixed;right:26px;bottom:22px;width:300px;height:600px;z-index:100001;background:#000;border:3px solid #3a3a3a;border-radius:38px;padding:11px;box-shadow:0 18px 50px rgba(0,0,0,.7);transition:transform .45s ease,opacity .45s;transform:translateX(380px);opacity:0;pointer-events:none;color:#eee}
#tourPhone.on{transform:none;opacity:1}
#tourPhone .lab{position:absolute;top:-28px;left:0;right:0;text-align:center;font-size:12px;font-weight:800;color:#ffd400;letter-spacing:.06em}
#tourPhone .scr{width:100%;height:100%;border-radius:28px;overflow:hidden;background:#0a0a0a;position:relative;display:flex;flex-direction:column}
#tourPhone .ph{display:flex;justify-content:space-between;align-items:center;padding:12px 16px 10px;font-size:13px;font-weight:800;border-bottom:1px solid #222}
#tourPhone .ph .ok{color:#3ddc84;font-size:11px}
#tourPhone .pm{flex:1;position:relative;background:#111}
#tourPhone .pm .leaflet-tile-pane{filter:invert(1) hue-rotate(180deg) brightness(.62) contrast(1.15) saturate(.4)}
#tourPhone .pb{padding:12px;display:flex;flex-direction:column;gap:8px;font-size:13px}
#tourPhone .card{background:#151515;border:1px solid #2a2a2a;border-radius:12px;padding:10px 12px;line-height:1.35}
#tourPhone .btnp{background:#ffd400;color:#000;font-weight:800;border-radius:12px;padding:13px;text-align:center;font-size:15px}
#tourPhone .btng{background:#123b22;border:1px solid #2f9d5b;color:#c9f5d9;font-weight:800;border-radius:12px;padding:11px;text-align:center}
#tourPhone .row2{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px}#tourPhone .row2 span{border:1px solid #333;border-radius:10px;padding:9px 0;text-align:center;font-weight:700;font-size:12px}
#tourPhone .row2 span.sos{border-color:#e5484d;color:#ff8a8a}
#tourModal{position:fixed;inset:0;z-index:99998;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);opacity:0;transition:opacity .35s;pointer-events:none}
#tourModal.on{opacity:1}
#tourModal .box{background:#111;border:2px solid #ffd400;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.7);color:#eee;padding:22px 24px;max-width:780px}
#tourModal .sh{display:flex;align-items:center;gap:12px;margin-bottom:14px}#tourModal .sh b{font-size:24px;font-weight:800}
#tourModal .tag{background:#16294a;color:#9cc3ff;font-weight:800;font-size:12px;border-radius:6px;padding:3px 8px}
#tourModal .gr{display:grid;grid-template-columns:200px 1fr;gap:20px}
#tourModal .ph{border-radius:12px;overflow:hidden;background:#1c2a38;position:relative;height:260px}#tourModal .ph img{width:100%;height:100%;object-fit:cover}
#tourModal .ph span{position:absolute;left:0;right:0;bottom:0;background:rgba(0,0,0,.75);font-size:11px;font-weight:800;text-align:center;padding:5px;letter-spacing:.06em}
#tourModal dl{display:grid;grid-template-columns:150px 1fr;gap:7px 14px;margin:0;font-size:15px}#tourModal dt{color:#999}#tourModal dd{margin:0;font-weight:700}
#tourModal .note{margin-top:14px;border:1px solid #6b5a00;background:#1d1800;color:#ffd400;border-radius:10px;padding:9px 12px;font-size:13px}
#tourModal .acts{display:flex;gap:10px;margin-top:14px}#tourModal .acts span{border:1px solid #444;border-radius:10px;padding:10px 16px;font-weight:800;font-size:14px}#tourModal .acts span.p{background:#ffd400;color:#000;border-color:#ffd400}
#tourModal .tv{width:min(1180px,86vw);height:min(640px,70vh);background:#000;border:10px solid #1b1b1b;border-radius:14px;position:relative}
#tourModal .tv iframe{width:100%;height:100%;border:0;background:#000}
#tourModal .tvl{position:absolute;top:-34px;left:0;font-weight:800;color:#ffd400;font-size:14px;letter-spacing:.04em}
#tourEnd{position:fixed;inset:0;z-index:100010;background:rgba(5,7,10,.94);display:flex;align-items:center;justify-content:center;color:#eee;text-align:center}
#tourEnd h1{font-size:40px;margin:0 0 10px}#tourEnd p{font-size:17px;color:#bbb;max-width:640px;margin:0 auto 26px;line-height:1.5}
#tourEnd button{background:#ffd400;color:#000;border:0;border-radius:12px;font-size:18px;font-weight:800;padding:15px 28px;cursor:pointer}
#tourEnd a{display:block;margin-top:18px;color:#9fb0c3;font-size:14px}
`;
let cur, spotEl, capEl, phoneEl, modalEl, capState = { ch: 0, title: '', text: '' };
function overlay() {
  document.head.appendChild(el('style', '', CSS));
  const block = el('div'); block.id = 'tourBlock';
  for (const ev of ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'dblclick', 'contextmenu', 'wheel', 'touchstart', 'touchmove'])
    block.addEventListener(ev, (e) => { e.preventDefault(); e.stopPropagation(); }, { passive: false });
  // klawiatura zablokowana (skróty aplikacji też)
  for (const ev of ['keydown', 'keyup', 'keypress']) window.addEventListener(ev, (e) => { if (e.isTrusted) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  cur = el('div', '', '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2l15 11-6.5 1.2L16 21l-3 1.4-3.4-6.9L4 20z" fill="#fff" stroke="#000" stroke-width="1.3" stroke-linejoin="round"/></svg><i></i>'); cur.id = 'tourCur';
  cur.style.left = innerWidth / 2 + 'px'; cur.style.top = innerHeight / 2 + 'px';
  spotEl = el('div'); spotEl.id = 'tourSpot';
  capEl = el('div'); capEl.id = 'tourCap';
  phoneEl = el('div', '', '<div class="lab"></div><div class="scr"></div>'); phoneEl.id = 'tourPhone';
  modalEl = el('div'); modalEl.id = 'tourModal';
  const badge = el('div', '', 'DEMO · dane zmyślone'); badge.id = 'tourBadge';
  document.body.append(block, spotEl, modalEl, phoneEl, capEl, badge, cur);
}

/* kursor: płynny ruch do elementu (albo punktu) i kliknięcie prawdziwego przycisku aplikacji */
let cx = innerWidth / 2, cy = innerHeight / 2;
function center(t) {
  if (t && typeof t.x === 'number') return t;
  const e = $(t); if (!e) return null;
  const r = e.getBoundingClientRect(); if (!r.width && !r.height) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
function moveTo(t, ms = 700) {
  const p = center(t); if (!p) return Promise.resolve(false);
  const x0 = cx, y0 = cy, d = Math.max(1, ms / X), t0 = performance.now();
  return new Promise((res) => {
    const f = () => {
      const k = Math.min(1, (performance.now() - t0) / d), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      cx = x0 + (p.x - x0) * e; cy = y0 + (p.y - y0) * e; cur.style.left = cx + 'px'; cur.style.top = cy + 'px';
      if (k < 1) requestAnimationFrame(f); else res(true);
    };
    requestAnimationFrame(f);
  });
}
function ripple() { cur.classList.remove('clk'); void cur.offsetWidth; cur.classList.add('clk'); }
async function click(sel, ms = 700) {
  if (!await moveTo(sel, ms)) { console.warn('[demo] brak elementu', sel); return false; }
  ripple(); await sleep(140);
  const e = $(sel); if (e) e.click();
  await sleep(250); return true;
}
async function type(sel, text, ms = 32) {
  let e = $(sel); if (!e) { console.warn('[demo] brak pola', sel); return; }
  await moveTo(e, 450); ripple();
  e.value = '';
  for (const ch of text) {
    e = $(sel); if (!e) return;
    e.value += ch; e.dispatchEvent(new Event('input', { bubbles: true }));
    await sleep(ms);
  }
  e.dispatchEvent(new Event('change', { bubbles: true }));
}
function spot(sel, pad = 6) {
  const e = sel && $(sel);
  if (!e) { spotEl.style.opacity = 0; return; }
  const r = e.getBoundingClientRect();
  Object.assign(spotEl.style, { borderRadius: '12px', left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + 2 * pad + 'px', height: r.height + 2 * pad + 'px', opacity: 1 });
}
function spotAt(p, r) { Object.assign(spotEl.style, { left: p.x - r + 'px', top: p.y - r + 'px', width: 2 * r + 'px', height: 2 * r + 'px', opacity: 1, borderRadius: '50%' }); }
function cap(ch, title, text, top = false) {
  capState = { ch, title, text };
  capEl.classList.toggle('top', top);
  capEl.innerHTML = `<div class="h"><span class="n">${ch + 1} / 11</span><b class="t">${title}</b><span class="tm"></span></div><p>${text}</p>
    <div class="bar">${CHAP.map((_, i) => `<i class="${i <= ch ? 'd' : ''}"></i>`).join('')}</div>
    <div class="chap">${CHAP.map((n, i) => `<span class="${i === ch ? 'on' : ''}">${n}</span>`).join('')}</div>`;
  tickClock();
}
function tickClock() { const t = capEl.querySelector('.tm'); if (t) t.textContent = `${mmss(Math.min(LEN, now()))} / 5:00`; }
const nav = (k) => click(`.dtabs [data-go="${k}"], header [data-go="${k}"], [data-go="${k}"]`, 600);

/* ---------- telefon ratownika (podgląd) ---------- */
function phone(mode, opt = {}) {
  if (!mode) { phoneEl.classList.remove('on'); return; }
  const who = PEOPLE.find((p) => p[0] === phoneOwner), team = TEAMS.find((t) => t.ids.includes(phoneOwner));
  phoneEl.querySelector('.lab').textContent = `TELEFON RATOWNIKA · ${who[1].toUpperCase()}`;
  const scr = phoneEl.querySelector('.scr');
  const head = `<div class="ph"><span>MeSAR · ${who[1]}${team && A.approved.has(phoneOwner) ? ' · ' + team.name : ''}</span><span class="ok">● SF6</span></div>`;
  const keep = phoneMap && scr.querySelector('.pm');
  if (mode === 'join') {
    if (phoneMap) { phoneMap.remove(); phoneMap = null; }
    scr.innerHTML = head + `<div class="pb" style="flex:1;justify-content:center">
      <div class="card"><div style="color:#ffd400;font-weight:800;font-size:12px;letter-spacing:.05em">AKCJA W EFEKCIE RADIA</div>
        <div style="font-weight:800;font-size:16px;margin-top:4px">${NAME}</div>
        <div style="color:#999;margin-top:4px">Dowódca: OSP Stare Bielsko · ${opt.km || '5,3'} km od Ciebie</div></div>
      <div class="card" style="color:#bbb">Rysopis: mężczyzna ok. 78 lat, brązowa kurtka, beżowa czapka, laska.<br><span style="color:#777">(bez nazwiska i zdjęcia — te zostają u dowódcy)</span></div>
      <div class="btnp" id="phJoin">${opt.wait ? 'Czekam na zatwierdzenie…' : 'Dołącz do akcji'}</div></div>`;
  } else {
    const body = mode === 'photo'
      ? `<div class="card" style="padding:0;overflow:hidden"><svg viewBox="0 0 260 150" width="100%" style="display:block;background:#2b3a22">
          <rect y="100" width="260" height="50" fill="#3c2f1f"/><path d="M0 110 Q60 95 130 112 T260 104 V150 H0Z" fill="#4a3a27"/>
          <g transform="translate(118 92)"><ellipse cx="0" cy="18" rx="34" ry="8" fill="#000" opacity=".35"/><path d="M-30 14 Q-28 -16 0 -18 Q28 -16 30 14 Z" fill="#c9b48a"/><path d="M-38 14 H38 Q36 22 0 22 Q-36 22 -38 14Z" fill="#b39f76"/><path d="M-22 -4 H22" stroke="#9c875f" stroke-width="3"/></g>
          <text x="8" y="16" fill="#fff" font-size="10" font-weight="700">15:21 · S-03</text></svg>
          <div style="padding:8px 10px;font-weight:700">Beżowa czapka przy potoku</div></div>
        <div class="${opt.sent ? 'btng' : 'btnp'}" id="phSend">${opt.sent ? '✓ Wysłano: znalezisko ze zdjęciem' : 'Wyślij znalezisko'}</div>`
      : mode === 'found'
        ? `<div class="btng" style="text-align:left">✓ Wysłano: ODNALEZIONY<div style="font-weight:600;font-size:12px;margin-top:3px">osoba przytomna, wychłodzona · pozycja dołączona</div></div>
          <div class="card">Zespół BRAVO idzie do was · <b>${opt.eta || 'ok. 9 min'}</b></div><div class="card">Dowódca: <b style="color:#ffd400">„Zostańcie na miejscu”</b></div>`
        : `<div class="card">${opt.task || (team ? `Zespół <b>${team.name}</b> · sektor <b>S-0${team.sec}</b>` : 'Zatwierdzono — czekam na przydział')}</div>
          <div class="row2"><span>Meldunek</span><span>Znalezisko</span><span class="sos">SOS</span></div>`;
    scr.innerHTML = head + `<div class="pm"></div><div class="pb">${body}</div>`;
    if (keep) { phoneMap.remove(); phoneMap = null; }
    phoneMapInit(scr.querySelector('.pm'));
  }
  phoneEl.classList.add('on');
}
function phoneMapInit(box) {
  if (!window.L) return;
  const x = sims.find((s) => s.id === phoneOwner) || { lat: LKP.lat, lon: LKP.lon };
  phoneMap = L.map(box, { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, touchZoom: false }).setView([x.lat, x.lon], 15);
  L.tileLayer(`${MESAR_TILES}/mapa/{z}/{x}/{y}.png`, { maxZoom: 17 }).addTo(phoneMap);
  phoneMap._mesar = L.layerGroup().addTo(phoneMap);
  phoneDraw();
}
function phoneDraw() {
  if (!phoneMap) return;
  const g = phoneMap._mesar; g.clearLayers();
  const team = TEAMS.find((t) => t.ids.includes(phoneOwner)), s = team && A.sectors.get(team.sec);
  if (s && s.points) L.polygon(s.points.map((p) => [p.lat, p.lon]), { color: '#ffd400', weight: 2, dashArray: '6 6', fillOpacity: 0.08 }).addTo(g);
  const x = sims.find((y) => y.id === phoneOwner);
  if (x) {
    if (x.trail.length > 1) L.polyline(x.trail, { color: '#3ddc84', weight: 4, opacity: 0.85 }).addTo(g);
    L.circleMarker([x.lat, x.lon], { radius: 9, color: '#fff', weight: 3, fillColor: x.found ? '#e5484d' : '#2f81f7', fillOpacity: 1 }).addTo(g);
    phoneMap.panTo([x.lat, x.lon], { animate: false });
  }
}

/* ---------- symulowani ratownicy ---------- */
function simsInit() {
  sims = PEOPLE.map(([id, name, team], k) => {
    const t = TEAMS.find((x) => x.no === team), i = t.ids.indexOf(id);
    const rect = SEC[t.sec];
    const route = team === 3 ? DOG.slice(1) : team === 1 ? lawn(rect, 'N', 230, i * 70) : lawn(rect, 'W', 260, i * 110);
    const st = { e: 10 + k * 6, n: -6 - k * 4 }, p = ll(st.e, st.n);
    return { id, name, team, sec: t.sec, route, leg: 0, e: st.e, n: st.n, lat: p.lat, lon: p.lon, speed: team === 3 ? 1.6 : 1.25, bat: 97 - k * 4, trail: [], go: false };
  });
}
function walk(x, dt) {
  if (!x.go || x.hold) return;
  let left = x.speed * dt;
  while (left > 0 && x.leg < x.route.length) {
    const [te, tn] = x.route[x.leg], de = te - x.e, dn = tn - x.n, d = Math.hypot(de, dn);
    if (d <= left) { x.e = te; x.n = tn; x.leg++; left -= d; } else { x.e += (de / d) * left; x.n += (dn / d) * left; left = 0; }
  }
  if (x.leg >= x.route.length) { x.leg = 0; x.route = x.route.slice().reverse(); }
  const p = ll(x.e, x.n); x.lat = p.lat; x.lon = p.lon; x.bat = Math.max(20, x.bat - 0.01 * dt);
  const l = x.trail[x.trail.length - 1];
  if (!l || Math.hypot((l[0] - x.lat) * 111320, (l[1] - x.lon) * 72000) > 12) x.trail.push([x.lat, x.lon]);
}
function simTick() {
  if (!running || !A.action) return;
  const t = now(), dt = Math.min(30, (t - lastSim)) * simSpeed; lastSim = t;
  for (const x of sims) {
    if (!A.approved.has(x.id)) continue;
    walk(x, dt);
    inject({ type: T.POS, id: x.id, lat: x.lat, lon: x.lon, alt: 460 + Math.max(0, x.n) / 6, acc: 4 + (x.id % 3), bat: Math.round(x.bat), flags: 1, sector: x.go ? x.sec : 0 });
  }
  if (t > 168 && t < 262) {   // dron (Remote ID) zygzakiem nad jeziorem
    const r = lawn(SEC[4], 'E', 150), L2 = r.length, ph = ((t - 168) * simSpeed / 14) % L2, i = Math.floor(ph), f = ph - i;
    const [e1, n1] = r[i], [e2, n2] = r[(i + 1) % L2], p = ll(e1 + (e2 - e1) * f, n1 + (n2 - n1) * f);
    droneLine(JSON.stringify({ t: 'rid', mac: '60601F00D3M0', id: '1581F5FKD23A0012', lat: p.lat, lon: p.lon, h: 70, alt: 520, spd: 8, dir: e2 > e1 ? 90 : 270, rssi: -66, src: 'wifi', plat: LKP.lat, plon: LKP.lon }));
  }
  phoneDraw();
}
const say = (id, code, text = '', ref = null) => { const x = sims.find((y) => y.id === id); if (x) inject({ type: T.REPORT, id, lat: x.lat, lon: x.lon, code, ref: ref ?? x.sec, text }); };

/* ---------- okna pokazowe (SARIA, telewizor) ---------- */
function modal(html) {
  if (!html) { modalEl.classList.remove('on'); setTimeout(() => { if (!modalEl.classList.contains('on')) modalEl.innerHTML = ''; }, 400); return; }
  modalEl.innerHTML = html; modalEl.classList.add('on');
}
const SARIA = `<div class="box"><div class="sh"><b>Zgłoszenie z SARIA</b><span class="tag">SARIA · 14:20</span></div>
  <div class="gr"><div class="ph"><img src="img/demo/senior.svg" alt=""><span>ZDJĘCIE POGLĄDOWE</span></div>
  <div><dl><dt>Osoba</dt><dd>Jan Testowy, 78 lat</dd><dt>Rysopis</dt><dd>ok. 170 cm, siwe włosy, okulary</dd><dt>Ubiór</dt><dd>brązowa kurtka, beżowa czapka, laska</dd>
    <dt>Ostatnio widziany</dt><dd>parking przy zaporze w Wapienicy, 12:30</dd><dt>Choroby</dt><dd>otępienie (demencja), leki na serce</dd><dt>Zgłaszający</dt><dd>córka · 600 000 000</dd></dl>
    <div class="note">Dane osobowe i zdjęcie zostają u dowódcy — ratownicy dostają tylko rysopis.</div>
    <div class="acts"><span class="p" id="sariaGo">Wczytaj do wywiadu</span><span>Pokaż miejsce na mapie</span></div></div></div></div>`;

/* ---------- scenariusz ---------- */
async function setPlace() {
  const m = api.map(); if (!m) return;
  try { m.setView([LKP.lat - 0.0035, LKP.lon - 0.0035], 14.6); } catch { /* mapa jeszcze bez widoku */ }
}
function camera(o, ms) { const m = api.map(); if (m && m.gl) m.gl.easeTo({ ...o, duration: ms / X, essential: true }); }
function project(e, n) { const m = api.map(); if (!m) return null; const p = ll(e, n), r = m.getContainer().getBoundingClientRect(), q = m.latLngToContainerPoint([p.lat, p.lon]); return { x: r.left + q.x, y: r.top + q.y }; }
async function drawSector(no, team) {
  const pts = SEC[no]; const svgNs = 'http://www.w3.org/2000/svg';
  const sv = document.createElementNS(svgNs, 'svg'); sv.setAttribute('style', 'position:fixed;inset:0;width:100vw;height:100vh;z-index:99996;pointer-events:none');
  const pl = document.createElementNS(svgNs, 'polyline'); pl.setAttribute('fill', 'rgba(255,212,0,.12)'); pl.setAttribute('stroke', '#ffd400'); pl.setAttribute('stroke-width', '3'); pl.setAttribute('stroke-dasharray', '8 6');
  sv.appendChild(pl); document.body.appendChild(sv);
  const done = [];
  for (const [e, n] of [...pts, pts[0]]) {
    const p = project(e, n); if (!p) break;
    await moveTo(p, 380); ripple(); done.push(`${p.x},${p.y}`); pl.setAttribute('points', done.join(' '));
  }
  await sendSector({ no, team, points: pts.map(([e, n]) => ll(e, n)) }).catch((e) => console.warn(e));
  sv.remove();
}

async function run() {
  running = true; T0 = performance.now(); simsInit();
  clockT = setInterval(() => { tickClock(); simTick(); }, 1000 / Math.min(X, 4));

  // 0:00 Start — Pulpit
  cap(0, 'Witaj w MeSAR', 'MeSAR to łączność i mapa dla grupy poszukiwawczej OSP — działa przez radio LoRa (MeshCore), bez zasięgu GSM. Za chwilę przeprowadzimy całą akcję w 5 minut. Patrz na kursor — demo klika samo.');
  await sleep(2500); await moveTo('.dtabs', 900); spot('.dtabs', 4);
  await until(8); spot(null);
  cap(0, 'Pulpit dowódcy', 'Pulpit zbiera wszystko na jednym ekranie: liczniki akcji, mini-mapę, zespoły, sprawy wymagające uwagi, dziennik, sektory i łączność. Teraz jest pusto — akcji jeszcze nie ma.');
  await moveTo('.pwrap, .pw, .card', 900); await until(15);

  // 0:15 Akcje
  await nav('akcje');
  cap(1, 'Akcje i ćwiczenia', 'Archiwum: każda akcja i każde ćwiczenie zapisuje się samo — przebieg na osi czasu, ślady, raport i GPX. Nową akcję zaczynamy od wywiadu.');
  await sleep(1200); spot('.card'); await until(27); spot(null);
  await nav('wywiad'); await until(30);

  // 0:30 SARIA
  cap(2, 'Dane z SARIA', 'Zgłoszenie z systemu SARIA trafia do MeSAR jednym kliknięciem: osoba, zdjęcie, rysopis i miejsce, w którym ostatnio ją widziano. Zdjęcie i dane osobowe zostają tylko u dowódcy.', true);
  modal(SARIA); await sleep(1200);
  await moveTo('#sariaGo', 900); await until(40); ripple(); await sleep(300); modal(null); await sleep(400);
  const F = [['kto', 'Jan Testowy'], ['wiek', '78'], ['ubior', 'brązowa kurtka, beżowa czapka, laska; ok. 170 cm, siwe włosy, okulary'], ['zdrowie', 'demencja, leki na serce'], ['kiedy', 'dziś 12:30'], ['ktoWidzial', 'córka (parking przy zaporze)'], ['kierunek', 'spacer wokół jeziora'], ['zglaszajacy', 'córka · 600 000 000'], ['swd', 'SWD 2026/12/0457']];
  for (const [k, v] of F) await type(`[data-w="${k}"]`, v, 14);
  await until(47);
  await type('#lkpQ', `${LKP.lat.toFixed(5)}, ${LKP.lon.toFixed(5)}`, 18); await click('#lkpGo', 400);
  await until(50);

  // 0:50 Wywiad
  cap(3, 'Wywiad i kręgi prawdopodobieństwa', 'Profil „Senior / demencja” i teren górzysty dają kręgi ISRID: w jakiej odległości odnajduje się 25, 50, 75 i 95% takich osób. Pod spodem: gdzie szukać i czas dojazdu z remizy.', true);
  await click('[data-prof="demencja"]', 600); await sleep(600); await click('[data-teren="gory"]', 600);
  await moveTo('#lkpBox', 600); spot('#lkpBox');
  await until(60); spot(null);
  await type('#acName', NAME, 18);
  await until(64); await moveTo('#startBtn', 700); spot('#startBtn'); await until(67); spot(null);
  await click('#startBtn', 300);
  await sleep(900);
  await savePoint({ no: nextPointNo(), kind: 0, lat: LKP.lat + 0.0003, lon: LKP.lon + 0.0006, radius: 0, name: 'Sztab' }).catch(() => {});
  await until(70);

  // 1:10 Mapa: podkłady, zestaw Woda, 3D, Teren, sektory
  if (api.dtab() !== 'mapa') await nav('@mapa');
  await sleep(800); await setPlace();
  cap(4, 'Mapa: podkłady', 'Mapa wektorowa z BDOT10k działa bez internetu i pokazuje granice lasu, młodniki, cieki i budynki. Obok zdjęcia lotnicze i mapa topograficzna — każda w motywie nocnym i dziennym.');
  await until(73); await click('.dmap [data-layers], [data-layers]', 700); await sleep(900);
  await click('#sheet [data-base="esri"]', 600); await until(80);
  cap(4, 'Mapa: Lotnicza i Topograficzna', 'Lotnicza pokazuje, jak teren wygląda naprawdę (polany, drogi leśne). Topograficzna GUGiK — poziomice i nazwy szczytów do rozmowy z ratownikami.');
  await click('#sheet [data-base="topom"]', 600); await until(86);
  cap(4, 'Zestaw „Woda”', 'Zestawy włączają warstwy jednym przyciskiem. „Woda”: koryta potoków i zagłębienia terenu z NMT, strefy powodziowe i hydranty — tam szukamy osób z demencją, które idą „przed siebie”.');
  await click('#sheet .lyzs [data-preset="2"]', 600); await until(92);
  await click('.dmap [data-layers], [data-layers]', 500);
  await until(93);
  cap(4, 'Teren w 3D', 'Przelot doliną Wapienicy w 3D: zapora, jezioro Wielka Łąka i stoki, którymi może zejść zaginiony. Ratownicy w telefonach mają zwykłą, płaską mapę.');
  const m = api.map();
  if (m && m.set3D) { store.set('gl3d', true); m.set3D(true); }
  camera({ center: [LKP.lon - 0.004, LKP.lat - 0.004], zoom: 14.6, pitch: 62, bearing: -150 }, 3500);
  await sleep(3800); camera({ center: [LKP.lon - 0.006, LKP.lat - 0.008], bearing: -205, pitch: 66 }, 5000);
  await until(104);
  if (m && m.set3D) { m.set3D(false); store.set('gl3d', false); }
  camera({ pitch: 0, bearing: 0 }, 1200); await sleep(1300);
  cap(4, 'Teren i sektory', 'Zakładka Teren pokazuje stromizny i zasięg radia z punktu. Dowódca rysuje sektory — granice po drogach, potokach i grzbietach, ok. 40 ha na zespół.');
  await click('.rail [data-go="teren"]', 600); await until(109);
  await click('.rail [data-go="mapa"], .rail [data-go="sektory"]', 600); await sleep(700);
  api.fit(); await setPlace(); await sleep(600);
  await drawSector(1, 0); await drawSector(2, 0); await drawSector(3, 0); await drawSector(4, 0);
  api.fit();
  await until(120);

  // 2:00 Łączność
  await nav('lacznosc');
  phoneOwner = 11;
  cap(5, 'Łączność: ratownicy dołączają', 'Akcja poszła radiem do wszystkich w zasięgu. Ratownik w telefonie widzi ogłoszenie z rysopisem (bez nazwiska i zdjęcia) i jednym przyciskiem dołącza. Dowódca widzi, kogo słychać i jak dobrze.');
  phone('join'); await sleep(2200);
  await click('#phJoin', 800); phone('join', { wait: true });
  for (const [id, name, team] of PEOPLE) { inject({ type: T.HELLO, id, team: 0, flags: 0, tag: 2000 + id, name }); await sleep(900); }
  await until(140);

  // 2:20 Zespoły + goście QR
  await nav('zespoly');
  cap(6, 'Zespoły', 'Zgłoszenia zatwierdza dowódca — dopiero wtedy ratownik dostaje dane akcji. Zespoły: ALFA (tyraliera), BRAVO (szybka trójka) i K9 z psem tropiącym, każdy z sektorem.');
  api.ext('zgl'); await sleep(700);
  for (let i = 0; i < 3; i++) { await click('[data-appr]', 450); await sleep(250); }
  for (const [id] of PEOPLE) A.approved.set(id, { tag: 2000 + id, code: 0, ts: Date.now() }), A.pending.delete(id);
  for (const t of TEAMS) await saveTeam({ no: t.no, name: t.name, kind: t.kind, unit: 'GPR', ids: t.ids, nav: t.ids[0] }).catch(() => {});
  for (const t of TEAMS) await sendSector({ no: t.sec, team: t.no, points: SEC[t.sec].map(([e, n]) => ll(e, n)) }).catch(() => {});
  api.ext(''); phone('map'); await sleep(400); await moveTo('table, .tbl', 700);
  await until(149);
  cap(6, 'Goście przez kod QR', 'Policja czy sąsiednia OSP nie muszą mieć aplikacji: skanują kod QR, podają imię, telefon i jednostkę, a dowódca zatwierdza. Widzą tylko swój sektor i zadanie, mają SOS i meldunki.');
  GS.act = { code: 'DEMO2026', url: 'https://mesar.pl/g/?k=DEMO2026', expires: Date.now() + 864e5, name: NAME, demo: true }; GS.list = []; GS.events = []; guests.emit('change');
  await click('[data-ext="gos"]', 600); await sleep(500);
  await click('#gQr', 600); await until(155);
  document.querySelectorAll('#sheet [data-x], .sheet [data-x]').forEach((b) => b.click());
  GS.list.push({ gid: 901, name: 'st. sierż. Adam Las', phone: '600 100 200', unit: 'Policja KMP Bielsko-Biała', status: 'pending', team: '', sector: null, task: '', lat: null, lon: null, posAt: 0, sos: false });
  guests.emit('change'); guests.emit('pending', 901); await sleep(1200);
  await click('[data-gok="901"]', 700);
  await until(160);

  // 2:40 Zadania
  await nav('zadania');
  cap(7, 'Zadania', 'Każdy sektor dostaje zadanie z godziną powrotu: ALFA przeczesuje las pod Palenicą, pies tropiący idzie wzdłuż potoku powyżej jeziora, a dron oblatuje jezioro i brzegi.');
  const due = new Date(Date.now() + 90 * 60e3);
  const goals = { 1: 'tyraliera: las pod Palenicą do grzbietu', 2: 'stoki Jaworzyny, ścieżki i ambony', 3: 'pies tropiący wzdłuż potoku Wapienica', 4: 'dron: jezioro i brzegi, kamera termowizyjna' };
  for (const no of [1, 2, 3, 4]) { await sendTask({ no, kind: no === 3 ? 2 : no === 1 ? 1 : 0, prio: no === 3 ? 2 : 1, due: +due, dueH: due.getHours(), dueM: due.getMinutes(), goal: goals[no] }).catch(() => {}); await sleep(500); }
  for (const x of sims) { x.go = true; }
  for (const x of sims) say(x.id, REPORT.ST_SEARCHING);
  phone('map', { task: '<b>ALFA · S-01</b> — tyraliera: las pod Palenicą do grzbietu · powrót ' + String(due.getHours()).padStart(2, '0') + ':' + String(due.getMinutes()).padStart(2, '0') });
  await moveTo('.card', 700); await until(170);

  // 2:50 Ekran sztabu
  cap(8, 'Ekran sztabu', 'Drugi ekran — telewizor w wozie albo laptop policji — łączy się kodem QR. Pokazuje mapę i tablicę zespołów, ale bez danych osobowych zaginionego.');
  phone(null);
  await nav('zespoly');
  if (!SCR.links.some((l) => l.id === 'demo')) SCR.links.push({ id: 'demo', name: 'Policja KMP — sztab', k: 'DEMO', w: 0, at: Date.now() });
  SCR.conn.demo = { state: 'on', n: 1 };
  api.ext('ekr'); await sleep(600);
  await click('[data-scrqr="demo"]', 700); await until(177);
  document.querySelectorAll('#sheet [data-x], .sheet [data-x]').forEach((b) => b.click());
  api.ext('');
  modal(`<div class="tv"><div class="tvl">TELEWIZOR W SZTABIE POLICJI · po zeskanowaniu kodu</div><iframe src="ekran.html?okno=1#r=mapa"></iframe></div>`);
  await until(185); modal(null);

  // 3:05 Szukanie ×10
  await nav('@mapa'); await sleep(600); api.fit();
  simSpeed = 10;
  cap(9, 'Poszukiwanie — czas przyspieszony ×10', 'Pozycje ratowników przychodzą radiem co kilkadziesiąt sekund. Za nimi zostają ślady, a sektory wypełniają się pokryciem. Dron nadaje Remote ID — widać go na mapie.');
  await moveTo({ x: innerWidth * 0.45, y: innerHeight * 0.45 }, 1200);
  await until(196);
  phoneOwner = 16; const dog = sims.find((x) => x.id === 16);
  Object.assign(dog, { e: CAP[0], n: CAP[1], leg: 4 }); walk(dog, 0);
  phone('photo');
  cap(9, 'Znalezisko ze zdjęciem', 'Przewodnik psa znajduje beżową czapkę przy potoku. Robi zdjęcie i wysyła znalezisko — dowódca dostaje je z miejscem i godziną; zdjęcie idzie internetem, gdy jest zasięg.');
  await sleep(1500); await click('#phSend', 700);
  say(16, REPORT.CL_CLOTH, 'beżowa czapka przy potoku'); phone('photo', { sent: true });
  await until(206);
  await click('.rail [data-go="pokrycie"]', 600);
  cap(9, 'Pokrycie', 'Pokrycie liczy się samo ze śladów: które sektory są przeszukane i w jakim stopniu. Raport z sektora po powrocie zespołu uzupełnia ocenę.');
  phone('map'); await until(216);
  await click('.rail [data-go="cele"]', 600);
  cap(9, 'Cele', 'Cele to miejsca do sprawdzenia w pierwszej kolejności: szałasy, ambony, przepusty, brzegi. Zespół w pobliżu dostaje je na telefon.');
  await until(226);
  await click('.rail [data-go="mapa"]', 600); api.fit(); await until(235);

  // 3:55 Odnaleziony
  Object.assign(dog, { e: FOUND[0], n: FOUND[1], hold: true, found: true }); walk(dog, 0); dog.hold = true;
  const p = ll(FOUND[0], FOUND[1]); dog.lat = p.lat; dog.lon = p.lon;
  say(16, REPORT.FOUND, 'przy potoku, wychłodzony', (1 << 6) | 3);
  phone('found');
  cap(9, 'ODNALEZIONY', 'Ratownik jednym przyciskiem melduje „Odnaleziony” ze stanem osoby. U dowódcy: sygnał, wpis w dzienniku i gwiazda na mapie w miejscu odnalezienia. Dowódca kieruje tam najbliższy zespół — BRAVO — a ratownik widzi na telefonie, kto do niego idzie.');
  await sleep(1200); { const fp = project(FOUND[0], FOUND[1]); if (fp) { await moveTo(fp, 900); spotAt(fp, 70); } }
  for (const x of sims) if (x.team === 2) { x.route = [[FOUND[0] + 20, FOUND[1] + 30]]; x.leg = 0; x.speed = 1.6; }
  say(14, REPORT.GOING, '', 16);
  await sleep(3500); spot(null);
  await until(247);
  await nav('pulpit');
  cap(9, 'Pulpit w czasie akcji', 'Na pulpicie: kto jest w terenie, zespoły, pokrycie sektorów, znaleziska do potwierdzenia i dziennik — z odnalezieniem na górze.');
  await until(256); await nav('@mapa'); api.fit(); await until(265);

  // 4:25 Koniec
  simSpeed = 4;
  for (const x of sims) if (x.id !== 16) { x.hold = false; x.route = [[0, 0]]; x.leg = 0; say(x.id, REPORT.ST_RETURN); }
  await nav('dziennik');
  cap(10, 'Dziennik', 'Dziennik zapisuje wszystko z godziną: zgłoszenia, przydziały, znaleziska, alarmy i decyzje dowódcy. Z niego powstaje raport.');
  await sleep(1500); await moveTo('[data-report]', 800); spot('[data-report]');
  await until(276); spot(null);
  cap(10, 'Zakończenie akcji', 'Po powrocie zespołów dowódca kończy akcję. Dane osobowe zaginionego znikają z urządzeń, a akcja trafia do archiwum: raport PDF, ślady GPX i odtwarzanie przebiegu.');
  await moveTo('#endBtn', 700); ripple();
  running = false; phone(null);
  await api.end();
  await sleep(800); await nav('akcje'); await sleep(1200);
  await moveTo('[data-ak]', 800); spot('[data-ak]'); await sleep(2500);
  const rb = [...document.querySelectorAll('#app button')].find((b) => /^Raport$/.test(b.textContent.trim()));
  if (rb) { await moveTo(rb, 800); spot(rb.parentElement); }
  await until(295); spot(null);
  end();
}

function end() {
  clearInterval(clockT); running = false; phone(null); modal(null); spot(null);
  const e = el('div', '', `<div><h1>To wszystko — 5 minut akcji</h1>
    <p>MeSAR działa przez radio LoRa bez zasięgu GSM, a gdy jest internet — także przez sieć. Wersja dla dowódcy, telefony ratowników, goście przez QR i ekran sztabu.</p>
    <button id="tourAgain">Obejrzyj jeszcze raz</button><a href="https://mesar.pl/">mesar.pl</a></div>`);
  e.id = 'tourEnd'; document.body.appendChild(e);
  e.querySelector('#tourAgain').onclick = () => location.reload();
}

function mobile() {
  const e = el('div', '', `<div style="padding:24px"><h1 style="font-size:28px">Obejrzyj na komputerze</h1>
    <p>Demo MeSAR pokazuje stanowisko dowódcy — potrzebny jest większy ekran (laptop albo komputer, najlepiej Full HD).</p><a href="https://mesar.pl/">mesar.pl</a></div>`);
  e.id = 'tourEnd'; document.head.appendChild(el('style', '', CSS)); document.body.appendChild(e);
}

export function startTour(a) {
  api = a;
  if (innerWidth < 1100 || matchMedia('(pointer: coarse)').matches && innerWidth < 1400) { mobile(); return; }
  overlay();
  window.__tour = { now, get running() { return running; }, sims };
  setTimeout(() => run().catch((e) => { console.error('[demo]', e); end(); }), 900 / X);
}
