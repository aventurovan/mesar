/* MeSAR — kodek ramek SAR (docs/PROTOKOL-SAR.md).
 * Ramka binarna, little-endian. W eterze (od 10.12.2026) jedzie jako GRP_DATA kanału akcji, typ DATA_TYPE — bez base64
 * i bez nazwy nadawcy. Wewnątrz aplikacji (internet, most wozu, dziennik, sar_frame) ramka dalej ma postać tekstu
 * „§” + base64url — zamiana jest tylko na styku z radiem (session.js: toAir / fromAir).
 * Moduł bez zależności od przeglądarki — testy: node app/tests/sarproto.test.mjs */

export const T = {
  POS: 0x01, REPORT: 0x02, ACK: 0x03, APEL: 0x04, APEL_REPLY: 0x05, SOS: 0x06, SOS_END: 0x07,
  SECTOR: 0x08, SECTOR_STATUS: 0x09, ACTION: 0x0a, PRESET: 0x0b, SETTING: 0x0c, TASK: 0x0d, DEBRIEF: 0x0e, DRONE: 0x0f, TEAM: 0x10, HELLO: 0x11, POINT: 0x12, APPROVE: 0x13, PING: 0x14, PONG: 0x15, NAME: 0x16, CMDREQ: 0x17, GRANT: 0x18,
};
export const TYPE_NAME = Object.fromEntries(Object.entries(T).map(([k, v]) => [v, k]));

/* kody meldunków i statusów zespołu */
export const REPORT = {
  SECTOR_DONE: 0x01, NO_ACCESS: 0x02, CLUE: 0x03, NEED_HELP: 0x04, FOUND: 0x05, CALL_ME: 0x06, LOW_BATT: 0x07, OK: 0x08, GOING: 0x09, TEXT: 0x10,
  ST_READY: 0x20, ST_SEARCHING: 0x21, ST_RETURN: 0x22, ST_DONE: 0x23, ST_BREAK: 0x24,
  CL_CLOTH: 0x30, CL_ITEM: 0x31, CL_PRINT: 0x32, CL_WITNESS: 0x33, CL_DOG: 0x34, CL_SIGN: 0x35, CL_OTHER: 0x36,
};
/* rodzaje znalezisk (meldunek z kodem 0x30–0x36; 0x03 = znalezisko bez rodzaju) */
export const CLUE_KINDS = [[0x30, 'Odzież'], [0x31, 'Przedmiot'], [0x32, 'Ślady stóp'], [0x33, 'Świadek'], [0x34, 'Wskazanie psa'], [0x35, 'Ślady pobytu'], [0x36, 'Inne']];
export const isClue = (code) => code === 0x03 || (code >= 0x30 && code <= 0x36);
export const REPORT_LABEL = {
  0x01: 'Sektor zakończony', 0x02: 'Miejsce niedostępne', 0x03: 'Znalezisko', 0x04: 'Potrzebuję wsparcia',
  0x05: 'ODNALEZIONO', 0x06: 'Wezwij do mnie', 0x07: 'Niska bateria', 0x08: 'Wszystko OK', 0x09: 'Idę na pomoc', 0x10: 'Wiadomość',
  0x30: 'Znalezisko: odzież', 0x31: 'Znalezisko: przedmiot', 0x32: 'Znalezisko: ślady stóp', 0x33: 'Znalezisko: świadek',
  0x34: 'Znalezisko: wskazanie psa', 0x35: 'Znalezisko: ślady pobytu', 0x36: 'Znalezisko: inne',
  0x20: 'W gotowości', 0x21: 'Sprawdzanie sektora', 0x22: 'Powrót', 0x23: 'Praca zakończona', 0x24: 'Przerwa',
};
export const isStatus = (code) => code >= 0x20 && code <= 0x24;

/* rodzaj sektora w nazwie (14.12.2026): dowódca od razu widzi, czym sektor sprawdzić. 0 = stary sektor bez rodzaju („S-01”) */
export const SEC_CLS = ['S', 'A', 'Q', 'DRON', 'P', 'W'];
export const SEC_CLS_TXT = ['bez rodzaju', 'obszarowy (tyraliera)', 'szybki (drogi, ścieżki, cieki)', 'dron', 'pies', 'woda (brzegi, akweny)'];
const pad2 = (n) => String(n).padStart(2, '0');
export const secLabel = (s) => (s && s.cls && SEC_CLS[s.cls] ? `${SEC_CLS[s.cls]}-${pad2(s.cn || s.no)}` : 'S-' + pad2(s ? s.no : 0));
export const secShort = (s) => (s && s.cls && SEC_CLS[s.cls] ? `${s.cls === 3 ? 'D' : SEC_CLS[s.cls]}${s.cn || s.no}` : 'S' + (s ? s.no : 0));   // na ekran radia
export const SECTOR_STATUS = ['Do przeszukania', 'Do ponownego', 'Przeszukany', 'Nad wodą', 'Dron / śmigłowiec', 'Zakaz wejścia', 'W trakcie'];
export const SOS_REASON = ['Przycisk w aplikacji', 'Przycisk na radiu', 'Brak ruchu'];
/* karta zadania: rodzaj przeszukania i warunki w raporcie po powrocie */
export const TASK_KIND = ['Szybkie (hasty)', 'Szczegółowe', 'Wzdłuż linii', 'Punkt / obiekt'];
export const DEBRIEF_COND = ['Dobre', 'Średnie', 'Słabe'];
/* zespoły: rodzaj (ikona u dowódcy) */
export const TEAM_TYPE = ['Pieszy', 'Pies', 'Dron', 'Quad', 'Konny', 'Łódź', 'Inny', 'Szybka trójka', 'Tyraliera', 'Pies tropiący', 'Pies rewirowy'];   // 7–10 od 4.12.2026 (starsze aplikacje pokażą pusty rodzaj)
/* stan osoby odnalezionej — dwa górne bity pola ref w meldunku ODNALEZIONO (dolne 6 bitów: numer sektora) */
export const FOUND_STATE = ['', 'przytomna', 'nieprzytomna / pilna pomoc', 'brak funkcji życiowych'];
export const FOUND_LETTER = ['!', 'P', 'N', 'Z'];
/* punkty akcji z promieniem (ramka PUNKT) */
export const POINT_KIND = ['Sztab', 'Dom zaginionego', 'Pustostan / budynek', 'Punkt koncentracji', 'Lądowisko LPR', 'Zagrożenie', 'Punkt wywiadu', 'Inny', 'Cel do sprawdzenia'];   // 8 od 13.12.2026 (radia nie rysują punktów — bez zmian w firmware)
export const POINT_DEL = 255;
export const PERSONS_MAX = 60; // ile osób może prowadzić jeden nawigator (tyraliera); powyżej 15 liczba idzie w 5. polu HELLO
export const MAX_ID = 250; // 0 = dowódca, 1–250 ratownicy, 255 = wszyscy

/* pozycja względem bazy akcji: 1e-5° na jednostkę, int24 (±0,83°) */
const RES = 1e-5;
const I24 = 0x7fffff;
export const toDelta = (v, base) => Math.max(-I24, Math.min(I24, Math.round((v - base) / RES)));
export const fromDelta = (d, base) => +(base + d * RES).toFixed(6);
export const inRange = (lat, lon, base) => Math.abs(lat - base.lat) < 0.83 && Math.abs(lon - base.lon) < 0.83;

class W {
  constructor() { this.b = []; }
  u8(v) { this.b.push(v & 255); return this; }
  u16(v) { return this.u8(v).u8(v >> 8); }
  i16(v) { return this.u16(v < 0 ? v + 0x10000 : v); }
  i24(v) { const x = v < 0 ? v + 0x1000000 : v; return this.u8(x).u8(x >> 8).u8(x >> 16); }
  i32(v) { const x = v >>> 0; return this.u8(x).u8(x >> 8).u8(x >> 16).u8(x >>> 24); }
  bytes(a) { for (const x of a) this.u8(x); return this; }
  done() { return Uint8Array.from(this.b); }
}
class Rd {
  constructor(b) { this.b = b; this.i = 0; }
  left() { return this.b.length - this.i; }
  need(n) { if (this.left() < n) throw new Error('ramka za krótka'); }
  u8() { this.need(1); return this.b[this.i++]; }
  u16() { const a = this.u8(); return a | (this.u8() << 8); }
  i16() { const v = this.u16(); return v > 0x7fff ? v - 0x10000 : v; }
  i24() { this.need(3); const v = this.b[this.i] | (this.b[this.i + 1] << 8) | (this.b[this.i + 2] << 16); this.i += 3; return v > I24 ? v - 0x1000000 : v; }
  i32() { this.need(4); const v = this.b[this.i] | (this.b[this.i + 1] << 8) | (this.b[this.i + 2] << 16) | (this.b[this.i + 3] << 24); this.i += 4; return v; }
  rest() { const r = this.b.slice(this.i); this.i = this.b.length; return r; }
}
const te = new TextEncoder(), td = new TextDecoder();
/* tekst meldunku: maks. 12 bajtów UTF-8, bez ucinania znaku w połowie */
export function cutText(s, max = 12) {
  let out = '';
  for (const ch of String(s || '')) { if (te.encode(out + ch).length > max) break; out += ch; }
  return out;
}
const pos = (w, f, base) => w.i24(toDelta(f.lat, base.lat)).i24(toDelta(f.lon, base.lon));

/* f = {type, id, seq, ...pola}; base = {lat, lon} (punkt bazowy akcji; AKCJA go nie potrzebuje) */
export function encode(f, base) {
  const w = new W().u8(f.type).u8(f.id).u16(f.seq & 0xffff);
  switch (f.type) {
    case T.POS:
      pos(w, f, base).i16(Math.round(f.alt || 0)).u8(f.acc == null ? 255 : Math.min(254, Math.round(f.acc)))
        .u8((Math.min(100, Math.max(0, Math.round(f.bat ?? 0))) & 127) | (f.charging ? 128 : 0))
        .u8(f.flags || 0).u8(f.sector || 0)
        // bajt dodatkowy (opcjonalny): bateria TELEFONU 0–100 (127 = nieznana), bit 7 = pole bat pochodzi z radia
        .u8(((f.pbat == null ? 127 : Math.min(100, Math.max(0, Math.round(f.pbat)))) & 127) | (f.batRadio ? 128 : 0));
        // drugi bajt dodatkowy (5.12.2026, tylko gdy jest f.sig): zasięg internetu w telefonie — bity 0–2 kreski 0–4 (7 = nieznane), bity 3–4 rodzaj: 0 nieznany, 1 brak sieci, 2 komórkowa, 3 Wi-Fi
      if (f.sig) w.u8(((f.sig.b == null ? 7 : Math.min(4, f.sig.b)) & 7) | ((f.sig.k & 3) << 3));   // tylko ramki przez internet (NET_ONLY) — radio nie dostaje dodatkowego bajtu
      break;
    case T.REPORT: pos(w, f, base).u8(f.code).u8(f.ref || 0).bytes(te.encode(cutText(f.text))); break;
    case T.ACK: w.u8(f.ackId).u16(f.ackSeq); break;
    case T.APEL: w.u8(f.apel); break;
    case T.APEL_REPLY: w.u8(f.apel); pos(w, f, base).u8(f.bat ?? 0); break;
    case T.SOS: pos(w, f, base).u8(f.reason || 0); break;
    case T.SOS_END: w.u8(f.target ?? f.id); break;
    case T.SECTOR: {
      const pts = (f.points || []).slice(0, SEC_MAX);
      w.u8(f.no).u8(f.team || 0).u8(pts.length); // bajt 5: numer zespołu (0 = nieprzydzielony); w protokole 0.1 była tu maska ratowników
      for (const p of pts) w.i16(Math.round((p.lon - base.lon) * 111320 * Math.cos(base.lat * Math.PI / 180) / 5)).i16(Math.round((p.lat - base.lat) * 111320 / 5));
      if (f.cls && pts.length) w.u8(f.cls).u8(f.cn || 0);   // 14.12.2026: rodzaj i numer w rodzaju (A-01, Q-02…) — stare radia ignorują dwa bajty na końcu
      break;
    }
    case T.SECTOR_STATUS: w.u8(f.no).u8(f.status).u8(f.pct || 0); break;
    /* ZADANIE (≤ 27 B): sektor, rodzaj, priorytet, godzina powrotu (255 = brak), cel do 18 B */
    case T.TASK: w.u8(f.no).u8(f.kind || 0).u8(f.prio || 2).u8(f.dueH ?? 255).u8(f.dueM ?? 0).bytes(te.encode(cutText(f.goal, 18))); break;
    /* RAPORT PO POWROCIE (≤ 21 B): sektor, przeszukane %, warunki, liczba znalezisk, uwagi do 12 B */
    case T.DEBRIEF: w.u8(f.no).u8(Math.min(100, f.pct || 0)).u8(f.cond || 0).u8(Math.min(255, f.clues || 0)).bytes(te.encode(cutText(f.text))); break;
    /* DRON (14 B, dowódca): nr drona, pozycja, wysokość nad startem (m), prędkość (0,5 m/s) */
    case T.DRONE: w.u8(f.no); pos(w, f, base).i16(Math.round(f.h || 0)).u8(Math.min(255, Math.round((f.spd || 0) * 2))); break;
    /* ZESPÓŁ (≤ 27 B, dowódca): nr, rodzaj, nawigator, liczba ratowników z radiem k ≤ 8, ich numery, nazwa (reszta, ≤ 11 B) */
    case T.TEAM: { const ids = (f.ids || []).slice(0, 8); w.u8(f.no).u8(f.kind || 0).u8(f.nav || 0).u8(ids.length).bytes(ids).bytes(te.encode(cutText(f.name, 19 - ids.length))); break; }
    /* PRZEDSTAWIENIE (≤ 20 B, ratownik): zespół, flagi, znacznik urządzenia (wykrywanie dwóch radiów z tym samym numerem), kryptonim ≤ 12 B */
    // 21.12.2026: nawigator przed zatwierdzeniem dokłada dane do raportu: kryptonim␟imię i nazwisko␟telefon␟jednostka; liczba osób w zespole w bitach 4–7 flag
    case T.HELLO: w.u8(f.team || 0).u8(((f.flags || 0) & 15) | ((Math.min(15, Math.max(0, f.persons | 0))) << 4)).u16(f.tag || 0)
      .bytes(te.encode(cutText(f.name) + (f.full ? '\x1f' + cutText(f.full, 32) + '\x1f' + cutText(String(f.phone || '').replace(/[^\d+]/g, ''), 12) + '\x1f' + cutText(f.unit || '', 20) + ((f.persons | 0) > 15 ? '\x1f' + Math.min(PERSONS_MAX, f.persons | 0) : '') : ''))); break;
    /* PUNKT (≤ 26 B, dowódca): nr, rodzaj (255 = usuń), pozycja, promień w m (0 = bez okręgu), nazwa ≤ 12 B */
    case T.APPROVE: w.u8(f.target).u16(f.tag || 0).u16(f.code || 0).u8(f.ok ? 1 : 0); break;
    case T.POINT: w.u8(f.no).u8(f.kind ?? 7); pos(w, f, base).u16(Math.min(65535, Math.round(f.radius || 0))).bytes(te.encode(cutText(f.name))); break;
    /* NADAJ (6.12.2026, dowódca → zastępca): numer zastępcy, maska uprawnień u16 (0 = odebrana rola) */
    case T.GRANT: w.u8(f.target).u16(f.perms || 0); break;
    /* POLECENIE ZASTĘPCY (6.12.2026, zastępca → dowódca): kod polecenia i dane; dowódca sprawdza uprawnienia i wykonuje jako nr 0 */
    case T.CMDREQ: {
      w.u8(f.op);
      if (f.op === 1) w.u8(f.who);                                  // zatwierdź ratownika (who: nie id — id to nadawca)
      else if (f.op === 2) w.u8(f.no).u8(f.team || 0);              // przydział zespołu do sektora
      else if (f.op === 3) w.u8(f.no).u8(f.status);                 // status sektora
      else if (f.op === 4) w.u8(f.no).u8(f.kind || 0).u8(f.prio || 2).u8(f.dueH ?? 255).u8(f.dueM ?? 0).bytes(te.encode(cutText(f.goal, 18)));   // zadanie
      else if (f.op === 5) w.bytes(te.encode(cutText(f.text, 60)));  // wiadomość do wszystkich
      else if (f.op === 7) { const pts = (f.points || []).slice(0, SEC_MAX); w.u8(pts.length); for (const p of pts) w.i16(Math.round((p.lon - base.lon) * 111320 * Math.cos(base.lat * Math.PI / 180) / 5)).i16(Math.round((p.lat - base.lat) * 111320 / 5)); }   // projekt sektora
      else if (f.op === 8) w.u8(f.bit);                              // prośba o uprawnienie
      else if (f.op === 9) w.u8(f.who);                              // usuń osobę z akcji
      else if (f.op === 10) w.u8(f.preset ? 1 : 0);                  // tryb SF9 (1) / SF6 (0)
      break;                                                         // 6 = apel, 11 = koniec akcji (bez danych)
    }
    /* NAZWA AKCJI (≤ 30 B, dowódca, 5.12.2026; numer akcji od 6.12.2026): numer akcji u16, nazwa do 24 B UTF-8 — przy zmianie nazwy, ogłoszeniu akcji i zatwierdzeniu ratownika */
    case T.NAME: w.u16(f.action || 0).bytes(te.encode(cutText(f.name, 24))); break;   // 6.12.2026: numer akcji — nazwa nie trafia do innej akcji
    /* PRZEŁĄCZ PRESET (6 B, dowódca, firmware 0.10.0 / RPT 0.4.0): 0 = SF6 (sieć), 1 = SF9 (869,432 MHz · BW 62,5 · SF9 · CR 4/5); za ile sekund (wszyscy razem) */
    case T.PRESET: w.u8(f.preset ? 1 : 0).u8(Math.max(1, Math.min(60, f.delay ?? 10))); break;
    /* PING (7 B, dowódca, 5.12.2026): do kogo (255 = wszyscy w akcji), numer pingu. Odpowiada SAMO RADIO ratownika (firmware 0.8.0), nie aplikacja */
    case T.PING: w.u8(f.target).u16(f.nonce & 0xffff); break;
    /* PONG (8 B, radio ratownika): numer pingu, SNR pingu w radiu ratownika (×4, ze znakiem), bateria radia % */
    case T.PONG: w.u16(f.nonce & 0xffff).u8((Math.round((f.snr ?? 0) * 4) + 256) & 255).u8(f.bat ?? 0); if (f.preset != null) w.u8(f.preset); break;
    case T.ACTION:
      w.u16(f.action).i32(Math.round(f.baseLat * 1e6)).i32(Math.round(f.baseLon * 1e6)).u8(f.interval || 60).u8(f.flags || 0).u16(0);
      break;
    default: throw new Error('nieznany typ ramki ' + f.type);
  }
  return w.done();
}

export function decode(bytes, base) {
  const r = new Rd(bytes);
  const f = { type: r.u8(), id: r.u8(), seq: r.u16() };
  const rpos = () => { const dl = r.i24(), dn = r.i24(); if (base) { f.lat = fromDelta(dl, base.lat); f.lon = fromDelta(dn, base.lon); } f.dLat = dl; f.dLon = dn; };
  switch (f.type) {
    case T.POS: {
      rpos(); f.alt = r.i16(); const acc = r.u8(); f.acc = acc === 255 ? null : acc;
      const b = r.u8(); f.bat = b & 127; f.charging = !!(b & 128); f.flags = r.u8(); f.sector = r.u8();
      if (r.left()) { const pb = r.u8(); f.pbat = (pb & 127) === 127 ? null : pb & 127; f.batRadio = !!(pb & 128); }   // starsze aplikacje i samo radio: brak bajtu
      if (r.left()) { const sg = r.u8(); f.sig = { b: (sg & 7) === 7 ? null : sg & 7, k: (sg >> 3) & 3 }; }
      break;
    }
    case T.REPORT: rpos(); f.code = r.u8(); f.ref = r.u8(); f.text = td.decode(r.rest()); break;
    case T.ACK: f.ackId = r.u8(); f.ackSeq = r.u16(); break;
    case T.APEL: f.apel = r.u8(); break;
    case T.APEL_REPLY: f.apel = r.u8(); rpos(); f.bat = r.u8(); break;
    case T.SOS: rpos(); f.reason = r.u8(); break;
    case T.SOS_END: f.target = r.left() ? r.u8() : f.id; break;
    case T.SECTOR: {
      f.no = r.u8(); f.team = r.u8(); const n = r.u8(); f.points = [];
      for (let k = 0; k < n; k++) {
        const e = r.i16() * 5, nn = r.i16() * 5;
        if (base) f.points.push({ lat: +(base.lat + nn / 111320).toFixed(6), lon: +(base.lon + e / (111320 * Math.cos(base.lat * Math.PI / 180))).toFixed(6) });
      }
      if (r.left() >= 2) { f.cls = r.u8(); f.cn = r.u8(); }
      break;
    }
    case T.SECTOR_STATUS: f.no = r.u8(); f.status = r.u8(); f.pct = r.u8(); break;
    case T.TASK: { f.no = r.u8(); f.kind = r.u8(); f.prio = r.u8(); const h = r.u8(), m = r.u8(); f.dueH = h === 255 ? null : h; f.dueM = h === 255 ? null : m; f.goal = td.decode(r.rest()); break; }
    case T.DEBRIEF: f.no = r.u8(); f.pct = r.u8(); f.cond = r.u8(); f.clues = r.u8(); f.text = td.decode(r.rest()); break;
    case T.DRONE: f.no = r.u8(); rpos(); f.h = r.i16(); f.spd = r.u8() / 2; break;
    case T.TEAM: { f.no = r.u8(); f.kind = r.u8(); f.nav = r.u8(); const k = Math.min(8, r.u8()); f.ids = []; for (let i = 0; i < k; i++) f.ids.push(r.u8()); f.name = td.decode(r.rest()); break; }
    case T.HELLO: { f.team = r.u8(); const fl = r.u8(); f.flags = fl & 15; f.persons = fl >> 4; f.tag = r.u16(); const p = td.decode(r.rest()).split('\x1f'); f.name = p[0]; if (p.length > 1) { f.full = p[1] || ''; f.phone = p[2] || ''; f.unit = p[3] || ''; const pn = parseInt(p[4], 10); if (pn > 0) f.persons = Math.min(PERSONS_MAX, pn); } break; }
    case T.APPROVE: f.target = r.u8(); f.tag = r.u16(); f.code = r.u16(); f.ok = !!r.u8(); break;
    case T.POINT: f.no = r.u8(); f.kind = r.u8(); rpos(); f.radius = r.u16(); f.name = td.decode(r.rest()); break;
    case T.GRANT: f.target = r.u8(); f.perms = r.u16(); break;
    case T.CMDREQ: {
      f.op = r.u8();
      if (f.op === 1) f.who = r.u8();
      else if (f.op === 2) { f.no = r.u8(); f.team = r.u8(); }
      else if (f.op === 3) { f.no = r.u8(); f.status = r.u8(); }
      else if (f.op === 4) { f.no = r.u8(); f.kind = r.u8(); f.prio = r.u8(); const h = r.u8(), m = r.u8(); f.dueH = h === 255 ? null : h; f.dueM = m; f.goal = td.decode(r.rest()); }
      else if (f.op === 5) f.text = td.decode(r.rest());
      else if (f.op === 7) { const n = r.u8(); f.points = []; for (let k = 0; k < n; k++) { const e = r.i16() * 5, nn = r.i16() * 5; if (base) f.points.push({ lat: +(base.lat + nn / 111320).toFixed(6), lon: +(base.lon + e / (111320 * Math.cos(base.lat * Math.PI / 180))).toFixed(6) }); } }
      else if (f.op === 8) f.bit = r.u8();
      else if (f.op === 9) f.who = r.u8();
      else if (f.op === 10) f.preset = r.u8();
      break;
    }
    case T.NAME: f.action = r.u16(); f.name = td.decode(r.rest()); break;
    case T.PRESET: f.preset = r.u8(); f.delay = r.left() ? r.u8() : 10; break;
    case T.PING: f.target = r.u8(); f.nonce = r.u16(); break;
    case T.PONG: { f.nonce = r.u16(); const q = r.u8(); f.snr = (q > 127 ? q - 256 : q) / 4; f.bat = r.u8(); f.preset = r.left() ? r.u8() : null; break; }   // preset: firmware 0.10.0+
    case T.ACTION: f.action = r.u16(); f.baseLat = r.i32() / 1e6; f.baseLon = r.i32() / 1e6; f.interval = r.u8(); f.flags = r.u8(); r.u16(); break;
    default: throw new Error('nieznany typ ramki ' + f.type);
  }
  return f;
}

/* flagi */
export const POS_FLAG = { MOVING: 1, IN_SECTOR: 2, SOS: 4, RADIO_GPS: 8, NET_ONLY: 16 };   // NET_ONLY: częsta pozycja tylko przez internet — dowódca nie przekazuje jej do radia
export const ACTION_FLAG = { ACTIVE: 1, END: 2, NET_BEAT: 4, SF9: 8 };   // SF9: baza jest w trybie awaryjnym SF9 (telefony ratowników przestawiają swoje radia)   // NET_BEAT: puls dowódcy tylko przez internet (co 30 s) — most nie przekazuje go do radia

/* ---------- radio: GRP_DATA ---------- */
/* typy danych MeshCore dla ramek MeSAR: FF50–FF5F (zakres testowy FF00–FFFF; kanał jest prywatny, więc zbieżność z inną aplikacją nic nie psuje) */
export const DATA_TYPE = 0xff50;
export const isDataType = (t) => (t & 0xfff0) === DATA_TYPE;
/* GRP_DATA nie ma znacznika czasu, a szyfr MeshCore nie ma losowego elementu: ponowienie tej samej ramki byłoby bajt w bajt
 * takie samo i sieć odrzuciłaby je jako duplikat (repeatery pamiętają 160 ostatnich pakietów, bez limitu czasu).
 * Numer próby 0–63: dolne 4 bity typu danych + bity 6–7 bajtu typu ramki (typy kończą się na 0x3F). */
export const airType = (n) => DATA_TYPE | (n & 15);
export const withTry = (bytes, n) => { const b = Uint8Array.from(bytes); b[0] = (b[0] & 0x3f) | (((n >> 4) & 3) << 6); return b; };
export const stripTry = (bytes) => { const b = Uint8Array.from(bytes); b[0] &= 0x3f; return b; };
/* tekst wewnętrzny „§…” ↔ bajty w eterze (typ danych do wysyłki: airType(n)) */
export const toAir = (text, tryNo = 0) => withTry(unb64u(text.slice(PREFIX.length)), tryNo);
export const fromAir = (bytes) => PREFIX + b64u(stripTry(bytes));

/* ---------- format tekstowy (wewnątrz aplikacji i przez internet) ---------- */
export const PREFIX = '§';
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export function b64u(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    if (i + 1 < bytes.length) s += B64[(n >> 6) & 63];
    if (i + 2 < bytes.length) s += B64[n & 63];
  }
  return s;
}
export function unb64u(s) {
  const out = [];
  let bits = 0, acc = 0;
  for (const c of s) {
    const v = B64.indexOf(c);
    if (v < 0) throw new Error('zły znak');
    acc = (acc << 6) | v; bits += 6;
    if (bits >= 8) { bits -= 8; out.push((acc >> bits) & 255); }
  }
  return Uint8Array.from(out);
}
/* maks. narożników sektora w ramce SEKTOR: 10 od 5.12.2026 (było 5); 10 × 4 B + 7 B = 47 B, ok. 65 znaków w kanale.
 * Radio ze starym firmware bierze pierwsze 5 — do wgrania firmware z obsługą 10. */
/* 20.12.2026: 20 narożników (20 × 4 B + 7 B = 87 B w ramce; mieści się w pakiecie MeshCore, jak podpisana ramka AKCJA).
 * Radio z firmware sprzed tej zmiany bierze pierwsze 10 — obrys w radiu jest wtedy ucięty do czasu wgrania nowego firmware. */
export const SEC_MAX = 20;
export const toText = (f, base) => PREFIX + b64u(encode(f, base));
export const isSarText = (s) => typeof s === 'string' && s.startsWith(PREFIX) && s.length > 6;
export const fromText = (s, base) => decode(unb64u(s.slice(PREFIX.length)), base);

/* czas nadawania pakietu LoRa (ms) — do licznika zajętości kanału */
export function airtimeMs(payloadBytes, { sf = 6, bw = 62500, cr = 5, preamble = 16 } = {}) {
  const ts = (2 ** sf) / bw * 1000;
  const de = ts > 16 ? 1 : 0;
  const h = 0;
  const n = 8 + Math.max(Math.ceil((8 * payloadBytes - 4 * sf + 28 + 16 - 20 * h) / (4 * (sf - 2 * de))) * cr, 0);
  return (preamble + 4.25 + n) * ts;
}
