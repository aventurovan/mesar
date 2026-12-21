/* MeSAR — równoczesna edycja akcji z kilku urządzeń tego samego konta dowódcy (20.12.2026, etap 2 synchronizacji).
 *
 * Stan dowódcy (klucze „mesar.*” z localStorage, te same co w stan.js / handover.js) jest dzielony na REKORDY:
 *   - mapy (sektory, zespoły, zadania, punkty, zatwierdzeni, kolejka nadawania) → jeden rekord na pozycję,
 *   - dziennik → jeden rekord na wpis,
 *   - obiekty (wywiad, zasady, lista osób…) → jeden rekord na pole,
 *   - pozostałe klucze → jeden rekord na klucz.
 * Każde urządzenie porównuje swój stan z „cieniem” (co ostatnio uzgodniono z serwerem), wysyła tylko zmienione rekordy i dostaje cudze.
 * Łączenie: ostatni zapis rekordu wygrywa (czas zegara serwera). Dwie osoby zmieniające RÓŻNE sektory nie nadpisują się; ten sam sektor —
 * zostaje późniejsza zmiana. Treść rekordów szyfruje przeglądarka kluczem konta (AES-GCM); serwer widzi nazwy rekordów i szyfrogram.
 *
 * Ustawienia widoku (zakładka, warstwy mapy, układ pulpitu…) są lokalne i się nie synchronizują.
 * Ramki w eter nadaje jedno urządzenie („nadaje”); pozostałe odkładają polecenia do kolejki „txq”, którą nadające wysyła. */
import { store } from './util.js';
import { apiCall, apiReady, canCommand } from './account.js';
import { collectState } from './handover.js';
import { stanDev, stanLabel } from './stan.js';

/* klucze tylko tego urządzenia: widok, liczniki ramek, role w akcji, kopie pokazów */
const LOCAL = /^(bazaBilet|dtab|screen|deskView|panelHid|legendOn|mapVis|ringsOn|poaTab|bspTab|trackMin|orient|gl3d|rescVec.*|coordFmt|device|gpsMode|notifOn|keepOn|myStatus|mySector|myName|myTeam|myId|myApproval|seq|cmdLastT|stPrev|exBak|exAarMap|pdemoBak|demo.*|leftAct|goingTo|czuwak.*|printOpt|measArea|split.*|sweepSpacing|covR|covT|wx.*|setCat|terHaz|terEye|steep.*|netOn|netUrl|rescuerId|fixedId|scr.*|pulpity|preset|quick|phAuto|wed_.*|planTheoOn|mapMode|mapyKey|openaipKey|userLayers|meteo|conditions|water:.*|inbox|guestLast|cmdSeed|acctRoster|groupChannel|bsp.*|osm.*|droneRelay|planEffLast|bdotSt.*)$/;
const MAPS = new Set(['sectors', 'teams', 'tasks', 'points', 'approved', 'txq']);
const OBJS = new Set(['wywiad', 'clueMeta', 'rules', 'roster', 'celePts', 'secTypes', 'wedMix', 'wtCfg', 'unitBase', 'droneNames']);
const SEP = '\u0001';
// celeOwn to lista (nie obiekt pól) — 20.12.2026: była tu przez pomyłkę i synchronizacja zamieniała ją w „{}” („store.get(…).filter is not a function” przy końcu akcji)
/** klucz tylko tego urządzenia (nie jest synchronizowany) */
export const zmIsLocal = (k) => LOCAL.test(k);
const isMap = (k) => MAPS.has(k) || k.startsWith('wt:');          // czas pracy: jeden rekord na zespół
const isList = (k) => k.startsWith('chat:');                        // komunikator: jeden rekord na wiadomość
const msgId = (e) => String(e.id || `${e.ts}:${e.f}`);
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); };
const unb64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
const fnv = (s, h) => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); };
const hash = (s) => fnv(s, 0x811c9dc5) + fnv(s, 0x9747b28c) + s.length.toString(36);
const parse = (v) => { try { return JSON.parse(v); } catch { return undefined; } };

export const ZM = { on: false, lead: true, leadDev: '', leadLabel: '', devs: [], err: '', busy: false, okAt: 0, conflict: false, count: 0, sent: 0, got: 0 };
let SH = store.get('stanSh', null) || { cur: {}, src: '', epoch: 0, t: 0, r: {} };
if (SH.since && !SH.cur) { SH.cur = { chmura: SH.since }; SH.src = 'chmura'; delete SH.since; }   // cień z pierwszej wersji (jeden kursor)
if (!SH.cur) SH.cur = {};   // cień: r[rk] = [t, skrót] (skrót '' = usunięty)
let key = null, keyRaw = '', offset = 0, hooks = { applied: () => {}, radio: () => false, status: () => {}, seedOk: () => true, hasContent: () => true };
const saveSh = () => store.set('stanSh', SH);
export const zmReady = () => apiReady() && canCommand() && navigator.onLine !== false;
export const zmKnown = () => SH.epoch > 0;
export function zmSetup(h) { hooks = { ...hooks, ...h }; }

const logId = (e, seen) => { let id = `${e.ts}:${e.id ?? ''}:${e.kind ?? ''}:${e.seq ?? ''}`; while (seen.has(id)) id += '+'; seen.add(id); return id; };
/** stan urządzenia jako rekordy: Map(rk → tekst JSON) */
export function flatten(data = collectState()) {
  const out = new Map();
  for (const [k, raw] of Object.entries(data)) {
    if (LOCAL.test(k)) continue;
    const v = parse(raw);
    if (isMap(k) && Array.isArray(v)) { for (const e of v) if (Array.isArray(e)) out.set(k + SEP + JSON.stringify(e[0]), JSON.stringify(e[1])); }
    else if (isList(k) && Array.isArray(v)) { for (const e of v) if (e && typeof e === 'object') out.set(k + SEP + msgId(e), JSON.stringify(e)); }
    else if (k === 'log' && Array.isArray(v)) { const seen = new Set(); for (const e of v) if (e && typeof e === 'object') out.set(k + SEP + logId(e, seen), JSON.stringify(e)); }
    else if (OBJS.has(k) && v && typeof v === 'object' && !Array.isArray(v)) { out.set(k, '{}'); for (const f of Object.keys(v)) out.set(k + SEP + f, JSON.stringify(v[f])); }
    else out.set(k, raw);
  }
  return out;
}
const baseOf = (rk) => { const i = rk.indexOf(SEP); return i < 0 ? rk : rk.slice(0, i); };
/* dziennik: ten sam wpis zapisany przez dwa urządzenia (oba usłyszały tę samą ramkę) — zostaje wcześniejszy */
function dedupeLog(list) {
  const by = new Map(), out = [];
  for (const e of [...list].sort((a, b) => a.ts - b.ts)) {
    const k = `${e.id ?? ''}|${e.kind ?? ''}|${e.code ?? ''}|${e.text ?? ''}`, prev = by.get(k);
    if (prev != null && e.ts - prev < 120000) continue;
    by.set(k, e.ts); out.push(e);
  }
  return out;
}
/** wpisuje rekordy do localStorage; zwraca zbiór zmienionych kluczy */
function writeBack(recs) {
  const touched = new Set(), groups = new Map();
  for (const [rk, v] of recs) { const b = baseOf(rk); if (LOCAL.test(b)) continue; if (!groups.has(b)) groups.set(b, []); groups.get(b).push([rk, v]); }
  for (const [b, list] of groups) {
    const cur = localStorage.getItem('mesar.' + b), cv = cur == null ? undefined : parse(cur);
    let next;
    if (isList(b)) {
      const m = new Map((Array.isArray(cv) ? cv : []).filter((e) => e && typeof e === 'object').map((e) => [msgId(e), e]));
      for (const [rk, v] of list) { const id = rk.slice(b.length + 1); if (v == null) m.delete(id); else m.set(id, parse(v)); }
      next = JSON.stringify([...m.values()].filter((e) => e && typeof e === 'object').sort((x, y) => (x.ts || 0) - (y.ts || 0)).slice(-400));
    } else if (isMap(b)) {
      const m = new Map(Array.isArray(cv) ? cv.filter(Array.isArray).map((e) => [JSON.stringify(e[0]), e]) : []);
      for (const [rk, v] of list) { const id = rk.slice(b.length + 1); if (v == null) m.delete(id); else m.set(id, [parse(id), parse(v)]); }
      next = JSON.stringify([...m.values()].sort((x, y) => (typeof x[0] === 'number' && typeof y[0] === 'number' ? x[0] - y[0] : 0)));
    } else if (b === 'log') {
      const seen = new Set(), m = new Map((Array.isArray(cv) ? cv : []).map((e) => [logId(e, seen), e]));
      for (const [rk, v] of list) { const id = rk.slice(b.length + 1); if (v == null) m.delete(id); else m.set(id, parse(v)); }
      next = JSON.stringify(dedupeLog([...m.values()].filter((e) => e && typeof e === 'object')).slice(-400));
    } else if (OBJS.has(b)) {
      const o = cv && typeof cv === 'object' && !Array.isArray(cv) ? { ...cv } : {}; let gone = false;
      for (const [rk, v] of list) { if (rk === b) { if (v == null) gone = true; continue; } const f = rk.slice(b.length + 1); if (v == null) delete o[f]; else o[f] = parse(v); }
      next = gone && !Object.keys(o).length ? null : JSON.stringify(o);
    } else { const last = list[list.length - 1][1]; next = last == null ? null : last; }
    if (next === cur || (next == null && cur == null)) continue;
    if (next == null) localStorage.removeItem('mesar.' + b); else localStorage.setItem('mesar.' + b, next);
    touched.add(b);
  }
  return touched;
}
async function useKey(k) { if (k && k !== keyRaw) { keyRaw = k; key = await crypto.subtle.importKey('raw', unb64(k), 'AES-GCM', false, ['encrypt', 'decrypt']); } }
async function seal(text) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text)));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return b64(out);
}
async function unseal(body) { const u = unb64(body); return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, key, u.subarray(12))); }
const tick = () => { SH.t = Math.max(Date.now() + offset, SH.t + 1); return SH.t; };

/* czy na urządzeniu jest coś, czego nie ma w chmurze (pierwsze spotkanie urządzenia z kontem) */
function differs(local, remote) {
  for (const [rk, v] of local) { const b = baseOf(rk); if (b === 'log' || b === 'txq' || v === '{}') continue; if (!['action', 'sectors', 'teams', 'tasks', 'points', 'wywiad'].includes(b)) continue; if (remote.get(rk) !== v) return true; }
  return false;
}
function meta(r) {
  const was = ZM.on ? ZM.lead : null;
  ZM.on = true; ZM.err = ''; ZM.okAt = Date.now(); ZM.src = r.src || 'chmura'; ZM.leadDev = r.lead.dev; ZM.leadLabel = r.lead.label; ZM.lead = r.lead.dev === stanDev(); ZM.devs = r.devs || []; ZM.count = r.count || 0;
  offset = r.now - Date.now(); ZM.baza = !!r.baza; ZM.mirrorOk = r.mirror ? r.mirror.ok : 0; ZM.mirrorErr = r.mirror ? r.mirror.blad || '' : '';
  return was !== null && was !== ZM.lead;
}
const cur = (src) => (SH.cur && SH.cur[src]) || 0;
const call = (extra) => apiCall('/auth/rec', { method: 'POST', body: { dev: stanDev(), label: stanLabel(), radio: !!hooks.radio(), since: cur('chmura'), sinceB: cur('baza'), epoch: SH.epoch, ops: [], ...extra } });
const fresh = () => ({ cur: {}, src: '', epoch: 0, t: SH.t || 0, r: {} });
/* rekord z serwera wchodzi tylko, gdy jest nowszy niż to, co urządzenie już uzgodniło albo samo zmieniło (to samo pobrane drugi raz nic nie psuje) */
function newer(rk, t, h) { const s = SH.r[rk], p = SH.p && SH.p[rk]; if (p && p[0] > t) return false; if (!s) return true; return s[0] < t || (s[0] === t && s[1] !== h); }

/** jedno uzgodnienie z serwerem. mode: 'adopt' = wczytaj konto zamiast stanu tutaj, 'reset' = zastąp konto stanem stąd.
 *  Serwer odpowiada jako „chmura” albo — gdy serwer bazy nie ma internetu — jako „baza” (własna numeracja zmian, osobny kursor). */
export async function zmSync({ take = false, mode = '' } = {}) {
  if (ZM.busy) { again = true; return null; }
  ZM.busy = true;
  try {
    if (!key) { const r0 = await call({ since: 1e15, sinceB: 1e15 }); if (!r0.ok) return fail(r0); await useKey(r0.key); }
    let first = !SH.epoch || mode === 'adopt', r;
    if (mode === 'reset') {
      const local = flatten(); SH = fresh();
      const ops = []; for (const [rk, v] of local) { const t = tick(); ops.push({ rk, t, body: await seal(v) }); SH.r[rk] = [t, hash(v)]; }
      for (let i = 0; i === 0 || i < ops.length; i += 150) { r = await call({ ops: ops.slice(i, i + 150), reset: i === 0, take: true, epoch: i === 0 ? 0 : SH.epoch, since: 1e15, sinceB: 1e15 }); if (!r.ok) return fail(r); SH.epoch = r.epoch; }
      SH.src = r.src || 'chmura'; SH.cur[SH.src] = r.seq; saveSh(); ZM.conflict = false; ZM.sent += ops.length; meta(r); hooks.status(true); return { ok: true, touched: new Set() };
    }
    let ops = [], pushed = [];
    if (!first) {
      const local = flatten(), P = SH.p || {}; let bytes = 0;
      for (const rk of Object.keys(SH.r)) if (SH.r[rk][1] !== '' && !local.has(rk)) { const n = P[rk], t = n && n[1] === '' ? n[0] : tick(); ops.push({ rk, t, body: null }); pushed.push([rk, t, '']); }
      for (const [rk, v] of local) {
        const h = hash(v), sh = SH.r[rk]; if (sh && sh[1] === h) continue;
        if (ops.length >= 400 || bytes > 700000) { again = true; break; }   // reszta w następnym kroku
        const n = P[rk], t = n && n[1] === h ? n[0] : tick(), body = await seal(v); bytes += body.length; ops.push({ rk, t, body }); pushed.push([rk, t, h]);
      }
    }
    r = await call(first ? { since: 0, sinceB: 0, epoch: -1, take } : { ops, take });
    if (!r.ok) return fail(r);
    await useKey(r.key);
    let src = r.src || 'chmura';
    if (r.stale && !first) {
      if (r.epoch < SH.epoch) { meta(r); ZM.err = 'serwer bazy ma starszy stan konta — czeka na wyrównanie z chmurą'; hooks.status(false); return null; }   // zapasowa kopia jeszcze nie nadąża: nic stąd nie bierzemy
      SH = fresh(); first = true; mode = 'adopt'; r = await call({ since: 0, sinceB: 0, epoch: -1, take }); if (!r.ok) return fail(r); src = r.src || 'chmura';   // inne urządzenie zastąpiło stan konta
    }
    const recsIn = [...r.recs];
    /* zmiana serwera (chmura ↔ baza bez internetu): nowy serwer dostaje od tego urządzenia komplet rekordów z ich czasami — sam odrzuci starsze */
    if (!first && SH.src && src !== SH.src) {
      const local = flatten(), all = [];
      for (const [rk, v] of local) { const sh = SH.r[rk]; if (sh && sh[1] === hash(v)) all.push({ rk, t: sh[0], body: await seal(v) }); }
      for (const rk of Object.keys(SH.r)) if (SH.r[rk][1] === '') all.push({ rk, t: SH.r[rk][0], body: null });
      for (let i = 0; i < all.length; i += 150) { const x = await call({ ops: all.slice(i, i + 150), since: 1e15, sinceB: 1e15 }); if (!x.ok || (x.src || 'chmura') !== src) break; }
    }
    const remote = new Map();
    for (const x of recsIn) { try { remote.set(x.rk, [x.body == null ? null : await unseal(x.body), x.t]); } catch { /* rekord nie do odczytania tym kluczem */ } }
    /* od tego miejsca bez await: odczyt stanu, zapis i odświeżenie pamięci idą razem */
    let touched = new Set();
    if (first) {
      const local = flatten(), rv = new Map([...remote].filter(([, a]) => a[0] != null).map(([rk, a]) => [rk, a[0]]));
      if (!rv.size) {   // konto puste — to urządzenie wysyła swój stan jako pierwsze
        if (!hooks.seedOk()) { meta(r); return { ok: true, touched, wait: true }; }
        SH = fresh(); SH.epoch = r.epoch; SH.src = src; SH.cur[src] = r.seq; saveSh(); meta(r); again = true; return { ok: true, touched };
      }
      if (mode !== 'adopt' && hooks.hasContent() && differs(local, rv)) { ZM.conflict = true; meta(r); hooks.status(false); return { ok: true, touched, conflict: true }; }
      const recs = [...rv]; if (mode === 'adopt') for (const rk of local.keys()) if (!rv.has(rk)) recs.push([rk, null]);
      touched = writeBack(recs);
      SH = fresh(); SH.epoch = r.epoch; SH.src = src; SH.cur[src] = r.seq;
      for (const [rk, a] of remote) { SH.r[rk] = [a[1], a[0] == null ? '' : hash(a[0])]; if (a[1] > SH.t) SH.t = a[1]; }
      if (mode !== 'adopt') again = true;   // to, co jest tylko tutaj, idzie na konto w następnym kroku
      ZM.conflict = false;
    } else {
      for (const [rk, t, h] of pushed) { SH.r[rk] = [t, h]; if (SH.p) delete SH.p[rk]; }
      const recs = [];
      for (const [rk, a] of remote) { const h = a[0] == null ? '' : hash(a[0]); if (!newer(rk, a[1], h)) continue; recs.push([rk, a[0]]); SH.r[rk] = [a[1], h]; if (a[1] > SH.t) SH.t = a[1]; if (SH.p) delete SH.p[rk]; }
      if (recs.length) touched = writeBack(recs);
      SH.cur = SH.cur || {}; SH.cur[src] = r.seq; SH.src = src; ZM.sent += pushed.length;
      if (touched.has('log')) again = true;
    }
    ZM.got += remote.size; saveSh();
    const leadChanged = meta(r);
    if (touched.size || leadChanged) hooks.applied(touched, { first, leadChanged });
    hooks.status(ops.length > 0 || touched.size > 0);
    return { ok: true, touched, sent: ops.length };
  } catch (e) { ZM.err = e.message || String(e); hooks.status(false); return null; }
  finally { ZM.busy = false; if (again) { again = false; setTimeout(() => zmSync().catch(() => {}), 50); } }
}
let again = false;
function fail(r) { ZM.err = r.status === 403 ? 'tylko konto dowódcy' : r.message || 'serwer ' + r.status; if (r.status === 401 || r.status === 403 || r.status === 404) ZM.on = false; hooks.status(false); return null; }

/* szybkie wykrycie zmian lokalnych: skrót całego stanu rekordów */
let lastFp = '';
export function zmDirty() { const d = collectState(); let h = 0x811c9dc5; for (const k of Object.keys(d).sort()) { if (LOCAL.test(k)) continue; h = parseInt(fnv(k + SEP + d[k], h), 36); } const fp = h.toString(36); if (fp === lastFp) return false; lastFp = fp; return true; }
/** zapamiętuje, KIEDY rekord zmienił się na tym urządzeniu (także bez sieci) — po powrocie sieci zmiana wchodzi ze swoim czasem,
 *  więc nie nadpisuje nowszych zmian z innych urządzeń */
export function zmNote() {
  if (!SH.epoch) return;
  const local = flatten(), p = SH.p || (SH.p = {}); let ch = false;
  for (const [rk, v] of local) { const s = SH.r[rk], h = hash(v); if (s && s[1] === h) { if (p[rk]) { delete p[rk]; ch = true; } } else if (!p[rk] || p[rk][1] !== h) { p[rk] = [tick(), h]; ch = true; } }
  for (const rk of Object.keys(SH.r)) if (SH.r[rk][1] !== '' && !local.has(rk) && !(p[rk] && p[rk][1] === '')) { p[rk] = [tick(), '']; ch = true; }
  if (ch) saveSh();
}
export const zmForget = () => { SH = { cur: {}, src: '', epoch: 0, t: SH.t, r: {} }; saveSh(); };

/* ---------- na żywo: szturchnięcie przez pokój WebSocket (nazwa pokoju = skrót klucza konta; treść bez danych) ---------- */
let ws = null, wsBase = '', wsBack = 2000, wsPing = null, pokeAt = 0, onPoke = () => {};
export const zmLiveOn = () => !!ws && ws.readyState === 1;
export async function zmLive(base, cb) {
  onPoke = cb; wsBase = (base || '').replace(/^http/, 'ws').replace(/\/$/, '');
  if (!wsBase || !keyRaw || ws) return;
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('mesar-konto-rec:' + keyRaw)))].map((x) => x.toString(16).padStart(2, '0')).join('');
  if (ws) return;
  let s; try { s = new WebSocket(`${wsBase}/ws?room=${h}&since=${Date.now() + 60000}`); } catch { return; }
  ws = s;
  s.onopen = () => { wsBack = 2000; wsPing = setInterval(() => { try { s.send('{"t":"ping"}'); } catch { /* nic */ } }, 25000); };
  s.onmessage = (ev) => { try { const m = JSON.parse(ev.data); if (m.t === 'm') onPoke(); } catch { /* nic */ } };
  s.onclose = s.onerror = () => { if (ws !== s) return; ws = null; clearInterval(wsPing); wsBack = Math.min(wsBack * 2, 30000); setTimeout(() => zmLive(wsBase, onPoke).catch(() => {}), wsBack); };
}
export function zmPoke() { if (!zmLiveOn() || Date.now() - pokeAt < 700) return; pokeAt = Date.now(); try { ws.send('{"t":"m","d":"AA=="}'); } catch { /* nic */ } }
