/* Goście akcji (dowódca): osoby z zewnątrz dołączają przez przeglądarkę kodem QR (https://<domena>/g/?k=<kod>), bez konta i aplikacji.
 * Dowódca zakłada dostęp, pokazuje/drukuje/wysyła QR, zatwierdza zgłoszenia, przydziela zespół, sektor i zadanie, widzi pozycje,
 * meldunki, znaleziska (ze zdjęciem) i SOS. Wszystko idzie przez serwer (api.<domena>/guest) — goście nie znają klucza kanału grupy.
 * Dostęp i dane gości kończą się przy „Zakończ dostęp gości” (albo zakończeniu akcji) i najpóźniej po 24 h. */
import { store, Emitter } from './util.js';
import { apiCall, apiReady, apiBlobUrl } from './account.js';
import { A, raiseAlarm, clearAlarm, addLog } from './sar.js';

export const guests = new Emitter();
export const GS = { act: store.get('guestAction', null), list: [], events: [], sent: [], locs: [], last: 0, err: '', polling: false };
/* 20.12.2026: znacznik „do którego zdarzenia gości już doszedłem” zapisany w przeglądarce — wcześniej po każdym odświeżeniu strony
 * serwer oddawał wszystkie zdarzenia od początku i stare SOS, meldunki i znaleziska wracały jako nowe alarmy i wpisy w dzienniku. */
{ const c = store.get('guestLast', null); if (GS.act && c && c.code === GS.act.code) GS.last = c.last || 0; }
const saveLast = () => store.set('guestLast', GS.act ? { code: GS.act.code, last: GS.last } : null);
const changed = () => guests.emit('change');

export const guestsOn = () => !!GS.act;
export const guestsAvailable = () => apiReady();

/* ---------- demo: goście bez serwera ---------- */
export function startGuestDemo(name, base) {
  GS.act = { code: 'DEMO2026', url: 'https://mesar.pl/g/?k=DEMO2026', expires: Date.now() + 864e5, name, demo: true };
  GS.list = [
    { gid: 901, name: 'Anna Kowal', phone: '600 111 222', unit: 'PCK', status: 'pending', team: '', sector: null, task: '', lat: null, lon: null, posAt: 0, sos: false },
    { gid: 902, name: 'Tomasz Nowak', phone: '600 333 444', unit: 'Policja', status: 'approved', team: 'STP-02', sector: null, task: 'Sprawdź drogę leśną do szałasu', lat: base.lat + (base.sy || 1) * 0.006, lon: base.lon - 0.001, posAt: Date.now(), sos: false },
  ];
  GS.events = []; GS.last = 0; changed();
  guests.emit('pending', 901);
}
export function guestDemoTick(t, base) {
  if (!GS.act || !GS.act.demo) return;
  locDemoTick(base);
  for (const g of GS.list) if (g.status === 'approved') { g.lat = (g.lat ?? base.lat + (base.sy || 1) * 0.006) + 0.00012 * Math.sin(t / 20 + g.gid); g.lon = (g.lon ?? base.lon) + 0.00015; g.posAt = Date.now(); }
  if (t > 50 && !GS.events.some((e) => e.id === 1)) {
    const g = GS.list.find((x) => x.gid === 902), e = { id: 1, gid: 902, ts: Date.now(), kind: 'znalezisko', text: 'Przedmiot: plecak przy ścieżce', lat: g.lat, lon: g.lon, hasPhoto: false };
    GS.events.push(e); addLog({ id: 0, kind: 'gość', text: `Gość ${g.name}: ZNALEZISKO ${e.text}`, lat: e.lat, lon: e.lon }); guests.emit('event', e);
  }
  changed();
}
export async function openGuests(name) {
  const r = await apiCall('/guest/new', { method: 'POST', body: { name } });
  if (!r.ok) throw new Error(r.message || 'Nie udało się otworzyć dostępu gości (potrzebny internet i konto dowódcy)');
  GS.act = { code: r.code, url: r.url, expires: r.expires, name }; GS.list = []; GS.events = []; GS.last = 0;
  store.set('guestAction', GS.act); changed(); startPolling();
  await pushPoints().catch(() => {});
  return GS.act;
}
export async function closeGuests() {
  if (!GS.act) return;
  if (!GS.act.demo) await apiCall(`/guest/${GS.act.code}/end`, { method: 'POST', body: {} }).catch(() => {});
  for (const g of GS.list) clearAlarm('gsos', g.gid);
  addLog({ id: 0, kind: 'goście', text: `Zakończono dostęp gości (${GS.list.filter((g) => g.status === 'approved').length} zatwierdzonych)` });
  for (const l of GS.locs) clearAlarm('loc', l.lid);
  store.set('guestClosed', GS.act.url || '');   // małe ekrany w bazie: ten kod QR ma zniknąć, także gdy obraz wysyła inne urządzenie
  GS.act = null; GS.list = []; GS.events = []; GS.locs = []; store.set('guestAction', null); changed();
}
export async function decide(gid, fields) {
  if (GS.act && GS.act.demo) {
    const g = GS.list.find((x) => x.gid === gid); if (!g) return null;
    Object.assign(g, { status: fields.ok === false ? (g.status === 'pending' ? 'rejected' : 'revoked') : 'approved' }, fields.team != null ? { team: fields.team } : {}, fields.sector !== undefined ? { sector: fields.sector } : {}, fields.task != null ? { task: fields.task } : {});
    if (g.status === 'approved' && g.lat == null) { const b = A.action ? { lat: A.action.baseLat, lon: A.action.baseLon } : { lat: 49.79, lon: 19.05 }; g.lat = b.lat + 0.002; g.lon = b.lon - 0.003; g.posAt = Date.now(); }
    changed(); return g;
  }
  const r = await apiCall(`/guest/${GS.act.code}/decide`, { method: 'POST', body: { gid, ...fields } });
  if (!r.ok) throw new Error(r.message || 'Nie udało się');
  const i = GS.list.findIndex((g) => g.gid === gid); if (i >= 0) GS.list[i] = r.guest;
  if (fields.ok === false) clearAlarm('gsos', gid);
  changed(); return r.guest;
}
/** punkty akcji (sztab, dom, …) dla gości */
/** wiadomość do gościa (gid) albo komunikat do wszystkich gości (gid = 0) — 19.12.2026 */
export async function say(gid, text) {
  GS.sent.push({ gid, ts: Date.now(), text }); if (GS.sent.length > 100) GS.sent.shift();
  if (GS.act && GS.act.demo) { changed(); return; }
  const r = await apiCall(`/guest/${GS.act.code}/say`, { method: 'POST', body: { gid, text } });
  if (!r.ok) { GS.sent.pop(); throw new Error(r.message || 'Nie wysłano — sprawdź internet'); }
  changed();
}
/** dowódca potwierdza odbiór SOS — gość widzi to na telefonie */
export async function sosAck(gid) {
  const g = GS.list.find((x) => x.gid === gid); if (!g || !g.sos || g.sosAck) return;
  g.sosAck = Date.now();
  if (!GS.act.demo) await apiCall(`/guest/${GS.act.code}/sosack`, { method: 'POST', body: { gid } }).catch(() => {});
  changed();
}
export async function pushPoints(sectors) {
  if (!GS.act || GS.act.demo) return;
  const pts = [...A.points.values()].map((p) => ({ name: p.name || 'Punkt', kind: String(p.kind), lat: p.lat, lon: p.lon, radius: p.radius || 0 }));
  if (A.action) pts.unshift({ name: 'Baza / sztab', kind: 'baza', lat: A.action.baseLat, lon: A.action.baseLon, radius: 0 });
  await apiCall(`/guest/${GS.act.code}/points`, { method: 'POST', body: { points: pts, ...(sectors ? { sectors } : {}) } });
}
export const photoUrl = (eid) => GS.act.demo ? Promise.reject(new Error('Demo bez zdjęć')) : apiBlobUrl(`/guest/${GS.act.code}/photo/${eid}`);
export const guestName = (gid) => { const g = GS.list.find((x) => x.gid === gid); return g ? g.name : 'Gość ' + gid; };

/* ---------- lokalizator osoby zaginionej: link → strona w przeglądarce wysyła pozycję, stan i odbiera polecenia ---------- */
export const LOC_STATE = { ok: 'nic mi nie jest, czekam', nie_moge_isc: 'NIE MOGĘ IŚĆ', ranny: 'JESTEM RANNY/A', slysze: 'słyszę / widzę ratowników' };
export const locName = (lid) => { const l = GS.locs.find((x) => x.lid === lid); return l ? l.name : 'osoba'; };
function putLoc(l) { const i = GS.locs.findIndex((x) => x.lid === l.lid); if (i >= 0) GS.locs[i] = l; else GS.locs.push(l); changed(); return l; }
export async function newLocator(name, tel = '') {
  if (!GS.act) await openGuests(A.action ? A.action.name : 'Akcja');
  if (GS.act.demo) return putLoc({ lid: 900 + GS.locs.length, name: name || 'Osoba', url: 'https://mesar.pl/l/?k=DEMO2026&t=demo', tel, created: Date.now(), opened: 0, lat: null, lon: null, acc: null, batt: null, posAt: 0, state: '', stopped: false, msgs: [], demo: true });
  const r = await apiCall(`/guest/${GS.act.code}/loc`, { method: 'POST', body: { name, tel } });
  if (!r.ok) throw new Error(r.message || 'Nie udało się utworzyć lokalizatora (potrzebny internet)');
  return putLoc(r.locator);
}
export async function locSay(lid, text) {
  const l = GS.locs.find((x) => x.lid === lid); if (!l) return;
  if (l.demo) { l.msgs.push({ ts: Date.now(), dir: 'cmd', text }); changed(); return; }
  const r = await apiCall(`/guest/${GS.act.code}/loc/${lid}/say`, { method: 'POST', body: { text } });
  if (!r.ok) throw new Error(r.message || 'Nie wysłano'); putLoc(r.locator);
}
export async function locStop(lid) {
  const l = GS.locs.find((x) => x.lid === lid); if (!l) return;
  clearAlarm('loc', lid);
  if (l.demo) { l.stopped = true; changed(); return; }
  const r = await apiCall(`/guest/${GS.act.code}/loc/${lid}/stop`, { method: 'POST', body: {} });
  if (r.ok) putLoc(r.locator);
}
/* demo: osoba „otwiera link” po 20 s, potem zgłasza, że nie może iść */
export function locDemoTick(base) {
  for (const l of GS.locs) if (l.demo && !l.stopped) {
    const age = (Date.now() - l.created) / 1000;
    if (age > 20 && !l.posAt) { Object.assign(l, { opened: Date.now(), lat: base.lat - (base.sy || 1) * 0.004, lon: base.lon + 0.006, acc: 18, batt: 34, posAt: Date.now() }); raiseAlarm('loc', l.lid, `Lokalizator: ${l.name} wysłał(a) pozycję`); guests.emit('loc', l); changed(); }
    else if (l.posAt) { l.posAt = Date.now(); if (age > 40 && !l.state) { l.state = 'nie_moge_isc'; l.msgs.push({ ts: Date.now(), dir: 'p', text: '[nie_moge_isc]' }); addLog({ id: 0, kind: 'lokalizator', text: `${l.name}: NIE MOGĘ IŚĆ`, lat: l.lat, lon: l.lon }); changed(); } }
  }
}

let timer = 0;
async function poll() {
  if (!GS.act) { GS.polling = false; return; }
  try {
    const r = await apiCall(`/guest/${GS.act.code}/state?since=${GS.last}`);
    if (r.ok) {
      GS.err = '';
      if (!r.open) { GS.err = 'Dostęp gości wygasł'; }
      const locBefore = new Map(GS.locs.map((l) => [l.lid, l])), locJson = JSON.stringify(GS.locs);
      GS.locs = r.locators || [];
      for (const l of GS.locs) {
        const b = locBefore.get(l.lid);
        if (l.posAt && !(b && b.posAt)) { raiseAlarm('loc', l.lid, `Lokalizator: ${l.name} wysłał(a) pozycję`); guests.emit('loc', l); }
        const seen = b ? b.msgs.length ? b.msgs[b.msgs.length - 1].ts : 0 : Date.now();
        for (const m of l.msgs) if (m.dir === 'p' && m.ts > seen) addLog({ id: 0, kind: 'lokalizator', text: `${l.name}: ${LOC_STATE[m.text.replace(/[\[\]]/g, '')] || m.text}`, lat: l.lat, lon: l.lon });
      }
      if (JSON.stringify(GS.locs) !== locJson) changed();
      const before = new Map(GS.list.map((g) => [g.gid, g]));
      GS.list = r.guests;
      for (const e of r.events) {
        GS.events.push(e);
        const nm = guestName(e.gid);
        if (e.kind === 'zgloszenie') guests.emit('pending', e.gid);
        else if (e.kind === 'sos') { const g = GS.list.find((x) => x.gid === e.gid); if (g && g.status === 'approved' && g.sos) raiseAlarm('gsos', e.gid, `SOS — gość ${nm}`); }   // tylko trwające SOS osoby, która jest w akcji
        else if (e.kind === 'sos_end') clearAlarm('gsos', e.gid, `Odwołanie SOS — gość ${nm}`);
        if (e.kind === 'ack') { const m = GS.sent.filter((x) => !x.gid).pop(); addLog({ id: 0, kind: 'gość', text: `Gość ${nm} potwierdził odbiór komunikatu${m ? ' „' + m.text.slice(0, 40) + '”' : ''}`, guest: e.gid }); continue; }
        if (e.kind === 'koniec') { addLog({ id: 0, kind: 'gość', text: `Gość ${nm} zakończył udział w akcji`, guest: e.gid }); guests.emit('event', { ...e, text: 'zakończył udział w akcji' }); continue; }
        if (e.kind !== 'zgloszenie') addLog({ id: 0, kind: 'gość', text: `Gość ${nm}: ${e.kind === 'znalezisko' ? 'ZNALEZISKO ' : e.kind === 'sos' ? 'SOS ' : ''}${e.text || ''}`, lat: e.lat, lon: e.lon, guest: e.gid, eid: e.id, photo: e.hasPhoto });
        if (e.kind === 'znalezisko' || e.kind === 'meldunek') guests.emit('event', e);
      }
      if (GS.events.length > 500) GS.events = GS.events.slice(-500);
      if (GS.last !== r.last) { GS.last = r.last; saveLast(); }
      if (r.events.length || GS.list.length !== before.size || GS.list.some((g) => JSON.stringify(g) !== JSON.stringify(before.get(g.gid)))) changed();
    } else if (r.status === 404) { GS.act = null; store.set('guestAction', null); changed(); }
    else GS.err = r.message || 'Błąd serwera';
  } catch { GS.err = 'Brak internetu — goście nie są widoczni'; }
  timer = setTimeout(poll, 8000);
}
export function startPolling() { if (GS.polling || !GS.act || GS.act.demo) return; GS.polling = true; clearTimeout(timer); poll(); }
