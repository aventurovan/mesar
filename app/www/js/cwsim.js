/* MeSAR — silnik symulatora ćwiczeń dowódcy, etap S1 (17.12.2026, docs/SYMULATOR.md).
 *
 * Bez DOM i bez sieci: dostaje drogę zaginionego (policzoną modelem wędrówki, wedrowka.js) i ramki od dowódcy,
 * a zwraca ramki MeSAR „z terenu” (przedstawienie, pozycje, statusy, meldunki, znaleziska, raport po powrocie, potwierdzenia).
 * O wyniku decyduje tylko ten silnik (deterministyczny przy danym ziarnie): ruch zespołów, zmęczenie, wykrycie.
 *
 * Zespoły S1: szybka trójka (rodzaj 7) — idzie obwodem sektora i przekątną, szybko, z małym pokryciem;
 * tyraliera (rodzaj 8) — pasy przez sektor co (ludzie × odstęp), wolno, z dużym pokryciem. Inne rodzaje = pieszy (jak szybka trójka, wolniej).
 * Wykrycie: ratownik bliżej niż połowa szerokości przeszukania (plan.js sweepW: pokrycie terenu, noc, kategoria) — szansa raz na przejście;
 * osoba z demencją nie odpowiada na wołanie. Znalezisko (przedmiot zgubiony przez zaginionego) leży na jego drodze. */
import { T, REPORT } from './sarproto.js';
import { sweepW, NOREACT, inPoly } from './plan.js';

export const KIND_HASTY = 7, KIND_LINE = 8;
const rad = Math.PI / 180;
export function rng(seed) { let s = (seed >>> 0) || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/* scenariusz: base (miejsce sztabu), lkp, lastSeenMin (ile minut przed startem ćwiczenia), cat, person, units (przybywające grupy), clue, night */
export function createSim(sc, { seed = 1, path, coverAt = () => 'las', speedAt = () => 1, spacing = 20 } = {}) {
  const r = rng(seed * 2654435761);
  const km = Math.cos(sc.base.lat * rad);
  const toXY = (p) => ({ x: (p.lon - sc.base.lon) * 111320 * km, y: (p.lat - sc.base.lat) * 111320 });
  const toLL = (q) => ({ lat: sc.base.lat + q.y / 111320, lon: sc.base.lon + q.x / (111320 * km) });
  const P = (path && path.length ? path : [{ m: 0, ...sc.lkp }]).map((p) => ({ m: p.m, ...toXY(p) }));
  const S = {
    t: 0, sc, seed, people: new Map(), teams: new Map(), sectors: new Map(), out: [], found: null, clueFound: false,
    firstDispatch: null, log: [], approved: new Set(), taskAcks: [], tracks: new Map(), detRolls: 0, spacing,
  };
  /* droga zaginionego: pozycja w minucie m od ostatniego widzenia (po końcu drogi — zostaje) */
  const personAt = (m) => {
    if (S.found) return S.found.xy;
    if (m <= P[0].m) return P[0];
    for (let i = 1; i < P.length; i++) if (P[i].m >= m) { const a = P[i - 1], b = P[i], f = (m - a.m) / Math.max(1e-6, b.m - a.m); return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }; }
    return P[P.length - 1];
  };
  const clueAt = (() => { const i = Math.max(1, Math.floor(P.length * (sc.clue ? sc.clue.frac : 0.35))); return P[Math.min(P.length - 1, i)]; })();
  const pMin = () => sc.lastSeenMin + S.t / 60;
  const emit = (f) => S.out.push(f);
  const log = (text) => S.log.push({ t: S.t, text });

  /* ratownicy przyjeżdżają grupami (units) w zadanych minutach; czekają przy bazie na zatwierdzenie */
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

  /* --- trasy --- */
  function polyXY(points) { return points.map(toXY); }
  function laneRoute(poly, gap) {   // pasy wzdłuż dłuższego boku prostokąta otaczającego; odcinki pasów przycięte do wielokąta, zygzak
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
        for (const v of s) out.push(horiz ? { x: v, y: c, lane: true } : { x: c, y: v, lane: true });
      }
      flip = !flip;
    }
    return { pts: out, across: horiz ? 'y' : 'x' };
  }
  function hastyRoute(poly) {   // obwód 15 m do środka + przekątna przez środek
    const cx = poly.reduce((a, p) => a + p.x, 0) / poly.length, cy = poly.reduce((a, p) => a + p.y, 0) / poly.length;
    const ins = poly.map((p) => { const d = Math.hypot(p.x - cx, p.y - cy) || 1, k = Math.max(0, (d - 15) / d); return { x: cx + (p.x - cx) * k, y: cy + (p.y - cy) * k, lane: true }; });
    const far = ins.reduce((b, p) => (dist(p, ins[0]) > dist(b, ins[0]) ? p : b), ins[0]);
    return [...ins, ins[0], { x: cx, y: cy, lane: true }, far];
  }
  function routeLen(pts) { let s = 0; for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]); return s; }

  /* --- zespół: z ramki ZESPÓŁ dowódcy; zachowanie z rodzaju zespołu albo rodzaju sektora --- */
  function teamOf(id) { for (const t of S.teams.values()) if (t.ids.includes(id)) return t; return null; }
  function behaviour(t, s) {
    if (t.kind === KIND_LINE || (t.kind !== KIND_HASTY && s && s.cls === 1)) return 'line';
    if (t.kind === KIND_HASTY || (s && s.cls === 2)) return 'hasty';
    return 'foot';
  }
  function assign(t, s) {
    const poly = polyXY(s.points), mode = behaviour(t, s), n = Math.max(1, t.ids.filter((id) => S.approved.has(id)).length);
    const sw = mode === 'line' ? laneRoute(poly, Math.max(10, n * S.spacing)) : { pts: hastyRoute(poly) };
    if (!sw.pts.length) return;
    t.sector = s.no; t.mode = mode; t.route = sw.pts; t.across = sw.across; t.ri = 0; t.phase = 'dojazd'; t.passKey = 0; t.done = false;
    t.searchLen = routeLen(sw.pts); t.walked = 0; t.searchStart = null;
    if (S.firstDispatch == null) S.firstDispatch = S.t;
    log(`${t.name}: przydział ${s.no}, ${mode === 'line' ? 'tyraliera' : 'przeszukanie szybkie'}`);
  }

  /* --- ramki od dowódcy (przez atrapę radia) --- */
  S.onCmd = (f) => {
    if (f.id !== 0) return;
    switch (f.type) {
      case T.APPROVE:
        if (f.ok) S.approved.add(f.target); else { S.approved.delete(f.target); const p = S.people.get(f.target); if (p) p.gone = true; }
        break;
      case T.TEAM: {
        const old = S.teams.get(f.no);
        const t = old || { no: f.no, phase: 'czeka', hours: 0 };
        Object.assign(t, { kind: f.kind, ids: (f.ids || []).filter((id) => S.people.has(id)), name: f.name || 'Zespół ' + f.no, nav: f.nav });
        if (!t.ids.length) { S.teams.delete(f.no); break; }
        const c = centroid(t.ids); if (!old) { t.x = c.x; t.y = c.y; }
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
        if (t) for (const id of t.ids.filter((x) => S.approved.has(x))) S.taskAcks.push({ at: S.t + 4 + (id % 7) * 2, f: { type: T.ACK, id, ackId: 0, ackSeq: f.seq } });
        break;
      }
      case T.REPORT:
        if (f.code === REPORT.TEXT) for (const t of S.teams.values()) { const nav = t.ids.find((id) => S.approved.has(id)); if (nav) S.taskAcks.push({ at: S.t + 6 + (nav % 5) * 3, f: { type: T.ACK, id: nav, ackId: 0, ackSeq: f.seq } }); }
        break;
      case T.APEL:
        for (const p of S.people.values()) if (p.here && !p.gone && S.approved.has(p.id)) S.taskAcks.push({ at: S.t + (p.id % 20) * 3 + 1, f: { type: T.APEL_REPLY, id: p.id, apel: f.apel, ...toLL(p), bat: p.bat } });
        break;
      default: break;
    }
  };
  function centroid(ids) { const ps = ids.map((id) => S.people.get(id)).filter(Boolean); return { x: ps.reduce((a, p) => a + p.x, 0) / (ps.length || 1), y: ps.reduce((a, p) => a + p.y, 0) / (ps.length || 1) }; }

  /* --- krok symulacji --- */
  const say = (id, code, ref = 0, text = '') => { const p = S.people.get(id); emit({ type: T.REPORT, id, code, ref, text, ...toLL(p) }); };
  const STEP = 5;
  S.step = (dt) => {
    for (let left = dt; left > 1e-6; left -= STEP) tick(Math.min(STEP, left));
    const o = S.out; S.out = []; return o;
  };
  function tick(dt) {
    S.t += dt;
    for (const p of S.people.values()) {   // przyjazd: przedstawienie (czeka na zatwierdzenie)
      if (!p.here && S.t >= p.arrive) { p.here = true; emit({ type: T.HELLO, id: p.id, team: 0, flags: 2, tag: 2000 + p.id, name: p.name }); log(`${p.name} (${p.unit}) zgłasza się w bazie`); }
    }
    for (const x of S.taskAcks.filter((a) => a.at <= S.t)) emit(x.f);
    S.taskAcks = S.taskAcks.filter((a) => a.at > S.t);
    for (const t of S.teams.values()) moveTeam(t, dt);
    for (const p of S.people.values()) {
      if (!p.here || p.gone) continue;
      p.bat = Math.max(3, p.bat - dt / 400);
      if (S.t - p.posAt >= 60) { p.posAt = S.t; const t = teamOf(p.id); emit({ type: T.POS, id: p.id, ...toLL(p), alt: 0, acc: 5, bat: Math.round(p.bat), flags: 1, sector: t && t.sector ? t.sector : 0 }); }
      const tr = S.tracks.get(p.id) || []; if (!tr.length || dist(tr[tr.length - 1], p) > 15) { tr.push({ t: S.t, x: p.x, y: p.y }); S.tracks.set(p.id, tr); }
    }
  }
  function moveTeam(t, dt) {
    const ids = t.ids.filter((id) => S.approved.has(id) && S.people.get(id) && S.people.get(id).here && !S.people.get(id).gone);
    if (!ids.length) return;
    if (t.phase === 'czeka' || t.phase === 'gotowy') { t.idle = (t.idle || 0) + dt; return; }
    const fat = Math.max(0.6, 1 - 0.08 * t.hours);
    const here = toLL(t), ground = speedAt(here.lat, here.lon);
    let v, tgt;
    if (t.phase === 'dojazd') { v = 3.5; tgt = t.route[0]; }
    else if (t.phase === 'szuka') { v = t.mode === 'line' ? 1.1 : t.mode === 'hasty' ? 2.6 : 2.0; tgt = t.route[t.ri]; }
    else { v = 3.5; tgt = { x: 0, y: -10 }; }
    const ms = (v / 3.6) * fat * Math.min(1.25, Math.max(0.3, ground)), step = ms * dt;
    if (t.phase === 'szuka') t.hours += dt / 3600; else t.hours += dt / 7200;
    t.busy = (t.busy || 0) + dt;
    const d = dist(t, tgt);
    const prev = { x: t.x, y: t.y };
    if (d <= step) { t.x = tgt.x; t.y = tgt.y; arrive(t, ids); }
    else { t.x += ((tgt.x - t.x) / d) * step; t.y += ((tgt.y - t.y) / d) * step; }
    if (t.phase === 'szuka') t.walked += dist(prev, t);
    /* ludzie zespołu: tyraliera w poprzek pasa co odstęp, szybka trójka gęsiego */
    const n = ids.length, hd = Math.atan2(tgt.y - t.y, tgt.x - t.x) || 0;
    ids.forEach((id, i) => {
      const p = S.people.get(id), off = t.mode === 'line' && t.phase === 'szuka' ? (i - (n - 1) / 2) * S.spacing : (i - (n - 1) / 2) * 3;
      p.x = t.x - Math.sin(hd) * off; p.y = t.y + Math.cos(hd) * off;
      if (t.phase === 'szuka') look(t, p);
    });
  }
  function arrive(t, ids) {
    if (t.phase === 'dojazd') { t.phase = 'szuka'; t.searchStart = S.t; t.ri = 0; say(ids[0], REPORT.ST_SEARCHING, t.sector); log(`${t.name}: zaczyna przeszukanie ${t.sector}`); return; }
    if (t.phase === 'szuka') {
      t.passKey++;
      if (++t.ri < t.route.length) return;
      t.phase = 'powrot'; t.done = true;
      const real = Math.min(100, Math.round(100 * t.walked / Math.max(1, t.searchLen)));
      const claim = r() < 0.12 && S.sc.level === 'realizm' ? 100 : real;   // czasem zgłasza więcej, niż przeszedł
      say(ids[0], REPORT.SECTOR_DONE, t.sector); say(ids[0], REPORT.ST_RETURN, t.sector);
      emit({ type: T.DEBRIEF, id: ids[0], no: t.sector, pct: claim, cond: 1, clues: S.clueFound ? 1 : 0, text: t.mode === 'line' ? 'tyraliera' : 'szybkie' });
      log(`${t.name}: koniec ${t.sector} (pokrycie ${real}%${claim !== real ? `, zgłoszone ${claim}%` : ''})`);
      return;
    }
    if (t.phase === 'powrot') { t.phase = 'gotowy'; t.sector = 0; say(ids[0], REPORT.ST_READY, 0); log(`${t.name}: w bazie, gotowy`); }
  }
  /* wykrycie: krzywa zasięgu bocznego p(d) = exp(−π·d²/W²) (całka = szerokość przeszukania W), losowana raz na przejście
   * ratownika obok osoby — w chwili największego zbliżenia (gdy zaczyna się oddalać albo zmienia się pas) */
  function look(t, p) {
    p.seen ||= new Set();
    const m = pMin(), q = personAt(m), here = toLL(q);
    const W = sweepW({ cover: coverAt(here.lat, here.lon), night: !!S.sc.night, cat: S.sc.cat }) * (t.mode === 'line' ? 1 : 0.8);
    const key = p.id + ':' + t.no + ':' + t.passKey, d = dist(p, q);
    const roll = (c) => {
      S.detRolls++;
      const fat = Math.max(0.6, 1 - 0.05 * t.hours), pd = Math.exp(-Math.PI * c.d * c.d / (W * W)) * 0.97 * fat;
      if (S.found || r() >= pd) return;
      const state = S.sc.stateAt ? S.sc.stateAt(m) : 1;
      S.found = { t: S.t, by: p.id, team: t.no, xy: { x: q.x, y: q.y }, state, m };
      emit({ type: T.REPORT, id: p.id, code: REPORT.FOUND, ref: (t.sector & 63) | (state << 6), text: S.sc.person.short || '', ...here });
      log(`ODNALEZIONO: ${p.name} (${t.name}), ${Math.round(Math.hypot(q.x - toXY(S.sc.lkp).x, q.y - toXY(S.sc.lkp).y))} m od PLS`);
    };
    if (p.cand && p.cand.key !== key) { roll(p.cand); p.cand = null; }
    if (!S.found && d < 3 * W && !p.seen.has(key)) {
      if (!p.cand || d < p.cand.d) p.cand = { key, d };
      else if (d > p.cand.d + 8) { p.seen.add(key); roll(p.cand); p.cand = null; }
    }
    if (!NOREACT.has(S.sc.cat) && !S.found && dist(p, q) < 150 && !p.seen.has('h' + key)) { p.seen.add('h' + key); if (r() < 0.25) { log(`${p.name}: słychać odpowiedź na wołanie`); } }
    if (S.sc.clue && !S.clueFound && dist(p, clueAt) < 8 && !p.seen.has('c' + key) && m > S.sc.clue.after) {
      p.seen.add('c' + key);
      if (r() < 0.7) { S.clueFound = { t: S.t, by: p.id }; emit({ type: T.REPORT, id: p.id, code: S.sc.clue.code, ref: t.sector, text: S.sc.clue.text, ...toLL(clueAt) }); log(`${p.name}: znalezisko — ${S.sc.clue.text}`); }
    }
  }

  /* --- odprawa: drogi, ślady, liczby --- */
  S.personPath = () => P.filter((p) => p.m <= pMin()).map((p) => ({ m: p.m, ...toLL(p) })).concat(S.found ? [] : [{ m: pMin(), ...toLL(personAt(pMin())) }]);
  S.personNow = () => toLL(personAt(pMin()));
  S.clueLL = () => toLL(clueAt);
  S.tracksLL = () => [...S.tracks].map(([id, tr]) => ({ id, pts: tr.map((q) => toLL(q)) }));
  S.inSector = (no) => { const s = sec(no); return s ? inPoly(toLL(personAt(pMin())), s.points) : false; };
  S.summary = () => {
    const lkp = toXY(S.sc.lkp), now = personAt(pMin());
    const teams = [...S.teams.values()].map((t) => ({ no: t.no, name: t.name, kind: t.kind, mode: t.mode || '', busyMin: Math.round((t.busy || 0) / 60), idleMin: Math.round((t.idle || 0) / 60), sector: t.sector, done: !!t.done }));
    const where = [...S.sectors.values()].find((s) => inPoly(toLL(now), s.points));
    return {
      t: S.t, found: S.found ? { min: Math.round(S.found.t / 60), by: S.found.by, team: S.found.team, state: S.found.state } : null,
      firstDispatchMin: S.firstDispatch == null ? null : Math.round(S.firstDispatch / 60), clue: S.clueFound ? Math.round(S.clueFound.t / 60) : null,
      personDistM: Math.round(Math.hypot(now.x - lkp.x, now.y - lkp.y)), personSector: where ? where.no : 0, sinceLastSeenMin: Math.round(pMin()), teams,
    };
  };
  return S;
}
