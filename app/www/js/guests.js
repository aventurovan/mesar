/* Goście akcji (dowódca): osoby z zewnątrz dołączają przez przeglądarkę kodem QR (https://<domena>/g/?k=<kod>), bez konta i aplikacji.
 * Dowódca zakłada dostęp, pokazuje/drukuje/wysyła QR, zatwierdza zgłoszenia, przydziela zespół, sektor i zadanie, widzi pozycje,
 * meldunki, znaleziska (ze zdjęciem) i SOS. Wszystko idzie przez serwer (api.<domena>/guest) — goście nie znają klucza kanału grupy.
 * Dostęp i dane gości kończą się przy „Zakończ dostęp gości” (albo zakończeniu akcji) i najpóźniej po 24 h. */
import { store, Emitter } from './util.js';
import { apiCall, apiReady, apiBlobUrl } from './account.js';
import { A, raiseAlarm, clearAlarm, addLog } from './sar.js';

export const guests = new Emitter();
export const GS = { act: store.get('guestAction', null), list: [], events: [], last: 0, err: '', polling: false };
const changed = () => guests.emit('change');

export const guestsOn = () => !!GS.act;
export const guestsAvailable = () => apiReady();

/* ---------- demo: goście bez serwera ---------- */
export function startGuestDemo(name, base) {
  GS.act = { code: 'DEMO2026', url: 'https://mesar.pl/g/?k=DEMO2026', expires: Date.now() + 864e5, name, demo: true };
  GS.list = [
    { gid: 901, name: 'Anna Kowal', phone: '600 111 222', unit: 'PCK', status: 'pending', team: '', sector: null, task: '', lat: null, lon: null, posAt: 0, sos: false },
    { gid: 902, name: 'Tomasz Nowak', phone: '600 333 444', unit: 'Policja', status: 'approved', team: 'STP-02', sector: null, task: 'Sprawdź drogę leśną do szałasu', lat: base.lat + 0.006, lon: base.lon - 0.001, posAt: Date.now(), sos: false },
  ];
  GS.events = []; GS.last = 0; changed();
  guests.emit('pending', 901);
}
export function guestDemoTick(t, base) {
  if (!GS.act || !GS.act.demo) return;
  for (const g of GS.list) if (g.status === 'approved') { g.lat = (g.lat ?? base.lat + 0.006) + 0.00012 * Math.sin(t / 20 + g.gid); g.lon = (g.lon ?? base.lon) + 0.00015; g.posAt = Date.now(); }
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
  GS.act = null; GS.list = []; GS.events = []; store.set('guestAction', null); changed();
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
export async function pushPoints() {
  if (!GS.act || GS.act.demo) return;
  const pts = [...A.points.values()].map((p) => ({ name: p.name || 'Punkt', kind: String(p.kind), lat: p.lat, lon: p.lon, radius: p.radius || 0 }));
  if (A.action) pts.unshift({ name: 'Wóz / sztab', kind: 'baza', lat: A.action.baseLat, lon: A.action.baseLon, radius: 0 });
  await apiCall(`/guest/${GS.act.code}/points`, { method: 'POST', body: { points: pts } });
}
export const photoUrl = (eid) => GS.act.demo ? Promise.reject(new Error('Demo bez zdjęć')) : apiBlobUrl(`/guest/${GS.act.code}/photo/${eid}`);
export const guestName = (gid) => { const g = GS.list.find((x) => x.gid === gid); return g ? g.name : 'Gość ' + gid; };

let timer = 0;
async function poll() {
  if (!GS.act) { GS.polling = false; return; }
  try {
    const r = await apiCall(`/guest/${GS.act.code}/state?since=${GS.last}`);
    if (r.ok) {
      GS.err = '';
      if (!r.open) { GS.err = 'Dostęp gości wygasł'; }
      const before = new Map(GS.list.map((g) => [g.gid, g]));
      GS.list = r.guests;
      for (const e of r.events) {
        GS.events.push(e);
        const nm = guestName(e.gid);
        if (e.kind === 'zgloszenie') guests.emit('pending', e.gid);
        else if (e.kind === 'sos') raiseAlarm('gsos', e.gid, `SOS — gość ${nm}`);
        else if (e.kind === 'sos_end') clearAlarm('gsos', e.gid, `Odwołanie SOS — gość ${nm}`);
        if (e.kind !== 'zgloszenie') addLog({ id: 0, kind: 'gość', text: `Gość ${nm}: ${e.kind === 'znalezisko' ? 'ZNALEZISKO ' : e.kind === 'sos' ? 'SOS ' : ''}${e.text || ''}`, lat: e.lat, lon: e.lon, guest: e.gid, eid: e.id, photo: e.hasPhoto });
        if (e.kind === 'znalezisko' || e.kind === 'meldunek') guests.emit('event', e);
      }
      if (GS.events.length > 500) GS.events = GS.events.slice(-500);
      GS.last = r.last;
      if (r.events.length || GS.list.length !== before.size || GS.list.some((g) => JSON.stringify(g) !== JSON.stringify(before.get(g.gid)))) changed();
    } else if (r.status === 404) { GS.act = null; store.set('guestAction', null); changed(); }
    else GS.err = r.message || 'Błąd serwera';
  } catch { GS.err = 'Brak internetu — goście nie są widoczni'; }
  timer = setTimeout(poll, 8000);
}
export function startPolling() { if (GS.polling || !GS.act || GS.act.demo) return; GS.polling = true; clearTimeout(timer); poll(); }
