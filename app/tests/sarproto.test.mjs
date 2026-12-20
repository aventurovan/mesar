import assert from 'node:assert/strict';
import { T, encode, decode, toText, fromText, isSarText, b64u, unb64u, cutText, airtimeMs, REPORT, isClue } from '../www/js/sarproto.js';
const base = { lat: 49.8225, lon: 19.0444 };
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('ok', name); };
const rt = (f) => decode(encode(f, base), base);

ok('POS 16 B i powrót', () => {
  const f = { type: T.POS, id: 3, seq: 513, lat: 49.83011, lon: 19.03977, alt: 812, acc: 4, bat: 86, charging: true, flags: 3, sector: 2 };
  const b = encode(f, base);
  assert.equal(b.length, 17);   // 16 B + bajt baterii telefonu
  const d = decode(b, base);
  assert.equal(d.pbat, null); assert.equal(d.batRadio, false);
  { const d2 = decode(encode({ ...f, pbat: 61, batRadio: true }, base), base); assert.equal(d2.pbat, 61); assert.equal(d2.batRadio, true); assert.equal(d2.bat, 86); }
  { const old = decode(b.slice(0, 16), base); assert.equal(old.pbat, undefined); assert.equal(old.sector, 2); }   // ramka ze starej aplikacji albo z samego radia
  assert.equal(d.id, 3); assert.equal(d.seq, 513); assert.equal(d.alt, 812); assert.equal(d.acc, 4);
  assert.equal(d.bat, 86); assert.equal(d.charging, true); assert.equal(d.sector, 2);
  assert.ok(Math.abs(d.lat - f.lat) < 1e-5 && Math.abs(d.lon - f.lon) < 1e-5);
});
ok('POS: ujemne przesunięcie i brak fixa', () => {
  const d = rt({ type: T.POS, id: 1, seq: 0, lat: 49.5, lon: 18.7, acc: null, bat: 5 });
  assert.equal(d.acc, null); assert.ok(Math.abs(d.lat - 49.5) < 1e-5 && Math.abs(d.lon - 18.7) < 1e-5);
});
ok('MELDUNEK z polskim tekstem ≤ 27 B', () => {
  const f = { type: T.REPORT, id: 2, seq: 9, lat: 49.83, lon: 19.05, code: REPORT.CLUE, ref: 4, text: 'but, rozm. 42 żółty' };
  const b = encode(f, base);
  assert.ok(b.length <= 27, 'długość ' + b.length);
  const d = decode(b, base);
  assert.equal(d.code, REPORT.CLUE); assert.equal(d.ref, 4); assert.equal(d.text, cutText(f.text));
});
ok('cutText nie tnie znaku w połowie', () => { assert.equal(new TextEncoder().encode(cutText('ąęśćżźńół')).length <= 12, true); });
ok('ACK', () => { const d = rt({ type: T.ACK, id: 0, seq: 1, ackId: 5, ackSeq: 65535 }); assert.equal(d.ackId, 5); assert.equal(d.ackSeq, 65535); });
ok('APEL i odpowiedź', () => {
  assert.equal(rt({ type: T.APEL, id: 0, seq: 2, apel: 7 }).apel, 7);
  const d = rt({ type: T.APEL_REPLY, id: 4, seq: 3, apel: 7, lat: 49.82, lon: 19.04, bat: 51 });
  assert.equal(d.apel, 7); assert.equal(d.bat, 51); assert.equal(encode({ type: T.APEL_REPLY, id: 4, seq: 3, apel: 7, lat: 49.82, lon: 19.04, bat: 51 }, base).length, 12);
});
ok('SOS 11 B i koniec SOS', () => {
  const f = { type: T.SOS, id: 6, seq: 10, lat: 49.81, lon: 19.06, reason: 1 };
  assert.equal(encode(f, base).length, 11);
  assert.equal(rt(f).reason, 1);
  assert.equal(rt({ type: T.SOS_END, id: 0, seq: 11, target: 6 }).target, 6);
});
ok('SEKTOR 4 punkty ≤ 27 B, dokładność 5 m', () => {
  const pts = [{ lat: 49.83, lon: 19.03 }, { lat: 49.832, lon: 19.05 }, { lat: 49.825, lon: 19.055 }, { lat: 49.82, lon: 19.035 }];
  const f = { type: T.SECTOR, id: 0, seq: 12, no: 5, team: 14, points: pts };
  const b = encode(f, base);
  assert.ok(b.length <= 27);
  const d = decode(b, base);
  assert.equal(d.points.length, 4); assert.equal(d.team, 14);
  for (let i = 0; i < pts.length; i++) assert.ok(Math.abs(d.points[i].lat - pts[i].lat) < 0.0001 && Math.abs(d.points[i].lon - pts[i].lon) < 0.0001);
});
ok('SEKTOR maks. 20 punktów (od 20.12.2026): 87 B, ok. 120 znaków w kanale, nadmiar obcinany', () => {
  const pts = Array.from({ length: 23 }, (_, i) => ({ lat: 49.83 + 0.004 * Math.sin(i / 3.6), lon: 19.03 + 0.006 * Math.cos(i / 3.6) }));
  const f = { type: T.SECTOR, id: 0, seq: 13, no: 7, team: 3, points: pts };
  const b = encode(f, base); assert.equal(b.length, 87);
  const d = decode(b, base); assert.equal(d.points.length, 20);
  assert.ok(toText(f, base).length <= 124, String(toText(f, base).length));
});
ok('AKCJA 18 B', () => {
  const f = { type: T.ACTION, id: 0, seq: 1, action: 4242, baseLat: 49.8225, baseLon: 19.0444, interval: 45, flags: 1 };
  assert.equal(encode(f).length, 18);
  const d = decode(encode(f));
  assert.equal(d.action, 4242); assert.equal(d.interval, 45); assert.ok(Math.abs(d.baseLat - 49.8225) < 1e-6);
});
ok('ZADANIE ≤ 27 B z godziną powrotu i celem', () => {
  const f = { type: T.TASK, id: 0, seq: 40, no: 3, kind: 1, prio: 1, dueH: 14, dueM: 30, goal: 'potok i ambony, żółta kurtka' };
  const b = encode(f, base); assert.ok(b.length <= 27, 'długość ' + b.length);
  const d = decode(b, base);
  assert.equal(d.no, 3); assert.equal(d.kind, 1); assert.equal(d.prio, 1); assert.equal(d.dueH, 14); assert.equal(d.dueM, 30); assert.equal(d.goal, cutText(f.goal, 18));
  assert.equal(rt({ type: T.TASK, id: 0, seq: 41, no: 2, goal: '' }).dueH, null);
});
ok('RAPORT PO POWROCIE ≤ 21 B', () => {
  const f = { type: T.DEBRIEF, id: 1, seq: 42, no: 3, pct: 85, cond: 2, clues: 2, text: 'gęste jeżyny' };
  const b = encode(f, base); assert.ok(b.length <= 21, 'długość ' + b.length);
  const d = decode(b, base); assert.equal(d.pct, 85); assert.equal(d.cond, 2); assert.equal(d.clues, 2); assert.equal(d.text, cutText(f.text));
});
ok('DRON 14 B', () => {
  const f = { type: T.DRONE, id: 0, seq: 50, no: 2, lat: 49.8301, lon: 19.0511, h: 87, spd: 6.5 };
  const b = encode(f, base); assert.equal(b.length, 14);
  const d = decode(b, base); assert.equal(d.no, 2); assert.equal(d.h, 87); assert.equal(d.spd, 6.5); assert.ok(Math.abs(d.lat - f.lat) < 1e-5);
});
ok('ZESPÓŁ ≤ 27 B z 8 ratownikami', () => {
  const f = { type: T.TEAM, id: 0, seq: 60, no: 12, kind: 1, nav: 101, ids: [101, 102, 103, 104, 105, 106, 107, 108], name: 'STP-01 OSP Stare Bielsko' };
  const b = encode(f, base); assert.ok(b.length <= 27, 'długość ' + b.length);
  const d = decode(b, base); assert.equal(d.no, 12); assert.equal(d.nav, 101); assert.deepEqual(d.ids, f.ids); assert.equal(d.name, cutText(f.name, 11));
  assert.equal(rt({ type: T.TEAM, id: 0, seq: 61, no: 3, ids: [], name: 'P-01 pies' }).name, 'P-01 pies');
});
ok('PRZEDSTAWIENIE (HELLO)', () => {
  const d = rt({ type: T.HELLO, id: 201, seq: 62, team: 12, flags: 1, tag: 0xBEEF, name: 'Żbik-3' });
  assert.equal(d.id, 201); assert.equal(d.team, 12); assert.equal(d.tag, 0xBEEF); assert.equal(d.name, 'Żbik-3');
});
ok('ZATWIERDZENIE do akcji', () => {
  const f = { type: T.APPROVE, id: 0, seq: 63, target: 37, tag: 0xBEEF, code: 4821, ok: true };
  const b = encode(f, base); assert.ok(b.length <= 12, 'długość ' + b.length);
  const d = rt(f); assert.equal(d.target, 37); assert.equal(d.tag, 0xBEEF); assert.equal(d.code, 4821); assert.equal(d.ok, true);
});
ok('PUNKT ≤ 26 B z promieniem', () => {
  const f = { type: T.POINT, id: 0, seq: 70, no: 4, kind: 2, lat: 49.8237, lon: 19.0158, radius: 150, name: 'Pustostan przy torach' };
  const b = encode(f, base); assert.ok(b.length <= 26, 'długość ' + b.length);
  const d = decode(b, base); assert.equal(d.no, 4); assert.equal(d.kind, 2); assert.equal(d.radius, 150); assert.equal(d.name, cutText(f.name)); assert.ok(Math.abs(d.lat - f.lat) < 1e-5);
});
ok('kody znalezisk', () => { assert.ok(isClue(REPORT.CLUE) && isClue(REPORT.CL_CLOTH) && isClue(REPORT.CL_OTHER)); assert.ok(!isClue(REPORT.FOUND) && !isClue(REPORT.ST_READY)); });
ok('base64url w obie strony', () => {
  for (let len = 0; len < 30; len++) { const b = Uint8Array.from({ length: len }, (_, i) => (i * 37 + len) & 255); assert.deepEqual(unb64u(b64u(b)), b); }
});
ok('transport tekstowy', () => {
  const f = { type: T.POS, id: 1, seq: 5, lat: 49.83, lon: 19.04, bat: 70 };
  const s = toText(f, base);
  assert.ok(isSarText(s)); assert.ok(!isSarText('cześć'));
  assert.equal(fromText(s, base).bat, 70);
  assert.ok(new TextEncoder().encode(s).length < 40);
});
ok('czas nadawania SF9 ok. 0,58 s dla 40 B (CR 4/5)', () => {
  const t = airtimeMs(40, { sf: 9, bw: 62500, cr: 5, preamble: 8 });
  assert.ok(t > 500 && t < 650, String(t));
});
console.log(`\n${n} testów OK`);
/* zasięg telefonu (bajt tylko w ramkach przez internet) */
{
  const { encode, decode, T } = await import('../www/js/sarproto.js');
  const base = { lat: 49.8, lon: 19 };
  const f = decode(encode({ type: T.POS, id: 3, seq: 9, lat: 49.81, lon: 19.01, bat: 80, pbat: 55, sig: { k: 2, b: 3 } }, base), base);
  if (!(f.pbat === 55 && f.sig && f.sig.k === 2 && f.sig.b === 3)) throw new Error('zasięg: ' + JSON.stringify(f));
  const g = decode(encode({ type: T.POS, id: 3, seq: 9, lat: 49.81, lon: 19.01, bat: 80, pbat: 55 }, base), base);
  if (g.sig) throw new Error('bez zasięgu: ' + JSON.stringify(g));
  console.log('zasięg telefonu w ramce: OK');
}
/* PING / PONG (firmware 0.8.0) i puls dowódcy przez internet */
{
  const { encode, decode, T, ACTION_FLAG } = await import('../www/js/sarproto.js');
  const p = decode(encode({ type: T.PING, id: 0, seq: 1, target: 255, nonce: 54321 }));
  if (!(p.target === 255 && p.nonce === 54321)) throw new Error('ping: ' + JSON.stringify(p));
  const q = decode(encode({ type: T.PONG, id: 4, seq: 2, nonce: 54321, snr: -7.25, bat: 66 }));
  if (!(q.nonce === 54321 && q.snr === -7.25 && q.bat === 66 && encode({ type: T.PONG, id: 4, seq: 2, nonce: 1, snr: 0, bat: 0 }).length === 8)) throw new Error('pong: ' + JSON.stringify(q));
  const a = decode(encode({ type: T.ACTION, id: 0, seq: 3, action: 7, baseLat: 49.8, baseLon: 19, interval: 60, flags: ACTION_FLAG.ACTIVE | ACTION_FLAG.NET_BEAT }));
  if (!(a.flags & ACTION_FLAG.NET_BEAT)) throw new Error('puls');
  console.log('PING/PONG i puls: OK');
}
/* PRZEŁĄCZ PRESET i PONG z presetem (firmware 0.10.0) */
{
  const { encode, decode, T, ACTION_FLAG } = await import('../www/js/sarproto.js');
  const p = decode(encode({ type: T.PRESET, id: 0, seq: 5, preset: 1, delay: 7 }));
  if (!(p.preset === 1 && p.delay === 7)) throw new Error('preset: ' + JSON.stringify(p));
  const q = decode(encode({ type: T.PONG, id: 4, seq: 6, nonce: 9, snr: 1, bat: 50, preset: 1 }));
  const o = decode(encode({ type: T.PONG, id: 4, seq: 6, nonce: 9, snr: 1, bat: 50 }));
  if (!(q.preset === 1 && o.preset === null && ACTION_FLAG.SF9 === 8)) throw new Error('pong preset');
  console.log('PRESET: OK');
}
/* NAZWA AKCJI */
{
  const { encode, decode, T } = await import('../www/js/sarproto.js');
  const n = decode(encode({ type: T.NAME, id: 0, seq: 7, action: 4321, name: 'Stare Bielsko — las Kozy' }));
  if (n.action !== 4321) throw new Error('nazwa: numer akcji');
  if (n.name !== 'Stare Bielsko — las' && !n.name.startsWith('Stare Bielsko')) throw new Error('nazwa: ' + n.name);
  console.log('NAZWA: OK', n.name);
}
/* NADAJ i POLECENIE ZASTĘPCY */
{
  const { encode, decode, T } = await import('../www/js/sarproto.js');
  const base = { lat: 49.8, lon: 19.05 };
  const g = decode(encode({ type: T.GRANT, id: 0, seq: 1, target: 2, perms: 0b111111 }, base), base);
  if (!(g.target === 2 && g.perms === 63)) throw new Error('grant');
  const ops = [{ op: 1, who: 7 }, { op: 9, who: 5 }, { op: 10, preset: 1 }, { op: 11 }, { op: 2, no: 3, team: 2 }, { op: 3, no: 3, status: 6 }, { op: 4, no: 3, kind: 1, prio: 1, dueH: 13, dueM: 30, goal: 'potok' }, { op: 5, text: 'Wracamy' }, { op: 6 }, { op: 7, points: [{ lat: 49.80, lon: 19.05 }, { lat: 49.81, lon: 19.05 }, { lat: 49.81, lon: 19.06 }] }, { op: 8, bit: 7 }];
  for (const o of ops) {
    const d = decode(encode({ type: T.CMDREQ, id: 2, seq: 9, ...o }, base), base);
    if (d.id !== 2) throw new Error('cmdreq ' + o.op + ': nadawca nadpisany ' + d.id);
    for (const k of Object.keys(o)) if (k !== 'points' && d[k] !== o[k]) throw new Error('cmdreq ' + o.op + ' ' + k + ': ' + d[k]);
    if (o.points && (d.points.length !== 3 || Math.abs(d.points[2].lon - 19.06) > 0.0001)) throw new Error('cmdreq punkty');
  }
  console.log('ZASTĘPCA (protokół): OK');
}

/* GRP_DATA w eterze (10.12.2026): tekst wewnętrzny „§…” ↔ bajty, numer próby 0–63 */
{
  const { toAir, fromAir, airType, isDataType, withTry, stripTry, toText, encode, T, DATA_TYPE } = await import('../www/js/sarproto.js');
  const base = { lat: 49.8, lon: 19.05 };
  const f = { type: T.REPORT, id: 3, seq: 77, code: 0x31, lat: 49.81, lon: 19.04, ref: 2, rseq: 5, text: 'czapka' };
  const txt = toText(f, base), raw = encode(f, base);
  const seen = new Set();
  for (let n = 0; n < 64; n++) {
    const d = toAir(txt, n), dt = airType(n);
    if (d.length !== raw.length) throw new Error('długość ' + d.length);
    if (!isDataType(dt) || dt < 0xff50 || dt > 0xff5f) throw new Error('typ danych ' + dt.toString(16));
    if (fromAir(d) !== txt) throw new Error('powrót próby ' + n);   // odbiorca widzi zawsze tę samą ramkę
    seen.add(dt + ':' + Array.from(d).join(','));
  }
  if (seen.size !== 64) throw new Error('próby nie są różne: ' + seen.size);   // każda próba inna w eterze — sieć nie odrzuci jej jako duplikatu
  if (toAir(txt, 0)[0] !== T.REPORT || withTry(raw, 63)[0] !== (T.REPORT | 0xc0) || stripTry(withTry(raw, 63))[0] !== T.REPORT) throw new Error('bajt typu');
  if (isDataType(0xff60) || isDataType(0x0100) || DATA_TYPE !== 0xff50) throw new Error('rozpoznawanie typu danych');
  for (const t of Object.values(T)) if (t > 0x3f) throw new Error('typ ramki zajmuje bity próby: ' + t);
  console.log('GRP_DATA: OK');
}
