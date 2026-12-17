/* MeSAR — silnik symulatora ćwiczeń dowódcy (S1 17.12.2026, S2 17.12.2026; docs/SYMULATOR.md).
 *
 * Bez DOM i bez sieci: dostaje drogę zaginionego (model wędrówki, wedrowka.js) i ramki od dowódcy,
 * a zwraca ramki MeSAR „z terenu” (przedstawienie, pozycje, statusy, meldunki, znaleziska, raport po powrocie, potwierdzenia)
 * oraz zdarzenia drona ({ ev: 'drone', ... }) dla podglądu BSP. O wyniku decyduje tylko ten silnik (deterministyczny przy danym ziarnie).
 *
 * Zespoły (rodzaj z ramki ZESPÓŁ, inaczej z rodzaju sektora):
 *  szybka trójka (7) — obwód sektora i przekątna, 2,6 km/h · tyraliera (8) — pasy co (ludzie × 20 m), 1,1 km/h · pieszy (0) — jak szybka trójka, wolniej
 *  pies tropiący (9) — rusza z PLS po drodze zaginionego; szansa podjęcia tropu maleje z wiekiem śladu i w deszczu, trop się urywa
 *  pies rewirowy (10, 1) — pasy co 70 m, węch: szerokość zależna od wiatru · dron (2) — pasy co 60 m, 25 km/h, bateria 25 min + wymiana,
 *  termowizja słabo przez korony drzew, lepiej nocą; widzi „punkt ciepła” (meldunek do sprawdzenia przez zespół naziemny), czasem fałszywy (zwierzę).
 * Wykrycie wzrokiem / nosem / kamerą: krzywa zasięgu bocznego p(d) = exp(−π·d²/W²), raz na przejście w chwili największego zbliżenia.
 * Światło i pogoda: zmierzch → wolniej, gorsza widoczność (plan.js sweepW night), deszcz → wolniej, trop psa słabnie, dron nie lata; wiatr > 12 m/s — dron nie lata.
 * Zmęczenie: wolniej i gorzej widać, po 2 h przeszukania przerwa 15 min. Błędy zespołów (pełny realizm): zejście z sektora, opóźniony meldunek,
 * fałszywe znalezisko, zawyżone pokrycie. Stan zaginionego: wychłodzenie liczone z temperatury, deszczu i czasu. */
import { T, REPORT } from './sarproto.js';
import { sweepW, NOREACT, inPoly } from './plan.js';

export const KIND_FOOT = 0, KIND_DOG = 1, KIND_DRONE = 2, KIND_HASTY = 7, KIND_LINE = 8, KIND_TRACK = 9, KIND_AREADOG = 10;
const rad = Math.PI / 180;
export function rng(seed) { let s = (seed >>> 0) || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const MODE_TXT = { line: 'tyraliera', hasty: 'przeszukanie szybkie', foot: 'pieszo', track: 'pies tropiący', areadog: 'pies rewirowy', drone: 'dron (termowizja)' };
export const modeTxt = (m) => MODE_TXT[m] || '—';
/* termowizja z powietrza: korony drzew zasłaniają */
const IR_COVER = { 'otwarty teren': 1, las: 0.25, 'młodnik / krzewy': 0.4, woda: 0.9, bagno: 0.8, zabudowa: 0.5, droga: 1, 'droga gruntowa / ścieżka': 0.7, 'nieużytek / skały': 0.9, ciek: 0.6 };

export function createSim(sc, { seed = 1, path, coverAt = () => 'las', speedAt = () => 1, spacing = 20 } = {}) {
  const r = rng(seed * 2654435761);
  const km = Math.cos(sc.base.lat * rad);
  const toXY = (p) => ({ x: (p.lon - sc.base.lon) * 111320 * km, y: (p.lat - sc.base.lat) * 111320 });
  const toLL = (q) => ({ lat: sc.base.lat + q.y / 111320, lon: sc.base.lon + q.x / (111320 * km) });
  const P = (path && path.length ? path : [{ m: 0, ...sc.lkp }]).map((p) => ({ m: p.m, ...toXY(p) }));
  const LKP = toXY(sc.lkp), HOME = { x: 0, y: -10 };
  const real = sc.level === 'realizm';
  const S = {
    t: 0, sc, seed, people: new Map(), teams: new Map(), sectors: new Map(), out: [], found: null, clueFound: false,
    firstDispatch: null, log: [], approved: new Set(), later: [], tracks: new Map(), detRolls: 0, spacing,
    passes: [], heat: [], falseClues: [], cold: 0, nightAt: null, wxAt: -1,
  };
  const emit = (f) => S.out.push(f);
  const log = (text, hidden = false) => S.log.push({ t: S.t, text, hidden });
  const later = (dt, f) => S.later.push({ at: S.t + dt, f });

  /* --- otoczenie: zegar, światło, pogoda --- */
  const clockMin = () => (sc.hour || 0) * 60 + (sc.minute || 0) + S.t / 60;
  const isNight = () => { const c = clockMin() % 1440; return c >= (sc.dusk ?? 1440) || c < (sc.dawn ?? 0); };
  const wx = () => { const w = sc.weather || [{ at: 0, temp: 10, wind: 3, rain: false }]; let cur = w[0]; for (const x of w) if (x.at * 60 <= S.t) cur = x; return cur; };
  S.env = () => ({ night: isNight(), ...wx(), clock: clockMin() });

  /* --- zaginiony: droga, wychłodzenie --- */
  const pMin = () => sc.lastSeenMin + S.t / 60;
  const personAt = (m) => {
    if (S.found) return S.found.xy;
    if (m <= P[0].m) return P[0];
    for (let i = 1; i < P.length; i++) if (P[i].m >= m) { const a = P[i - 1], b = P[i], f = (m - a.m) / Math.max(1e-6, b.m - a.m); return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }; }
    return P[P.length - 1];
  };
  /* godziny do utraty przytomności: 6 h przy 6°C bez deszczu, krócej przy zimnie, deszczu i wietrze, dłużej przy cieple */
  const coldH = (w) => 6 * Math.min(2, Math.max(0.35, (w.temp + 6) / 12)) * (w.rain ? 0.65 : 1) * (w.wind > 8 ? 0.85 : 1);
  const state = () => (S.cold < 1 ? 1 : S.cold < 2 ? 2 : 3);
  S.cold = sc.lastSeenMin / 60 / coldH(wx());
  const clueAt = (() => { const i = Math.max(1, Math.floor(P.length * (sc.clue ? sc.clue.frac : 0.35))); return P[Math.min(P.length - 1, i)]; })();

  /* --- ratownicy: grupy przyjeżdżają i czekają przy bazie na zatwierdzenie --- */
  let nextId = 11;
  for (const u of sc.units) {
    const ids = [];
    for (let i = 0; i < u.n; i++) {
      const id = nextId++;
      ids.push(id);
      S.people.set(id, { id, name: u.names[i] || 'R' + id, unit: u.name, arrive: u.at * 60, here: false, x: (r() - 0.5) * 20, y: -15 - r() * 10, bat: 85 + Math.floor(r() * 15), posAt: -999, kind: u.kind });
    }
    u.ids = ids;
  }
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const sec = (no) => S.sectors.get(no);
  const polyXY = (points) => points.map(toXY);
  const centroidP = (poly) => ({ x: poly.reduce((a, p) => a + p.x, 0) / poly.length, y: poly.reduce((a, p) => a + p.y, 0) / poly.length });

  /* --- trasy --- */
  function laneRoute(poly, gap) {   // pasy wzdłuż dłuższego boku prostokąta otaczającego, przycięte do wielokąta, zygzak
    const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const horiz = x1 - x0 >= y1 - y0, out = [];
    let flip = false;
    for (let c = (horiz ? y0 : x0) + gap / 2; c < (horiz ? y1 : x1); c += gap) {
      const cuts = [];
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i], b = poly[j], ac = horiz ? a.y : a.x, bc = horiz ? b.y : b.x;
        if ((ac > c) !== (bc > c)) { const f = (c - ac) / (bc - ac); cuts.push(horiz ? a.x + (b.x - a.x) * f : a.y + (b.y - a.y) * f); }
      }
      cuts.sort((p, q) => p - q);
      for (let k = 0; k + 1 < cuts.length; k += 2) {
        const s = [cuts[k], cuts[k + 1]]; if (flip) s.reverse();
        for (const v of s) out.push(horiz ? { x: v, y: c } : { x: c, y: v });
      }
      flip = !flip;
    }
    if (!out.length) out.push(centroidP(poly));
    return out;
  }
  function hastyRoute(poly) {   // obwód 15 m do środka + przekątna przez środek
    const c = centroidP(poly);
    const ins = poly.map((p) => { const d = Math.hypot(p.x - c.x, p.y - c.y) || 1, k = Math.max(0, (d - 15) / d); return { x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k }; });
    const far = ins.reduce((b, p) => (dist(p, ins[0]) > dist(b, ins[0]) ? p : b), ins[0]);
    return [...ins, ins[0], c, far];
  }
  const circle = (c, rM, n = 8) => Array.from({ length: n + 1 }, (_, i) => ({ x: c.x + Math.cos((i / n) * 2 * Math.PI) * rM, y: c.y + Math.sin((i / n) * 2 * Math.PI) * rM }));
  const routeLen = (pts) => { let s = 0; for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]); return s; };

  /* --- zespoły --- */
  function teamOf(id) { for (const t of S.teams.values()) if (t.ids.includes(id)) return t; return null; }
  function behaviour(t, s) {
    const k = t.kind, c = s ? s.cls : 0;
    if (k === KIND_LINE) return 'line';
    if (k === KIND_HASTY) return 'hasty';
    if (k === KIND_TRACK) return 'track';
    if (k === KIND_AREADOG) return 'areadog';
    if (k === KIND_DOG) return c === 4 || c === 1 ? 'areadog' : 'track';
    if (k === KIND_DRONE) return 'drone';
    if (c === 1) return 'line';
    if (c === 2) return 'hasty';
    return 'foot';
  }
  const active = (t) => t.ids.filter((id) => S.approved.has(id) && S.people.get(id) && S.people.get(id).here && !S.people.get(id).gone);
  function assign(t, s) {
    const poly = polyXY(s.points), mode = behaviour(t, s), n = Math.max(1, active(t).length);
    if (mode === 'drone') { const w = wx(); if (w.wind > 12 || w.rain) { const nav = active(t)[0]; if (nav) say(nav, REPORT.TEXT, s.no, w.rain ? 'BSP: deszcz, nie lecę' : 'BSP: za silny wiatr'); log(`${t.name}: dron nie może startować (${w.rain ? 'deszcz' : 'wiatr ' + w.wind + ' m/s'})`); t.phase = 'gotowy'; t.sector = 0; return; } }
    let pts;
    if (mode === 'line') pts = laneRoute(poly, Math.max(10, n * S.spacing));
    else if (mode === 'areadog') pts = laneRoute(poly, 70);
    else if (mode === 'drone') pts = laneRoute(poly, 60);
    else if (mode === 'track') pts = [LKP];   // trasę za psem ustala start przy PLS
    else pts = hastyRoute(poly);
    /* błąd nawigacji (pełny realizm): zespół zszedł z sektora o ~50 m */
    let drift = 0;
    if (real && (mode === 'line' || mode === 'areadog' || mode === 'foot') && r() < 0.15) {
      const a = r() * 2 * Math.PI; drift = 50; pts = pts.map((p) => ({ x: p.x + Math.cos(a) * 50, y: p.y + Math.sin(a) * 50 }));
      log(`${t.name}: zszedł z sektora o ok. 50 m (błąd nawigacji)`, true);
    }
    Object.assign(t, { sector: s.no, mode, route: pts, ri: 0, phase: 'dojazd', passKey: (t.passKey || 0) + 1, done: false, searchLen: routeLen(pts), walked: 0, searchStart: null, falseDone: false, fakeDone: false, trackOk: null, lostDone: false, fly: 0, drift, rested: false });
    if (S.firstDispatch == null) S.firstDispatch = S.t;
    log(`${t.name}: przydział ${s.no}, ${MODE_TXT[mode]}`);
  }

  /* --- ramki od dowódcy --- */
  S.onCmd = (f) => {
    if (f.id !== 0) return;
    switch (f.type) {
      case T.APPROVE:
        if (f.ok) S.approved.add(f.target); else { S.approved.delete(f.target); const p = S.people.get(f.target); if (p) p.gone = true; }
        break;
      case T.TEAM: {
        const old = S.teams.get(f.no);
        const t = old || { no: f.no, phase: 'czeka', hours: 0, searchSec: 0, idle: 0, busy: 0 };
        Object.assign(t, { kind: f.kind, ids: (f.ids || []).filter((id) => S.people.has(id)), name: f.name || 'Zespół ' + f.no, nav: f.nav });
        if (!t.ids.length) { S.teams.delete(f.no); break; }
        if (!old) { const c = centroidIds(t.ids); t.x = c.x; t.y = c.y; }
        S.teams.set(f.no, t);
        for (const s of S.sectors.values()) if (s.team === f.no && t.sector !== s.no) assign(t, s);
        break;
      }
      case T.SECTOR: {
        if (!f.points || f.points.length < 3) { S.sectors.delete(f.no); break; }
        const s = { no: f.no, team: f.team || 0, cls: f.cls || 0, points: f.points };
        const prev = S.sectors.get(f.no); S.sectors.set(f.no, s);
        const t = s.team && S.teams.get(s.team);
        if (t && (t.sector !== s.no || !prev || JSON.stringify(prev.points) !== JSON.stringify(s.points))) assign(t, s);
        for (const x of S.teams.values()) if (x.sector === s.no && x.no !== s.team && x.phase !== 'gotowy') { x.phase = 'powrot'; x.sector = 0; }
        break;
      }
      case T.TASK: {
        const s = sec(f.no), t = s && s.team && S.teams.get(s.team);
        if (t) for (const id of active(t)) later(4 + (id % 7) * 2, { type: T.ACK, id, ackId: 0, ackSeq: f.seq });
        break;
      }
      case T.REPORT:
        if (f.code === REPORT.TEXT) for (const t of S.teams.values()) { const nav = active(t)[0]; if (nav) later(6 + (nav % 5) * 3, { type: T.ACK, id: nav, ackId: 0, ackSeq: f.seq }); }
        break;
      case T.APEL:
        for (const p of S.people.values()) if (p.here && !p.gone && S.approved.has(p.id)) later((p.id % 20) * 3 + 1, { type: T.APEL_REPLY, id: p.id, apel: f.apel, ...toLL(p), bat: p.bat });
        break;
      default: break;
    }
  };
  function centroidIds(ids) { const ps = ids.map((id) => S.people.get(id)).filter(Boolean); return { x: ps.reduce((a, p) => a + p.x, 0) / (ps.length || 1), y: ps.reduce((a, p) => a + p.y, 0) / (ps.length || 1) }; }

  /* meldunek zespołu; w pełnym realizmie co trzeci meldunek statusu przychodzi 2–8 min później */
  function say(id, code, ref = 0, text = '', at = null) {
    const p = S.people.get(id); if (!p) return;
    const f = { type: T.REPORT, id, code, ref, text, ...toLL(at || p) };
    if (real && code >= REPORT.ST_READY && code <= REPORT.ST_BREAK && r() < 0.33) later(120 + r() * 360, f); else emit(f);
  }

  /* --- krok --- */
  const STEP = 5;
  S.step = (dt) => { for (let left = dt; left > 1e-6; left -= STEP) tick(Math.min(STEP, left)); const o = S.out; S.out = []; return o; };
  function tick(dt) {
    S.t += dt;
    const w = wx();
    if (!S.found) S.cold += dt / 3600 / coldH(w);
    if (S.nightAt == null && isNight()) { S.nightAt = S.t; log('Zmierzch — zespoły zwalniają, gorsza widoczność; termowizja z drona działa lepiej'); }
    const wi = (sc.weather || []).indexOf(w); if (wi !== S.wxAt) { if (S.wxAt >= 0 || wi > 0) log(`Pogoda: ${w.temp}°C, wiatr ${w.wind} m/s${w.rain ? ', deszcz' : ''}${w.note ? ' — ' + w.note : ''}`); S.wxAt = wi; }
    for (const p of S.people.values()) if (!p.here && S.t >= p.arrive) { p.here = true; emit({ type: T.HELLO, id: p.id, team: 0, flags: 2, tag: 2000 + p.id, name: p.name }); log(`${p.name} (${p.unit}) zgłasza się w bazie`); }
    for (const x of S.later.filter((a) => a.at <= S.t)) emit(x.f);
    S.later = S.later.filter((a) => a.at > S.t);
    for (const t of S.teams.values()) moveTeam(t, dt, w);
    for (const p of S.people.values()) {
      if (!p.here || p.gone) continue;
      p.bat = Math.max(3, p.bat - dt / (w.temp < 0 ? 250 : 400));
      if (S.t - p.posAt >= 60) { p.posAt = S.t; const t = teamOf(p.id); emit({ type: T.POS, id: p.id, ...toLL(p), alt: 0, acc: 5, bat: Math.round(p.bat), flags: 1, sector: t && t.sector ? t.sector : 0 }); }
      const tr = S.tracks.get(p.id) || []; if (!tr.length || dist(tr[tr.length - 1], p) > 15) { tr.push({ t: S.t, x: p.x, y: p.y }); S.tracks.set(p.id, tr); }
    }
  }
  function moveTeam(t, dt, w) {
    const ids = active(t);
    if (!ids.length) return;
    if (t.phase === 'czeka' || t.phase === 'gotowy') { t.idle += dt; return; }
    if (t.phase === 'przerwa') { t.idle += dt; if (S.t >= t.breakEnd) { t.phase = 'szuka'; say(ids[0], REPORT.ST_SEARCHING, t.sector); log(`${t.name}: koniec przerwy`); } return; }
    if (t.phase === 'wymiana') { t.idle += dt; if (S.t >= t.swapEnd) { t.phase = 'dojazd'; t.fly = 0; log(`${t.name}: nowa bateria, dron wraca nad sektor`); } return; }
    const drone = t.mode === 'drone', night = isNight();
    const env = drone ? 1 : (night ? 0.7 : 1) * (w.rain ? 0.9 : 1);
    const fat = drone ? 1 : Math.max(0.55, 1 - 0.08 * t.hours);
    const here = toLL(t), ground = drone ? 1 : Math.min(1.25, Math.max(0.3, speedAt(here.lat, here.lon)));
    const V = { line: 1.1, hasty: 2.6, foot: 2.0, areadog: 2.0, track: 2.4, drone: 25 };
    let v, tgt;
    if (t.phase === 'dojazd') { v = drone ? 30 : 3.5; tgt = t.route[Math.min(t.ri, t.route.length - 1)]; }
    else if (t.phase === 'szuka') { v = V[t.mode] || 2; tgt = t.route[t.ri]; }
    else { v = drone ? 30 : 3.5; tgt = HOME; }
    const step = (v / 3.6) * fat * env * ground * dt;
    if (!drone) { if (t.phase === 'szuka') { t.hours += dt / 3600; t.searchSec += dt; } else t.hours += dt / 7200; }
    t.busy += dt;
    if (drone) t.fly += dt / 60;
    const prev = { x: t.x, y: t.y }, hd = Math.atan2(tgt.y - t.y, tgt.x - t.x) || 0;
    if (drone && t.phase === 'ladowanie') {
      const dd = dist(t, HOME), st = 8.3 * dt;
      if (dd <= st) { t.x = HOME.x; t.y = HOME.y; t.phase = 'wymiana'; t.swapEnd = S.t + 300; }
      else { t.x += ((HOME.x - t.x) / dd) * st; t.y += ((HOME.y - t.y) / dd) * st; }
    } else {
      const d = dist(t, tgt);
      if (d <= step) { t.x = tgt.x; t.y = tgt.y; arrive(t, ids); }
      else { t.x += ((tgt.x - t.x) / d) * step; t.y += ((tgt.y - t.y) / d) * step; }
      if (t.phase === 'szuka') t.walked += dist(prev, t);
    }
    if (drone) {
      if (t.fly >= 25 && (t.phase === 'szuka' || t.phase === 'dojazd')) { t.phase = 'ladowanie'; log(`${t.name}: bateria drona — powrót do bazy na wymianę`); }
      if (S.t - (t.dAt ?? -99) >= 4) { t.dAt = S.t; S.out.push({ ev: 'drone', no: t.no, name: t.name, ...toLL(t), h: t.phase === 'wymiana' ? 0 : 60, spd: t.phase === 'wymiana' ? 0 : t.phase === 'szuka' ? 6.9 : 8.3, dir: ((90 - hd / rad) + 360) % 360, bat: Math.max(5, Math.round(100 - (Math.min(t.fly, 25) / 25) * 85)), cam: 'ir' }); }
      if (t.phase === 'szuka') lookDrone(t, ids[0], w);
      ids.forEach((id, i) => { const p = S.people.get(id); p.x = (i - 0.5) * 3; p.y = -12; });   // operator i obserwator zostają przy bazie
      return;
    }
    const n = ids.length;
    ids.forEach((id, i) => {
      const p = S.people.get(id), off = t.mode === 'line' && t.phase === 'szuka' ? (i - (n - 1) / 2) * S.spacing : (i - (n - 1) / 2) * 3;
      p.x = t.x - Math.sin(hd) * off; p.y = t.y + Math.cos(hd) * off;
      if (t.phase === 'szuka') look(t, p, i === 0, w);
    });
    if (t.phase === 'szuka' && t.searchSec >= 7200 && !t.rested) { t.rested = true; t.phase = 'przerwa'; t.breakEnd = S.t + 900; say(ids[0], REPORT.ST_BREAK, t.sector); log(`${t.name}: przerwa 15 min po 2 h przeszukania`); }
    /* fałszywe znalezisko (pełny realizm): raz na sektor, w losowym miejscu trasy */
    if (real && t.phase === 'szuka' && !t.falseDone && t.walked > t.searchLen * (0.3 + 0.4 * ((t.no % 3) / 3))) {
      t.falseDone = true;
      if (r() < 0.2) { const p = S.people.get(ids[ids.length - 1]); S.falseClues.push({ t: S.t, team: t.no, ...toLL(p) }); emit({ type: T.REPORT, id: p.id, code: REPORT.CL_CLOTH, ref: t.sector, text: 'rękawiczka', ...toLL(p) }); log(`${p.name}: znalezisko — rękawiczka (nie należy do zaginionego)`, true); }
    }
  }
  function arrive(t, ids) {
    if (t.phase === 'dojazd') {
      if (t.mode === 'track' && t.trackOk == null) startTrack(t, ids);
      t.phase = 'szuka';
      if (t.searchStart == null) { t.searchStart = S.t; say(ids[0], REPORT.ST_SEARCHING, t.sector); log(`${t.name}: zaczyna ${t.mode === 'track' ? 'pracę od PLS' : 'przeszukanie ' + t.sector}`); }
      return;
    }
    if (t.phase === 'szuka') {
      t.passKey++;
      if (++t.ri < t.route.length) return;
      if (t.mode === 'track' && t.trackOk && !t.lostDone) {
        t.lostDone = true; const end = t.route[t.route.length - 1];
        say(ids[0], REPORT.TEXT, t.sector, 'pies stracił trop', end); log(`${t.name}: pies stracił trop ${Math.round(dist(end, LKP))} m od PLS — przeszukanie wokół`);
        t.route = t.route.concat(circle(end, 80)); t.searchLen = routeLen(t.route); return;
      }
      t.phase = 'powrot'; t.done = true;
      const realPct = Math.max(0, Math.min(100, Math.round(100 * t.walked / Math.max(1, t.searchLen))) - (t.drift ? 30 : 0));
      const claim = real && (t.drift || r() < 0.12) ? 100 : realPct;
      t.pct = realPct;
      say(ids[0], REPORT.SECTOR_DONE, t.sector); say(ids[0], REPORT.ST_RETURN, t.sector);
      emit({ type: T.DEBRIEF, id: ids[0], no: t.sector, pct: claim, cond: 1, clues: S.clueFound ? 1 : 0, text: (MODE_TXT[t.mode] || '').slice(0, 12) });
      log(`${t.name}: koniec ${t.sector} (pokrycie ${realPct}%${claim !== realPct ? `, zgłoszone ${claim}%` : ''})`);
      return;
    }
    if (t.phase === 'powrot') { t.phase = 'gotowy'; t.sector = 0; say(ids[0], REPORT.ST_READY, 0); log(`${t.name}: w bazie, gotowy`); }
  }
  /* pies tropiący przy PLS: podejmuje trop albo nie; trop = droga zaginionego (z odchyleniem), urywa się */
  function startTrack(t, ids) {
    const w = wx(), ageH = pMin() / 60;
    const p = Math.max(0.08, 0.92 - 0.1 * ageH) * (w.rain ? 0.55 : 1) * (w.wind > 10 ? 0.8 : 1);
    if (r() >= p) {
      t.trackOk = false; say(ids[0], REPORT.TEXT, t.sector, 'pies nie podjął tropu');
      log(`${t.name}: pies nie podjął tropu (ślad ${ageH.toFixed(1).replace('.', ',')} h${w.rain ? ', deszcz' : ''}, szansa ${Math.round(p * 100)}%)`);
      t.route = circle(LKP, 120, 10); t.searchLen = routeLen(t.route); return;
    }
    t.trackOk = true;
    const known = P.filter((q) => q.m <= pMin()), frac = Math.min(1, 0.5 + r() * 0.7), upto = Math.max(2, Math.floor(known.length * frac));
    t.route = known.slice(0, upto).filter((_, i) => i % 2 === 0).map((q) => ({ x: q.x + (r() - 0.5) * 16, y: q.y + (r() - 0.5) * 16 }));
    if (!t.route.length) t.route = [LKP];
    t.searchLen = routeLen(t.route);
    log(`${t.name}: pies podjął trop przy PLS (szansa ${Math.round(p * 100)}%)`);
  }
  /* wykrycie wzrokiem (i nosem psa) */
  function look(t, p, lead, w) {
    p.seen ||= new Set();
    const m = pMin(), q = personAt(m), here = toLL(q), cov = coverAt(here.lat, here.lon), night = isNight();
    let W = sweepW({ cover: cov, night, cat: sc.cat }) * ({ line: 1, hasty: 0.8, foot: 0.9, areadog: 0.9, track: 0.9 }[t.mode] || 1);
    if (t.mode === 'areadog' && lead) W = 50 * (w.wind < 1 ? 0.6 : w.wind > 10 ? 0.5 : 1) * (w.rain ? 0.8 : 1);   // nos psa (przy przewodniku nr 1)
    if (t.mode === 'track' && lead) W = 30;
    tryDetect(t, p, q, here, W, p.id + ':' + t.no + ':' + t.passKey, null);
    if (!NOREACT.has(sc.cat) && !S.found && dist(p, q) < 150 && !p.seen.has('h' + t.passKey)) { p.seen.add('h' + t.passKey); if (r() < 0.25) log(`${p.name}: słychać odpowiedź na wołanie`); }
    if (sc.clue && !S.clueFound && dist(p, clueAt) < 8 && !p.seen.has('c' + t.passKey) && m > sc.clue.after) {
      p.seen.add('c' + t.passKey);
      if (r() < (night ? 0.45 : 0.7)) { S.clueFound = { t: S.t, by: p.id }; emit({ type: T.REPORT, id: p.id, code: sc.clue.code, ref: t.sector, text: sc.clue.text, ...toLL(clueAt) }); log(`${p.name}: znalezisko — ${sc.clue.text}`); }
    }
  }
  /* termowizja drona: punkt ciepła do sprawdzenia; czasem zwierzę (fałszywy) */
  function lookDrone(t, pilot, w) {
    const m = pMin(), q = personAt(m), here = toLL(q);
    const W = 40 * (IR_COVER[coverAt(here.lat, here.lon)] ?? 0.5) * (isNight() ? 1.3 : 0.8) * (state() === 3 ? 0.3 : 1) * (w.rain ? 0.7 : 1);
    const holder = t.eye || (t.eye = { id: 'd' + t.no, seen: new Set() });
    tryDetect(t, holder, q, here, W, 'd' + t.no + ':' + t.passKey, pilot);
    if (real && !t.fakeDone && t.walked > t.searchLen * 0.5) {
      t.fakeDone = true;
      if (r() < 0.35) { S.heat.push({ t: S.t, team: t.no, real: false, ...toLL(t) }); say(pilot, REPORT.CL_OTHER, t.sector, 'punkt ciepła', { x: t.x, y: t.y }); log(`${t.name}: punkt ciepła — zwierzę (fałszywy)`, true); }
    }
  }
  function tryDetect(t, p, q, here, W, key, pilot) {
    const d = dist(t.mode === 'drone' ? t : p, q);
    const roll = (c) => {
      S.detRolls++;
      const fat = t.mode === 'drone' ? 1 : Math.max(0.6, 1 - 0.05 * t.hours), pd = W > 0 ? Math.exp(-Math.PI * c.d * c.d / (W * W)) * 0.97 * fat : 0;
      if (pd > 0.01) S.passes.push({ t: S.t, team: t.no, mode: t.mode, pd: pilot != null ? 0 : pd });   // dron sam nie odnajduje — do POD liczy się sprawdzenie naziemne
      if (S.found || r() >= pd) return;
      if (pilot != null) {
        if (S.heat.some((h) => h.real)) return;
        S.heat.push({ t: S.t, team: t.no, real: true, ...here });
        say(pilot, REPORT.CL_OTHER, t.sector, 'punkt ciepła', q);
        log(`${t.name}: termowizja — punkt ciepła ${Math.round(dist(q, LKP))} m od PLS (to zaginiony)`);
        return;
      }
      const st = state();
      S.found = { t: S.t, by: p.id, team: t.no, xy: { x: q.x, y: q.y }, state: st, m: pMin(), mode: t.mode };
      emit({ type: T.REPORT, id: p.id, code: REPORT.FOUND, ref: (t.sector & 63) | (st << 6), text: sc.person.short || '', ...here });
      log(`ODNALEZIONO: ${p.name || ''} (${t.name}, ${MODE_TXT[t.mode]}), ${Math.round(dist(q, LKP))} m od PLS`);
    };
    if (p.cand && p.cand.key !== key) { roll(p.cand); p.cand = null; }
    if (!S.found && d < 3 * Math.max(W, 1) && !p.seen.has(key)) {
      if (!p.cand || d < p.cand.d) p.cand = { key, d };
      else if (d > p.cand.d + 8) { p.seen.add(key); roll(p.cand); p.cand = null; }
    }
  }

  /* --- odprawa --- */
  S.personPath = () => P.filter((p) => p.m <= pMin()).map((p) => ({ m: p.m, ...toLL(p) })).concat(S.found ? [] : [{ m: pMin(), ...toLL(personAt(pMin())) }]);
  S.personNow = () => toLL(personAt(pMin()));
  S.clueLL = () => toLL(clueAt);
  S.tracksLL = () => [...S.tracks].map(([id, tr]) => ({ id, pts: tr.map((q) => toLL(q)) }));
  S.state = state;
  S.summary = () => {
    const now = personAt(pMin());
    const teams = [...S.teams.values()].map((t) => ({ no: t.no, name: t.name, kind: t.kind, mode: t.mode || '', busyMin: Math.round((t.busy || 0) / 60), idleMin: Math.round((t.idle || 0) / 60), sector: t.sector, done: !!t.done, pct: t.pct, drift: !!t.drift, trackOk: t.trackOk }));
    const where = [...S.sectors.values()].find((s) => inPoly(toLL(now), s.points));
    const pod = 1 - S.passes.reduce((a, x) => a * (1 - x.pd), 1);
    return {
      t: S.t, found: S.found ? { min: Math.round(S.found.t / 60), by: S.found.by, team: S.found.team, state: S.found.state, mode: S.found.mode } : null,
      firstDispatchMin: S.firstDispatch == null ? null : Math.round(S.firstDispatch / 60), clue: S.clueFound ? Math.round(S.clueFound.t / 60) : null,
      personDistM: Math.round(dist(now, LKP)), personSector: where ? where.no : 0, sinceLastSeenMin: Math.round(pMin()), teams,
      podAtPerson: Math.round(pod * 100), passesNear: S.passes.filter((x) => x.pd > 0).length, nightMin: S.nightAt == null ? null : Math.round(S.nightAt / 60),
      heat: S.heat.map((h) => ({ min: Math.round(h.t / 60), real: h.real })), falseClues: S.falseClues.length, state: state(),
    };
  };
  return S;
}
