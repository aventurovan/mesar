/* MeSAR — ustawienia radia dowódcy (companion MeshCore) i przekaźnika wozu.
 *
 * Companion (radio podłączone do aplikacji): nazwa, pozycja, GPS, adverty, zegar, telemetria, moc nadawania, restart.
 * Przekaźnik bazy: logowanie hasłem administratora (CMD 26) i polecenia CLI repeatera (wiadomość typu 1).
 *
 * Presetu radia (częstotliwość, pasmo, SF, CR) aplikacja NIE zmienia — ani w companionie, ani w przekaźniku.
 * Preset jest wspólny dla całej sieci i ustawia się go w firmware; zmiana w jednym radiu odcięłaby je od reszty.
 *
 * Hasło przekaźnika wpisuje użytkownik; żyje tylko w pamięci do zamknięcia aplikacji — nie trafia do pamięci telefonu, logów ani dziennika.
 * Zmiennych sar_* companiona (rola, kanał, zespół, czuwak, wóz) pilnuje sama aplikacja — stąd nie da się ich zmienić. */
import { session, S, ask, waitFrame, syncMessages } from './session.js';
import { RESP, PUSH, cmd, parseCustomVars } from './protocol.js';
import { C } from './carlink.js';
import { Emitter, hex, sleep } from './util.js';

export const rcfg = new Emitter(); // zdarzenie: change
const changed = () => rcfg.emit('change');
const keyB = (pk) => Uint8Array.from(pk.match(/../g).map((x) => parseInt(x, 16)));
const need = () => { if (!S.connected) throw new Error('Połącz najpierw radio'); };
const okFrame = async (bytes, err, ms = 4000) => { const r = await ask(bytes, [RESP.OK, RESP.ERR], ms); if (r[0] !== RESP.OK) throw new Error(err); };

/* ================= companion ================= */
export const RC = { vars: null, time: null, timeAt: 0, readAt: 0, busy: '' };

/* odśwież SELF_INFO (nazwa, pozycja, moc, polityki) — radio odsyła je na powitanie */
const refreshSelf = () => ask(cmd.appStart('MeSAR'), [RESP.SELF_INFO], 4000).catch(() => null);

export async function readCompanion() {
  need();
  RC.busy = 'Czytam ustawienia radia…'; changed();
  try {
    await refreshSelf();
    const v = await ask(cmd.customVars(), [RESP.CUSTOM_VARS, RESP.ERR], 3000).catch(() => null);
    RC.vars = v && v[0] === RESP.CUSTOM_VARS ? parseCustomVars(v) : {};
    const t = await ask(cmd.getTime(), [RESP.CURR_TIME, RESP.ERR], 3000).catch(() => null);
    if (t && t[0] === RESP.CURR_TIME && t.length >= 5) { RC.time = new DataView(t.buffer, t.byteOffset).getUint32(1, true); RC.timeAt = Date.now(); }
    RC.readAt = Date.now();
  } finally { RC.busy = ''; changed(); }
}
/* o ile sekund zegar radia różni się od telefonu (+ = radio do przodu) */
export const clockDrift = () => (RC.time ? RC.time - Math.floor(RC.timeAt / 1000) : null);

export async function setName(name) {
  need();
  name = String(name || '').trim();
  if (!name) throw new Error('Podaj nazwę radia');
  if (new TextEncoder().encode(name).length > 31) throw new Error('Nazwa za długa (najwyżej 31 bajtów)');
  await okFrame(cmd.setName(name), 'Radio odrzuciło nazwę');
  await refreshSelf(); changed();
}
export async function setPosition(lat, lon) {
  need();
  lat = Number(lat); lon = Number(lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new Error('Nieprawidłowe współrzędne');
  await okFrame(cmd.setLatLon(lat, lon), 'Radio odrzuciło pozycję');
  await refreshSelf(); changed();
}
export async function setTxPower(dbm) {
  need();
  dbm = Math.round(Number(dbm));
  const max = S.self ? S.self.txMax : 22;
  if (!Number.isFinite(dbm) || dbm < -9 || dbm > max) throw new Error(`Moc: od -9 do ${max} dBm`);
  await okFrame(cmd.setTxPower(dbm), 'Radio odrzuciło moc nadawania');
  await refreshSelf(); changed();
}
/* pozostałe parametry: bierzemy bieżące z SELF_INFO i podmieniamy tylko to, co w „patch” */
export function otherParams() {
  const s = S.self || {}, t = s.telemetryModes || 0;
  return { manualAdd: s.manualAdd ? 1 : 0, telBase: t & 3, telLoc: (t >> 2) & 3, telEnv: (t >> 4) & 3, advLoc: s.advertLocPolicy || 0, multiAcks: s.multiAcks ? 1 : 0 };
}
export async function setOther(patch) {
  need();
  if (!S.self) throw new Error('Radio nie podało jeszcze ustawień');
  await okFrame(cmd.setOther({ ...otherParams(), ...patch }), 'Radio odrzuciło ustawienie');
  await refreshSelf(); changed();
}
/* zmienne własne firmware (gps, gps_interval, czujniki); sar_* są zastrzeżone dla aplikacji */
export async function setVar(name, value) {
  need();
  name = String(name || '').trim(); value = String(value ?? '').trim();
  if (!/^[a-z0-9_.]{1,24}$/i.test(name)) throw new Error('Nieprawidłowa nazwa zmiennej');
  if (/^sar_/i.test(name)) throw new Error('Zmienne sar_* ustawia sama aplikacja');
  if (!value || /[:,]/.test(value)) throw new Error('Nieprawidłowa wartość');
  await okFrame(cmd.setVar(name, value), 'Radio nie przyjęło wartości (firmware nie zna tej zmiennej albo wartość jest spoza zakresu)');
  const v = await ask(cmd.customVars(), [RESP.CUSTOM_VARS, RESP.ERR], 3000).catch(() => null);
  if (v && v[0] === RESP.CUSTOM_VARS) RC.vars = parseCustomVars(v);
  changed();
}
export async function sendAdvert(flood) { need(); await okFrame(cmd.advert(flood), 'Radio nie wysłało advertu'); }
export async function syncClock() {
  need();
  const r = await ask(cmd.setTime(), [RESP.OK, RESP.ERR], 3000);
  if (r[0] !== RESP.OK) throw new Error('Zegar radia jest do przodu — MeshCore nie cofa czasu. Zrestartuj radio i ustaw czas ponownie.');
  const t = await ask(cmd.getTime(), [RESP.CURR_TIME, RESP.ERR], 3000).catch(() => null);
  if (t && t[0] === RESP.CURR_TIME) { RC.time = new DataView(t.buffer, t.byteOffset).getUint32(1, true); RC.timeAt = Date.now(); }
  changed();
}
/* restart radia — odpowiedzi nie będzie, połączenie zerwie się samo */
export async function rebootCompanion() { need(); try { await ask(cmd.reboot(), [RESP.OK, RESP.ERR], 1500); } catch { /* radio już się restartuje */ } }

/* ================= przekaźnik bazy ================= */
/* pola odczytywane i ustawiane poleceniami CLI (get/set); preset radia celowo pominięty */
export const RPT_FIELDS = [
  ['name', 'Nazwa'], ['lat', 'Szerokość'], ['lon', 'Długość'], ['advert.loc', 'Pozycja w advercie'],
  ['advert.interval', 'Advert lokalny (min)'], ['flood.advert.interval', 'Advert flood (h)'],
  ['repeat', 'Przekazywanie'], ['flood.max', 'Najwięcej hopów flood'], ['tx', 'Moc nadawania (dBm)'],
];
const FIELD_OK = {
  name: (v) => v.length >= 1 && new TextEncoder().encode(v).length <= 31,
  lat: (v) => /^-?\d{1,2}(\.\d+)?$/.test(v) && Math.abs(+v) <= 90,
  lon: (v) => /^-?\d{1,3}(\.\d+)?$/.test(v) && Math.abs(+v) <= 180,
  'advert.loc': (v) => ['none', 'share', 'prefs'].includes(v),
  'advert.interval': (v) => /^\d{1,3}$/.test(v) && +v <= 240,
  'flood.advert.interval': (v) => /^\d{1,3}$/.test(v) && (+v === 0 || (+v >= 3 && +v <= 168)),
  repeat: (v) => v === 'on' || v === 'off',
  'flood.max': (v) => /^\d{1,2}$/.test(v) && +v <= 64,
  tx: (v) => /^-?\d{1,2}$/.test(v) && +v >= -9 && +v <= 30,
};
/* polecenia, których aplikacja nie wyśle: preset radia i klucz prywatny */
const BLOCKED = /^\s*(set\s+(radio|freq|extra\.sf|prv\.key)\b|tempradio\b|get\s+prv\.key\b)/i;
export const cliBlocked = (c) => BLOCKED.test(String(c || ''));
/* w podglądzie poleceń nie pokazujemy haseł ani klucza kanału */
const SECRET = /^\s*(password\s+|set\s+(guest|ro)\.password\s+|sar\s+channel\s+)/i;
const masked = (c) => (SECRET.test(c) ? c.match(SECRET)[0] + '•••' : c);

export const RP = { pk: null, loggedIn: 0, admin: false, vals: {}, sar: '', gps: '', ver: '', clock: '', readAt: 0, busy: '', log: [] };
let pw = null; // hasło administratora — tylko w pamięci
const rptPk = () => { if (!C.rpt) throw new Error('Wybierz najpierw przekaźnik bazy'); return C.rpt.pk; };
function resetRp() { Object.assign(RP, { pk: null, loggedIn: 0, admin: false, vals: {}, sar: '', gps: '', ver: '', clock: '', readAt: 0, busy: '' }); RP.log.length = 0; }
export function logoutRpt() { pw = null; resetRp(); changed(); }
session.on('change', () => { if (!S.connected && RP.loggedIn) { RP.loggedIn = 0; changed(); } }); // po zerwaniu połączenia z radiem sesja z przekaźnikiem przepada
const addLog = (dir, text) => { RP.log.push({ dir, text, ts: Date.now() }); if (RP.log.length > 60) RP.log.splice(0, RP.log.length - 60); };

async function loginOnce(pk, password, ms) {
  const done = waitFrame((b) => (b[0] === PUSH.LOGIN_SUCCESS || b[0] === PUSH.LOGIN_FAIL) && hex(b.subarray(2, 8)) === pk.slice(0, 12), ms);
  const r = await ask(cmd.login(keyB(pk), password), [RESP.SENT, RESP.ERR], 5000).catch((e) => { done.cancel(); throw e; });
  if (r[0] !== RESP.SENT) { done.cancel(); throw new Error('Radio nie zna tego przekaźnika — dodaj go do kontaktów radia'); }
  try { return await done; } catch { return null; }
}
/* logowanie: najpierw zapamiętaną trasą, a gdy przekaźnik nie odpowie — floodem (kasujemy trasę, radio ustali nową) */
export async function loginRpt(password) {
  need();
  const pk = rptPk();
  password = String(password ?? '');
  if (!password) throw new Error('Wpisz hasło administratora przekaźnika');
  if (RP.pk !== pk) resetRp();
  RP.pk = pk; RP.busy = 'Loguję do przekaźnika…'; changed();
  try {
    let b = await loginOnce(pk, password, 12000);
    if (!b) {
      RP.busy = 'Brak odpowiedzi — szukam trasy (flood)…'; changed();
      await ask(cmd.resetPath(keyB(pk)), [RESP.OK, RESP.ERR], 3000).catch(() => null);
      b = await loginOnce(pk, password, 30000);
    }
    if (!b) throw new Error('Przekaźnik nie odpowiedział');
    if (b[0] !== PUSH.LOGIN_SUCCESS) throw new Error('Nieprawidłowe hasło');
    RP.loggedIn = Date.now(); RP.admin = (b[1] & 1) === 1; pw = password;
    if (!RP.admin) throw new Error('Zalogowano jako gość — do zmiany ustawień potrzebne jest hasło administratora');
  } finally { RP.busy = ''; changed(); }
}

/* --- CLI: pytania do przekaźnika idą po kolei; odpowiedź nie niesie polecenia, więc przypisujemy ją pierwszemu czekającemu --- */
const waiters = [];
let chain = Promise.resolve(), late = { n: 0, until: 0 };
session.on('cli', ({ prefix, text }) => {
  if (!RP.pk || !RP.pk.startsWith(prefix)) return;
  if (waiters.length) waiters.shift()(text);
  else if (late.n > 0) late.n--; // spóźniona odpowiedź na pytanie, które już się przeterminowało
  else { addLog('in', text); changed(); }
});
async function cliSend(pk, command) {
  const r = await ask(cmd.cli(keyB(pk.slice(0, 12)), command), [RESP.SENT, RESP.ERR], 5000);
  if (r[0] !== RESP.SENT) throw new Error('Radio odrzuciło polecenie');
  for (const ms of [3000, 8000, 15000]) setTimeout(() => { if (S.connected) syncMessages(); }, ms); // gdyby radio nie dało znać o odpowiedzi
}
async function askNow(pk, command, ms) {
  while (late.n > 0 && Date.now() < late.until) await sleep(250);
  late.n = 0;
  return new Promise((resolve, reject) => {
    let done = false;
    const fn = (text) => { if (!done) { done = true; clearTimeout(t); resolve(text); } };
    const t = setTimeout(() => { done = true; const i = waiters.indexOf(fn); if (i >= 0) waiters.splice(i, 1); late = { n: late.n + 1, until: Date.now() + 12000 }; reject(new Error('Przekaźnik nie odpowiedział')); }, ms);
    waiters.push(fn);
    cliSend(pk, command).catch((e) => { done = true; clearTimeout(t); const i = waiters.indexOf(fn); if (i >= 0) waiters.splice(i, 1); reject(e); });
  });
}
function cliAsk(command, ms = 20000) {
  need();
  const pk = rptPk();
  if (!RP.loggedIn || RP.pk !== pk) return Promise.reject(new Error('Zaloguj się najpierw do przekaźnika'));
  if (cliBlocked(command)) return Promise.reject(new Error('Presetu radia i klucza przekaźnika aplikacja nie zmienia'));
  const p = chain.then(async () => {
    addLog('out', masked(command));
    try { const txt = await askNow(pk, command, ms); addLog('in', SECRET.test(command) ? 'OK' : txt); return txt; }
    catch (e) { addLog('err', e.message); throw e; }
  });
  chain = p.catch(() => {});
  return p;
}
const val = (txt) => String(txt || '').replace(/^>\s*/, '').trim();

/* odczyt ustawień przekaźnika (kilkanaście krótkich pytań — najlepiej przed akcją, nie w jej trakcie) */
export async function readRpt() {
  const steps = [...RPT_FIELDS.map(([k]) => ['get ' + k, (t) => { RP.vals[k] = val(t); }]),
    ['gps', (t) => { RP.gps = val(t); }], ['clock', (t) => { RP.clock = val(t); }], ['ver', (t) => { RP.ver = val(t); }], ['sar', (t) => { RP.sar = val(t); }]];
  let fails = 0;
  try {
    for (let i = 0; i < steps.length; i++) {
      RP.busy = `Czytam ustawienia przekaźnika ${i + 1}/${steps.length}…`; changed();
      try { steps[i][1](await cliAsk(steps[i][0])); fails = 0; }
      catch (e) { if (++fails >= 2 || /Zaloguj|Połącz|Wybierz/.test(e.message)) throw e; }
    }
    RP.readAt = Date.now();
  } finally { RP.busy = ''; changed(); }
}
export async function setRptField(key, value) {
  value = String(value ?? '').trim();
  if (!FIELD_OK[key]) throw new Error('Tego ustawienia aplikacja nie zmienia');
  if (!FIELD_OK[key](value)) throw new Error('Nieprawidłowa wartość: ' + (RPT_FIELDS.find(([k]) => k === key) || [key, key])[1]);
  RP.busy = 'Zapisuję w przekaźniku…'; changed();
  try {
    const r = val(await cliAsk(`set ${key} ${value}`));
    if (!/^ok/i.test(r)) throw new Error('Przekaźnik: ' + r);
    RP.vals[key] = value;
  } finally { RP.busy = ''; changed(); }
}
/* polecenia z przycisków i pole „inne polecenie” */
export async function rptCmd(command) {
  command = String(command || '').trim();
  if (!command) throw new Error('Wpisz polecenie');
  RP.busy = 'Wysyłam do przekaźnika…'; changed();
  try {
    const r = val(await cliAsk(command));
    if (/^sar\b/i.test(command) && !/^sar\s+channel/i.test(command)) RP.sar = /^sar\s*$/i.test(command) ? r : val(await cliAsk('sar').catch(() => RP.sar));
    if (/^gps\b/i.test(command)) RP.gps = /^gps\s*$/i.test(command) ? r : val(await cliAsk('gps').catch(() => RP.gps));
    if (/^clock\b/i.test(command)) RP.clock = r.replace(/^OK - clock set:\s*/i, '');
    return r;
  } finally { RP.busy = ''; changed(); }
}
/* restart przekaźnika — odpowiedź zwykle nie zdąży wrócić */
export async function rebootRpt() {
  need();
  const pk = rptPk();
  if (!RP.loggedIn || RP.pk !== pk) throw new Error('Zaloguj się najpierw do przekaźnika');
  addLog('out', 'reboot');
  await cliSend(pk, 'reboot');
  RP.loggedIn = 0; changed();
}
