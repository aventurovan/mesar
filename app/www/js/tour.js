/* MeSAR — DEMO z samouczkiem (demo.<domena>): akcja w ok. 8,5 minuty bez sterowania.
 * Prawdziwa aplikacja dowódcy; scenariusz klika ją sam (sztuczny kursor), a symulowani ratownicy nadają ramki
 * tą samą drogą co radio (demo.js inject). Klik i klawiatura widza są zablokowane, dane są zmyślone.
 * Miejsce: zapora w Wapienicy (jezioro Wielka Łąka). Plan: docs/makiety/demo/PLAN.md.
 * Testy: ?tour&x=6 — sześć razy szybciej. */
import { T, REPORT } from './sarproto.js';
import { A, sendSector, saveTeam, sendTask, savePoint, nextPointNo, txHooks, raiseAlarm } from './sar.js';
import { inject, m2ll } from './demo.js';
import { GS, guests } from './guests.js';
import { SCR } from './screens.js';
import { onLine as droneLine, DR } from './drones.js';
import { camState } from './dronview.js';
import { MESAR_TILES } from './maps.js';
import { store } from './util.js';
import { net, NS } from './net.js';
import { chat, messages as chatMsgs } from './chat.js';
import { saria, SP } from './saria.js';

const Q = new URLSearchParams(location.search);
const X = Math.max(1, +(Q.get('x') || 1));      // przyspieszenie (testy)
const LEN = 541;                                  // 9:01 (od 10.12.2026 z rozdziałem „Dron”, bez lotu 3D od 11.12, od 14.12 z rozdziałem „Plan” +30 s, „Dane z terenu” +15 s, od 15.12 „okrąg czy wędrówka” +20 s)
const PLAN_S = 65;                                // rozdział „Plan” (model wędrówki + dane z terenu) wstawiony po sektorach — dalsze czasy przesunięte o tyle
const DAM = { lat: 49.77295, lon: 18.97133 };    // zapora (korona), punkt ostatnio widziany: parking przy zaporze
const LKP = m2ll(DAM, 40, 45);
const ll = (e, n) => m2ll(LKP, e, n);
const CHAP = ['Start', 'Akcja', 'SARIA', 'Wywiad', 'Pogoda', 'Mapa', 'Plan', 'Łączność', 'Zespoły', 'Zadania', 'Ekran', 'Szukanie', 'Dron', 'Alarmy', 'Odnaleziony', 'Koniec'];
const NAME = 'Ćwiczenie — zaginiony senior, zapora w Wapienicy';
/* godzina ostatniego widzenia: 3 h przed startem demo (model wędrówki liczy czas od niej — stała godzina rano byłaby „w przyszłości”) */
const LS = (() => { const d = new Date(Date.now() - 3 * 3600e3); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); })();

/* wszystko w metrach od punktu ostatnio widziany (wschód, północ) */
/* jezioro Wielka Łąka — obrys z mapy OSM (ratownicy nie chodzą po wodzie; sprawdza test) */
export const LAKE = [[-130, 15], [-60, -40], [20, -110], [70, -160], [60, -215], [30, -265], [5, -320], [-40, -370], [-110, -420], [-180, -470], [-200, -530], [-185, -585],
  [-275, -590], [-300, -530], [-320, -470], [-365, -410], [-340, -350], [-342, -260], [-325, -190], [-290, -140], [-245, -90], [-195, -40], [-150, 10]];
/* sektory wielokątami po brzegu jeziora, potoku i grzbietach (5–8 narożników) */
const SEC = {
  1: [[-140, 100], [-200, 420], [-480, 720], [-1000, 650], [-1050, 250], [-420, 0]],                          // A-01 ALFA — las pod Palenicą
  2: [[-430, -20], [-1050, 200], [-1180, -500], [-1000, -1250], [-560, -1250], [-440, -420]],                 // A-02 BRAVO — stoki Jaworzyny
  3: [[-160, -640], [60, -760], [40, -1150], [-150, -1380], [-480, -1300], [-340, -650]],                     // P-01 K9 — potok powyżej jeziora
  4: [[-150, 60], [110, -110], [90, -330], [-120, -470], [-160, -640], [-340, -650], [-420, -400], [-380, -120]], // DRON-01 dron — jezioro i brzegi
};
/* pasy przeszukania w wielokącie: linie co gap (N — z południa na północ, W — z zachodu na wschód), przycięte do granic sektora */
function lawnPoly(poly, dir, gap, off = 0) {
  const V = dir === 'N';   // pionowe linie (stałe e)
  const a = (p) => (V ? p[0] : p[1]), b = (p) => (V ? p[1] : p[0]);
  const lo = Math.min(...poly.map(a)), hi = Math.max(...poly.map(a)), out = [];
  let k = 0;
  for (let c = lo + 30 + off; c < hi - 20; c += gap, k++) {
    const xs = [];
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const p = poly[i], q = poly[j];
      if ((a(p) > c) !== (a(q) > c)) xs.push(b(p) + ((c - a(p)) / (a(q) - a(p))) * (b(q) - b(p)));
    }
    if (xs.length < 2) continue;
    const m1 = Math.min(...xs) + 30, m2 = Math.max(...xs) - 30; if (m2 <= m1) continue;
    const ends = k % 2 ? [m2, m1] : [m1, m2];
    for (const t of ends) out.push(V ? [c, t] : [t, c]);
  }
  return out;
}
/* nazwy sektorów z rodzajem (14.12.2026): [etykieta, rodzaj, numer w rodzaju] */
const TL = { 1: ['A-01', 1, 1], 2: ['A-02', 1, 2], 3: ['P-01', 4, 1], 4: ['DRON-01', 3, 1] };
const TEAMS = [
  { no: 1, name: 'ALFA', kind: 8, ids: [11, 12, 13], sec: 1 },
  { no: 2, name: 'BRAVO', kind: 7, ids: [14, 15], sec: 2 },
  { no: 3, name: 'K9', kind: 9, ids: [16], sec: 3 },
];
const PEOPLE = [[11, 'Żbik', 1], [12, 'Ryś', 1], [13, 'Borsuk', 1], [14, 'Wilk', 2], [15, 'Sokół', 2], [16, 'Kuna', 3]];
/* dojście do sektorów: ALFA i BRAVO na północ od zapory (nie przez wodę), K9 drogą wzdłuż wschodniego brzegu, potem potokiem */
const NORTH = [[-40, 80], [-200, 95]];
const SHORE = [[60, -60], [115, -160], [105, -230], [70, -320], [25, -385], [-55, -445], [-135, -505], [-150, -565], [-175, -640]];
const DOG = [...SHORE, [-215, -800], [-255, -960], [-295, -1120]];   // pies wzdłuż potoku
const CAP = [-210, -780], FOUND = [-290, -1100];
export const inLake = (e, n) => { let c = false; for (let i = 0, j = LAKE.length - 1; i < LAKE.length; j = i++) { const [xi, yi] = LAKE[i], [xj, yj] = LAKE[j]; if ((yi > n) !== (yj > n) && e < ((xj - xi) * (n - yi)) / (yj - yi) + xi) c = !c; } return c; };

let caps = [], pops = 0, api, T0 = 0, sims = [], simSpeed = 1, running = false, lastSim = 0, phoneMap = null, phoneOwner = 11, clockT = null, hook = null;
const now = () => ((performance.now() - T0) * X) / 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms / X));
let SHIFT = 0;   // po rozdziale „Dron” (26 s) dalsze czasy scenariusza przesuwają się o tyle
const until = (s) => sleep(Math.max(0, (s + SHIFT - now()) * 1000));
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
#drCam{right:346px!important;bottom:auto!important;top:120px}
#tourCap .h{display:flex;align-items:center;gap:12px}#tourCap .n{background:#ffd400;color:#000;font-weight:800;font-size:13px;border-radius:7px;padding:3px 8px}
#tourCap b.t{font-size:19px;font-weight:800}#tourCap .tm{margin-left:auto;font-size:12px;color:#8a8a8a;font-weight:700;font-variant-numeric:tabular-nums}
#tourCap p{font-size:15px;line-height:1.45;color:#dcdcdc;margin:8px 0 0}
#tourCap .bar{display:grid;grid-template-columns:repeat(15,1fr);gap:4px;margin-top:12px}#tourCap .bar i{height:5px;border-radius:3px;background:#2a2a2a}#tourCap .bar i.d{background:#ffd400}
#tourCap .chap{display:grid;grid-template-columns:repeat(15,1fr);gap:4px;margin-top:5px;font-size:10px;color:#777;font-weight:700;text-align:center}#tourCap .chap span.on{color:#ffd400}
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
  if (!/chatIn|bcText/.test(e.id)) e.blur();   // bez fokusu aplikacja odświeża ekran (np. karta SARIA)
}
function spot(sel, pad = 6) {
  const e = sel && $(sel);
  if (!e) { spotEl.style.opacity = 0; return; }
  const r = e.getBoundingClientRect();
  Object.assign(spotEl.style, { borderRadius: '12px', left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + 2 * pad + 'px', height: r.height + 2 * pad + 'px', opacity: 1 });
}
function spotAt(p, r) { Object.assign(spotEl.style, { left: p.x - r + 'px', top: p.y - r + 'px', width: 2 * r + 'px', height: 2 * r + 'px', opacity: 1, borderRadius: '50%' }); }
function cap(ch, title, text, top = false) {
  capState = { ch, title, text }; caps.push(title);
  capEl.classList.toggle('top', top);
  capEl.innerHTML = `<div class="h"><span class="n">${ch + 1} / ${CHAP.length}</span><b class="t">${title}</b><span class="tm"></span></div><p>${text}</p>
    <div class="bar">${CHAP.map((_, i) => `<i class="${i <= ch ? 'd' : ''}"></i>`).join('')}</div>
    <div class="chap">${CHAP.map((n, i) => `<span class="${i === ch ? 'on' : ''}">${n}</span>`).join('')}</div>`;
  tickClock();
}
function tickClock() { const t = capEl.querySelector('.tm'); if (t) t.textContent = `${mmss(Math.min(LEN, now()))} / ${mmss(LEN)}`; }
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
          <text x="8" y="16" fill="#fff" font-size="10" font-weight="700">15:21 · P-01</text></svg>
          <div style="padding:8px 10px;font-weight:700">Beżowa czapka przy potoku</div></div>
        <div class="${opt.sent ? 'btng' : 'btnp'}" id="phSend">${opt.sent ? '✓ Wysłano: znalezisko ze zdjęciem' : 'Wyślij znalezisko'}</div>`
      : mode === 'found'
        ? `<div class="btng" style="text-align:left">✓ Wysłano: ODNALEZIONY<div style="font-weight:600;font-size:12px;margin-top:3px">osoba przytomna, wychłodzona · pozycja dołączona</div></div>
          <div class="card">Żbik (ALFA) idzie do was · <b>${opt.eta || 'ok. 9 min'}</b></div><div class="card">Dowódca: <b style="color:#ffd400">„Zostańcie na miejscu”</b></div>`
        : `<div class="card">${opt.task || (team ? `Zespół <b>${team.name}</b> · sektor <b>${TL[team.sec][0]}</b>` : 'Zatwierdzono — czekam na przydział')}</div>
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
    // tyraliera i szybka trójka zaczynają od strony zapory (pasy w odwrotnej kolejności), każdy na swoim pasie
    const north = NORTH.map(([e, n]) => [e, n + i * 25]);
    const route = team === 3 ? DOG.slice() : team === 1 ? [...north, ...lawnPoly(rect, 'N', 230, i * 70).reverse()] : [...north, [-470, 40 + i * 25], ...lawnPoly(rect, 'W', 260, i * 110).reverse()];
    const st = { e: 25 + k * 8, n: 12 + k * 5 }, p = ll(st.e, st.n);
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
  place(x);
}
function place(x) {
  const p = ll(x.e, x.n); x.lat = p.lat; x.lon = p.lon; x.bat = Math.max(20, x.bat - 0.002);
  const l = x.trail[x.trail.length - 1];
  if (!l || Math.hypot((l[0] - x.lat) * 111320, (l[1] - x.lon) * 72000) > 12) x.trail.push([x.lat, x.lon]);
}
/* dron DJI (Dock 3 + Matrice 4TD) przez serwer bazy — w demo pełna telemetria: kamera, gimbal, bateria */
const DOCK = [30, 50], HEAT = [-360, -250];   // dok przy bazie; punkt ciepła na zachodnim brzegu jeziora (DRON-01)
let dji = null;
function djiTick(dt) {
  if (!dji.hold && dji.leg < dji.path.length) {
    const [te, tn] = dji.path[dji.leg], dx = te - dji.e, dy = tn - dji.n, d = Math.hypot(dx, dy), st = dji.v * dt;
    if (d > 0.5) dji.hd = (Math.atan2(dx, dy) * 180) / Math.PI;
    if (d <= st) { dji.e = te; dji.n = tn; dji.leg++; } else { dji.e += (dx / d) * st; dji.n += (dy / d) * st; }
  }
  dji.bat = Math.max(35, dji.bat - dt * 0.06);
  const p = ll(dji.e, dji.n);
  droneLine(JSON.stringify({ t: 'rid', mac: 'D1D0C3M4TD01', id: 'BSP-1', model: 'M4TD', dock: 'Dock 3', src: 'dji', lat: p.lat, lon: p.lon, h: 120, agl: 120, alt: 545, spd: dji.hold ? 0 : 8, dir: dji.hd,
    bat: Math.round(dji.bat), gp: -50, gy: dji.hd, hfov: 61, vfov: 48, cam: 'ir' }));
}
function simTick() {
  if (!running || !A.action) return;
  const t = now(), dtr = Math.min(30, t - lastSim), dt = dtr * simSpeed; lastSim = t;
  for (const x of sims) {
    if (!A.approved.has(x.id)) continue;
    walk(x, dt);
    if (x.silent) continue;
    inject({ type: T.POS, id: x.id, lat: x.lat, lon: x.lon, alt: 460 + Math.max(0, x.n) / 6, acc: 4 + (x.id % 3), bat: Math.round(x.bat), flags: 1, sector: x.go ? x.sec : 0 });
  }
  if (dji) djiTick(dtr);
  else if (t > 182 + PLAN_S && t < 380 + PLAN_S) {   // dron (Remote ID) zygzakiem nad jeziorem
    const r = lawnPoly(SEC[4], 'W', 140), L2 = r.length, ph = ((t - 182 - PLAN_S) * simSpeed / 14) % L2, i = Math.floor(ph), f = ph - i;
    const [e1, n1] = r[i], [e2, n2] = r[(i + 1) % L2], p = ll(e1 + (e2 - e1) * f, n1 + (n2 - n1) * f);
    droneLine(JSON.stringify({ t: 'rid', mac: '60601F00D3M0', id: '1581F5FKD23A0012', lat: p.lat, lon: p.lon, h: 70, alt: 520, spd: 8, dir: e2 > e1 ? 90 : 270, rssi: -66, src: 'wifi', plat: LKP.lat, plon: LKP.lon }));
  }
  phoneDraw();
}
function advance(sec) {
  for (let t = 0; t < sec; t += 20) for (const x of sims) {
    if (x.team === 3 && x.leg >= SHORE.length) continue;   // pies czeka na potoku (czapka)
    walk(x, 20); if (!x.silent && A.approved.has(x.id)) inject({ type: T.POS, id: x.id, lat: x.lat, lon: x.lon, alt: 460, acc: 5, bat: Math.round(x.bat), flags: 1, sector: x.sec });
  }
}
const say = (id, code, text = '', ref = null) => { const x = sims.find((y) => y.id === id); if (x) inject({ type: T.REPORT, id, lat: x.lat, lon: x.lon, code, ref: ref ?? x.sec, text }); };
/* symulowane radia odpowiadają na ramki dowódcy: potwierdzenie zadania, apel */
function radioHook(f) {
  if (f.type === T.TASK) { const tm = TEAMS.find((t) => t.sec === f.no); for (const id of tm ? tm.ids : []) setTimeout(() => inject({ type: T.ACK, id, ackId: 0, ackSeq: f.seq }), (1200 + (id % 10) * 400) / X); }
  if (f.type === T.APEL) for (const x of sims) if (!x.silent && A.approved.has(x.id)) setTimeout(() => inject({ type: T.APEL_REPLY, id: x.id, apel: f.apel, lat: x.lat, lon: x.lon, bat: Math.round(x.bat) }), (900 + (x.id % 10) * 600) / X);
}

/* ---------- okna pokazowe (SARIA, telewizor) ---------- */
function modal(html) {
  if (!html) { modalEl.classList.remove('on'); setTimeout(() => { if (!modalEl.classList.contains('on')) modalEl.innerHTML = ''; }, 400); return; }
  modalEl.innerHTML = html; modalEl.classList.add('on');
}
const SARIA = `<div class="box"><div class="sh"><b>Zgłoszenie z SARIA</b><span class="tag">SARIA · 14:20</span></div>
  <div class="gr"><div class="ph"><img src="img/demo/senior.svg" alt=""><span>ZDJĘCIE POGLĄDOWE</span></div>
  <div><dl><dt>Osoba</dt><dd>Jan Testowy, 78 lat</dd><dt>Rysopis</dt><dd>ok. 170 cm, siwe włosy, okulary</dd><dt>Ubiór</dt><dd>brązowa kurtka, beżowa czapka, laska</dd>
    <dt>Ostatnio widziany</dt><dd>parking przy zaporze w Wapienicy, ${LS}</dd><dt>Choroby</dt><dd>otępienie (demencja), leki na serce</dd><dt>Zgłaszający</dt><dd>córka · 600 000 000</dd></dl>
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
  await sendSector({ no, team, points: pts.map(([e, n]) => ll(e, n)), cls: TL[no] ? TL[no][1] : 1, cn: TL[no] ? TL[no][2] : 0 }).catch((e) => console.warn(e));
  sv.remove();
}

/* plan z SARIA (bez danych osobowych): miejsce ostatniego widzenia (PLS) i cele w kolejności SARIA */
function sariaPlan() {
  const pt = (e, n) => { const p = ll(e, n); return { type: 'Point', coordinates: [p.lon, p.lat] }; };
  const seen = new Date(); seen.setHours(12, 30, 0, 0);
  const cel = (i, e, n, label, poa) => ({ type: 'Feature', id: 'cel' + i, geometry: pt(e, n), properties: { kind: 'point', category: 'cel', sensitive: false, label, task_id: 'cel' + i, radius_m: 100, poa, priority: i, status: 'nowe' } });
  store.set('saria', { mode: 'direct', url: 'https://saria.demo/api', key: 'demo', token: '', actionId: 'act_DEMO_WAPIENICA', show: true, auto: false });
  SP.actions = [{ id: 'act_DEMO_WAPIENICA', name: 'Wapienica — zaginiony senior', profile_category: 'demencja', status: 'active', test: true }];
  SP.plan = { type: 'FeatureCollection', saria: { plan_version: 1 }, features: [
    { type: 'Feature', id: 'pls', geometry: pt(0, 0), properties: { kind: 'pls', last_seen_at: seen.toISOString() } },
    cel(1, -420, -300, 'Ławka nad jeziorem — ulubione miejsce', 0.31),
    cel(2, 130, 160, 'Przystanek autobusowy przy zaporze', 0.22),
    cel(3, -250, -950, 'Dawna działka nad potokiem', 0.18),
  ] };
  SP.version = 1; SP.at = Date.now(); SP.err = null; saria.emit('change');
}

async function run() {
  running = true; T0 = performance.now(); simsInit();
  hook = radioHook; txHooks.push(hook);
  NS.state = 'on'; NS.peers = 7;   // demo „działa” przez internet i przez radio (bez prawdziwego serwera)
  clockT = setInterval(() => { tickClock(); simTick(); if (store.get('chatOut', []).length) store.set('chatOut', []); }, 1000 / Math.min(X, 4));

  // 0:00 Start — Pulpit
  cap(0, 'Witaj w MeSAR', 'MeSAR to łączność i mapa dla grupy poszukiwawczej OSP — działa przez radio LoRa (MeshCore), a gdy jest zasięg, także przez internet. Za chwilę przeprowadzimy całą akcję w 8,5 minuty. Patrz na kursor — demo klika samo.');
  await sleep(2500); await moveTo('.dtabs', 900); spot('.dtabs', 4);
  await until(7); spot(null);
  cap(0, 'Pulpit dowódcy', 'Pulpit zbiera wszystko na jednym ekranie: liczniki akcji, mini-mapę, zespoły, sprawy wymagające uwagi, dziennik, sektory i łączność. Teraz jest pusto — akcji jeszcze nie ma.');
  await moveTo('.card', 900); await until(12);

  // 0:12 Akcje
  await nav('akcje');
  cap(1, 'Akcje i ćwiczenia', 'Archiwum: każda akcja i każde ćwiczenie zapisuje się samo — przebieg, ślady, raport i GPX. Nową akcję zaczynamy od wywiadu.');
  await sleep(800); spot('.card'); await until(18); spot(null);
  await nav('wywiad'); await until(20);

  // 0:20 SARIA
  cap(2, 'Dane z SARIA', 'Zgłoszenie z systemu SARIA trafia do MeSAR jednym kliknięciem: osoba, zdjęcie, rysopis, miejsce ostatniego widzenia i cele do sprawdzenia. Zdjęcie i dane osobowe zostają tylko u dowódcy.', true);
  modal(SARIA); await sleep(1200);
  await moveTo('#sariaGo', 900); await until(28); ripple(); await sleep(300); modal(null); await sleep(400);
  const F = [['kto', 'Jan Testowy'], ['wiek', '78'], ['ubior', 'brązowa kurtka, beżowa czapka, laska; ok. 170 cm, siwe włosy, okulary'], ['zdrowie', 'demencja, leki na serce'], ['kiedy', 'dziś ' + LS], ['ktoWidzial', 'córka (parking przy zaporze)'], ['kierunek', 'spacer wokół jeziora'], ['zglaszajacy', 'córka · 600 000 000'], ['swd', 'SWD 2026/12/0457']];
  for (const [k, v] of F) {
    const kal = k === 'kiedy' && $('#kiedyCal');   // od 20.12.2026 (Wywiad W2) godzina jest w kalendarzu, nie w polu tekstowym
    if (!kal) { await type(`[data-w="${k}"]`, v, 12); continue; }
    await moveTo(kal, 450); ripple(); const d = new Date(Date.now() - 3 * 3600e3), p = (n) => String(n).padStart(2, '0');
    kal.value = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; kal.dispatchEvent(new Event('change', { bubbles: true })); await sleep(200);
  }
  for (const [k, v] of [['plec', 'M'], ['transport', 'pieszo']]) { const e = $(`select[data-w="${k}"]`); if (e) { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); } }
  sariaPlan(); api.render(true); await sleep(700);
  cap(2, 'Plan z SARIA: miejsce i cele', 'Z SARIA przychodzi też miejsce ostatniego widzenia i cele w kolejności sprawdzania: ławka nad jeziorem, przystanek przy zaporze, dawna działka nad potokiem. Jednym kliknięciem miejsce trafia do wywiadu.', true);
  await moveTo('#srPls', 900); spot('#srPls'); await sleep(1200); spot(null);
  await click('#srPls', 300); await until(42);

  // 0:42 Wywiad
  cap(3, 'Wywiad i kręgi prawdopodobieństwa', 'Profil „Senior / demencja”, mężczyzna, pieszo — kręgi ze statystyk (Grampian, ISRID): w jakiej odległości odnajduje się 25, 50, 75 i 95% takich osób. Niżej pytania do wywiadu dla tej kategorii i miejsca ważne dla osoby.', true);
  await click('[data-prof="demencja"]', 600); await sleep(500); await click('[data-teren="gory"]', 600);
  await moveTo('#lkpBox', 600); spot('#lkpBox');
  await until(52); spot(null);
  await type('#acName', NAME, 16);
  await until(56); await moveTo('#startBtn', 700); spot('#startBtn'); await until(58); spot(null);
  await click('#startBtn', 300);
  await sleep(900);
  await savePoint({ no: nextPointNo(), kind: 0, lat: LKP.lat + 0.0003, lon: LKP.lon + 0.0006, radius: 0, name: 'Sztab' }).catch(() => {});
  await until(60);

  // 1:00 Pogoda
  await nav('warunki');
  cap(4, 'Warunki pogodowe', 'Pogoda dla miejsca akcji: temperatura, wiatr, opady i zachód słońca, a niżej szacunek wychłodzenia. Senior z demencją w grudniu, po zmroku — to wyznacza tempo akcji.');
  await sleep(800); await click('#wxBtn', 700); await sleep(2500);
  spot('#app .card'); await until(72); spot(null);

  // 1:12 Mapa
  await nav('@mapa');
  await sleep(800); await setPlace();
  cap(5, 'Mapa: podkłady', 'Mapa wektorowa z BDOT10k działa bez internetu i pokazuje granice lasu, młodniki, cieki i budynki. Obok zdjęcia lotnicze i mapa topograficzna. Żółte punkty to cele z SARIA.');
  await until(75); await click('.dmap [data-layers], [data-layers]', 700); await sleep(900);
  await click('#sheet [data-base="esri"]', 600); await until(81);
  cap(5, 'Mapa: Lotnicza i Topograficzna', 'Lotnicza pokazuje, jak teren wygląda naprawdę (polany, drogi leśne). Topograficzna GUGiK — poziomice i nazwy szczytów do rozmowy z ratownikami.');
  await click('#sheet [data-base="topom"]', 600); await until(87);
  cap(5, 'Zestaw „Woda”', 'Zestawy włączają warstwy jednym przyciskiem. „Woda”: koryta potoków i zagłębienia terenu z NMT, strefy powodziowe i hydranty — tam szukamy osób z demencją, które idą „przed siebie”.');
  await click('#sheet .lyzs [data-preset="2"]', 600); await until(93);
  await click('.dmap [data-layers], [data-layers]', 500);
  cap(5, 'Teren w 3D', 'Przelot doliną Wapienicy w 3D: zapora, jezioro Wielka Łąka i stoki, którymi może zejść zaginiony. Ratownicy w telefonach mają zwykłą, płaską mapę.');
  const m = api.map();
  if (m && m.set3D) { store.set('gl3d', true); m.set3D(true); }
  camera({ center: [LKP.lon - 0.004, LKP.lat - 0.004], zoom: 14.6, pitch: 62, bearing: -150 }, 3500);
  await sleep(3800); camera({ center: [LKP.lon - 0.006, LKP.lat - 0.008], bearing: -205, pitch: 66 }, 5000);
  await until(104);
  if (m && m.set3D) { m.set3D(false); store.set('gl3d', false); }
  camera({ pitch: 0, bearing: 0 }, 1200); await sleep(1300);
  cap(5, 'Zestaw „Las”', 'Wodę wyłączamy jednym kliknięciem. Zestaw „Las”: granice wydzieleń leśnych, młodniki i szlaki — po nich prowadzi się granice sektorów i drogi dojścia zespołów.');
  await click('.dmap [data-layers], [data-layers]', 600); await sleep(700);
  for (let i = 0; i < 4 && $('#sheet [data-ovoff]'); i++) await click('#sheet [data-ovoff]', 350);
  await click('#sheet .lyzs [data-preset="0"]', 600); await sleep(600);
  await click('.dmap [data-layers], [data-layers]', 500); await until(113);
  cap(5, 'Odczyt wydzielenia leśnego', 'Kliknięcie w las pokazuje wydzielenie Lasów Państwowych: numer (adres leśny), nadleśnictwo, drzewostan, gatunek i wiek, młodnik. Adres leśny podaje się ratownikom i służbom — działa też bez internetu.');
  { const fp = ll(-650, 380); const m2 = api.map(); if (m2) { if (m2.gl) m2.gl.easeTo({ center: [fp.lon, fp.lat], zoom: 14.2, duration: 900 / X }); else m2.setView([fp.lat, fp.lon], 15); } await sleep(1100);
    const sp = project(-650, 380); if (sp) { await moveTo(sp, 700); ripple(); } api.info(fp.lat, fp.lon); await sleep(1800); spot('.maplibregl-popup, .leaflet-popup'); }
  await until(121); spot(null); closePopups();
  await click('.dmap [data-layers], [data-layers]', 500); await sleep(500);
  for (let i = 0; i < 3 && $('#sheet [data-ovoff]'); i++) await click('#sheet [data-ovoff]', 350);
  await click('.dmap [data-layers], [data-layers]', 500);
  cap(5, 'Teren i sektory', 'Zakładka Teren pokazuje stromizny i zasięg radia. Dowódca rysuje sektory wielokątami — granice po brzegu jeziora, potoku, drogach i grzbietach, ok. 40 ha na zespół.');
  await click('.rail [data-go="teren"]', 600); await until(128);
  await click('.rail [data-go="mapa"], .rail [data-go="sektory"]', 600); await sleep(600);
  api.fit(); await setPlace(); await sleep(500);
  await drawSector(4, 0); await drawSector(3, 0); await drawSector(1, 0); await drawSector(2, 0);
  api.fit();
  await until(150);

  // 2:30 Plan — model wędrówki na „wirtualnych osobach” (14.12.2026, 30 s)
  await click('.rail [data-go="plan"]', 700); await sleep(700); if (api.planStep) { api.planStep(3); await sleep(300); }
  cap(6, 'Plan: model wędrówki', 'MeSAR liczy własny plan, także bez internetu. Model wędrówki wypuszcza 5000 wirtualnych osób z miejsca ostatniego widzenia: idą po prawdziwym terenie — drogami, ścieżkami, wzdłuż potoku, zatrzymują się przy wodzie — tak, jak zwykle zachowują się osoby z demencją.');
  if ($('#wedGo')) { await moveTo('#wedGo', 800); spot('#wedGo'); await sleep(1000); spot(null); await click('#wedGo', 300); }
  for (let i = 0; i < 60 && !$('#wedCard .wedhs') && !$('#wedCard .bad'); i++) await sleep(250);
  { const m3 = api.map(); if (m3) { if (m3.gl) m3.gl.easeTo({ center: [LKP.lon - 0.004, LKP.lat - 0.003], zoom: 13.6, duration: 900 / X }); else m3.setView([LKP.lat - 0.003, LKP.lon - 0.004], 14); } }
  spot('#wedCard'); await until(163); spot(null);
  cap(6, 'Mapa cieplna i POA sektorów', 'Mapa cieplna pokazuje, gdzie kończy najwięcej wirtualnych osób, a karta — trzy takie miejsca z kierunkiem i odległością. Odległości są dopasowane do statystyk, teren decyduje, którędy ludzie idą. „Użyj jako POA” daje prawdopodobieństwo każdemu sektorowi — decyzja zawsze należy do dowódcy.');
  if ($('#wedCard .wedhs')) { await moveTo('#wedCard .wedhs', 700); spot('#wedCard .wedhs'); await sleep(2500); spot(null); }
  if ($('[data-wedok="w"]')) { await click('[data-wedok="w"]', 700); await sleep(900); const pt = $('#plside .poat'); if (pt) { pt.scrollIntoView({ block: 'center' }); spot('#plside .poat'); } }
  await until(178); spot(null);
  // 2:58 Propozycja sektorów: okrąg ze statystyki czy obszar z modelu wędrówki (15.12.2026, 20 s; podgląd, bez tworzenia)
  cap(6, 'Sektory: okrąg czy wędrówka', 'MeSAR proponuje sektory sam: dzieli obszar po drogach, ścieżkach i ciekach. Obszar może wziąć z okręgu statystyki albo z modelu wędrówki. Okrąg obejmuje też miejsca, do których nikt nie doszedł; obszar z wędrówki idzie za terenem — doliną, ścieżkami, do potoku.');
  if (X === 1) { if (api.planStep) api.planStep(4); await sleep(300); const pc = $('#plCardProp'); if (pc) { pc.scrollIntoView({ block: 'center' }); spot('#plCardProp'); } await sleep(1200); spot(null);   // przyspieszony test: liczenie podziału trwa prawdziwe sekundy — sprawdza je plandemo_test
    await click('[data-plbase="50"]', 500); await click('#plPropose', 500);
    for (let i = 0; i < 40 && !$('#splitMake'); i++) await sleep(200);
    spot('#splitMake'); await until(186); spot(null); await click('#splitCancel', 400);
    await click('.rail [data-go="plan"]', 600); await sleep(500); if (api.planStep) api.planStep(4); await sleep(300);
    const pc2 = $('#plCardProp'); if (pc2) pc2.scrollIntoView({ block: 'center' });
    await click('[data-plbase="wed"]', 500); await click('#plPropose', 500);
    for (let i = 0; i < 40 && !$('#splitMake'); i++) await sleep(200);
    spot('#splitMake'); await until(196); spot(null); await click('#splitCancel', 400);
    await click('.rail [data-go="plan"]', 600); await sleep(400); }
  await until(198);
  // 3:18 Dane z terenu: pomiar Rd, poszlaka, namiar BTS (maszt w demo jest fikcyjny)
  cap(6, 'Dane z terenu', 'Na odprawie zespół mierzy szerokość przeszukania (Rd) na manekinie — POD liczy się wtedy z pomiaru. Poszlaka w sektorze podnosi jego POA. Namiar BTS od Policji (tu fikcyjny maszt) rysuje wiązkę anteny i pasmo odległości, uwzględnia teren i przelicza POA. Dane BTS zostają w laptopie dowódcy.');
  { const fd = $('#fdCard'); if (fd) fd.scrollIntoView({ block: 'start' }); await sleep(400);
    await type('#rdIn', '25', 60); await click('#rdOk', 500); await sleep(500);
    if (await click('#clueAdd', 600)) { await sleep(400); const sel = $('#clS'); if (sel && sel.querySelector('option[value="3"]')) { sel.value = '3'; sel.dispatchEvent(new Event('change', { bubbles: true })); } await type('#clT', 'czapka przy ścieżce', 30); await click('#clOk', 500); await sleep(500); }
    if (await click('#btsAdd', 600)) { await sleep(400); const mp = ll(1500, -1500); await type('#btLL', `${mp.lat.toFixed(5)} ${mp.lon.toFixed(5)}`, 20); await type('#btAz', '300', 60); await type('#btTA', '22', 60); await click('#btOk', 500);
      for (let i = 0; i < 40 && $('#btOk'); i++) await sleep(200); }
    { const m4 = api.map(); if (m4) { if (m4.gl) m4.gl.easeTo({ center: [LKP.lon + 0.008, LKP.lat - 0.008], zoom: 12.8, duration: 900 / X }); else m4.setView([LKP.lat - 0.008, LKP.lon + 0.008], 13); } }
    const fd2 = $('#fdCard'); if (fd2) { fd2.scrollIntoView({ block: 'center' }); spot('#fdCard'); } }
  await until(214); spot(null);
  await until(215);
  SHIFT = PLAN_S;

  // 3:00 Łączność
  await nav('lacznosc');
  phoneOwner = 11;
  cap(7, 'Łączność: ratownicy dołączają', 'Akcja poszła radiem do wszystkich w zasięgu i przez internet. Ratownik w telefonie widzi ogłoszenie z rysopisem (bez nazwiska i zdjęcia) i jednym przyciskiem dołącza. Dowódca widzi, kogo słychać i którą drogą.');
  phone('join'); await sleep(2200);
  await click('#phJoin', 800); phone('join', { wait: true });
  for (const [id, name] of PEOPLE) { inject({ type: T.HELLO, id, team: 0, flags: 0, tag: 2000 + id, name }); await sleep(900); }
  await until(167);

  // 2:47 Zespoły + goście QR
  await nav('zespoly');
  cap(8, 'Zespoły', 'Zgłoszenia zatwierdza dowódca — dopiero wtedy ratownik dostaje dane akcji. Zespoły: ALFA (tyraliera), BRAVO (szybka trójka) i K9 z psem tropiącym, każdy z sektorem.');
  api.ext('zgl'); await sleep(700);
  for (let i = 0; i < 3; i++) { await click('[data-appr]', 450); await sleep(250); }
  for (const [id] of PEOPLE) A.approved.set(id, { tag: 2000 + id, code: 0, ts: Date.now() }), A.pending.delete(id);
  for (const t of TEAMS) await saveTeam({ no: t.no, name: t.name, kind: t.kind, unit: 'GPR', ids: t.ids, nav: t.ids[0] }).catch(() => {});
  for (const t of TEAMS) await sendSector({ no: t.sec, team: t.no, points: SEC[t.sec].map(([e, n]) => ll(e, n)), cls: TL[t.sec][1], cn: TL[t.sec][2] }).catch(() => {});
  api.ext(''); phone('map'); await sleep(400); await moveTo('table, .tbl', 700);
  await until(177);
  cap(8, 'Goście przez kod QR', 'Policja czy sąsiednia OSP nie muszą mieć aplikacji: skanują kod QR, podają imię, telefon i jednostkę, a dowódca zatwierdza. Widzą tylko swój sektor i zadanie, mają SOS i meldunki.');
  GS.act = { code: 'DEMO2026', url: 'https://mesar.pl/g/?k=DEMO2026', expires: Date.now() + 864e5, name: NAME, demo: true }; GS.list = []; GS.events = []; guests.emit('change');
  await click('[data-ext="gos"]', 600); await sleep(500);
  await click('#gQr', 600); await until(183);
  document.querySelectorAll('#sheet [data-x], .sheet [data-x]').forEach((b) => b.click());
  GS.list.push({ gid: 901, name: 'st. sierż. Adam Las', phone: '600 100 200', unit: 'Policja KMP Bielsko-Biała', status: 'pending', team: '', sector: null, task: '', lat: null, lon: null, posAt: 0, sos: false });
  guests.emit('change'); guests.emit('pending', 901); await sleep(1200);
  await click('[data-gok="901"]', 700);
  await until(189);

  // 3:09 Zadania
  await nav('zadania');
  cap(9, 'Zadania', 'Każdy sektor dostaje zadanie z godziną powrotu: ALFA przeczesuje las pod Palenicą, pies tropiący idzie wzdłuż potoku powyżej jeziora, a dron oblatuje jezioro (sektor DRON-01). Zespoły potwierdzają odbiór radiem.');
  const due = new Date(Date.now() + 90 * 60e3);
  const goals = { 1: 'las pod Palenicą', 2: 'stoki Jaworzyny', 3: 'wzdłuż potoku' };   // cel idzie radiem: do 18 bajtów
  for (const no of [1, 2, 3]) { await sendTask({ no, kind: no === 3 ? 2 : no === 1 ? 1 : 0, prio: no === 3 ? 1 : 2, due: +due, goal: goals[no] }).catch((e) => console.warn('[demo] zadanie', e)); await sleep(500); }
  for (const x of sims) x.go = true;
  for (const x of sims) say(x.id, REPORT.ST_SEARCHING);
  phone('map', { task: `<b>ALFA · A-01</b> — tyraliera: las pod Palenicą · powrót ${String(due.getHours()).padStart(2, '0')}:${String(due.getMinutes()).padStart(2, '0')}` });
  await moveTo('.card', 700); await until(199);

  // 3:19 Ekran sztabu
  cap(10, 'Ekran sztabu', 'Drugi ekran — telewizor w bazie albo laptop policji — łączy się kodem QR. Pokazuje mapę i tablicę zespołów, ale bez danych osobowych zaginionego.');
  phone(null);
  await nav('zespoly');
  if (!SCR.links.some((l) => l.id === 'demo')) SCR.links.push({ id: 'demo', name: 'Policja KMP — sztab', k: 'DEMO', w: 0, at: Date.now() });
  SCR.conn.demo = { state: 'on', n: 1 };
  await nav('ekrany'); await sleep(600);   // od 22.12.2026 ekrany mają własną stronę
  await click('[data-scrqr="demo"]', 700); await until(205);
  document.querySelectorAll('#sheet [data-x], .sheet [data-x]').forEach((b) => b.click());
  api.ext('');
  modal(`<div class="tv"><div class="tvl">TELEWIZOR W SZTABIE POLICJI · po zeskanowaniu kodu</div><iframe src="ekran.html?okno=1#r=mapa"></iframe></div>`);
  await until(215); modal(null);

  // 3:35 Szukanie ×10
  await nav('@mapa'); await sleep(600);
  advance(420); api.fit();   // dojście do sektorów w przyspieszeniu (pozycje po drodze, więc ślady idą drogą, nie przez jezioro)
  simSpeed = 10;
  cap(11, 'Poszukiwanie — czas przyspieszony ×10', 'Pozycje ratowników przychodzą radiem co kilkadziesiąt sekund. Za nimi zostają ślady, a sektory wypełniają się pokryciem. Dron nadaje Remote ID — widać go na mapie.');
  await moveTo({ x: innerWidth * 0.45, y: innerHeight * 0.45 }, 1200);
  await until(221);
  cap(11, 'Status ratownika', 'Przybliżamy mapę na zespół ALFA. Kliknięcie w ratownika pokazuje jego zespół, sektor, baterię, ostatni kontakt i drogę — radiem (ile przeskoków) albo internetem.');
  await zoomTo([11, 12, 13], 17); await sleep(1500);
  await clickMember(11); await until(229);
  await clickMember(16, 16); await until(234);
  closePopups(); api.fit(); await sleep(600);
  phoneOwner = 16; const dog = sims.find((x) => x.id === 16);
  Object.assign(dog, { e: CAP[0], n: CAP[1], leg: SHORE.length + 1 }); place(dog);
  phone('photo');
  cap(11, 'Znalezisko ze zdjęciem', 'Przewodnik psa znajduje beżową czapkę przy potoku. Robi zdjęcie i wysyła znalezisko — dowódca dostaje je z miejscem i godziną; zdjęcie idzie internetem.');
  await sleep(1500); await click('#phSend', 700);
  say(16, REPORT.CL_CLOTH, 'beżowa czapka przy potoku'); phone('photo', { sent: true });
  await until(243);
  cap(11, 'Styl jasny', 'W dzień w terenie lepiej widać jasny styl — jednym przyciskiem przełącza się cała aplikacja razem z mapami. Za chwilę wracamy do nocnego.');
  await click('header [data-themetg], [data-themetg]', 700); await until(253);
  await click('header [data-themetg], [data-themetg]', 700); await sleep(600);
  phone('map');
  await click('.rail [data-go="pokrycie"]', 600);
  cap(11, 'Pokrycie', 'Pokrycie liczy się samo ze śladów: które sektory są przeszukane i w jakim stopniu. Raport z sektora po powrocie zespołu uzupełnia ocenę.');
  await until(259);
  await click('.rail [data-go="cele"]', 600);
  cap(11, 'Cele z SARIA', 'Cele z SARIA w kolejności sprawdzania. Kliknięcie w cel pokazuje trasę od miejsca ostatniego widzenia i czas dojścia; jednym przyciskiem cel idzie do zespołów jako punkt do sprawdzenia.');
  await sleep(800); await click('[data-celsaria]', 700); await sleep(1500); spot('#side .card'); await until(268); spot(null);
  await click('.rail [data-go="mapa"]', 600); api.fit(); await sleep(500);
  phoneOwner = 11; phone('map');
  cap(11, 'Wiadomość do wszystkich — radiem', 'Krótka wiadomość idzie radiem do wszystkich ratowników naraz — także tam, gdzie nie ma zasięgu GSM.');
  await type('#bcText', 'Zbiórka 19:30 zapora', 30); await click('#bcBtn', 500);
  phone('map', { task: '<b>Dowódca:</b> „Zbiórka 19:30 zapora”' });
  await sleep(1500); say(12, REPORT.TEXT, 'przyjąłem'); await until(276);
  cap(11, 'Czat — przez internet', 'Dłuższe rozmowy idą czatem przez internet i nie zajmują radia: do wszystkich, do zespołu albo do jednego ratownika. Bez zasięgu wiadomość czeka i wychodzi sama.');
  await click('header [data-chat], [data-chat]', 700); await sleep(700);
  await click('#chatPanel [data-conv="t1"]', 500);
  await type('#chatIn', 'ALFA: sprawdźcie ambonę przy granicy A-01 i A-02', 22); await click('#chatSend', 400);
  markChatSent();
  await sleep(1800);
  net.emit('chat', { k: 'ch', id: 'demo' + Date.now().toString(36), a: A.action.id, f: 11, to: 't1', x: 'Ambona pusta, idziemy dalej grzbietem', ts: Date.now() });
  await sleep(1200);
  net.emit('chat', { k: 'ch', id: 'demo' + (Date.now() + 1).toString(36), a: A.action.id, f: 14, to: 'cmd', x: 'A-02 prawie skończony, 20 min do końca', ts: Date.now() });
  await sleep(900); await click('#chatPanel [data-conv="r14"]', 500); await sleep(1800); await click('#chatPanel [data-chatx]', 500);
  await until(290);

  // 4:50 Dron: Remote ID, potem DJI przez serwer bazy — kadr kamery, punkt ciepła z obrazu
  { const r = DR.list.get('60601F00D3M0'); const m4 = api.map();
    if (r && m4 && m4.gl) m4.gl.easeTo({ center: [r.lon, r.lat], zoom: 15.2, duration: 1000 / X }); }
  cap(12, 'Dron z Remote ID', 'Odbiornik Remote ID przy laptopie pokazuje każdego drona w okolicy: numer, wysokość nad startem, prędkość, ślad i pilota. Remote ID nie nadaje obrazu ani baterii — to tylko pozycja.');
  await sleep(1500); spot('.leaflet-tooltip.drlbl, .drlbl'); await until(295); spot(null);
  DR.list.delete('60601F00D3M0');
  dji = { e: 60, n: -250, hd: 270, bat: 72, v: 28, path: [[-470, -250], [-470, -390], [80, -390], [80, -520], [-330, -560], DOCK], leg: 0, hold: false };
  camState.heat = [ll(HEAT[0], HEAT[1])]; camState.closed = false; camState.hot = null;
  { const p = ll(-180, -300), m5 = api.map(); if (m5 && m5.gl) m5.gl.easeTo({ center: [p.lon, p.lat], zoom: 15.4, duration: 1000 / X }); }
  cap(12, 'Dron DJI przez serwer bazy', 'Z dokiem DJI i serwerem bazy dron podaje pełną telemetrię: wysokość nad terenem, baterię i kąty kamery. Turkusowy trapez to kadr kamery na ziemi, a jaśniejszy pas — teren już obejrzany. Pokrycie sektora z kamery liczy się samo.');
  await sleep(1800); spot('#drCam');
  for (let i = 0; i < 40 && !camState.hot; i++) await sleep(250);
  spot(null);
  if (camState.hot) {
    dji.hold = true;
    cap(12, 'Punkt ciepła w obrazie z kamery', 'W termowizji widać jasny punkt na brzegu jeziora. Kliknięcie w obraz wyznacza to miejsce na mapie (promień kamery przecięty z terenem) — powstaje punkt, który idzie radiem do zespołów.');
    await sleep(1500);
    const cv = $('#drCam canvas'), h = camState.hot;
    if (cv && h) {
      const r = cv.getBoundingClientRect(), k = r.width / cv.width, pt = { x: r.left + h.x * k, y: r.top + h.y * k };
      await moveTo(pt, 800); ripple(); await sleep(150);
      cv.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: pt.x, clientY: pt.y }));
      await sleep(1200);
      if ($('#ptName')) { const n = $('#ptName'); n.value = 'Ciepło brzeg'; n.dispatchEvent(new Event('input', { bubbles: true })); }
      await click('#ptSave', 700);
    }
  }
  await until(314);
  dji.hold = false; camState.closed = true; dji.path = [DOCK]; dji.leg = 0; api.fit();
  await until(316);
  SHIFT += 26;

  // 4:50 Alarmy: apel, brak kontaktu, SOS, raport z sektora, A-01 do ponownego
  cap(13, 'Apel', 'Apel jednym przyciskiem: każde radio samo odsyła pozycję i stan baterii. Dowódca od razu widzi, kto odpowiedział, a kogo brakuje.');
  const sok = sims.find((x) => x.id === 15); sok.silent = true;
  await click('#apelBtn', 700); await sleep(3000); await moveTo('#app .card', 800);
  await until(300);
  cap(13, 'Brak kontaktu', 'Sokół nie odpowiedział na apel — od dłuższego czasu nie dochodzą od niego ramki. Aplikacja włącza alarm i pokazuje ostatnią znaną pozycję, żeby wiedzieć, gdzie szukać ratownika.');
  { const mm = A.members.get(15); if (mm) { mm.heard = Date.now() - 11 * 60e3; raiseAlarm('kontakt', 15, 'Brak kontaktu: Sokół od 11 min', { since: mm.heard }); } }
  await sleep(2500); await moveTo('.alarms, #app .alarm', 800); spot('.alarms');
  await until(310); spot(null);
  cap(13, 'SOS', 'Borsuk wciska SOS na radiu — skręcona kostka. U dowódcy alarm z miejscem, dowódca przyjmuje zgłoszenie, a Ryś z tego samego zespołu melduje „Idę na pomoc”.');
  const bor = sims.find((x) => x.id === 13); bor.hold = true;
  inject({ type: T.SOS, id: 13, lat: bor.lat, lon: bor.lon, reason: 1 });
  await sleep(2500);
  if (!await click('[data-ack^="13:"]', 800)) await moveTo('.alarms', 600);
  await sleep(1500); say(12, REPORT.GOING, '', 13);
  const rys = sims.find((x) => x.id === 12); rys.route = [[bor.e + 8, bor.n + 6]]; rys.leg = 0;
  await until(320);
  inject({ type: T.SOS_END, id: 13 }); say(13, REPORT.TEXT, 'kostka, schodzę z Rysiem');
  sok.silent = false; { const mm = A.members.get(15); if (mm) mm.heard = Date.now() - 20e3; }
  bor.hold = false; bor.route = [[-40, 80], [0, 0]]; bor.leg = 0; bor.speed = 0.6; rys.route = [[-40, 80], [0, 0]]; rys.leg = 0; rys.speed = 0.6;
  cap(13, 'Raport z sektora', 'SOS odwołane, Sokół znów w zasięgu. Wilk z BRAVO wysyła raport z sektora: przeszukany w 92%, dobre warunki — sektor sam zmienia status na „przeszukany”.');
  inject({ type: T.DEBRIEF, id: 14, no: 2, pct: 92, cond: 0, clues: 0, text: 'stoki OK' });
  await sleep(1200); await click('.rail [data-go="sektory"]', 600);
  await until(329);
  // A-01: ALFA osłabiona (Borsuk i Ryś schodzą) — sektor do ponownego przeszukania przejmuje BRAVO
  await click('.rail [data-go="mapa"]', 600); await sleep(400);
  cap(13, 'A-01 do ponownego przeszukania', 'ALFA straciła dwie osoby (Borsuk i Ryś schodzą), a pokrycie A-01 jest słabe. Dowódca przekazuje A-01 zespołowi BRAVO, który skończył A-02, ustawia „do ponownego” i wysyła nowe zadanie: gęściej, wzdłuż ścieżek.');
  { const c = SEC[1].reduce((a, [e, n]) => [a[0] + e / SEC[1].length, a[1] + n / SEC[1].length], [0, 0]), p = ll(c[0], c[1]); const m3 = api.map();
    if (m3) { if (m3.gl) m3.gl.easeTo({ center: [p.lon, p.lat], zoom: 14.3, duration: 1000 / X }); else m3.setView([p.lat, p.lon], 15); }
    await sleep(1300); const sp = project(c[0], c[1]); if (sp) { await moveTo(sp, 700); ripple(); } }
  api.secPop(1); await sleep(900);
  await click('.maplibregl-popup [data-sp="team"], .leaflet-popup [data-sp="team"]', 600); await sleep(600);
  await click('.maplibregl-popup [data-spt="2"], .leaflet-popup [data-spt="2"]', 600); await sleep(800);
  api.secPop(1); await sleep(700);
  await click('.maplibregl-popup [data-sp="st"], .leaflet-popup [data-sp="st"]', 600); await sleep(600);
  await click('.maplibregl-popup [data-sps="1"], .leaflet-popup [data-sps="1"]', 600); await sleep(500); spot(null); closePopups();
  await sendTask({ no: 1, kind: 1, prio: 1, due: Date.now() + 60 * 60e3, goal: 'ponownie, gęściej' }).catch((e) => console.warn('[demo] zadanie', e));
  for (const x of sims) if (x.team === 2) { const i = x.id === 14 ? 0 : 1; x.route = [[-470, 40], ...lawnPoly(SEC[1], 'N', 120, 40 + i * 60).reverse()]; x.leg = 0; x.speed = 1.4; x.sec = 1; }
  { const a = sims.find((x) => x.id === 11); a.route = [[-40, 80], [0, 0]]; a.leg = 0; }
  await until(345);

  // 5:45 Odnaleziony
  api.fit(); await sleep(500);
  phoneOwner = 16;
  Object.assign(dog, { e: FOUND[0], n: FOUND[1], hold: true, found: true }); place(dog);
  say(16, REPORT.FOUND, 'przy potoku, wychłodzony', (1 << 6) | 3);
  phone('found');
  cap(14, 'ODNALEZIONY', 'Przewodnik psa jednym przyciskiem melduje „Odnaleziony” ze stanem osoby. U dowódcy: sygnał, wpis w dzienniku i gwiazda na mapie w miejscu odnalezienia — niedaleko celu SARIA „dawna działka nad potokiem”. Najbliżej jest Żbik z ALFA, który schodzi brzegiem — idzie na pomoc.');
  await sleep(1200); { const fp = project(FOUND[0], FOUND[1]); if (fp) { await moveTo(fp, 900); spotAt(fp, 70); } }
  { const z = sims.find((x) => x.id === 11); z.route = [...SHORE, [FOUND[0] + 20, FOUND[1] + 30]]; z.leg = 0; z.speed = 1.8; }
  say(11, REPORT.GOING, '', 16);
  await sleep(3500); spot(null);
  await until(357);
  await nav('pulpit');
  cap(14, 'Pulpit w czasie akcji', 'Na pulpicie: kto jest w terenie, zespoły, pokrycie sektorów, znaleziska do potwierdzenia i dziennik — z odnalezieniem na górze.');
  await until(366); await nav('@mapa'); api.fit(); await until(370);

  // 6:10 Koniec
  simSpeed = 4;
  for (const x of sims) if (x.id !== 16 && x.id !== 11) { x.hold = false; x.route = [[-40, 80], [0, 0]]; x.leg = 0; say(x.id, REPORT.ST_RETURN); }
  await nav('dziennik');
  cap(15, 'Dziennik', 'Dziennik zapisuje wszystko z godziną: zgłoszenia, przydziały, znaleziska, alarmy i decyzje dowódcy. Z niego powstaje raport.');
  await sleep(1500); await moveTo('[data-report]', 800); spot('[data-report]');
  const reportHtml = await api.report().catch(() => '');
  await until(378); spot(null);
  cap(15, 'Zakończenie akcji', 'Po powrocie zespołów dowódca kończy akcję. Dane osobowe zaginionego znikają z urządzeń, a akcja trafia do archiwum: raport, ślady GPX i odtwarzanie przebiegu.');
  await moveTo('#endBtn', 700); ripple();
  running = false; phone(null);
  await api.end();
  await sleep(800); await nav('akcje'); await sleep(1200);
  await moveTo('[data-ak]', 700); spot('[data-ak]'); await sleep(1200); spot(null);
  cap(15, 'Odtwarzanie akcji', 'Każdą akcję można odtworzyć: suwak czasu pokazuje, jak zespoły szły i kiedy co się wydarzyło — do omówienia po akcji i do szkoleń. Tu ostatnie minuty: ślady dorysowują się aż do odnalezienia.');
  { const r = $('#akT'); if (r) { r.value = +r.min + (+r.max - +r.min) * 0.6; r.dispatchEvent(new Event('input', { bubbles: true })); } }
  await click('#akPlay', 700); await until(402);
  if ($('#akPlay') && /Pauza/.test($('#akPlay').textContent)) await click('#akPlay', 400);
  const rb = $('#akRep');
  if (rb) { await moveTo(rb, 700); ripple(); }
  cap(15, 'Raport z akcji', 'Raport powstaje jednym kliknięciem: przebieg, osoba (w archiwum bez danych osobowych), zespoły, sektory z pokryciem, zadania z raportami po powrocie, znaleziska i cały dziennik. Obok ślady GPX.');
  if (reportHtml) { modal(`<div class="tv" style="background:#fff;border-color:#2a2a2a;height:min(660px,62vh);margin-bottom:170px"><div class="tvl">PRZYKŁADOWY RAPORT (HTML / PDF)</div><iframe id="tourRep" style="background:#fff"></iframe></div>`); const fr = $('#tourRep'); if (fr) fr.srcdoc = reportHtml; await scrollReport(); }
  await until(442); modal(null);
  end();
}
/* przewijanie podglądu raportu */
async function scrollReport() {
  await sleep(1500);
  const fr = $('#tourRep'); if (!fr) return;
  for (let i = 0; i < 60; i++) { try { fr.contentWindow.scrollBy(0, 28); } catch { return; } await sleep(500); if (now() > 438 + SHIFT) return; }
}
function markChatSent() {
  for (const msg of chatMsgs()) if (msg.out && !msg.sent) msg.sent = Date.now();
  store.set('chatOut', []); chat.emit('change');
}
/* mapa: przybliżenie na ratowników i kliknięcie w znacznik (okienko statusu otwiera się przy naciśnięciu) */
async function zoomTo(ids, z) {
  const m = api.map(), xs = sims.filter((s) => ids.includes(s.id)); if (!m || !xs.length) return;
  const lat = xs.reduce((a, s) => a + s.lat, 0) / xs.length, lon = xs.reduce((a, s) => a + s.lon, 0) / xs.length;
  if (m.gl) m.gl.easeTo({ center: [lon, lat], zoom: z - 1, duration: 1200 / X }); else m.setView([lat, lon], z);
  await sleep(1400);
}
async function clickMember(id, z) {
  if (z) { await zoomTo([id], z); await sleep(800); }
  let e = document.querySelector(`#map [data-mid="${id}"]`);
  if (!e) { const ids = TEAMS.find((t) => t.ids.includes(id)).ids; e = ids.map((k) => document.querySelector(`#map [data-mid="${k}"]`)).find(Boolean); }
  if (!e) { console.warn('[demo] brak znacznika', id); return; }
  id = +e.dataset.mid;
  await moveTo(e, 700); ripple(); await sleep(150);
  const el2 = document.querySelector(`#map [data-mid="${id}"]`) || e;
  el2.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }));
  await sleep(400); if ($('.maplibregl-popup, .leaflet-popup')) pops++; spot('.maplibregl-popup, .leaflet-popup');
  await sleep(3000); spot(null);
}
function closePopups() { const m = api.map(); try { m && m.closePopup && m.closePopup(); } catch { /* bez okienka */ } }

function end() {
  clearInterval(clockT); running = false; { const i = txHooks.indexOf(hook); if (i >= 0) txHooks.splice(i, 1); } phone(null); modal(null); spot(null);
  const e = el('div', '', `<div><h1>To wszystko — akcja w 8,5 minuty</h1>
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
  window.__tour = { now, get running() { return running; }, get sims() { return sims; }, get pops() { return pops; }, caps, LAKE, inLake, LKP };
  setTimeout(() => run().catch((e) => { console.error('[demo]', e); end(); }), 900 / X);
}
