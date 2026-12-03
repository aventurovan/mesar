/* MeSAR — ekrany sztabowe: aplikacja dowódcy rozsyła „migawkę” akcji do ekranów (tylko podgląd).
 *
 * Źródła dla ekranu (strona ekran.html, w sieci także https://<domena>/e/):
 *  - drugie okno tej samej przeglądarki (BroadcastChannel „mesar-ekran”) — bez internetu, np. telewizor przez HDMI z laptopa dowódcy;
 *  - internet: każdy link ekranu ma własny klucz i pokój na serwerze (scrwire.js); linki są osobne dla „naszych ekranów”
 *    i dla każdej innej służby — każdy można zamknąć osobno.
 *
 * Migawka NIE zawiera danych osobowych: bez danych z wywiadu, bez imion ratowników (tylko numer w sieci „R12” i kryptonim zespołu),
 * bez treści meldunków i znalezisk (tylko rodzaj, zespół, sektor, miejsce), bez punktów „Dom zaginionego” i punktów istotnych SARIA.
 * Nazwa akcji jest widoczna na ekranie. */
import { store, Emitter } from './util.js';
import { A, sar, me, teamList, teamName, teamStatus, clues } from './sar.js';
import { REPORT, REPORT_LABEL, CLUE_KINDS, SECTOR_STATUS, TEAM_TYPE, POINT_KIND } from './sarproto.js';
import { areaHa } from './maptools.js';
import { GS } from './guests.js';
import { netUrl } from './net.js';
import { apiCall } from './account.js';
import { linkKeys, sealSnap, newLinkKey, newWriteToken, boxFor } from './scrwire.js';

export const screens = new Emitter(); // change
export const SCR = { links: store.get('scrLinks', []), conn: {} }; // link: {id, name, k, w, at, own}; conn[id]: {state, n, err}
const saveLinks = () => store.set('scrLinks', SCR.links);
const changed = () => screens.emit('change');
export const SCR_ROLES = [['tablica', 'Tablica zespołów'], ['mapa', 'Mapa sztabowa'], ['lacznosc', 'Łączność']];
export const OUR_LINK = 'Ekrany w wozie';

let linkInfo = () => ({});
export function initScreens(opts = {}) { if (opts.linkInfo) linkInfo = opts.linkInfo; startBc(); for (const l of SCR.links) open(l); }

/* ---------- migawka ---------- */
const CLUE_NAME = Object.fromEntries([...CLUE_KINDS, [REPORT.CLUE, 'Ślad / przedmiot'], [REPORT.FOUND, 'ODNALEZIONO']]);
const r6 = (v) => (v == null ? null : Math.round(v * 1e5) / 1e5);
const secNo = (no) => 'S-' + String(no).padStart(2, '0');
export function snapshot() {
  const t = Date.now(), act = A.action;
  const teamOfId = new Map(); for (const tm of teamList()) for (const id of tm.ids || []) teamOfId.set(id, tm);
  const lost = new Set(A.alarms.filter((a) => a.kind === 'kontakt').map((a) => a.id));
  const ms = [...A.members.values()].filter((m) => m.id !== 0);
  const teams = teamList().map((tm) => {
    const mem = ms.filter((m) => (tm.ids || []).includes(m.id));
    const sec = [...A.sectors.values()].find((s) => s.team === tm.no && s.status !== 2) || [...A.sectors.values()].find((s) => s.team === tm.no);
    const task = sec ? A.tasks.get(sec.no) : null;
    const st = teamStatus(tm), heard = mem.map((m) => m.heard || 0).filter(Boolean);
    const bats = mem.map((m) => m.bat).filter((b) => b != null && b > 0);
    const sos = mem.find((m) => m.sos);
    return {
      no: tm.no, name: tm.name || teamName(tm.no), kind: TEAM_TYPE[tm.kind || 0] || 'Pieszy', n: (tm.ids || []).length + (tm.extra || 0),
      st: st.status, stl: REPORT_LABEL[st.status] || '', stAt: st.at, radio: (tm.ids || []).length > 0,
      sec: sec ? secNo(sec.no) : null, secPct: sec ? sec.pct || 0 : null,
      start: task && task.sentAt ? task.sentAt : null, due: task && task.due && !task.debrief ? task.due : null,
      heard: heard.length ? Math.max(...heard) : null, hops: mem.length ? Math.min(...mem.map((m) => m.hops ?? 9)) : null,
      bat: bats.length ? Math.min(...bats) : null,
      sos: sos ? { at: sos.sos.since, acked: !!sos.sos.acked, r: 'R' + sos.id, lat: r6(sos.lat), lon: r6(sos.lon) } : null,
      lost: mem.some((m) => lost.has(m.id)),
    };
  });
  const members = ms.filter((m) => m.lat != null).map((m) => {
    const tm = teamOfId.get(m.id);
    return { r: 'R' + m.id, t: tm ? tm.name || teamName(tm.no) : null, lat: r6(m.lat), lon: r6(m.lon), heard: m.heard || null, sos: !!m.sos, lost: lost.has(m.id), nav: tm ? tm.nav === m.id : false };
  });
  for (const g of GS.list || []) if (g.status === 'approved' && g.lat != null) members.push({ r: 'gość', t: g.team || null, lat: r6(g.lat), lon: r6(g.lon), heard: g.posAt || null, sos: !!g.sos, lost: false, g: 1 });
  const secs = [...A.sectors.values()].map((s) => ({ no: s.no, name: secNo(s.no), pts: (s.points || []).map((p) => [r6(p.lat), r6(p.lon)]), st: s.status, stl: SECTOR_STATUS[s.status] || '', pct: s.pct || 0, team: s.team ? teamName(s.team) : null, ha: Math.round(areaHa(s.points || []) * 10) / 10 }));
  const cl = clues().filter((e) => (A.clueMeta[e.id + ':' + e.seq] || {}).rating !== 2).slice(-40).map((e) => {
    const tm = teamOfId.get(e.id);
    return { ts: e.ts, k: CLUE_NAME[e.code] || 'Ślad', found: e.code === REPORT.FOUND, team: tm ? tm.name || teamName(tm.no) : e.id ? 'R' + e.id : 'Dowódca', sec: e.sector ? secNo(e.sector) : null, lat: r6(e.lat), lon: r6(e.lon), imp: (A.clueMeta[e.id + ':' + e.seq] || {}).rating === 1 };
  });
  const alarms = [];
  for (const tm of teams) if (tm.sos) alarms.push({ k: 'sos', at: tm.sos.at, team: tm.name, sec: tm.sec, lat: tm.sos.lat, lon: tm.sos.lon, acked: tm.sos.acked });
  for (const m of ms) if (m.sos && !teamOfId.has(m.id)) alarms.push({ k: 'sos', at: m.sos.since, team: 'R' + m.id, sec: m.sector ? secNo(m.sector) : null, lat: r6(m.lat), lon: r6(m.lon), acked: !!m.sos.acked });
  for (const a of A.alarms) {
    if (a.kind === 'kontakt') { const tm = teamOfId.get(a.id), m = A.members.get(a.id); alarms.push({ k: 'kontakt', at: m?.heard || a.at, team: tm ? tm.name || teamName(tm.no) : 'R' + a.id, acked: !!a.acked, lat: r6(m?.lat), lon: r6(m?.lon) }); }
    else if (a.kind === 'powrot') { const s = A.sectors.get(a.id); alarms.push({ k: 'powrot', at: a.at, sec: secNo(a.id), team: s && s.team ? teamName(s.team) : null, acked: !!a.acked }); }
    else if (a.kind === 'gsos') alarms.push({ k: 'sos', at: a.at, team: 'gość', acked: !!a.acked });
  }
  for (const c of cl) if (c.found) alarms.push({ k: 'found', at: c.ts, team: c.team, sec: c.sec, lat: c.lat, lon: c.lon });
  const pts = [...A.points.values()].filter((p) => p.kind !== 1 && !p.sensitive).map((p) => ({ k: POINT_KIND[p.kind] || 'Punkt', kind: p.kind, lat: r6(p.lat), lon: r6(p.lon), rad: p.radius || 0 }));
  const li = linkInfo() || {};
  const radio = ms.map((m) => { const tm = teamOfId.get(m.id); return { r: 'R' + m.id, t: tm ? tm.name || teamName(tm.no) : null, heard: m.heard || null, hops: m.hops ?? null, snr: m.snr ?? null, bat: m.bat ?? null, sos: !!m.sos, lost: lost.has(m.id) }; }).sort((a, b) => (a.t ? 0 : 1) - (b.t ? 0 : 1) || (a.t || '').localeCompare(b.t || '', 'pl') || a.r.localeCompare(b.r, 'pl', { numeric: true }));
  return {
    v: 1, ts: t,
    act: act ? { name: act.name || 'Akcja', start: act.startedAt || null, base: [r6(act.baseLat), r6(act.baseLon)] } : null,
    teams, members, secs, clues: cl, alarms, pts, radio,
    link: { radio: !!li.radio, radioName: li.radioName || '', net: li.net || 'off', peers: li.peers ?? null, air: li.air ?? null, demo: !!li.demo },
  };
}

/* ---------- drugie okno (ta sama przeglądarka) ---------- */
let bc = null;
function startBc() {
  if (bc || typeof BroadcastChannel !== 'function') return;
  bc = new BroadcastChannel('mesar-ekran');
  bc.onmessage = (e) => { if (e.data && e.data.t === 'hello' && me.isCmd) bc.postMessage({ t: 'snap', snap: snapshot() }); };
}

/* ---------- internet: połączenie z pokojem każdego linku ---------- */
const ws = {};
async function open(l) {
  close(l.id);
  if (!netUrl()) { SCR.conn[l.id] = { state: 'brak serwera', n: 0 }; return; }
  const c = SCR.conn[l.id] = { state: 'connecting', n: 0, err: null, keys: await linkKeys(l.k), backoff: 2000 };
  const go = () => {
    if (!SCR.links.find((x) => x.id === l.id)) return;
    let s; try { s = new WebSocket(`${netUrl().replace(/^http/, 'ws').replace(/\/$/, '')}/ws?room=${c.keys.room}&kind=s`); } catch (e) { c.err = e.message; return; }
    ws[l.id] = s;
    s.onopen = () => { c.state = 'on'; c.backoff = 2000; changed(); push(l, true); c.ping = setInterval(() => { try { s.send('{"t":"ping"}'); } catch { /* nic */ } }, 25000); };
    s.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.t === 'ok') { const ch = c.n !== m.n || c.err; c.n = m.n; c.err = null; c.last = Date.now(); if (ch) changed(); } else if (m.t === 'n') { c.n = Math.max(0, (m.n || 1) - 1); changed(); } else if (m.t === 'err') { c.err = 'serwer odrzucił zapis'; changed(); } };
    s.onclose = () => { clearInterval(c.ping); if (ws[l.id] !== s) return; c.state = 'off'; changed(); c.timer = setTimeout(go, c.backoff); c.backoff = Math.min(60000, c.backoff * 2); };
  };
  go();
}
function close(id) { const s = ws[id], c = SCR.conn[id]; if (c) { clearTimeout(c.timer); clearInterval(c.ping); } delete ws[id]; if (s) { try { s.onclose = null; s.close(); } catch { /* nic */ } } }
async function push(l, _force = false, snap = null) {
  const s = ws[l.id], c = SCR.conn[l.id];
  if (!s || s.readyState !== 1 || !c || !c.keys) return;
  const d = await sealSnap(c.keys.aes, snap || snapshot());
  try { s.send(JSON.stringify({ t: 'm', d, w: l.w })); } catch { /* rozłączony */ }
}

/* ---------- rozsyłanie: po zmianie najwyżej co 2 s, a i tak co 15 s (zegar „ostatni kontakt”) ---------- */
let pend = false, lastAt = 0;
function flush() {
  pend = false; lastAt = Date.now();
  if (!me.isCmd) return;
  const snap = snapshot();
  if (bc) bc.postMessage({ t: 'snap', snap });
  for (const l of SCR.links) push(l, true, snap);
}
export function scheduleScreens() { if (pend) return; pend = true; setTimeout(flush, Math.max(200, 2000 - (Date.now() - lastAt))); }
sar.on('change', scheduleScreens);
setInterval(() => { if (Date.now() - lastAt > 14000) flush(); }, 5000);

/* ---------- linki ---------- */
export function screenUrl(l, role = '') {
  const h = location.hostname, base = /^app\./.test(h) ? `https://${h.replace(/^app\./, '')}/e/` : location.origin + location.pathname.replace(/[^/]*$/, '') + 'ekran.html';
  return `${base}#k=${l.k}${role ? '&r=' + role : ''}`;
}
export function addLink(name, own = false) {
  if (SCR.links.length >= 8) throw new Error('Najwyżej 8 linków naraz — zamknij nieużywany.');
  const l = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: (name || '').trim().slice(0, 40) || 'Ekran', k: newLinkKey(), w: newWriteToken(), at: Date.now(), own };
  SCR.links.push(l); saveLinks(); open(l); changed();
  return l;
}
/** zamknięcie linku: ekrany z tym linkiem dostają „link zamknięty” i przestają dostawać dane */
export async function removeLink(id) {
  const l = SCR.links.find((x) => x.id === id); if (!l) return;
  await push(l, true, { v: 1, ts: Date.now(), end: 'zamkniety' }).catch(() => {});
  setTimeout(() => close(id), 800);
  SCR.links = SCR.links.filter((x) => x.id !== id); delete SCR.conn[id]; saveLinks(); changed();
}
export const ourLink = () => SCR.links.find((l) => l.own) || addLink(OUR_LINK, true);
/** koniec akcji: wszystkie ekrany pokazują „Akcja zakończona”, linki są zamykane */
export async function endScreens() {
  const snap = { v: 1, ts: Date.now(), end: 'koniec' };
  if (bc) bc.postMessage({ t: 'snap', snap });
  for (const l of [...SCR.links]) { await push(l, true, snap).catch(() => {}); setTimeout(() => close(l.id), 800); }
  SCR.links = []; SCR.conn = {}; saveLinks(); changed();
}

/** parowanie: dowódca wpisuje 6-cyfrowy kod z ekranu; link „Ekrany w wozie” idzie do ekranu zaszyfrowany jego kluczem */
export async function pairScreen(code) {
  code = String(code || '').replace(/\D/g, '');
  if (code.length !== 6) throw new Error('Kod ma 6 cyfr.');
  const r = await apiCall('/scr/pair/' + code);
  if (!r.ok || !r.pub) throw new Error(r.message || 'Nie ma takiego kodu albo minęło 10 minut.');
  const l = ourLink();
  const { box, epub } = await boxFor(r.pub, { k: l.k, n: l.name });
  const p = await apiCall('/scr/pair/' + code, { method: 'POST', body: { box, epub } });
  if (!p.ok) throw new Error(p.message || 'Nie udało się sparować (zaloguj się jako dowódca).');
  return l;
}
