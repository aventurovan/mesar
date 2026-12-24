/* MeSAR — interfejs: ratownik (telefon) i dowódca (tablet). Motyw A (noc) / B (dzień), przełączany wg słońca. */
import { ble, connect, connectSerial, connectBaza, bazaStan, bazaRid, setBazaApi, setBazaTunel, disconnect, startScan, stopScan } from './ble.js';
import { ensureChannel, rehandshake } from './session.js';
import { session, S, sendChannel, battPct, channelCfg, setChannelCfg, pushSarVars, setSarVar } from './session.js';
import {
  sar, A, me, pos, setMyPos, setTransport, hasTransport, onText, startAction, joinOffered, navInfo, setNavInfo, endAction, report, setStatus,
  sos, cancelSos, ack, apel, sendSector, deleteSector, sectorStatus, membersList, silentFor, label, roster, setRoster, setMySector, myAirPct,
  broadcast, teamList, teamOf, teamName, teamSectors, nextTeamNo, saveTeam, removeTeam, setTeamStatus, teamStatus, hello, APEL_WAIT, resetLocal, approve, revoke, isApproved, amApproved, autoApprove, setAutoApprove,
  sendDrone, savePoint, removePoint, nextPointNo, sendTask, removeClue, removeMember, renameAction, inboxUnread, inboxSeen, inboxAck, saveTaskDraft, myTask, myClues, debrief, setClueMeta, clues, watchMin, setWatchMin, ackAlarm, activeAlarms, czuwak, czuwakOk, poke, addLog,
} from './sar.js';
import { sigOn, hasCmdKey } from './cmdsig.js';
import { flushQueue, actionKey, raiseAlarm, clearAlarm, logKey, logNeedsAck, logUnacked, ackLog, isNetOnly, netPosIv, setNetPosIv, NETPOS_OPTS, ping, BEAT_OPTS, beatMin, setBeatMin, sigCompat, setSigCompat, PERM, PERM_LABEL, PERM_DEFAULT, ALL_PERMS, can, isDeputy, grantDeputy, deputyOp, approveDraft, rejectDraft, nextSectorNo, nextClsNo } from './sar.js';
import { REPORT, REPORT_LABEL, SECTOR_STATUS, SOS_REASON, CLUE_KINDS, isClue, TASK_KIND, DEBRIEF_COND, cutText, TEAM_TYPE, MAX_ID, PERSONS_MAX, POINT_KIND } from './sarproto.js';
import { FOUND_STATE, FOUND_LETTER, SEC_MAX, T as FT, toText as frameText, SEC_CLS as SEC_KIND, SEC_CLS_TXT, secLabel } from './sarproto.js';
import { PINGR, pingRadios, freezeState, endedId } from './sar.js';
import { rules, setRules, RULES_DEF, setTxGate, setTxRelay, txRelayed, reloadState, bumpSeq, setAutoGate, setSeqSlot } from './sar.js';
import { ZM, zmSetup, zmSync, zmReady, zmKnown, zmDirty, zmNote, zmLive, zmLiveOn, zmPoke, zmIsLocal } from './zmiany.js';
import { questions as wywQuestions, answered as wywAnswered, PLACE_TYPES, placeType, placeTargets, PLACE_SHARE, warnings as wywWarnings, parseKiedy } from './wywiad.js';
import { PROFILES, HINTS, rings, ringInfo, parseOwn, normProfile, RING_PCT, TRANSPORT } from './isrid.js';
import { PLAN_SRC, SRC_TXT as PSRC, effSrc, mesarPlan, zonesOf, suggestCat, urgency, URG_F, URG_TXT, EQUIP, catLabel, theoMove, SPEED_K, MOVE_FRAC, MOVE_MAX_H, lenIn, secType, SEC_TYPE, poaModel, mattson, setOne, blend, sweepW, podCalc, cumPod, bayes, rank, trackLenIn, POD_NEXT, EARLY_H, earlyBoost, SWEEP_W, NOREACT, CLUE, clueUpdate, poaDensity } from './plan.js';
import { WX, wxAttach, wxDetach, wxActive, ensure as wxEnsure, setModel as wxSetModel, meteogram as wxMeteo, alerts as wxAlerts, sample as wxSample, hourIdx as wxHour, MODELS as WX_MODELS, soonAlerts as wxSoon } from './wxmap.js';
import { footprint, hasCam, glDrones, coverPct, drawCam, groundAt, camState } from './dronview.js';
import { drones, DR, connectUsb as droneUsb, connectBle as droneBle, fromServer as dronesFromServer, disconnectDrones, droneName, setDroneName, activeDrones, usbAvailable as droneUsbOk, bleAvailable as droneBleOk, tooHigh } from './drones.js';
import { photos, shrink, putPhoto, sendPhoto, hasPhoto, photoSync, warmPhotos, pendingPhotos, getPhoto } from './photos.js';
import { queueFull, setSyncDemo, fetchFull, syncTick } from './sync.js';
import { compass, COMP, startCompass, myHeading } from './compass.js';
import { steepest, shouldWarn } from './steep.js';
import { ext, EXT, extDevs as extAll, extName, extAdd, extDel, extPoll, extActive as extActAll, osmandUrl, setExtCmd } from './ext.js';
import { plug, PL, plugDevs, plugAdd, plugDel, plugState, plugMac, fmtCode, adsbAlerts, ADSB_LVL } from './plugin.js';
/* trackery spoza radia — bez aparatur DJI (wtyczka Pilot 2 ma własną sekcję w panelu BSP) */
const extDevs = () => extAll().filter((d) => d.kind !== 'dji');
const extActive = (ms) => extActAll(ms).filter((x) => x.kind !== 'dji');
import { outbox, OB, qList, phList as obPhotos, trkPending, count as countOutbox } from './outbox.js';
import { fmtLL, parseGrid, toUTM, fromUTM, COORD_FMTS, corridorSectors, areaHa as areaHaM, lineLen, bearing, sampleLine, profileStats, distM } from './maptools.js';
import { demo, startDemo, stopDemo, DEMO_BASE, show, startShow, stopShow, showStep, SHOW_LEN } from './demo.js';
import { EX, SCENARIOS, startExercise, stopExercise, setPaused, setSpeed, exClock, exElapsed, exEnv, STATE_TXT as EX_STATE, modeTxt as exModeTxt, aar as exAarNow } from './cwiczenie.js';
import { gps, G, startPhone, setMode as setGpsMode, enableWioGps, openSettings, status as gpsStatus } from './gps.js';
import { store, esc, ago, distBearing, fmtDist } from './util.js';
import { exportMyGpx, exportAllGpx, exportReport, exportTaskCard, exportTeamCard, saveFile, gpx } from './export.js';
import { glMap } from './glmap.js';
import { TILE_DIAG, baseDark, baseTileLayer, setRescVec, rescVecOn, bdotCovers, baseForTheme, BASES, makeTileLayer, OVERLAYS, mapCfg, setMapCfg, mapyKey, applyLayers, setSimpleMaps, overlaysFor, overlayOpacity, overlayHasOpacity, OVERLAY_GROUPS, ASPECT_LEGEND, DOLY_LEGEND, elevAt, tileCount, tileClear, downloadArea, estimateTiles, OFFLINE_KEYS, SLOPE_LEGEND, userLayers, addUserLayer, removeUserLayer, parseGeoFile , getText } from './maps.js';
import { askConfirm, askPrompt, showInfo } from './dialog.js';
import { PRESETS, styleOpts, setStyleOpts, legendItems, variantFor, BLDG_COLORS, BLDG3D_DEFAULT } from './mapstyle.js';
import { archiveNow, listArchive, getArchive, delArchive, withArchived, snapshot as akSnap, kpis as akKpis } from './archive.js';
import { AS, archSync, archDelete } from './archsync.js';
import { APP_VERSION, APP_BUILT, BAZA } from './config.js';
import { dlog, diagOn, setDiagOn, diagInfo, diagClear, diagText } from './diag.js';
import { net, NS, netSend, netOn, startNet, stopNet, setNet, netUrl, netEnabled } from './net.js';
import { loadConditions, lastConditions, windChill, dirName, sunInfo } from './imgw.js';
import { loadMeteo, lastMeteo, nowRow, next as meteoNext, bsp, BSP_LVL, wmo } from './meteo.js';
import { simulate, weatherFn, CLO, THRESH } from './hypo.js';
import { saria, SP, sariaCfg, setSariaCfg, sariaOn, listActions, loadPlan, planFeatures, planPls, planZones, planInfo, planTasks, planPoints, planCele, planPosts, simplifyRing, sendObservation, sendPostManned, sendTaskStatus, sendNote, zoneSectors } from './saria.js';
import { routeBetween, simplify as simplifyLine, loadRoads } from './routes.js';
import { ACC, apiCall, apiReady, canCommand, refreshAccount, logout, onAccount, hasAccountPin, verifyAccountPin, setAccountPin, groupChannel, needLogin, isDevice, accountLabel, loginPassword, pairDevice, forgotPassword, updateMe, whoIs } from './account.js';
import { guests, GS, startGuestDemo, guestsOn, guestsAvailable, openGuests, closeGuests, decide as guestDecide, pushPoints as guestPoints, say as guestSay, sosAck as guestSosAck, photoUrl as guestPhoto, guestName, startPolling as guestPoll, newLocator, locSay, locStop, locName, LOC_STATE } from './guests.js';
import QR from '../vendor/qrcode.js';
import { offlineSearch, prefetchGeo, distTxt, norm as normGeo } from './geosearch.js';
import { exportState, importState } from './handover.js';
import { ST, stanReady, stanMeta, stanPush, stanPull, stanDirty, stanHasContent, stanDev, stanOpen } from './stan.js';
import { voiceSupported, voiceStart, voiceStop, classify as voiceClassify } from './voice.js';
import { replay, RP, rpOpen, rpClose, rpSet, rpStart, posAt, trackTo, restoreTracks, saveTracks } from './replay.js';
import { worktime, teamWork, tiredTeams, wtCfg, setWtCfg, WT_DEF, hm as wtHm, wtReload } from './worktime.js';
import { chat, messages as chatMsgs, unread as chatUnread, markSeen as chatSeen, sendChat, convOf as chatConvOf, pendingOut as chatPending, clearChat, chatPhotoKey, chatReload } from './chat.js';
import { screens, SCR, SCR_WID, MALY_WID, UST_DEF, ustawEkran, ustawLink, bazaOdswiez, initScreens, addLink, removeLink, screenUrl, pairScreen, endScreens, OUR_LINK } from './screens.js';
import { osm, OS, OSM_CATS, OSM_PRESETS, presetFor, catOf, setOsmCats, setOsmOn, clearOsm, loadOsm, localJson, osmPoints, osmTitle, TAG_PL, osmUrl, osmEditUrl } from './osm.js';
import { notify, N as NT, notifCfg, setNotifCfg, initNotify, askNotify, push as pushNote, keepScreen, refreshKeep } from './notify.js';
import { car, C, setCarRpt, loadRepeaters, pingCar, startCarLink, snrClass, fmtDb, carRptPos } from './carlink.js';
import { MK, kindCol, teamCol, headingOf, teamSvg, pointSvg, TEAM_S, spread } from './symbols.js';
import * as TER from './teren.js';
import * as WED from './wedrowka.js';
import { rasterPod, cleanTrack, wFromRd, RD_K, speedFactor, droneSensor } from './podraster.js';
import * as BTS from './bts.js';
import { initBsp, bsp as bspEv, B as BD, save as bspSave, remove as bspRemove, aircraft, batteries, flights, events, acMinutes, acCount, nextService, acState, fmtH, batCycles, batLast, batState, BAT_ST, readiness, actionKind, KIND_TXT, pilotsInAction, acForDrone, setSectorOf, setPilotFor, importLog, flightsCsv, SRC_TXT, planMission, waypoints, kmz, MODELS, modelOf, SVC } from './bsp.js';
import { forestAt, forestFind, parseForestQuery, sectorForest, nrsShort } from './forest.js';
import { pulpit, CATALOG, COLS as P_COLS, MIN_W as P_MIN_W, MAX_H as P_MAX_H, MAX_PULPITS, catOf as pCatOf, pulpits, current as curPulpit, selectPulpit, addPulpit, renamePulpit, removePulpit, resetPulpit, hasKind as pHasKind, addItem, removeItem, moveItem, shiftItem, resizeItem, setItemText } from './pulpit.js';
import { rcfg, RC, RP as RPT, RPT_FIELDS, readCompanion, clockDrift, setName as rcSetName, setPosition as rcSetPos, setTxPower as rcSetTx, otherParams, setOther as rcSetOther, setVar as rcSetVar, sendAdvert as rcAdvert, syncClock as rcSyncClock, rebootCompanion, loginRpt, logoutRpt, readRpt, setRptField, rptCmd, rebootRpt, cliBlocked } from './radiocfg.js';
import { guestEntry, guestResume, guestLinks } from './gosc.js';
const GUEST_IN_APP = !!window.Capacitor?.isNativePlatform?.() || localStorage.getItem('mesar.guestTest') === '1';   // wejście gościa: tylko aplikacja natywna (strona gościa w paczce)

const $ = (id) => document.getElementById(id);
const app = $('app'), tabsEl = $('tabs');
let screen = store.get('screen', 'mapa'); // ratownik: mapa | meldunki | punkt | start | ustawienia
if (screen === 'menu') screen = 'start';
let dtab = store.get('dtab', 'mapa'); // dowódca: wywiad | mapa | zespoly | sektory | pokrycie | ustawienia
const L = window.L;

/* ---------- transport: radio ---------- */
/* ---------- dwa łącza: radio MeshCore i internet ----------
 * Każda ramka idzie radiem (gdy radio połączone) i internetem (gdy jest łącze). Odbiorca odrzuca duplikaty po numerze ramki.
 * Dowódca robi z wozu most: ramki usłyszane tylko w radiu wysyła do internetu, a tylko z internetu — do radia. */
const heard = new Map(); // tekst ramki → {radio: czas, net: czas}
const mark = (text, via) => { const h = heard.get(text) || {}; h[via] = Date.now(); heard.set(text, h); if (heard.size > 2000) heard.delete(heard.keys().next().value); return h; };
const myName = () => roster()[me.id] || label(me.id);
const dualTransport = {
  async send(text, t = 0) {
    mark(text, 'radio'); mark(text, 'net');
    let ok = false;
    let r = 0, n = 0, er = null;
    if (S.connected) { try { await sendChannel(text); ok = true; r = 1; } catch (e) { er = e.message; /* spróbuj internetem */ } }
    if (await netSend(text, myName(), t)) { ok = true; n = 1; }
    dlog('out', { raw: text, r, n, ble: S.connected ? 1 : 0, net: NS.state, er });
    if (!ok) throw new Error(S.connected ? 'Nie wysłano' : 'Brak radia i internetu');
  },
  netReady: () => netOn(),
  async sendNet(text) { mark(text, 'net'); const ok = await netSend(text, myName()); dlog('out', { raw: text, n: ok ? 1 : 0, only: 'net' }); if (!ok) throw new Error('Brak internetu'); },   // tylko internet (częsta pozycja)
};
/* licznik „Kolejka” na pasku ratownika (makieta zatwierdzona 4.12.2026): meldunki + pełne zdjęcia + ślad bez internetu (jedna pozycja) */
const qCount = () => (demo.on ? 0 : OB.q + OB.ph + (OB.trk ? 1 : 0));
let qLast = 0;
outbox.on('change', () => { const n = qCount(); if (n !== qLast) { qLast = n; if (!me.isCmd) render(); } });
async function queueSheet() {
  const [qs, ps, tr] = await Promise.all([qList(), obPhotos(), A.action ? trkPending(actionKey(), 1) : []]);
  const hm = (t) => new Date(t).toTimeString().slice(0, 5);
  const row = (a, b) => `<div class="row between" style="padding:9px 0;border-top:1px solid var(--bord)"><div>${a}<div class="t12 muted">${b}</div></div></div>`;
  const rows = [
    ...qs.map((r) => { const e = A.log.find((x) => x.id === me.id && x.seq === r.seq); return row(esc(e ? e.text : 'Meldunek'), `${hm(r.t)} · radio albo internet`); }),
    ...ps.map((r) => row('Pełne zdjęcie znaleziska', `${hm(r.t)} · miniatura ${netOn() ? 'już u dowódcy' : 'też czeka'} · czeka na dobry internet`)),
    ...(OB.trk ? [row('Ślad bez internetu', `od ${tr[0] ? hm(tr[0].t) : '—'} · ${OB.trk} pkt`)] : []),
  ];
  openSheet(`<div class="row between"><div class="t17">Czeka na łączność</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
    <div class="t12 muted">Nic nie przepadnie — wyjdzie samo, gdy wróci radio albo internet.</div>
    <div>${rows.join('') || '<div class="t13 muted" style="padding:9px 0">Kolejka pusta</div>'}</div>
    <button class="btn acc big" id="qNow" style="width:100%">Wyślij teraz</button>`, (el, close) => {
    el.querySelector('#qNow').onclick = () => act(async () => {
      if (!netOn() && !S.connected) return toast('Brak radia i internetu — spróbuję sam, gdy wróci', 2500);
      await flushQueue(); await syncTick(); await countOutbox();
      toast(qCount() ? `Wysłano część — czeka jeszcze ${qCount()}` : 'Wszystko wysłane', 2200); close();
    });
  });
}
setSyncDemo(() => demo.on);
setExtCmd(() => me.isCmd && !demo.on);
ext.on('change', () => { if (me.isCmd) { if (map) updateMap(); if (extTab === 'trk') render(true); } });
const SHOW_NOOP = { async send() { /* pokaz bez radia i internetu */ } };
const updTransport = () => { if (window.MESAR_TOUR) return setTransport(SHOW_NOOP); if (demo.on && !demo.show) return; setTransport(S.connected || netOn() ? dualTransport : demo.show ? SHOW_NOOP : null); };
let bridgeQ = [], bridgeT = null;
/* typ ramki z tekstu kanału („§” + base64url; typ = 6 młodszych bitów pierwszego bajtu) — bez dekodowania całej ramki */
const B64U = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function frameTypeOf(t) { const s = String(t || '').replace(/^.*?§/, ''); const a = B64U.indexOf(s[0]), b = B64U.indexOf(s[1]); return a < 0 || b < 0 ? -1 : ((a << 2) | (b >> 4)) & 0x3f; }
const BRIDGE_KEEP = new Set([FT.SOS, FT.SOS_END, FT.REPORT, FT.ACK]);   // SOS, koniec SOS, meldunki (w tym ODNALEZIONO), potwierdzenia — nigdy nie wypadają
function bridgeToRadio(text) { // kolejka do radia: odstęp 1,5 s; przy zatorze wypadają najpierw najstarsze pozycje (15.12.2026, audyt 1.5)
  while (bridgeQ.length >= 8) {
    let k = bridgeQ.findIndex((x) => frameTypeOf(x) === FT.POS);
    if (k < 0) k = bridgeQ.findIndex((x) => !BRIDGE_KEEP.has(frameTypeOf(x)));
    if (k < 0) { if (bridgeQ.length >= 30) bridgeQ.shift(); break; }
    bridgeQ.splice(k, 1);
  }
  bridgeQ.push(text);
  if (bridgeT) return;
  const step = () => { const t = bridgeQ.shift(); if (!t) { bridgeT = null; return; } const h = heard.get(t) || {}; if (!h.radio && S.connected) { mark(t, 'radio'); dlog('brg', { raw: t, q: bridgeQ.length }); sendChannel(t).catch((e) => dlog('brg', { raw: t, er: e.message })); } bridgeT = setTimeout(step, 1500); };
  step();
}
session.on('chmsg', (m) => {
  if (demo.on) return;
  const h = mark(m.text, 'radio');
  onText(m.from, m.text, m);
  if (me.isCmd && !h.net && m.text.startsWith('§') && netOn()) { mark(m.text, 'net'); dlog('brg', { toNet: 1, raw: m.text }); netSend(m.text, m.from); } // most: radio → internet
});
net.on('text', ({ from, text, t }) => {
  if (demo.on) return;
  const h = mark(text, 'net');
  onText(from, text, { via: 'net', t });
  if (me.isCmd && !h.radio && S.connected && !isNetOnly(text)) setTimeout(() => { if (!(heard.get(text) || {}).radio) bridgeToRadio(text); }, 3000); // most: internet → radio (bez częstych pozycji tylko-internetowych)
});
let netState = null;
let netSig = '';
net.on('change', () => { dlog('net', { st: NS.state, peers: NS.peers, err: NS.err, room: !!NS.room }); updTransport(); const sig = NS.state + ':' + (NS.peers || 0), ch = sig !== netSig; netSig = sig; if (NS.state !== netState || ch) { netState = NS.state; render(ch && setForce()); } });
session.on('change', () => { updTransport(); render(setForce()); });
setTimeout(() => { startNet(channelCfg().secret); applyGroupChannel(); }, 0);
/* klucz kanału z konta: gdy serwer ma inny niż zapisany w telefonie — przyjmij go (i wpisz do radia) */
async function applyGroupChannel() {
  const g = groupChannel(); if (!g) return;
  const c = channelCfg();
  if (c.secret === g.secret && c.name === g.name) return;
  try { await setChannelCfg(g.name, g.secret); startNet(g.secret); toast(`Kanał grupy: ${g.name}`, 2500); render(true); } catch (e) { toast(e.message, 4000); }
}
session.on('log', (m) => { console.log('[radio]', m); dlog('ble', { m: String(m) }); });
session.on('ready', () => dlog('ble', { ready: 1, name: radioName(), fw: S.dev?.version, sf: S.self?.sf }));
session.on('ready', () => { pushSarVars(me.id, me.team).then(() => setSarVar('sar_preset', 0).catch(() => {})); });   // SF9 usunięty 15.12.2026: radio po starej wersji wraca na SF6
let varsAct = null;   // zmiana akcji (dołączenie, koniec) → radio dostaje sar_act przez Bluetooth
sar.on('change', () => { const k = A.action && A.action.joined ? A.action.id + ':' + A.action.name : 0; if (k !== varsAct) { varsAct = k; pushSarVars(me.id, me.team); } });
sar.on('idChanged', (n) => pushSarVars(n, me.team));
sar.on('actionClosed', () => { if (!me.isCmd) { clearChat(); go('start'); } });   // ratownik: koniec akcji od dowódcy — czysto, ekran startowy
/* nowa wersja aplikacji (15.12.2026): przyjmowana sama tylko poza akcją i bez podłączonego radia; w akcji — pasek z przyciskiem */
let swHid = 0;
function swUpdate() {
  const r = window.__mesarSw; if (!r || !r.waiting) return;
  const apply = () => { window.__mesarSwApply = true; r.waiting.postMessage('skipWaiting'); };
  if (!A.action && (!S.connected || (ble.device && ble.device.baza)) && !document.getElementById('sheet')) return apply();   // radio bazy przez serwer łączy się samo po przeładowaniu — nie blokuje aktualizacji
  if (Date.now() - swHid < 30 * 60e3) return;
  let b = document.getElementById('swBar');
  if (!b) { b = document.createElement('div'); b.id = 'swBar'; b.className = 'swbar'; b.innerHTML = '<span>Nowa wersja MeSAR — odśwież po akcji</span><button class="btn small" id="swNow">Odśwież teraz</button><button class="ibtn" id="swX" aria-label="Ukryj">✕</button>'; document.body.appendChild(b);
    b.querySelector('#swNow').onclick = async () => { if (A.action || S.connected) { if (!await askConfirm('Odświeżyć aplikację teraz?', { sub: 'Połączenie z radiem zostanie zerwane — po odświeżeniu połącz radio jeszcze raz. Dane akcji zostają.', ok: 'Odśwież' })) return; } apply(); };
    b.querySelector('#swX').onclick = () => { b.remove(); swHid = Date.now(); }; }
}
window.addEventListener('mesar-update', swUpdate); setTimeout(swUpdate, 3000); setInterval(swUpdate, 60e3);
sar.on('preset', () => { setSarVar('sar_preset', 0).catch(() => {}); render(); });   // tylko powrót na SF6 (tryb SF9 usunięty 15.12.2026)
/* radio ratownika (firmware 0.10.1): telefon przekazuje radiu przez Bluetooth swój zespół (z nazwą) i obrys swojego sektora — radio,
 * które dołączyło do akcji z telefonu albo wróciło do akcji, nie słyszało tych ramek w eterze (5.12.2026) */
let secVarKey = '', secVarRetry = 0;
session.on('ready', () => { secVarKey = ''; secVarRetry = Date.now() + 3000; });   // po połączeniu: najpierw sar_id/sar_act/sar_base, potem zespół i sektor
setInterval(() => {
  if (me.isCmd || demo.on || !S.connected || !A.action || !A.action.joined || Date.now() < secVarRetry) return;
  const base = { lat: A.action.baseLat, lon: A.action.baseLon }, t = me.team ? A.teams.get(me.team) : null, sec = A.mySector ? A.sectors.get(A.mySector) : null;
  const task = A.mySector ? A.tasks.get(A.mySector) : null, tk = task && task.seq != null && task.sentAt ? task : null;
  const key = JSON.stringify([A.action.id, me.team, t && t.name, t && t.ids, A.mySector, sec && sec.points, tk && [tk.seq, tk.kind, tk.due, tk.goal]]);
  if (key === secVarKey) return;
  secVarKey = key;
  const seq = () => Math.floor(Math.random() * 65536);
  const vals = [];
  if (t) vals.push(frameText({ type: FT.TEAM, id: 0, seq: seq(), no: t.no, kind: t.kind || 0, nav: t.nav || 0, ids: t.ids || [], name: t.name || '' }, base));
  if (sec && sec.points && sec.points.length >= 3) vals.push(frameText({ type: FT.SECTOR, id: 0, seq: seq(), no: sec.no, team: me.team || 0, points: sec.points, cls: sec.cls || 0, cn: sec.cn || 0 }, base));
  if (tk) { const d = tk.due ? new Date(tk.due) : null; vals.push(frameText({ type: FT.TASK, id: 0, seq: tk.seq, no: tk.no, kind: tk.kind || 0, prio: tk.prio || 2, dueH: d ? d.getHours() : null, dueM: d ? d.getMinutes() : null, goal: tk.goal || '' }, base)); }   // zadanie z numerem od dowódcy — „Przyjąłem” na radiu potwierdza właściwą ramkę
  /* radio musi przyjąć każdą ramkę — inaczej (stary firmware, zajęte łącze) spróbujemy znów za 30 s */
  (async () => { for (const v of vals) if (!await setSarVar('sar_frame', v.replace(/^§/, ''))) throw new Error('radio nie przyjęło'); })().catch(() => { secVarKey = ''; secVarRetry = Date.now() + 30e3; });
}, 5000);
/* 0.12.0: co doszło tylko internetem (radio poza zasięgiem LoRa), telefon przekazuje radiu przez Bluetooth — ratownik widzi i słyszy to
 * na radiu, telefon zostaje w kieszeni. Ramki od dowódcy: wiadomość do wszystkich, zadanie, sektor, zespół, nazwa akcji (radio odrzuca
 * powtórki po numerze ramki, więc gdy usłyszy ją też radiem, nie pokaże drugi raz). Czat: tekst do dziennika radia, bez odpowiedzi radiem. */
const FWD_TYPES = new Set([FT.REPORT, FT.TASK, FT.SECTOR, FT.SECTOR_STATUS, FT.TEAM, FT.NAME]);
sar.on('netFrame', (f) => {
  if (me.isCmd || demo.on || !S.connected || !A.action || !A.action.joined || f.id !== 0 || !FWD_TYPES.has(f.type)) return;
  if (f.type === FT.REPORT && f.code !== REPORT.TEXT) return;
  const t = frameText(f, { lat: A.action.baseLat, lon: A.action.baseLon });
  setSarVar('sar_frame', t.replace(/^§/, '')).catch(() => {});
});
const utf8Cut = (s, n) => { const e = new TextEncoder(); let o = ''; for (const ch of s) { if (e.encode(o + ch).length > n) return o.slice(0, -1) + '…'; o += ch; } return o; };
chat.on('msg', (m) => {
  if (me.isCmd || demo.on || !S.connected) return;
  setSarVar('sar_msg', utf8Cut(`${label(m.f)}${m.to === 'all' ? ' (wszyscy)' : ''}: ${m.x.replace(/\s+/g, ' ')}`, 60)).catch(() => {});
});
/* radio ratownika (firmware 0.8.0) wie, czy telefon ma kontakt z wozem przez internet — ekran radia pokazuje „tel.” obok radia */
let netVarAt = 0, netVar = null;
setInterval(() => {
  if (me.isCmd || !S.connected || !A.action || !A.action.joined) return;
  const cm = A.members.get(0), v = NS.state === 'on' && cm && cm.rxNet && Date.now() - cm.rxNet < 75e3 ? 1 : 0;
  if (v !== netVar || Date.now() - netVarAt > 30e3) { netVar = v; netVarAt = Date.now(); setSarVar('sar_net', v).catch(() => {}); }
}, 5000);

/* ---------- motyw: noc / dzień ---------- */
function sunTimes(lat, lon, d = new Date()) {
  const r = Math.PI / 180, sin = (x) => Math.sin(x * r), cos = (x) => Math.cos(x * r);
  const n = Math.ceil(d.getTime() / 864e5 + 2440587.5 - 2451545 + 0.0008), js = n - lon / 360;
  const M = (357.5291 + 0.98560028 * js) % 360, C = 1.9148 * sin(M) + 0.02 * sin(2 * M) + 0.0003 * sin(3 * M);
  const lam = (M + C + 282.9372) % 360, jt = 2451545 + js + 0.0053 * sin(M) - 0.0069 * sin(2 * lam);
  const decl = Math.asin(sin(lam) * sin(23.44)) / r, cw = (sin(-0.833) - sin(lat) * sin(decl)) / (cos(lat) * cos(decl));
  if (cw > 1) return { rise: null, set: null, polar: 'noc' }; if (cw < -1) return { rise: null, set: null, polar: 'dzien' };
  const w = Math.acos(cw) / r, ms = (j) => (j - 2440587.5) * 864e5;
  return { rise: ms(jt - w / 360), set: ms(jt + w / 360) };
}
/* przełącznik dzień/noc w nagłówku (obok ustawień) i na mapie ratownika */
const curTheme = () => document.documentElement.dataset.theme || 'noc';
const themeBtn = () => `<button class="ibtn thm" data-themetg aria-label="${curTheme() === 'dzien' ? 'Przełącz na tryb nocny' : 'Przełącz na tryb dzienny'}" title="${curTheme() === 'dzien' ? 'Noc' : 'Dzień'}">${curTheme() === 'dzien' ? '☾' : '☀'}</button>`;
document.addEventListener('click', (e) => { if (e.target.closest('[data-themetg]')) { store.set('theme', curTheme() === 'dzien' ? 'noc' : 'dzien');
  // mapa zostaje tam, gdzie była (środek, przybliżenie, bez ponownego dopasowania do sektora)
  const keep = map ? { c: map.getCenter(), z: map.getZoom(), fs: fittedSector, fa: fittedAll } : null;
  destroyMap(); if (keep) { fittedSector = keep.fs; fittedAll = keep.fa; keepView = keep; }
  render(true); keepView = null; refreshLayerUi(); } });   // otwarty panel Mapa: miniatury w nowym motywie
function applyTheme() {
  const mode = store.get('theme', 'auto');
  let t = mode;
  if (mode === 'auto') {
    const lat = pos.lat ?? 49.8, lon = pos.lon ?? 19.0, s = sunTimes(lat, lon), now = Date.now();
    t = s.polar || (now > s.rise && now < s.set ? 'dzien' : 'noc');
  }
  const was = document.documentElement.dataset.theme;
  document.documentElement.dataset.theme = t;
  if (was && was !== t && !me.isCmd && map) applyMapLayers();   // ratownik: mapa dzienna ↔ nocna (BDOT, OSM)
  if (was && was !== t && me.isCmd) {   // dowódca: podkład zapamiętany dla motywu (jasny w dzień nie zostaje na noc)
    const cfg = mapCfg(), nb = baseForTheme(t, cfg.base);
    if (nb !== cfg.base) store.set('mapcfg', { ...cfg, base: nb });
    if (map) applyMapLayers();   // też OSM i styl BDOT zależne od motywu
  }
  document.querySelector('meta[name=theme-color]').content = t === 'dzien' ? '#ffffff' : '#000000';
}
setInterval(applyTheme, 60000);

/* zasięg internetu w telefonie ratownika (Chrome/Android: Network Information API; iPhone nie podaje — „nieznany”):
 * k: 0 nieznany, 1 brak sieci, 2 komórkowa, 3 Wi-Fi; b: kreski 0–4 z szacunku przepustowości (to nie dBm — przeglądarka ich nie daje) */
function phoneSig() {
  if (navigator.onLine === false) return { k: 1, b: 0 };
  const c = navigator.connection; if (!c) return { k: 0, b: null };
  const k = c.type === 'wifi' || c.type === 'ethernet' ? 3 : c.type === 'cellular' ? 2 : 0, et = c.effectiveType || '';
  const b = et === 'slow-2g' ? 1 : et === '2g' ? 1 : et === '3g' ? 2 : et === '4g' ? (c.downlink >= 5 ? 4 : 3) : null;
  return { k, b };
}
const SIG_K = ['', 'brak sieci', 'komórkowa', 'Wi-Fi'];
/* internet „żywy”: ostatnia ramka siecią młodsza niż 70 s (pozycja przez internet najrzadziej co 30 s). Wcześniej 2 min — po trybie samolotowym
 * telefon długo jeszcze „miał internet” (5.12.2026). Zasięg telefonu też tylko wtedy, inaczej to stara wartość. */
const netFresh = (m) => !!m.rxNet && Date.now() - m.rxNet < 70e3;
const sigTxt = (m) => (!m.sig || !netFresh(m) ?  '' : m.sig.k === 1 ? 'brak internetu' : `${m.sig.b == null ? '' : '▂▄▆█'.slice(0, m.sig.b).padEnd(4, '·') + ' '}${SIG_K[m.sig.k] || 'internet'}`);
/* ---------- pozycja: GPS telefonu (także w tle) albo GPS radia Wio — patrz gps.js ---------- */
gps.on('fix', (p) => {
  if (demo.on) return;
  setMyPos({ lat: p.lat, lon: p.lon, alt: p.alt || 0, acc: p.acc, src: p.src, bat: battPct() ?? phoneBatt, pbat: phoneBatt, batRadio: battPct() != null, sig: phoneSig() });
});
let gpsSetAt = 0;
gps.on('change', () => { if ((screen === 'ustawienia' || dtab === 'ustawienia') && Date.now() - gpsSetAt > 15000) { gpsSetAt = Date.now(); render(setForce()); } });   // stan pozycji w ustawieniach: najwyżej co 15 s
let phoneBatt = null;
navigator.getBattery?.().then((b) => { const f = () => { phoneBatt = Math.round(b.level * 100); }; f(); b.addEventListener('levelchange', f); });
/* iPhone nie ma navigator.getBattery — bateria telefonu z wtyczki Capacitora (Device) */
{ const Cap = window.Capacitor, Dev = Cap?.isNativePlatform?.() ? Cap.Plugins?.Device || (Cap.registerPlugin ? Cap.registerPlugin('Device') : null) : null;
  if (Dev) { const f = () => Dev.getBatteryInfo().then((x) => { if (x && x.batteryLevel != null && x.batteryLevel >= 0) phoneBatt = Math.round(x.batteryLevel * 100); }).catch(() => {}); f(); setInterval(f, 60000); } }

/* kompas */
let heading = null;
function onOrient(e) {
  if (e.webkitCompassHeading != null) heading = e.webkitCompassHeading;
  else if (e.absolute && e.alpha != null) heading = 360 - e.alpha;
  if (screen === 'punkt') drawCompass();
}
window.addEventListener('deviceorientationabsolute', onOrient);
window.addEventListener('deviceorientation', onOrient);

/* ---------- komunikaty ---------- */
let toastT = 0, toastN = 0;
/* okienko komunikatu: u dowódcy pod menu, na mapie; kolejne komunikaty w czasie wyświetlania liczy „+N” */
function toast(text, ms = 4000) {
  dlog('toast', { text });
  const t = $('toast'); toastN = t.classList.contains('hidden') ? 0 : toastN + 1;
  t.innerHTML = `<span class="tx"></span>${toastN ? `<span class="tn">+${toastN}</span>` : ''}<button aria-label="Zamknij">✕</button>`;
  t.querySelector('.tx').textContent = text; t.querySelector('button').onclick = () => t.classList.add('hidden');
  const dm = me.isCmd && innerWidth >= 900 ? document.querySelector('.dmap') : null, r = dm && dm.getBoundingClientRect();
  const mt = r && $('mtools') ? $('mtools').getBoundingClientRect() : null; t.style.top = r ? (mt && mt.height ? mt.bottom + 8 : r.top + 64) + 'px' : ''; t.style.left = r ? r.left + 12 + 'px' : ''; t.style.right = r ? Math.max(12, innerWidth - r.right + 12) + 'px' : '';
  t.classList.remove('hidden');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), Math.max(ms, toastN ? 6000 : 0));
  navigator.vibrate?.([200, 100, 200]);
}
let inboxNoteAt = 0;
sar.on('alert', (t) => { if (!A.mySos) toast(t); setTimeout(() => { if (!me.isCmd && Date.now() - inboxNoteAt < 300) return;   // ratownik: powiadomienie idzie z Wiadomości (z przyciskiem „Przyjąłem”)
  pushNote({ title: /^Dowódca: /.test(t) ? 'Dowódca' : 'MeSAR', body: t.replace(/^Dowódca: /, ''), group: 'info', extra: { go: me.isCmd ? 'app' : 'wiad' } }); }, 50); });
/* ratownik: każda nowa wiadomość → powiadomienie systemowe (gdy aplikacji nie widać); polecenia, przydziały i zadania z przyciskiem „Przyjąłem” */
sar.on('inbox', (x) => {
  if (!x || me.isCmd || x.read) return;
  inboxNoteAt = Date.now();
  if (x.kind === 'alarm' && /^SOS/.test(x.title)) return;   // SOS ma własne powiadomienie alarmowe
  pushNote({ title: { cmd: 'Dowódca', task: 'Zadanie', alarm: 'Alarm', sys: 'MeSAR' }[x.kind] || 'MeSAR', body: x.title.replace(/^„|”$/g, '') + (x.text ? ' · ' + x.text : ''), alarm: x.kind === 'alarm', group: x.kind === 'alarm' ? 'alarm' : 'info', actions: !!(x.need && x.kind !== 'alarm'), extra: { go: 'wiad', key: x.key } });
});
/* sygnał dźwiękowy (alarmy dowódcy, czuwak) — WebAudio, bez plików */
let actx = null;
function beep(n = 3, f = 880) {
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    for (let i = 0; i < n; i++) {
      const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + i * 0.35;
      o.frequency.value = f; o.type = 'square'; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.3);
    }
  } catch { /* brak dźwięku */ }
}
const alarmText = (a) => (a.kind === 'loc' ? `Lokalizator: ${locName(a.id)} wysłał(a) pozycję` : a.kind === 'gsos' ? `SOS — gość ${guestName(a.id)}` : a.kind === 'bat' ? `Słaba bateria: ${label(a.id)} · ${Math.min(A.members.get(a.id)?.bat || 101, A.members.get(a.id)?.pbat ?? 101)}%` : a.kind === 'geo' ? `Poza sektorem: ${label(a.id)}` : a.kind === 'kontakt' ? `Brak kontaktu: ${label(a.id)} · ${shortAgo(Date.now() - (A.members.get(a.id)?.heard || a.at))}` : a.kind !== 'powrot' && a.text ? a.text : `Sektor ${secName(a.id)}: po czasie powrotu ${hhmm(A.tasks.get(a.id)?.due || a.at)}`);
sar.on('alarm', (a) => { const x = A.alarms.find((y) => y.kind === a.kind && y.id === a.id); if (x) { toast(alarmText(x), 8000); pushNote({ title: 'Alarm', body: alarmText(x), alarm: true, group: 'alarm', extra: { go: 'alarm' } }); } beep(4); navigator.vibrate?.([400, 150, 400, 150, 400]); });
setInterval(() => { if (me.isCmd && activeAlarms().length) { beep(2); navigator.vibrate?.([300, 150, 300]); } }, 30000);
document.addEventListener('pointerdown', () => { if (!me.isCmd) poke(); }, { passive: true });
sar.on('sos', (m) => { toast(`SOS: ${label(m.id)}`, 10000); pushNote({ title: 'SOS', body: `${label(m.id)} wzywa pomocy`, alarm: true, group: 'alarm', extra: { go: 'sos', id: m.id } }); navigator.vibrate?.([500, 200, 500, 200, 500]); });


/* ---------- ikony (obrys 24×24, jak na makiecie) ---------- */
const IC = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14"/>', msg: '<path d="M4 5h16v11H8l-4 4V5z"/>',
  pin: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  inbox: '<path d="M4 13l2-8h12l2 8v6H4v-6zM4 13h5l1 2h4l1-2h5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', me: '<circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  layers: '<path d="M12 3 2 8l10 5 10-5-10-5z"/><path d="M2 13l10 5 10-5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>', route: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.5 6H16a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h7.5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  warn: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17v.5"/>',
  [REPORT.SECTOR_DONE]: '<path d="M4 20V9l8-5 8 5v11"/><path d="M9 20v-6h6v6"/>',
  [REPORT.NO_ACCESS]: '<path d="M5 12l5 5 9-11"/>',
  [REPORT.CLUE]: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  [REPORT.NEED_HELP]: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M19 8v6M16 11h6"/>',
  [REPORT.CALL_ME]: '<path d="M3 13h13l3-4h2v8h-2"/><circle cx="7" cy="17" r="2"/><circle cx="16" cy="17" r="2"/>',
  [REPORT.LOW_BATT]: '<rect x="2" y="7" width="18" height="10" rx="2"/><path d="M22 11v2M6 11v2"/>',
  [REPORT.OK]: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
  clip: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M8.5 10h7M8.5 14h7M8.5 18h4"/>',
  cam: '<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.5"/>',
};
const svg = (p) => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const batTxt = (b) => (b == null ? '—' : Math.round(b) + '%');
const hhmm = (ts) => new Date(ts).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
const shortAgo = (ms) => (ms < 60e3 ? Math.max(1, Math.round(ms / 1000)) + ' s' : ms < 3600e3 ? Math.round(ms / 60e3) + ' min' : Math.round(ms / 3600e3) + ' h');
const heardTxt = (m) => (m.heard ? shortAgo(silentFor(m)) : '—');
const isSilent = (m) => m.heard && silentFor(m) > 3 * 60e3;
const fmtClock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((v) => String(v).padStart(2, '0')).join(':'); };
/* skąd pozycja: GPS radia czy telefonu i którą drogą ostatnio doszła (LoRa / internet) */
const linkTxt = (m) => {
  const n = Date.now(), r = m.rxRadio && n - m.rxRadio < 10 * 60e3, i = netFresh(m);
  const via = r && i ? 'LoRa + internet' : i ? 'internet' : r ? 'LoRa' : '';
  return [m.gpsSrc ? (m.gpsSrc === 'radio' ? 'GPS radia' : 'GPS tel.') : '', via].filter(Boolean).join(' · ');
};
const hopTxt = (n) => (n == null ? '' : n === 1 ? '1 hop' : n + (n < 5 ? ' hopy' : ' hopów'));
const secName = (no) => secLabel(A.sectors.get(no) || { no });
/* kolory statusów sektora: 0 do przeszukania, 1 do ponownego, 2 przeszukany, 3 nad wodą, 4 dron, 5 zakaz, 6 w trakcie */
const SEC_VAR = ['--red', '--warn', '--ok', '--blue', '--blue', '--bord2', '--acc'];
const SEC_CLS = ['bad', 'warn', 'ok', '', '', '', 'acc'];
/* 22.12.2026: kolor z motywu pamiętany do końca bieżącego zadania — rysowanie mapy pytało o niego setki razy, a każde pytanie liczyło style od nowa */
let cssvM = null, cssvT = '';
const cssv = (v) => {
  const t = document.documentElement.dataset.theme + document.body.className;
  if (!cssvM || cssvT !== t) { cssvM = new Map(); cssvT = t; setTimeout(() => { cssvM = null; }, 0); }
  let x = cssvM.get(v); if (x === undefined) { x = getComputedStyle(document.documentElement).getPropertyValue(v).trim(); cssvM.set(v, x); } return x;
};
/* styl sektora na mapie dowódcy: do przeszukania — przerywana w kolorze tekstu, w trakcie — bursztynowa, przeszukany — zielona, do ponownego — czerwona przerywana */
function secStyle(s) {
  if (s.status === 6) return { c: MK.am, w: 2.5, o: 0.95, d: null, f: 0.10 };
  if (s.status === 2) return { c: MK.gr, w: 2, o: 0.85, d: null, f: 0.14 };
  if (s.status === 1) return { c: MK.rd, w: 2.5, o: 0.95, d: '10 4', f: 0.18 };
  if (s.status === 0) return isDayTheme() ? { c: cssv('--text'), w: 1.5, o: 0.6, d: '6 6', f: 0.03 } : { c: '#ffd400', w: 2.5, o: 0.95, d: '8 5', f: 0.04 };   // noc: żółta granica (13.12.2026 — biała słabo widoczna)
  return { c: secCol(s.status), w: 2, o: 0.9, d: s.status === 5 ? null : '7 6', f: s.status === 5 ? 0.35 : 0.13 };
}
/* 21.12.2026: jeden kolor statusu na mapie i w legendzie / przyciskach. Wcześniej przyciski brały kolory z CSS („do przeszukania” i „w trakcie”
   były prawie tym samym czerwonym, „nad wodą” i „dron” tym samym niebieskim), a mapa rysowała inne. */
const secCol = (st) => (st === 0 ? (isDayTheme() ? cssv('--text') : '#ffd400') : st === 1 ? MK.rd : st === 2 ? MK.gr : st === 3 ? '#40C4FF' : st === 4 ? MK.mg : st === 5 ? '#9aa3ad' : st === 6 ? MK.am : cssv(SEC_VAR[st] || '--red'));
/* nazwa radia: ta ustawiona w companionie (SELF_INFO), a nie nazwa Bluetooth z kluczem (np. „MeshCore-1a2b3c4d”) — 6.12.2026 */
const radioName = () => (demo.on ? 'Demo' : S.connected ? ((S.self && S.self.name ? S.self.name.trim() : '') || (ble.device?.name || 'Radio').replace(/^(MeshCore|MeSAR)-?/i, '') || 'Radio') : 'Radio');

function holdButton(el, ms, fn) {
  const fill = document.createElement('div'); fill.className = 'fill'; el.classList.add('hold'); el.prepend(fill);
  let t = 0, start = 0, raf = 0;
  const stop = () => { clearTimeout(t); cancelAnimationFrame(raf); fill.style.width = '0'; };
  const step = () => { fill.style.width = Math.min(100, ((Date.now() - start) / ms) * 100) + '%'; raf = requestAnimationFrame(step); };
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); start = Date.now(); step(); t = setTimeout(() => { stop(); fn(); }, ms); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => el.addEventListener(ev, stop));
}

/* ---------- nawigacja ---------- */
const TABS_R = [['mapa', 'Mapa', IC.map], ['meldunki', 'Meldunki', IC.msg], ['wiad', 'Wiadomości', IC.inbox], ['punkt', 'Punkty', IC.pin], ['start', 'Menu', IC.menu]];
/* jedna mapa: Ludzie, Sektory, Tropy, Pokrycie i Dziennik to tryby tej samej strony (listwa z lewej), nie osobne zakładki */
const MAPTABS = ['plan', 'mapa', 'sektory', 'znaleziska', 'pokrycie', 'cele', 'bsp', 'teren', 'pogoda'];
const DTABS = [['pulpit', 'Pulpit'], ['wywiad', 'Wywiad'], ['plan', 'Plan'], ['@mapa', 'Mapa'], ['dziennik', 'Dziennik'], ['zespoly', 'Zespoły'], ['zadania', 'Zadania'], ['lacznosc', 'Łączność'], ['warunki', 'Warunki'], ['akcje', 'Akcje']];   // 20.12.2026: Akcje (archiwum) na końcu
/** współrzędne w formacie wybranym w Ustawieniach (DD / DMS / UTM / MGRS) */
const ll = (lat, lon) => fmtLL(lat, lon, store.get('coordFmt', 'dd'));
/* inspektor punktu: wybrany format + drugi układ (WGS 84 dla aplikacji, PUWG 1992 dla Policji, PSP, GOPR) */
const ll2 = (lat, lon) => { const f = store.get('coordFmt', 'dd'); return `${esc(ll(lat, lon))}<br><span class="t12">${esc(f === 'puwg' ? fmtLL(lat, lon, 'dd') : 'PUWG 1992: ' + fmtLL(lat, lon, 'puwg'))}</span>`; };
/* Wywiad: ostatnie znane miejsce — mapa na cały ekran, współrzędne albo adres */
let lkpFull = false;
let chatOpen = false, chatConv = null; // czat akcji (panel)
const lkpHint = () => (wyw.lkp ? `${ll(wyw.lkp.lat, wyw.lkp.lon)} · dotknij mapy, by przesunąć punkt` : 'Dotknij mapy, by wskazać miejsce');
function lkpCenter() {
  if (wyw.lkp) return [wyw.lkp.lat, wyw.lkp.lon];
  const c0 = A.members.get(0), rp = carRptPos();
  if (c0 && c0.lat != null) return [c0.lat, c0.lon];
  if (me.isCmd && pos.lat != null) return [pos.lat, pos.lon];
  if (rp) return [rp.lat, rp.lon];
  const u = unitBase(); return [u.lat, u.lon];
}
function setLkp(lat, lon, zoom) {
  if (me.isCmd) prefetchGeo({ lat, lon });   // adresy i nazwy okolicy na później (bez zasięgu)
  wyw.lkp = { lat, lon }; store.set('wywiad', wyw); updateMap();
  if (map && zoom) map.setView([lat, lon], Math.max(map.getZoom(), zoom));
  if ($('lkpHint')) $('lkpHint').textContent = lkpHint();
}
/** „49.7805, 18.9752”, „49,7805 18,9752”, „N49.7805 E18.9752”, „49°46'49.8"N 18°58'30.7"E” → { lat, lon } albo null */
function parseCoords(txt) {
  const grid = parseGrid(txt); if (grid) return grid;   // UTM albo MGRS
  const t = String(txt || '').trim().toUpperCase().replace(/[′’`]/g, "'").replace(/[″”]/g, '"');
  const cp = t.match(/^(\d{2})(\d{2})(\d{2}(?:[.,]\d+)?)\s*([NS])[\s,;]*(\d{2,3})(\d{2})(\d{2}(?:[.,]\d+)?)\s*([EW])$/);   // zwarty zapis UKE / operatorów: 494859N 0190214E
  if (cp) { const f = (d, m, x) => +d + +m / 60 + +x.replace(',', '.') / 3600; const la = f(cp[1], cp[2], cp[3]), lo = f(cp[5], cp[6], cp[7]); return okLL(cp[4] === 'S' ? -la : la, cp[8] === 'W' ? -lo : lo); }
  const dms = [...t.matchAll(/([NSEW])?\s*(\d{1,3})\s*°\s*(\d{1,2}(?:[.,]\d+)?)\s*'\s*(?:(\d{1,2}(?:[.,]\d+)?)\s*(?:"|''))?\s*([NSEW])?/g)];
  if (dms.length === 2) {
    const v = dms.map((m) => { const h = m[1] || m[5] || '', x = +m[2] + +m[3].replace(',', '.') / 60 + (m[4] ? +m[4].replace(',', '.') : 0) / 3600; return { h, x: /[SW]/.test(h) ? -x : x }; });
    const la = v.find((q) => /[NS]/.test(q.h)) || v[0], lo = v.find((q) => /[EW]/.test(q.h)) || v[1];
    return okLL(la.x, lo.x);
  }
  if (/[°'"]/.test(t)) return null;
  let u = t.replace(/[NSEW]/g, ' ').trim();
  if (!/^[-\d.,;\s]+$/.test(u)) return null;
  let n = u.match(/-?\d+(?:\.\d+)?/g) || [];
  if (n.length !== 2) n = u.replace(/(\d),(\d)/g, '$1.$2').match(/-?\d+(?:\.\d+)?/g) || [];   // przecinek dziesiętny
  if (n.length !== 2) return null;
  return okLL(+n[0], +n[1]);
}
function okLL(a, b) {
  if (!isFinite(a) || !isFinite(b)) return null;
  if (Math.abs(a) > 90 || (a < 30 && b > 40 && b <= 90)) [a, b] = [b, a];   // podane odwrotnie (długość, szerokość)
  return Math.abs(a) <= 90 && Math.abs(b) <= 180 ? { lat: a, lon: b } : null;
}
/* adresy i nazwy: najpierw z pamięci (PRG, OSM — działa bez internetu), potem Nominatim, gdy jest internet (10.12.2026) */
async function addrSearch(q, c) {
  const loc = await offlineSearch(q.trim(), c).catch(() => []);
  if (loc.length >= 5 || navigator.onLine === false) return loc;
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=pl&accept-language=pl&addressdetails=0&viewbox=${c.lon - 0.6},${c.lat + 0.4},${c.lon + 0.6},${c.lat - 0.4}&q=${encodeURIComponent(q.trim())}`);
    const web = r.ok ? (await r.json()).map((x) => ({ label: x.display_name, sub: 'Nominatim (internet)', lat: +x.lat, lon: +x.lon, src: 'Nominatim' })) : [];
    const near = (p) => loc.some((x) => Math.abs(x.lat - p.lat) < 0.0005 && Math.abs(x.lon - p.lon) < 0.0008);
    return [...loc, ...web.filter((p) => !near(p))].slice(0, 8);
  } catch { return loc; }
}
const addrList = (list, key) => list.map((x, i) => `<button class="lkpitem" data-${key}="${i}"><b>${esc(x.label)}</b><br><span class="t12 muted">${esc(x.sub || '')}${x.d != null ? ' · ' + distTxt(x.d) : ''}</span></button>`).join('')
  + `<div class="t12 muted" style="padding:4px 10px">${[list.some((x) => x.src === 'PRG') && 'Adresy: PRG (GUGiK)', list.some((x) => x.src !== 'PRG') && 'Nazwy: © OpenStreetMap'].filter(Boolean).join(' · ')}</div>`;
function go(s) { dlog('nav', { to: s, from: me.isCmd ? dtab : screen }); if (s === '@mapa') { const mm = store.get('mapMode', 'mapa'); s = MAPTABS.includes(dtab) || !MAPTABS.includes(mm) || mm === 'plan' ? 'mapa' : mm; } if (me.isCmd && MAPTABS.includes(s) && s !== 'plan') store.set('mapMode', s); if (RP.on && s !== 'mapa') rpClose(); celFit = false; lkpFull = false; linePts = null; areaPts = null; splitPrev = null; TR.pick = ''; measPts = null; celAdd = false; presetMenu = false; if (layerDraw && $('sheet')) { $('sheet').remove(); layerDraw = null; } document.body.classList.remove('lyopen'); if (me.isCmd) { dtab = s; store.set('dtab', s); } else { screen = s; store.set('screen', s); } if (!(me.isCmd && map && MAPTABS.includes(render.key) && MAPTABS.includes(s))) destroyMap(); else { fitClues.k = clueSel; celFit = true; } render(true); }
function renderTabs() {
  // pasek dolny tylko na mapie ratownika (podstrony mają przycisk „wstecz”, jak na makiecie)
  if (ZC()) {   // dowódca na telefonie: pasek dolny jak u zastępcy
    tabsEl.classList.remove('hidden');
    tabsEl.innerHTML = TABS_ZC.map(([k, n, ic]) => `<button data-go="${k}" class="${k === dtab || (k === 'mapa' && MAPTABS.includes(dtab)) || (k === 'zmenu' && ['ustawienia', 'akcje', 'wywiad', 'warunki', 'zadania', 'zespoly', 'lacznosc', 'pulpit'].includes(dtab)) ? 'on' : ''}" style="position:relative">${svg(ic)}${n}${k === 'zpulpit' && attnItems().length ? `<span class="tabbadge">${attnItems().length}</span>` : ''}</button>`).join('');
    return;
  }
  if (me.isCmd) { tabsEl.classList.add('hidden'); return; }
  tabsEl.classList.remove('hidden');
  const nu = inboxUnread();
  tabsEl.innerHTML = (ZR() ? TABS_Z : TABS_R).map(([k, n, ic]) => `<button data-go="${k}" class="${k === screen || (k === 'start' && ['ustawienia', 'slady', 'meldunki', 'punkt'].includes(screen) && ZR()) || (k === 'start' && ['ustawienia', 'slady'].includes(screen)) ? 'on' : ''}" style="position:relative">${svg(ic)}${n}${k === 'wiad' && nu ? `<span class="tabbadge">${nu}</span>` : ''}</button>`).join('');
}
sar.on('inbox', () => { renderTabs(); if (!me.isCmd && screen === 'wiad') render(true); });
tabsEl.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });
const subHeader = (title, sub, to = null) => `<div class="hdr">${to ? `<button class="back" data-go="${to}" aria-label="Wróć">${svg(IC.back)}</button>` : ''}<div class="col"><div class="t20">${title}</div>${sub ? `<div class="t12 muted">${sub}</div>` : ''}</div></div>`;

/* ---------- mapa (wspólna) ---------- */
/* pas wzdłuż linii (Sektory) i pomiar z profilem (Mapa) */
let lineFit = false;
let areaPts = null, splitPrev = null, terLayer = null, planLayer = null;
const splitOpt = { people: store.get('splitPeople', 6), spacing: store.get('sweepSpacing', 15), target: store.get('splitTarget', 60) };
let linePts = null, lineW = 50, lineSeg = 300, measPts = null, measSeq = 0, measArea = store.get('measArea', false);
let map = null, layers = null, drawPts = null, mapLayers = {}, selSector = null;
let keepView = null; // widok mapy do zachowania przy przebudowie ekranu (zmiana dzień/noc)
// lastView: widok mapy z poprzedniej zakładki — po przejściu na inną zakładkę z mapą wracamy do niego bez ponownego dopasowania (obraz nie skacze)
// Wywiad ma własny mały podgląd (ostatnie znane miejsce), więc pamiętamy osobno widok Wywiadu i widok pozostałych map.
let lastMapView = null;   // ostatni widok mapy dowódcy (dla ekranów: „Mój widok mapy”)
const lastViews = {}; let mapKey = 'm', lastView = null;
const viewKey = () => (me.isCmd && dtab === 'wywiad' ? 'w' : 'm');
function destroyMap() { celFit = false; if (map) { try { lastMapView = { c: map.getCenter(), z: map.getZoom() }; lastViews[mapKey] = { c: map.getCenter(), z: map.getZoom(), fa: fittedAll, fs: fittedSector }; } catch { /* mapa bez widoku */ } map.stop(); map._animatingZoom = false; map.remove(); map = null; layers = null; mapLayers = {}; fittedSector = null; fittedAll = 0; } } // _animatingZoom: zaplanowane zakończenie animacji zoomu nie sięga do usuniętej mapy
/* nowa mapa: zabezpieczenie po powrocie z innej strony (np. Ustawień), gdy podkład się nie narysował —
 * utrata kontekstu WebGL (przeglądarka zabiera go przy wielu mapach naraz) albo podkład bez kafelków po wczytaniu:
 * jedna ponowna próba podkładu, a przy utracie kontekstu nowa mapa (5.12.2026) */
function glGuard(m) {
  const gl = m.gl, cv = gl.getCanvas();
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); console.warn('[MeSAR] nowa mapa: utracony kontekst WebGL — buduję mapę od nowa'); setTimeout(() => { if (map === m) { const v = { c: m.getCenter(), z: m.getZoom() }; destroyMap(); keepView = v; render(true); } }, 300); }, { once: true });
  let tries = 0;
  const check = () => {
    if (map !== m || tries++ > 1) return;
    const ids = (gl.getStyle().layers || []).filter((l) => /^v\d+-/.test(l.id) || /^t\d+$/.test(l.id)).map((l) => l.id);
    if (!ids.length) { console.warn('[MeSAR] nowa mapa: brak warstw podkładu — ponawiam'); applyMapLayers(); setTimeout(check, 4000); return; }
    const srcIds = [...new Set(ids.map((id) => (gl.getLayer(id) || {}).source).filter(Boolean))];
    const empty = srcIds.length && srcIds.every((sid) => { const sc = gl.style && gl.style.sourceCaches && gl.style.sourceCaches[sid]; return sc && !Object.keys(sc._tiles || {}).length; });
    if (empty && navigator.onLine !== false) { console.warn('[MeSAR] nowa mapa: podkład bez kafelków — ponawiam'); applyMapLayers(); setTimeout(check, 4000); }
  };
  gl.once('idle', () => setTimeout(check, 1500));
}
function ensureMap(el) {
  if (map) return;
  const c = A.action ? [A.action.baseLat, A.action.baseLon] : pos.lat != null ? [pos.lat, pos.lon] : [unitBase().lat, unitBase().lon];
  mapKey = viewKey(); lastView = lastViews[mapKey] || null;
  const kv0 = keepView || lastView;
  map = (GL_MAP && !fastMap() ? glMap(el, { flat: !me.isCmd }) : L.map(el, { zoomControl: false, attributionControl: false, fadeAnimation: !fastMap() })).setView(kv0 ? kv0.c : c, kv0 ? kv0.z : me.isCmd ? 15 : 16);
  if (!keepView && lastView) { fittedAll = lastView.fa; fittedSector = lastView.fs; }
  setSimpleMaps(!me.isCmd); applyMapLayers();
  layers = L.layerGroup().addTo(map);
  rubber = null; if (me.isCmd) rubberBind(map);
  terLayer = L.layerGroup().addTo(map); terDraw();
  planLayer = L.layerGroup().addTo(map); drawPlanTheo();
  map.on('zoomend', () => { if (me.isCmd && oneMap()) updateMap(); });
  window.mesarMap = map;
  if (GL_MAP && map.gl) glGuard(map);
  if (GL_MAP) { if (me.isCmd && innerWidth >= 900 && store.get('gl3d', false)) map.set3D(true); }   // telefon dowódcy: 3D tylko na życzenie (menu Narzędzia)   // nowa mapa: dostęp z testów i konsoli; widok 3D zapamiętany
  if (map.getBearing) map.on('rotate', () => { const ic = document.getElementById('northIc'); if (ic) ic.style.transform = `rotate(${-map.getBearing()}deg)`; const b = ic && ic.closest('button'); if (b) b.classList.toggle('on', Math.abs(map.getBearing()) > 1 || map.gl.getPitch() > 1); });
  map.on('moveend', () => { if (me.isCmd && (drawPts || linePts || areaPts)) loadSnap(); if (!me.isCmd && visOn('sektory')) updateMap(); });   // ratownik: etykieta własnego sektora idzie za widokiem
  map.on('click', (e) => {
    if (zDraw) { if (zDraw.length < ZDRAW_MAX) { zDraw.push({ lat: e.latlng.lat, lon: e.latlng.lng }); updateMap(); zDrawBar(); } return; }
    if (ZR() && !me.isCmd) { const sc = sectorAt({ lat: e.latlng.lat, lon: e.latlng.lng }); if (sc) zSecSheet(sc.no); return; }
    if (tropMode && me.isCmd) { tropMode = false; tropSheet({ lat: e.latlng.lat, lon: e.latlng.lng }); }
    else if (pointMode && me.isCmd) { pointMode = false; const b = $('ptBtn'); if (b) b.classList.remove('on'); pointSheet(null, { lat: e.latlng.lat, lon: e.latlng.lng }); }
    else if (measPts && oneMap()) { measPts.push({ lat: e.latlng.lat, lon: e.latlng.lng }); updateMap(); renderMeas(); }
    else if (celAdd && me.isCmd && dtab === 'cele') { const own = celeOwn(); const o = { id: 'own' + Date.now().toString(36), name: 'Cel ' + (own.length + 1), lat: e.latlng.lat, lon: e.latlng.lng }; store.set('celeOwn', [...own, o].slice(-20)); celAdd = false; celAddUi(); pickCel({ type: 'own', ...o });
      // 21.12.2026: od razu nazwa i wysłanie zespołom jako punkt na mapie (zadanie można dodać później); „✕” = cel zostaje tylko u dowódcy
      if (A.action) pointSheet(null, { lat: o.lat, lon: o.lon, kind: 8, name: '', note: '', radius: 0, focusName: true, onSaved: (no) => {
        const pt = A.points.get(no); celLink(o.id, no);
        if (pt && pt.name) store.set('celeOwn', celeOwn().map((y) => (y.id === o.id ? { ...y, name: pt.name } : y)));
        if (celSel && celSel.id === o.id && pt && pt.name) celSel = { ...celSel, name: pt.name };
        renderSide(); updateMap();
      } }); }
    else if (me.isCmd && dtab === 'teren' && TR.pick) terPick(e.latlng);
    else if (me.isCmd && dtab === 'bsp' && BU.pick) bspPick(e.latlng);
    else if (me.isCmd && dtab === 'pogoda') wxMeteo(e.latlng.lat, e.latlng.lng, `${e.latlng.lat.toFixed(3)} N ${e.latlng.lng.toFixed(3)} E`);
    else if (areaPts && areaPts.length < 20) { areaPts.push(snapLL(e.latlng)); splitPrev = null; updateMap(); renderSide(); }
    else if (linePts && linePts.length < 40) { linePts.push(snapLL(e.latlng)); updateMap(); renderSide(); }
    else if (drawPts && drawPts.length >= 3 && map.latLngToContainerPoint([drawPts[0].lat, drawPts[0].lon]).distanceTo(e.containerPoint) < 16) newSecSheet();   // klik w pierwszy narożnik = koniec rysowania
    else if (drawPts && drawPts.length < SEC_MAX) { drawPts.push(snapLL(e.latlng)); updateMap(); renderSide(); if (drawPts.length === SEC_MAX) newSecSheet(); }
    else if (me.isCmd && dtab === 'wywiad') setLkp(e.latlng.lat, e.latlng.lng);
    else if (Date.now() - memDownAt < 800) { /* puszczenie po kliknięciu znacznika ratownika / zespołu */ }
    else if (!me.isCmd || MAPTABS.includes(dtab)) mapInfo(e.latlng);   // pusta mapa: wydzielenie leśne i strefy PANSA (8.12.2026)
  });
  if (!keepView && !lastView && !me.isCmd && pos.lat != null && !A.action) map.setView([pos.lat, pos.lon], 16);
}
/* ---------- wybór warstw: szybki przełącznik podkładu i zestawy na mapie, pełna lista w panelu z boku (telefon: arkusz od dołu) ---------- */
const PRINT_LIGHT = { className: 'baselight', dark: false };
const BASE_SHORT = { ortom: 'Lotnicza', bdot: 'Mapa', bdotd: 'Mapa', osmm: 'Miasto', topom: 'Topo', osm: 'OSM', topo: 'Topo GUGiK', orto: 'Lotnicza', ortohr: 'Lotnicza HR', otm: 'Turyst.', mapycz: 'Turyst.', mapyzima: 'Zima', esri: 'Lotnicza', esritopo: 'Esri Topo', cyclosm: 'CyclOSM', hot: 'HOT', none: 'Brak' };
/* 9.12.2026 (makieta docs/makiety/mapy/A): 6 podstawowych podkładów z podglądem; reszta w „Inne źródła” */
const MAIN_BASES = [   // 9.12.2026: 4 podkłady z podglądem (Turystyczna i Bez podkładu przeniesione do „Inne źródła”); w opisie źródło
  { id: 'mesar', name: 'Mapa wektorowa', sub: 'z BDOT10k GUGiK · noc i dzień', keys: ['bdot', 'bdotd'], thumb: 'bdot' },
  BAZA   // 19.12.2026: serwer bazy — najpierw ortofotomapa z jego dysku (bez internetu)
    ? { id: 'zdj', name: 'Lotnicza', sub: 'ortofotomapa z serwera bazy · Esri / GUGiK', keys: ['ortom', 'esri', 'orto', 'ortohr'], thumb: 'photo', src: [['ortom', 'Serwer bazy'], ['esri', 'Esri'], ['orto', 'GUGiK'], ['ortohr', 'GUGiK HR']] }
    : { id: 'zdj', name: 'Lotnicza', sub: 'zdjęcia Esri / GUGiK', keys: ['esri', 'orto', 'ortohr'], thumb: 'photo', src: [['esri', 'Esri'], ['orto', 'GUGiK'], ['ortohr', 'GUGiK HR']] },
  { id: 'miasto', name: 'Miasto', sub: 'z OpenStreetMap · ulice, numery', keys: ['osmm', 'osmmL', 'osmmD'], thumb: 'osm' },
  { id: 'topo', name: 'Topograficzna', sub: 'z GUGiK · poziomice', keys: ['topom'], thumb: 'topo' },
];
const isDayTheme = () => document.documentElement.dataset.theme === 'dzien';
const mainOf = (k) => MAIN_BASES.find((m) => m.keys.includes(k));
const mainPick = (m) => (m.id === 'mesar' ? (isDayTheme() ? 'bdotd' : 'bdot') : m.id === 'tur' ? (mapyKey() ? 'mapycz' : 'otm') : m.keys[0]);
const sameMain = (a, b) => a === b || (!!mainOf(a) && mainOf(a) === mainOf(b));
const otherBases = () => Object.keys(BASES).filter((k) => !mainOf(k) && !BASES[k].hidden);
const thumbImg = (k) => {   // 9.12.2026: prawdziwe kafelki okolic Wapienicy (z14) z tym samym przyciemnieniem co podkład na mapie (.basedark) — miniatura wygląda jak mapa w danym motywie
  const t = (mainOf(k) || {}).thumb || { mapycz: 'tur', otm: 'tur', none: 'none', mapyzima: 'tur', esritopo: 'topo', topo: 'topo', cyclosm: 'osm', hot: 'osm', osm: 'osm' }[k] || 'osm', b = BASES[k] || {}, day = isDayTheme();
  if (t === 'none') return '<img src="img/mapy/none.svg" alt="" draggable="false">';
  if (t === 'bdot') return `<img src="img/mapy/${day ? 'bdotd' : 'bdot'}.jpg" alt="" draggable="false">`;   // 11.12.2026: jasna wektorowa z prawdziwego zrzutu motywu dziennego (workflow „Miniatury map”)
  const dark = BASES[k] ? baseDark(b) : !day;   // ten sam warunek co podkład na mapie (maps.js baseDark)
  return `<img src="img/mapy/${t}.jpg" class="${dark ? 'thdark' : ''}" alt="" draggable="false">`;
};
const baseBadge = (k) => { const b = BASES[k] || {}; return b.kind === 'none' ? '' : b.offline || (b.url || '').includes('/tiles/') ? '<span class="lybadge off">offline</span>' : '<span class="lybadge net">internet</span>'; };
const LYIC = { tree: '<path d="M12 3 6 12h4l-4 6h12l-4-6h4z"/><path d="M12 18v3"/>', mount: '<path d="M3 20 9 9l4 6 3-4 5 9z"/>', drop: '<path d="M12 3s7 7 7 12a7 7 0 0 1-14 0c0-5 7-12 7-12z"/>',
  city: '<path d="M3 21V9l6-3v15M9 21V4l8 4v13M17 21v-9l4 2v7M3 21h18"/>', drone: '<circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/><path d="M8 8l8 8M16 8l-8 8"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', road: '<path d="M8 3 4 21M16 3l4 18M12 5v2M12 11v2M12 17v2"/>', cloud: '<path d="M7 18a5 5 0 0 1 0-10 6 6 0 0 1 11 2 4 4 0 0 1 0 8z"/>', star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>' };
const lyi = (k, sz = 16) => `<svg class="lyi" viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${LYIC[k] || ''}</svg>`;
const GRP_IC = { Teren: 'mount', Las: 'tree', 'Drogi, adresy, szlaki': 'road', 'Woda i ogień': 'drop', 'Dron i lotnictwo': 'drone', 'Pogoda i łączność': 'cloud' };
const FAV0 = ['bdot', BAZA ? 'ortom' : 'esri', 'osmm'];   // Mapa, Lotnicza (serwer bazy: z jego dysku), Miasto
const favBases = () => { const f = (mapCfg().fav || FAV0).filter((k) => BASES[k] && !(BAZA && BASES[k].hidden && !mainOf(k))); return f.length ? f.slice(0, 3) : FAV0; };
/* zestawy: podkład + nakładki pod typ działań; własne zestawy dowódcy w store 'mapPresets' */
const MAP_PRESETS = [   // 9.12.2026: 6 zestawów „do czego” (makieta A), na naszych mapach offline tam, gdzie się da
  { id: 'las', ic: 'tree', name: 'Las', base: 'bdot', over: ['hike'], sub: 'Mapa wektorowa (BDOT) z granicami wydzieleń i młodnikami · szlaki' },
  { id: 'gory', ic: 'mount', name: 'Góry', base: 'topom', over: ['hike', 'mtb'], sub: 'topograficzna GUGiK · szlaki piesze i MTB' },
  { id: 'woda', ic: 'drop', name: 'Woda', base: 'bdot', over: ['doly', 'powodz', 'water'], sub: 'Mapa wektorowa (BDOT) · koryta i zagłębienia · powódź · hydranty' },
  { id: 'miasto', ic: 'city', name: 'Miasto', base: 'osmm', over: ['adresy', 'water', 'plkPrzej', 'plkPkt'], sub: 'Miasto (OSM) · numery domów · hydranty · przejazdy i stacje' },
  { id: 'dron', ic: 'drone', name: 'Dron', base: 'bdot', over: ['pansa', 'pansaDss', 'pansaTwr', 'pansaObst'], sub: 'Mapa wektorowa (BDOT) · strefy PANSA · DSS · Drone Tower · przeszkody' },
];
const userPresets = () => store.get('mapPresets', []);
if (store.get('mapcfg', null) == null && store.get('roleChosen', false) && store.get('myId', null) === 0) setMapCfg({ base: 'topom', over: ['relief'], op: { relief: 0.35 } });   // dowódca bez własnych ustawień: topo z cieniowaniem rzeźby
/* 6. zestaw zależy od motywu (9.12.2026): w ciemnym „Dzień” = jasna OSM MeSAR, w jasnym „Noc” = ciemna OSM MeSAR */
const themePreset = () => (isDayTheme() ? { id: 'noc', ic: 'moon', name: 'Noc', base: 'osmmD', over: [], sub: 'Miasto (OSM) ciemna', exact: true }
  : { id: 'dzien', ic: 'sun', name: 'Dzień', base: 'osmmL', over: [], sub: 'Miasto (OSM) jasna', exact: true });
const allPresets = () => [...MAP_PRESETS, themePreset(), ...userPresets()];
const presetSub = (p) => p.sub || [BASE_SHORT[p.base] || '', ...p.over.map((k) => ((OVERLAYS[k] || {}).name || '').replace(/\s*\(.*\)$/, '').split(/[,:—]/)[0].trim().toLowerCase()).filter(Boolean)].join(' · ');
const samePreset = (p, c) => (p.base === c.base || (!p.exact && sameMain(p.base, c.base))) && p.over.length === (c.over || []).length && p.over.every((k) => (c.over || []).includes(k));
function setLayers(fn) { const x = mapCfg(); fn(x); setMapCfg(x); if (map) applyMapLayers(); refreshLayerUi(); }
/* nowa mapa (MapLibre, glmap.js) ma własne podkłady i nakładki; Leaflet — maps.js */
function hasWebgl() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } }
/* co ratownik pobiera do pracy bez sieci: wektor BDOT (z wysokością) albo OSM MeSAR */
const rescKeys = () => (rescVecOn() ? ['bdot'] : ['osmm']);
/* czy obszar akcji ratownika ma BDOT na serwerze — wtedy podkład wektorowy, inaczej OSM MeSAR */
async function checkRescVec() {
  if (me.isCmd || !GL_MAP) return;
  const pk = store.get('pack', null);
  const c = A.action ? { lat: A.action.baseLat, lon: A.action.baseLon } : pos.lat != null ? { lat: pos.lat, lon: pos.lon } : pk && pk.c ? { lat: pk.c[0], lon: pk.c[1] } : null;
  const on = c ? await bdotCovers(c.lat, c.lon) : store.get('rescVecLast', false);   // bez akcji i pozycji: jak ostatnio
  store.set('rescVecLast', on);
  if (setRescVec(on) && map) applyMapLayers();
}
let vecA = undefined;
sar.on('change', () => {
  const k = A.action ? A.action.id : null; if (k === vecA) return;
  const first = vecA !== undefined; vecA = k;
  checkRescVec().then(() => {   // przy „Dołącz”: paczka misji sama (mapa obszaru), gdy jest internet
    if (!first || me.isCmd || !A.action || !A.action.joined || !netOn() || demo.on) return;
    const pk = store.get('pack', null), same = pk && pk.a === A.action.id;
    packDownload(same ? pk : { a: A.action.id, n: A.action.name, c: [A.action.baseLat, A.action.baseLon], r: 4 }, true);
  }).catch(() => {});
});
setTimeout(() => checkRescVec().catch(() => {}), 500);
/* ratownik: zawsze nowa mapa (płaska, bez 3D), gdy telefon ma WebGL — podkład wektorowy BDOT; wyłącznik: Ustawienia → „Mapa wektorowa” */
const GL_MAP = !!(window.maplibregl && (me.isCmd ? store.get('glMap', false) : store.get('rescVec', true) && hasWebgl()));
/* 20.12.2026: mapa w Wywiadzie (wskazanie ostatniego znanego miejsca) jak mini-mapa na Pulpicie — zwykła, rastrowa, z najszybszym podkładem */
const fastMap = () => me.isCmd && dtab === 'wywiad';
function applyMapLayers() { if (map && map.applyLayers) map.applyLayers(); else if (map) applyLayers(map, mapLayers, { fast: fastMap() }); drawLegend(); }
/* Legenda mapy BDOT10k: z bieżącego stylu (wariant wg motywu, suwaki, warstwy) — te same kolory co na mapie */
const isVecBase = () => me.isCmd && (BASES[mapCfg().base] || {}).kind === 'maplibre';
function legendHtml(compact = false) {
  const def = BASES[mapCfg().base] || {}, o = styleOpts(), v = variantFor(def, document.documentElement.dataset.theme, o);
  const sw = ([, t, col, cs]) => t === 'line' ? `<svg width="34" height="12" aria-hidden="true"><line x1="3" y1="6" x2="31" y2="6" stroke="${cs || 'transparent'}" stroke-width="8" stroke-linecap="round"/><line x1="3" y1="6" x2="31" y2="6" stroke="${col}" stroke-width="5" stroke-linecap="round"/></svg>`
    : t === 'dash' ? `<svg width="34" height="12" aria-hidden="true"><line x1="2" y1="6" x2="32" y2="6" stroke="${col}" stroke-width="2.5" stroke-dasharray="6 3"/></svg>`
    : t === 'dot' ? `<svg width="34" height="12" aria-hidden="true"><circle cx="17" cy="6" r="4" fill="${col}"/></svg>` : `<span class="legsq" style="background:${col};${cs ? 'border-color:' + cs : ''}"></span>`;
  const items = legendItems(v, o).filter((x) => !compact || (x[1] && (x[0].startsWith('Autostr') || x[0].startsWith('Główna') || x[0].startsWith('Lokalna') || x[0].startsWith('Wewn') || x[0] === 'Las' || x[0].startsWith('Ścieżka'))));
  return items.map((x) => x[1] == null ? `<div class="legh">${x[0]}</div>` : `<div class="legi">${sw(x)}<span>${x[0]}</span></div>`).join('');
}
function drawLegend() {
  const dm = app.querySelector('.dmap'); let el = dm && dm.querySelector('#mapLegend');
  if (!dm || !isVecBase() || !store.get('legendOn', false)) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'mapLegend'; el.className = 'maplegend'; dm.appendChild(el); }
  el.innerHTML = `<div class="row between"><b>Legenda · BDOT10k</b><button class="ibtn" style="width:32px;height:32px" data-legx aria-label="Zamknij legendę">✕</button></div>${legendHtml()}`;
  el.querySelector('[data-legx]').onclick = () => { store.set('legendOn', false); mountLayerUi(); };
}
function applyPreset(p) { setLayers((x) => { x.base = BASES[p.base] && !(BASES[p.base].needsKey && !mapyKey()) ? (p.base === 'bdot' && isDayTheme() ? 'bdotd' : p.base) : x.base; x.over = [...p.over.filter((k) => OVERLAYS[k]), ...(x.over || []).filter((k) => k.startsWith('user:'))]; if (p.op) x.op = { ...(x.op || {}), ...p.op }; }); toast(`Zestaw: ${p.name}`, 1800); }
let presetMenu = false, layerDraw = null;
/* przyciski na mapie dowódcy: dokładane obok przycisku warstw po każdym narysowaniu ekranu */
function mountLayerUi() {
  if (!me.isCmd) return;
  const lb = app.querySelector('.dmap [data-layers], .lkpbox [data-layers]'); if (!lb || !$('map')) return;
  const host = lb.parentElement;
  if (host.style) Object.assign(host.style, { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px' });   // przycisk warstw zawsze w prawym rogu nad szerszym przełącznikiem
  let q = host.querySelector('#lyQuick'); if (!q) { q = document.createElement('div'); q.id = 'lyQuick'; q.className = 'lyquick'; lb.insertAdjacentElement('afterend', q); }
  const c = mapCfg(), fav = favBases();
  const curP = allPresets().find((p) => samePreset(p, c));
  q.innerHTML = `<div class="lyqrow">${visMapTab() && visHidden() ? `<button class="btn small" id="lyVisAll" style="height:40px;background:var(--surf);border-color:var(--warn);color:var(--warn)" title="Część warstw akcji jest ukryta — pokaż wszystko">Ukryte: ${visHidden()} · pokaż</button>` : ''}<button class="lyzp ${presetMenu ? 'on' : ''}" id="lyPresetBtn" aria-expanded="${presetMenu}">${curP && curP.ic ? lyi(curP.ic, 15) : ''}${curP ? 'Zestaw: ' + esc(curP.name) : 'Zestawy'}</button>${fav.map((k) => `<button class="lyq ${sameMain(c.base, k) ? 'on' : ''}" data-qbase="${k}" title="${esc(BASES[k].name)}" aria-label="Podkład: ${esc(BASES[k].name)}">${BASE_SHORT[k] || BASES[k].name}</button>`).join('')}</div>
    <div class="row" style="gap:8px;justify-content:flex-end">${isVecBase() ? `<button class="btn small ${store.get('legendOn', false) ? 'on' : ''}" id="lyLegBtn" style="background:${store.get('legendOn', false) ? '' : 'var(--surf)'}">Legenda</button>` : ''}</div>
    ${presetMenu ? `<div class="lymenu">${allPresets().map((p, i) => `<button class="lypreset ${samePreset(p, c) ? 'on' : ''}" data-preset="${i}"><b>${esc(p.name)}</b><span>${esc(presetSub(p))}</span></button>`).join('')}<button class="btn small" id="lyPresetSave" style="border-style:dashed">+ Zapisz obecny układ</button>${userPresets().length ? '<button class="btn small" id="lyPresetDel">Usuń własny zestaw…</button>' : ''}</div>` : ''}`;
  q.querySelectorAll('[data-qbase]').forEach((b) => (b.onclick = () => setLayers((x) => { const k = b.dataset.qbase, m = mainOf(k); x.base = m && m.id === 'mesar' ? mainPick(m) : k; })));
  q.querySelector('#lyPresetBtn').onclick = () => { presetMenu = !presetMenu; mountLayerUi(); };
  if (q.querySelector('#lyLegBtn')) q.querySelector('#lyLegBtn').onclick = () => { store.set('legendOn', !store.get('legendOn', false)); mountLayerUi(); };
  drawLegend();
  if (q.querySelector('#lyVisAll')) q.querySelector('#lyVisAll').onclick = () => { store.set('mapVis', {}); store.set('ringsOn', true); render(true); };
  q.querySelectorAll('[data-preset]').forEach((b) => (b.onclick = () => { presetMenu = false; applyPreset(allPresets()[+b.dataset.preset]); }));
  if (q.querySelector('#lyPresetSave')) q.querySelector('#lyPresetSave').onclick = async () => {
    const name = (await askPrompt('Nazwa zestawu (np. „Nocne poszukiwania”):') || '').trim().slice(0, 24); if (!name) return;
    const x = mapCfg(); store.set('mapPresets', [...userPresets().filter((p) => p.name !== name), { id: 'u' + Date.now().toString(36), name, base: x.base, over: (x.over || []).filter((k) => OVERLAYS[k]), op: x.op || {} }].slice(-8));
    presetMenu = false; mountLayerUi(); toast(`Zapisano zestaw „${name}”`, 2000);
  };
  if (q.querySelector('#lyPresetDel')) q.querySelector('#lyPresetDel').onclick = async () => {
    const name = (await askPrompt('Który własny zestaw usunąć? ' + userPresets().map((p) => p.name).join(', ')) || '').trim(); if (!name) return;
    store.set('mapPresets', userPresets().filter((p) => p.name.toLowerCase() !== name.toLowerCase())); mountLayerUi();
  };
  // włączone nakładki: paski na dole mapy z krzyżykiem
  const dm = app.querySelector('.dmap'); if (!dm) return;
  let ch = dm.querySelector('#lyChips'); if (!ch) { ch = document.createElement('div'); ch.id = 'lyChips'; ch.className = 'lychips'; dm.appendChild(ch); }
  const act = (c.over || []).filter((k) => OVERLAYS[k]);
  ch.classList.toggle('hidden', !act.length || !!measPts || !!$('sheet'));
  ch.innerHTML = act.map((k) => `<span class="lychip">${OVERLAYS[k].name.replace(/\s*\(.*\)$/, '')}<button data-choff="${k}" aria-label="Wyłącz: ${OVERLAYS[k].name}">✕</button></span>`).join('');
  ch.querySelectorAll('[data-choff]').forEach((b) => (b.onclick = () => setLayers((x) => { x.over = (x.over || []).filter((k) => k !== b.dataset.choff); })));
}
function refreshLayerUi() { mountLayerUi(); if (layerDraw && $('sheet')) layerDraw(); }
let lySearch = '', lyOpen = new Set(), lyMoreBases = false, lyStyle = false, lyStyleT = 0, lyTab = 'baza';
/* Styl mapy BDOT10k (Makieta 4): gotowe style + suwaki + warstwy; osobno dla trybu jasnego i ciemnego, zapis w przeglądarce */
const ST_SLIDERS = [['roads', 'Jasność dróg', 10, 100, 5, (v) => v + '%'], ['minorZoom', 'Drobne drogi od przybliżenia', 12, 16, 0.5, (v) => v], ['lineW', 'Grubość linii', 0.6, 1.8, 0.1, (v) => '×' + (+v).toFixed(1)], ['shade', 'Cieniowanie terenu', 0, 100, 5, (v) => v + '%'], ['forest', 'Kolor lasu', 0, 100, 5, (v) => v + '%'], ['bld3dOp', 'Przezroczystość budynków 3D', 0, 90, 5, (v) => v + '%']];
const ST_TOGGLES = [['wydzielenia', 'Wydzielenia leśne (BDL)'], ['sciezki', 'Ścieżki'], ['chodniki', 'Chodniki i aleje'], ['lesne', 'Drogi leśne i gruntowe'], ['budynki', 'Budynki'], ['bud3d', 'Budynki 3D'], ['bagna', 'Bagna'], ['punkty', 'Kapliczki, bunkry, mosty'], ['nazwyUlic', 'Nazwy ulic i numery dróg'], ['mniejNazw', 'Nazwy: mniej']];
function styleSection() {
  const o = styleOpts(), t = document.documentElement.dataset.theme === 'dzien' ? 'jasnego' : 'ciemnego';
  return `<div class="row between"><button class="stbtn" style="font-size:13px;flex:none;width:auto;padding:8px 14px" id="stBack">‹ Warstwy</button><span class="t12 muted">dla trybu ${t}</span></div>
    <div class="sec">Gotowy styl</div><div class="grid2" style="gap:8px">${Object.entries(PRESETS).map(([k, p]) => `<button class="stbtn ${o.preset === k ? 'on' : ''}" style="font-size:13px" data-preset="${k}">${p.name}</button>`).join('')}</div>
    <div class="sec">Kolory i drogi</div><div class="col" style="gap:8px">${ST_SLIDERS.map(([k, n, a, b, st, f]) => `<label class="col" style="gap:2px"><span class="row between t13"><span>${n}</span><span class="muted" data-stv="${k}">${f(o[k])}</span></span><input type="range" min="${a}" max="${b}" step="${st}" value="${o[k]}" data-st="${k}"></label>`).join('')}</div>
    <div class="sec">Kamera 3D</div><div class="row" style="gap:6px;flex-wrap:wrap;align-items:center"><span class="t12 muted" style="width:120px">Nachylenie do</span>${[[60, '60° · płynniej'], [75, '75°'], [85, '85° · horyzont']].map(([d, n]) => `<button class="chipsel ${(+o.pitch3d || 60) === d ? 'on' : ''}" data-pitch="${d}">${n}</button>`).join('')}</div>
    <div class="sec">Kolor budynków</div>${[['bldg', '2D (płaskie)'], ['bldg3d', '3D']].map(([k, n]) => `<div class="row" style="gap:6px;flex-wrap:wrap;align-items:center"><span class="t12 muted" style="width:86px">${n}</span>${BLDG_COLORS.map(([col, nm]) => `<button class="bldsw ${(o[k] || '') === col ? 'on' : ''}" data-bld="${k}:${col}" title="${nm}" aria-label="Budynki ${n}: ${nm}" style="background:${col || (k === 'bldg3d' ? BLDG3D_DEFAULT : 'transparent')}">${col ? '' : 'styl'}</button>`).join('')}</div>`).join('')}
    <div class="sec">Warstwy mapy</div><div class="grid2" style="gap:8px">${ST_TOGGLES.map(([k, n]) => `<button class="stbtn ${o[k] ? 'on' : ''}" style="font-size:13px" data-stt="${k}">${n}</button>`).join('')}</div>
    <div class="sec">Podgląd</div><div class="legprev" id="stPrev">${legendHtml(true)}</div>
    <div class="t12 muted">Poziomice są osobną nakładką (Nakładki → Teren). Zmiany widać od razu, mapa nie jest pobierana od nowa.</div>
    <div class="row" style="gap:8px"><button class="btn" style="flex:1" id="stReset">Przywróć domyślne</button><button class="btn primary" style="flex:1" id="stDone">Gotowe</button></div>`;
}
/* Na mapie (dowódca): ukrywanie warstw akcji na Mapie, w Sektorach i Celach — ludzie, ślady (z filtrem czasu), sektory, podpisy,
 * tropy, punkty, kręgi ISRID, plan SARIA, goście z lokalizatorem, drony, dokładność GPS. Ustawienie zostaje w urządzeniu. */
const VIS = [['ludzie', 'Ratownicy'], ['slady', 'Ślady'], ['sektory', 'Sektory'], ['pokrycie', 'Pokrycie śladem'], ['cele', 'Cele i trasy'], ['podpisy', 'Podpisy przy znacznikach'], ['tropy', 'Tropy i trasa obserwacji'], ['punkty', 'Punkty akcji'], ['kregi', 'Kręgi ISRID'], ['saria', 'Plan SARIA'], ['goscie', 'Goście i lokalizator'], ['drony', 'Drony'], ['dokl', 'Dokładność GPS'], ['luki', 'Miejsca utraty łączności']];
const VIS_OFF = ['dokl', 'luki'];
const TRACK_MIN = [[15, '15 min'], [60, '1 h'], [180, '3 h'], [0, 'całe']];
const visMapTab = () => me.isCmd && (MAPTABS.includes(dtab) || dtab === 'cele');
const oneMap = () => me.isCmd && MAPTABS.includes(dtab);
function visOn(k) { if (!visMapTab()) return true; if (k === 'kregi') return store.get('ringsOn', true); const v = store.get('mapVis', {}); return v[k] ?? !VIS_OFF.includes(k); }
function setVis(k, on) { if (k === 'kregi') store.set('ringsOn', on); else store.set('mapVis', { ...store.get('mapVis', {}), [k]: on }); }
const visHidden = () => VIS.filter(([k]) => !VIS_OFF.includes(k) && !visOn(k)).length;
const trackCut = () => { const m = store.get('trackMin', 0); return visMapTab() && m ? Date.now() - m * 60e3 : 0; };
function visSection() {
  const tm = store.get('trackMin', 0), hidden = visHidden();
  return `<div class="sec">Na mapie · akcja${hidden ? ` · <span class="warn">ukryte ${hidden}</span>` : ''}</div>
    <div class="grid2" style="gap:6px">${VIS.map(([k, n]) => `<button class="stbtn ${visOn(k) ? 'on' : ''}" style="font-size:13px;min-height:38px" data-vis="${k}" aria-pressed="${visOn(k)}">${n}</button>`).join('')}</div>
    <div class="row" style="gap:6px;align-items:center;flex-wrap:wrap"><span class="t13 muted">Ślady z ostatnich</span>${TRACK_MIN.map(([v, n]) => `<button class="chipsel ${tm === v ? 'on' : ''}" data-tmin="${v}">${n}</button>`).join('')}</div>
    ${hidden ? '<button class="btn small" id="visAll">Pokaż wszystko</button>' : ''}`;
}
function layerSheet() {
  if ($('sheet') && layerDraw) { $('sheet').remove(); layerDraw = null; document.body.classList.remove('lyopen'); if (map) setTimeout(() => map && map.invalidateSize(), 30); mountLayerUi(); return; }   // drugi raz ten sam przycisk = zamknij
  const key = mapyKey(), side = me.isCmd && innerWidth >= 900;
  const el = document.createElement('div'); el.id = 'sheet'; if (side) el.className = 'side';
  lySearch = ''; lyOpen = new Set(OVERLAY_GROUPS.filter((g) => (mapCfg().over || []).some((k) => (OVERLAYS[k] || {}).grp === g)));
  const fit = () => { document.body.classList.toggle('lyopen', side && !!$('sheet') && !!layerDraw); const db = app.querySelector('.dbody'); if (side && db) el.style.top = Math.round(db.getBoundingClientRect().top) + 'px';   // pod nagłówkiem: Apel i SF9 zostają pod ręką
    if (map) setTimeout(() => map && map.invalidateSize(), 30); };
  const close = () => { el.remove(); layerDraw = null; fit(); mountLayerUi(); };
  const draw = () => {
    const c = mapCfg(), fav = favBases(), q = lySearch.trim().toLowerCase(), has = (n) => !q || n.toLowerCase().includes(q);
    const ovBtn = ([k, o]) => { const nokey = o.needsKey && !store.get(o.needsKey, ''); return `<button class="stbtn ${(c.over || []).includes(k) ? 'on' : ''}" style="font-size:13px" data-over="${k}" ${nokey ? 'disabled title="wpisz klucz w Ustawieniach"' : ''}>${o.name}${nokey ? ' (klucz)' : ''}</button>`; };
    const baseBtn = ([k, b]) => `<span class="lybase"><button class="stbtn ${c.base === k ? 'on' : ''}" style="font-size:13px" data-base="${k}" ${b.needsKey && !key ? 'disabled title="wpisz klucz w Ustawieniach"' : ''}>${b.name}${b.needsKey && !key ? ' (klucz)' : ''}</button><button class="lystar ${fav.includes(k) ? 'on' : ''}" data-fav="${k}" aria-label="${fav.includes(k) ? 'Zdejmij z szybkiego przełącznika' : 'Dodaj do szybkiego przełącznika'}: ${b.name}">★</button></span>`;
    const act = (c.over || []).filter((k) => OVERLAYS[k] && (me.isCmd || !OVERLAYS[k].cmd));
    const focus = document.activeElement && document.activeElement.id === 'lyQ', caret = focus ? document.activeElement.selectionStart : 0;
    if (lyStyle && !(me.isCmd && (BASES[c.base] || {}).kind === 'maplibre')) lyStyle = false;
    if (lyStyle) {
      el.innerHTML = `<div class="sheetbox"><div class="row between"><div class="t17">Styl mapy BDOT10k</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>${styleSection()}</div>`;
      const live = (patch) => { setStyleOpts(patch); clearTimeout(lyStyleT); if (el.querySelector('#stPrev')) el.querySelector('#stPrev').innerHTML = legendHtml(true); lyStyleT = setTimeout(() => { applyMapLayers(); if (map && map.is3D && map.is3D()) map.set3D(true); }, 250); };
      el.querySelector('[data-x]').onclick = close;
      el.querySelector('#stBack').onclick = el.querySelector('#stDone').onclick = () => { lyStyle = false; draw(); };
      el.querySelector('#stReset').onclick = () => { setStyleOpts(null); applyMapLayers(); draw(); };
      el.querySelectorAll('[data-preset]').forEach((b) => (b.onclick = () => { live({ preset: b.dataset.preset }); draw(); }));
      el.querySelectorAll('[data-pitch]').forEach((b) => (b.onclick = () => { live({ pitch3d: +b.dataset.pitch }); draw(); }));
      el.querySelectorAll('[data-bld]').forEach((b) => (b.onclick = () => { const [k, col] = b.dataset.bld.split(':'); live({ [k]: col }); draw(); }));
      el.querySelectorAll('[data-stt]').forEach((b) => (b.onclick = () => { live({ [b.dataset.stt]: !styleOpts()[b.dataset.stt] }); draw(); }));
      el.querySelectorAll('[data-st]').forEach((r) => (r.oninput = () => { const k = r.dataset.st, d = ST_SLIDERS.find((x) => x[0] === k); el.querySelector(`[data-stv="${k}"]`).textContent = d[5](r.value); live({ [k]: +r.value }); }));
      return;
    }
    const legends = `${(c.over || []).includes('doly') ? `<div class="row" style="gap:10px;flex-wrap:wrap;font-size:12px"><span class="muted">Zagłębienia — głębokość względem otoczenia:</span>${DOLY_LEGEND.map(([n, col]) => `<span class="row" style="gap:4px"><span class="sq" style="background:${col}"></span>${n}</span>`).join('')}<span class="muted">z modelu terenu GUGiK; nie wykrywa wszystkich dołów — tylko dla naszego obszaru</span></div>` : ''}
      ${(c.over || []).includes('aspect') ? `<div class="row" style="gap:10px;flex-wrap:wrap;font-size:12px"><span class="muted">Stok opada na:</span>${ASPECT_LEGEND.map(([n, col]) => `<span class="row" style="gap:4px"><span class="sq" style="background:${col}"></span>${n}</span>`).join('')}</div>` : ''}
      ${(c.over || []).includes('slope') ? `<div class="row" style="gap:10px;flex-wrap:wrap;font-size:12px">${SLOPE_LEGEND.map(([n, col]) => `<span class="row" style="gap:4px"><span class="sq" style="background:${col}"></span>${n}</span>`).join('')}<span class="muted">model ok. 30 m — urwiska mogą być bardziej strome</span></div>` : ''}`;
    if (me.isCmd) {   // 9.12.2026: panel „Mapa” z trzema kartami (makieta docs/makiety/mapy/A.png)
      const hid = visMapTab() ? visHidden() : 0, tabsL = [['baza', 'Podkład'], ['nak', `Nakładki${act.length ? ` <i>${act.length}</i>` : ''}`], ...(visMapTab() ? [['akcja', `Akcja${hid ? ` <i class="w">${hid}</i>` : ''}`]] : [])];
      if (lyTab === 'akcja' && !visMapTab()) lyTab = 'baza';
      const tab = q ? 'nak' : lyTab;
      const onList = act.length ? `<div class="sec">Włączone nakładki · na górze = na wierzchu</div><div class="col" style="gap:6px">${act.map((k, i) => `<div class="row lyonr" style="gap:6px;align-items:center">${lyi(GRP_IC[OVERLAYS[k].grp] || 'mount', 15)}<span class="t13" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(OVERLAYS[k].name)}">${OVERLAYS[k].name}</span>${overlayHasOpacity(k) ? `<input type="range" min="10" max="100" step="5" value="${Math.round(overlayOpacity(k) * 100)}" data-op="${k}" style="width:70px;min-height:0" aria-label="Przezroczystość: ${OVERLAYS[k].name}"><span class="t12 muted" style="width:34px;text-align:right" data-opv="${k}">${Math.round(overlayOpacity(k) * 100)}%</span>` : '<span style="width:110px"></span>'}<button class="btn small lymini" data-ovup="${k}" ${i === act.length - 1 ? 'disabled' : ''} aria-label="Wyżej">↑</button><button class="btn small lymini" data-ovdn="${k}" ${i === 0 ? 'disabled' : ''} aria-label="Niżej">↓</button><button class="btn small lymini" data-ovoff="${k}" aria-label="Wyłącz: ${OVERLAYS[k].name}">✕</button></div>`).reverse().join('')}</div>` : '';
      const card = (m) => { const on = m.keys.includes(c.base), k = on ? c.base : mainPick(m), nokey = BASES[k].needsKey && !key, fk = m.id === 'mesar' ? 'bdot' : k;
        return `<div class="lybw"><button class="lyb ${on ? 'on' : ''}" data-base="${k}" aria-pressed="${on}" ${nokey ? 'disabled' : ''}><span class="lybm">${thumbImg(k)}${baseBadge(k)}</span><span class="lybn"><b>${m.name}</b><span>${m.id === 'tur' && !key ? 'z OpenTopoMap · Mapy.com z kluczem' : m.sub}</span></span></button><button class="lyfav ${fav.some((f) => sameMain(f, fk)) ? 'on' : ''}" data-fav="${fk}" title="${fav.some((f) => sameMain(f, fk)) ? 'Zdejmij z mapy' : 'Pokaż na mapie (3 ulubione)'}" aria-label="Ulubiony podkład: ${m.name}">${lyi('star', 14)}</button></div>`; };
      const zm = mainOf(c.base);
      const baza = `<div class="sec">Zestaw — do czego</div><div class="lyzs">${allPresets().map((p, i) => `<button class="lyz ${samePreset(p, c) ? 'on' : ''}" data-preset="${i}" title="${esc(presetSub(p))}">${p.ic ? lyi(p.ic, 16) : lyi('star', 16)}<span>${esc(p.name)}</span></button>`).join('')}</div>
        <div class="row" style="gap:6px"><button class="btn small" id="lyPresetSave2" style="border-style:dashed">+ Zapisz obecny układ</button>${userPresets().length ? '<button class="btn small" id="lyPresetDel2">Usuń własny…</button>' : ''}</div>
        <div class="sec">Podkład · ★ = na mapie</div><div class="lybs">${MAIN_BASES.map(card).join('')}</div>
        ${zm && zm.src ? `<div class="row" style="gap:6px;align-items:center;flex-wrap:wrap"><span class="t12 muted">Źródło zdjęcia:</span>${zm.src.map(([k, n]) => `<button class="chipsel ${c.base === k ? 'on' : ''}" data-base="${k}">${n}</button>`).join('')}</div>` : ''}
        ${BASES[c.base] && BASES[c.base].kind === 'maplibre' ? `<button class="stbtn" style="font-size:13px;width:100%" id="lyStyle">🎨 Styl mapy wektorowej… <span class="muted">${(PRESETS[styleOpts().preset] || PRESETS.mesar).name}</span></button>` : ''}
        <button class="lyoth" id="${lyMoreBases ? 'lyLess' : 'lyMore'}" aria-expanded="${lyMoreBases}"><span>Inne źródła (${otherBases().length})${otherBases().includes(c.base) ? ` · teraz: ${esc(BASES[c.base].name)}` : ''}</span><span>${lyMoreBases ? '▾' : '▸'}</span></button>
        ${lyMoreBases ? `<div class="grid2" style="gap:8px">${otherBases().map((k) => baseBtn([k, BASES[k]])).join('')}</div>` : ''}
        ${onList}
        <button class="lyoth" id="lyDiag"><span>Diagnostyka map — skąd i jak szybko idą kafelki</span><span>▸</span></button>`;
      const nak = `<input id="lyQ" value="${esc(lySearch)}" placeholder="Szukaj: kolej, pansa, adresy…" aria-label="Szukaj warstwy" autocomplete="off">
        ${q ? `<div class="grid2" style="gap:8px">${overlaysFor(true).filter(([, o]) => has(o.name) || has(o.grp)).map(ovBtn).join('') || '<span class="t13 muted">Nic nie pasuje.</span>'}</div>`
          : `${onList}<div class="sec">Grupy</div>${OVERLAY_GROUPS.map((g) => { const items = overlaysFor(true).filter(([, o]) => o.grp === g), n = items.filter(([k]) => (c.over || []).includes(k)).length, op = lyOpen.has(g); return items.length ? `<button class="lygrp" data-grp="${g}" aria-expanded="${op}"><span class="row" style="gap:9px;align-items:center">${lyi(GRP_IC[g] || 'mount', 17)}${g}</span><span class="row" style="gap:8px">${n ? `<span class="lycount">${n}</span>` : `<span class="t12 muted">${items.length}</span>`}<span class="muted">${op ? '▾' : '▸'}</span></span></button>${op ? `<div class="grid2" style="gap:8px">${items.map(ovBtn).join('')}</div>` : ''}` : ''; }).join('')}`}
        ${legends}
        ${userLayers().length ? `<div class="sec">Własne warstwy</div><div class="grid2" style="gap:8px">${userLayers().map((u) => `<button class="stbtn ${(c.over || []).includes('user:' + u.id) ? 'on' : ''}" style="font-size:13px;border-left:6px solid ${u.color}" data-over="user:${u.id}">${esc(u.name)}</button>`).join('')}</div>` : ''}
        <div class="t12 muted">GUGiK, Bank Danych o Lasach, Wody Polskie (ISOK), PKP PLK, PANSA, OpenStreetMap, Esri, CyclOSM, HOT, Waymarked Trails, model wysokości AWS Terrain (EU-DEM), openAIP, OpenTopoMap, RainViewer, Seznam (Mapy.com). Obejrzane kafelki zostają w urządzeniu i działają bez zasięgu.</div>`;
      el.innerHTML = `<div class="sheetbox"><div class="row between"><div class="t17">Mapa</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
        <div class="lytabs" role="tablist">${tabsL.map(([k, n]) => `<button role="tab" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}" data-lytab="${k}">${n}</button>`).join('')}</div>
        ${tab === 'baza' ? baza : tab === 'nak' ? nak : visSection()}</div>`;
      el.querySelectorAll('[data-lytab]').forEach((b) => (b.onclick = () => { lyTab = b.dataset.lytab; lySearch = ''; draw(); }));
      if (el.querySelector('#lyDiag')) el.querySelector('#lyDiag').onclick = () => mapDiagSheet();
      el.querySelectorAll('.lyzs [data-preset]').forEach((b) => (b.onclick = () => applyPreset(allPresets()[+b.dataset.preset])));
      if (el.querySelector('#lyPresetSave2')) el.querySelector('#lyPresetSave2').onclick = () => { presetMenu = true; mountLayerUi(); document.getElementById('lyPresetSave')?.click(); };
      if (el.querySelector('#lyPresetDel2')) el.querySelector('#lyPresetDel2').onclick = () => { presetMenu = true; mountLayerUi(); document.getElementById('lyPresetDel')?.click(); };
    } else el.innerHTML = `<div class="sheetbox"><div class="row between"><div class="t17">Warstwy</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
      <div class="sec">Podkład</div><div class="t13 muted">OpenStreetMap z serwera MeSAR — jasna w dzień, ciemna w nocy, działa bez zasięgu po pobraniu obszaru. Inne podkłady ma dowódca.</div>
      <div class="sec">Nakładki</div><div class="grid2" style="gap:8px">${overlaysFor(false).map(ovBtn).join('')}</div>
      ${legends}
      ${userLayers().length ? `<div class="sec">Własne warstwy</div><div class="grid2" style="gap:8px">${userLayers().map((u) => `<button class="stbtn ${(c.over || []).includes('user:' + u.id) ? 'on' : ''}" style="font-size:13px;border-left:6px solid ${u.color}" data-over="user:${u.id}">${esc(u.name)}</button>`).join('')}</div>` : ''}
      <div class="t12 muted">GUGiK, Bank Danych o Lasach, Wody Polskie (ISOK), OpenStreetMap, Waymarked Trails, model wysokości AWS Terrain (EU-DEM), RainViewer. Obejrzane kafelki zostają w telefonie i działają bez zasięgu.</div></div>`;
    el.querySelector('[data-x]').onclick = close;
    el.querySelectorAll('[data-vis]').forEach((b) => (b.onclick = () => { setVis(b.dataset.vis, !visOn(b.dataset.vis)); draw(); updateMap(); mountLayerUi(); }));
    el.querySelectorAll('[data-tmin]').forEach((b) => (b.onclick = () => { store.set('trackMin', +b.dataset.tmin); draw(); updateMap(); }));
    if (el.querySelector('#visAll')) el.querySelector('#visAll').onclick = () => { store.set('mapVis', {}); store.set('ringsOn', true); draw(); updateMap(); mountLayerUi(); };
    const qi = el.querySelector('#lyQ'); if (qi) { qi.oninput = () => { lySearch = qi.value; draw(); }; if (focus) { qi.focus(); qi.setSelectionRange(caret, caret); } }
    el.querySelectorAll('[data-base]').forEach((b) => (b.onclick = () => setLayers((x) => { x.base = b.dataset.base; })));
    el.querySelectorAll('[data-fav]').forEach((b) => (b.onclick = () => setLayers((x) => { const k = b.dataset.fav, f = favBases(); x.fav = f.includes(k) ? (f.length > 1 ? f.filter((y) => y !== k) : f) : [...f, k].slice(-3); })));
    if (el.querySelector('#lyStyle')) el.querySelector('#lyStyle').onclick = () => { lyStyle = true; draw(); };
    if (el.querySelector('#lyMore')) el.querySelector('#lyMore').onclick = () => { lyMoreBases = true; draw(); };
    if (el.querySelector('#lyLess')) el.querySelector('#lyLess').onclick = () => { lyMoreBases = false; draw(); };
    el.querySelectorAll('[data-grp]').forEach((b) => (b.onclick = () => { const g = b.dataset.grp; lyOpen.has(g) ? lyOpen.delete(g) : lyOpen.add(g); draw(); }));
    el.querySelectorAll('[data-op]').forEach((r) => { r.oninput = () => { const v = el.querySelector(`[data-opv="${r.dataset.op}"]`); if (v) v.textContent = r.value + '%'; }; r.onchange = () => { const x = mapCfg(); x.op = { ...(x.op || {}), [r.dataset.op]: +r.value / 100 }; setMapCfg(x); applyMapLayers(); }; });
    const move = (k, d) => setLayers((x) => { const o = [...(x.over || [])], i = o.indexOf(k), j = i + d; if (i < 0 || j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; x.over = o; });
    el.querySelectorAll('[data-ovup]').forEach((b) => (b.onclick = () => move(b.dataset.ovup, 1)));
    el.querySelectorAll('[data-ovdn]').forEach((b) => (b.onclick = () => move(b.dataset.ovdn, -1)));
    el.querySelectorAll('[data-ovoff]').forEach((b) => (b.onclick = () => setLayers((x) => { x.over = (x.over || []).filter((k) => k !== b.dataset.ovoff); })));
    el.querySelectorAll('[data-over]').forEach((b) => (b.onclick = () => setLayers((x) => { const o = [...(x.over || [])], k = b.dataset.over, i = o.indexOf(k); if (i >= 0) o.splice(i, 1); else { o.push(k); if (OVERLAYS[k]) lyOpen.add(OVERLAYS[k].grp); } x.over = o; })));
  };
  layerDraw = draw;
  el.onclick = (e) => { if (e.target === el && !side) close(); };
  draw(); document.body.appendChild(el); fit(); mountLayerUi();
}

/* potwierdzenie przycisków meldunków i statusów (łatwo nacisnąć przypadkiem); znika po 3 s */
/* ODNALEZIONO: ratownik wybiera stan osoby — idzie do dowódcy razem z pozycją (litera P / N / Z tylko na mapie dowódcy) */
function foundSheet(t) {
  document.getElementById('confirm')?.remove();
  const el = document.createElement('div'); el.id = 'confirm';
  el.innerHTML = `<div class="confbox"><div class="t20" style="text-align:center">ODNALEZIONO — w jakim stanie?</div>
    <button class="btn big" data-fs="1" style="width:100%;border-color:#00E676">Przytomna, stabilna</button>
    <button class="btn big" data-fs="2" style="width:100%;border-color:#FFAB00">Nieprzytomna albo pilna pomoc</button>
    <button class="btn big" data-fs="3" style="width:100%;border-color:#FF1744">Brak funkcji życiowych</button>
    <button class="btn" data-fs="0" style="width:100%">Nie wiem / jeszcze nie doszedłem</button>
    <button class="btn" data-fx style="width:100%">Anuluj</button></div>`;
  document.body.appendChild(el);
  el.querySelector('[data-fx]').onclick = () => el.remove();
  el.querySelectorAll('[data-fs]').forEach((b) => (b.onclick = () => { const st = +b.dataset.fs; el.remove(); act(async () => { await report(REPORT.FOUND, t, st); if ($('repText')) $('repText').value = ''; toast('Wysłano: ' + REPORT_LABEL[REPORT.FOUND] + (st ? ' · ' + FOUND_STATE[st] : ''), 3000); }); }));
}
function confirmAct(label, fn, danger = false) {
  document.getElementById('confirm')?.remove();
  const el = document.createElement('div'); el.id = 'confirm';
  el.innerHTML = `<div class="confbox"><div class="t13 muted">Wysłać do dowódcy?</div><div class="t20" style="text-align:center">${esc(label)}</div>
    <button class="btn ${danger ? 'sos' : 'acc'} big" style="width:100%;font-size:18px" data-ok>POTWIERDŹ</button>
    <button class="btn small" style="width:100%" data-no>Anuluj</button><div class="confbar"><div></div></div></div>`;
  const close = () => { clearTimeout(t); el.remove(); };
  const t = setTimeout(close, 3000);
  el.querySelector('[data-ok]').onclick = () => { close(); fn(); };
  el.querySelector('[data-no]').onclick = close;
  el.onclick = (e) => { if (e.target === el) close(); };
  document.body.appendChild(el);
  requestAnimationFrame(() => { el.querySelector('.confbar > div').style.width = '0%'; });
}
const tip = (layer, text, cls = 'ml', dir = 'right', off = [8, 0]) => layer.bindTooltip(text, { permanent: !/\b(bad|sos)\b/.test(cls) ? visOn('podpisy') : true, direction: dir, offset: off, className: cls });
function meIcon() {
  const c = cssv('--me'), rot = heading == null ? null : heading;
  return L.divIcon({ className: '', iconSize: [44, 44], iconAnchor: [22, 22], html: `<svg width="44" height="44" viewBox="0 0 44 44"><circle cx="22" cy="22" r="16" fill="${c}" opacity=".25"/>${rot == null ? '' : `<path d="M22 3 L27 12 L17 12 Z" fill="${c}" transform="rotate(${rot} 22 22)"/>`}<circle cx="22" cy="22" r="8" fill="${c}" stroke="${cssv('--bg')}" stroke-width="3"/></svg>` });
}
const carIcon = () => L.divIcon({ className: '', iconSize: [28, 20], iconAnchor: [14, 10], html: `<svg width="28" height="20"><rect x="1" y="1" width="26" height="18" rx="4" fill="${cssv('--acc')}"/><rect x="5" y="6" width="18" height="8" rx="2" fill="${cssv('--bg')}"/></svg>` });
/* zaznaczanie kilku sektorów (Ctrl / ⌘ + klik na mapie): pasek z przydziałem zespołu i usuwaniem */
const secMulti = new Set();
function secMultiToggle(no) {
  if (selSector != null && !secMulti.size && selSector !== no) secMulti.add(selSector);   // pierwszy zwykle wybrany sektor też wchodzi do zaznaczenia
  secMulti.has(no) ? secMulti.delete(no) : secMulti.add(no);
  if (map) map.closePopup(); updateMap(); secMultiBar();
}
function secMultiClear() { secMulti.clear(); secMultiBar(); if (map) updateMap(); }
function secMultiBar() {
  const dm = app.querySelector('.dmap'); let el = dm && dm.querySelector('#secMulti');
  for (const no of [...secMulti]) if (!A.sectors.has(no)) secMulti.delete(no);
  if (!dm || !secMulti.size) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'secMulti'; el.className = 'secmulti'; dm.appendChild(el); }
  const nos = [...secMulti].sort((a, b) => a - b), ha = nos.reduce((a, no) => a + areaHa(A.sectors.get(no).points), 0);
  el.innerHTML = `<div class="row between" style="gap:10px"><b>Zaznaczone: ${nos.map(secName).join(', ')}</b><span class="t12 muted">${nos.length} sekt. · ${ha.toLocaleString('pl-PL', { maximumFractionDigits: 1 })} ha · Ctrl + klik dodaje / odejmuje</span></div>
    <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center"><span class="t12 muted">Przydziel:</span>${[...teamList().map((t) => [t.no, t.name]), [0, 'Nikt']].map(([n, nm]) => `<button class="chipsel" data-smteam="${n}">${esc(nm)}</button>`).join('')}
      <span style="flex:1"></span><button class="btn small" data-smdel style="color:var(--red)">Usuń zaznaczone</button><button class="btn small" data-smx>Anuluj</button></div>`;
  el.querySelectorAll('[data-smteam]').forEach((b) => (b.onclick = () => act(async () => {
    const team = +b.dataset.smteam;
    for (const no of nos) { const x = A.sectors.get(no); if (x && (x.team || 0) !== team) await sendSector({ ...x, team }); }
    toast(team ? `${nos.map(secName).join(', ')} → ${teamName(team)}${A.action ? ' (wysłano)' : ''}` : `${nos.length} sektorów bez zespołu`, 2500); secMultiClear(); render(true);
  })));
  el.querySelector('[data-smdel]').onclick = () => act(async () => {
    if (!(await askConfirm(`Usunąć ${nos.length} ${nos.length === 1 ? 'sektor' : nos.length < 5 ? 'sektory' : 'sektorów'}: ${nos.map(secName).join(', ')}?`, { sub: 'Znikną też u zespołów. Widok mapy zostaje na miejscu.', ok: 'Usuń', danger: true }))) return;
    for (const no of nos) await deleteSector(no);
    if (nos.includes(selSector)) { selSector = null; edit = null; }
    toast(`Usunięto ${nos.length} sekt.`, 2000); secMultiClear(); render(true);
  });
  el.querySelector('[data-smx]').onclick = secMultiClear;
}
/* najwyższy widoczny punkt wielokąta: wierzchołek pod nagłówkiem albo przecięcie z linią tuż pod nagłówkiem, z dala od przycisków z prawej */
function visTop(pts, scr, m = 80, edge = false) {   // edge: lewy brzeg widocznego pasa (podpis rozwija się w prawo, nad przyciskami)
  const r = map.getContainer().getBoundingClientRect(), ot = document.querySelector('.ov-top'), orr = document.querySelector('.ov-right .ibtn, .ov-right button');
  const y0 = (ot ? Math.max(0, ot.getBoundingClientRect().bottom - r.top) : 0) + 64, xMin = m, xMax = (edge || !orr ? r.width : orr.getBoundingClientRect().left - r.left) - m;
  const P = pts.map(scr), best = P.filter((q) => q.y >= y0 && q.y <= r.height - 40 && q.x >= xMin && q.x <= xMax).sort((a, b) => a.y - b.y)[0];
  const xs = [];
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if ((a.y - y0) * (b.y - y0) < 0) xs.push(a.x + ((y0 - a.y) * (b.x - a.x)) / (b.y - a.y)); }
  xs.sort((a, b) => a - b);
  let cut = null;
  for (let i = 0; i + 1 < xs.length; i += 2) { const lo = Math.max(xs[i], xMin), hi = Math.min(xs[i + 1], xMax); if (hi > lo) { cut = { x: edge ? lo + 6 : (lo + hi) / 2, y: y0 }; break; } }
  const q = edge ? cut : cut && (!best || best.y > y0 + 40) ? cut : best;
  if (!q) return null;
  const ll = map.containerPointToLatLng([q.x, q.y]);
  return { lat: ll.lat, lon: ll.lng };
}
function drawSectors(mine) {
  for (const s of A.sectors.values()) {
    if (!s.points || s.points.length < 3) continue;
    const isMine = mine && (s.no === A.mySector || (me.team && s.team === me.team));   // 21.12.2026: „mój” = mój sektor albo sektor mojego zespołu
    const grey = !me.isCmd && !isMine;   // ratownik: cudze sektory szare, żeby własny był od razu widoczny
    const col = grey ? '#8a929b' : secCol(s.status), dashed = [0, 1, 6].includes(s.status);
    const sel = me.isCmd && (selSector === s.no || secMulti.has(s.no));
    const shape = sel && edit && edit.points ? edit.points : s.points;   // wybrany sektor: kształt w trakcie edycji
    const ss = me.isCmd ? secStyle(s) : null;
    if (ss) L.polygon(shape.map((p) => [p.lat, p.lon]), { color: MK.halo, weight: ss.w + 3, opacity: 0.85, fill: false, interactive: false }).addTo(layers);   // ciemna obwódka pod linią
    const tcol = ss && s.team && A.teams.has(s.team) && s.status !== 2 && s.status !== 5 ? teamCol(s.team) : null;   // 21.12.2026: obrys w kolorze zespołu (przeszukany i zakaz wejścia — kolor statusu)
    const pg = ss ? L.polygon(shape.map((p) => [p.lat, p.lon]), { color: sel ? cssv('--text') : tcol || ss.c, weight: sel ? 3.5 : tcol ? Math.max(ss.w, 3) : ss.w, opacity: sel ? 1 : tcol ? 0.95 : ss.o, dashArray: ss.d, fillColor: ss.c, fillOpacity: ss.f }).addTo(layers)
      : L.polygon(shape.map((p) => [p.lat, p.lon]), { color: sel ? cssv('--text') : col, weight: sel ? 3 : 2, dashArray: dashed ? '7 6' : null, opacity: grey ? 0.7 : 1, fillColor: col, fillOpacity: grey ? 0.06 : s.status === 5 ? 0.35 : 0.13 }).addTo(layers);
    if (ss && s.status === 1 && !sel) hatchFill(pg);
    /* przyciski „Połącz S-xx + S-yy” na mapie usunięte 5.12.2026 (zasłaniały mapę) — łączenie zostaje w panelu sektora */
    if (me.isCmd) {
      pg.on('click', (e) => { if (zDraw || drawPts || linePts || areaPts || measPts || pointMode || tropMode || celAdd || (dtab === 'teren' && TR.pick) || !MAPTABS.includes(dtab)) return; L.DomEvent.stop(e);
        const oe = e.originalEvent || {}; if (oe.ctrlKey || oe.metaKey) { secMultiToggle(s.no); return; }   // Ctrl / ⌘ + klik: zaznaczanie kilku sektorów
        if (secMulti.size) secMultiClear(); if (dtab === 'sektory') { selSector = s.no; edit = null; render(true); } secPopup(s.no, e.latlng); });
      const sb = map ? pg.getBounds() : null, sw = sb ? Math.abs(map.latLngToLayerPoint(sb.getNorthEast()).x - map.latLngToLayerPoint(sb.getSouthWest()).x) : 999;
    if (sw < 120) tip(pg, `<div class="seclab" style="border-color:${ss ? ss.c : col};padding:1px 6px"><b>${esc(secName(s.no))}</b></div>`, 'mlbox seclabw', 'center', [0, 0]);
    else tip(pg, `<div class="seclab" style="border-color:${ss ? ss.c : col}"><b>${esc(secName(s.no))}${s.team ? ' · ' + esc(teamName(s.team)) : ''}</b><span>${areaHa(s.points).toLocaleString('pl-PL', { maximumFractionDigits: 1 })} ha${s.pct ? ' · ' + s.pct + '%' : ''}${secPoaTxt(s.no)}</span></div>`, 'mlbox seclabw', 'center', [0, 0]);
      if (sel && dtab === 'sektory' && !drawPts && shapeEd === s.no) {   // narożniki do przeciągania + punkty na środkach boków (dodanie narożnika)
        const cur = shape.map((p) => ({ lat: p.lat, lon: p.lon }));
        const keep = () => { if (!edit) edit = { status: s.status, team: s.team || 0 }; edit.points = cur.map((x) => ({ ...x })); };
        const ico = (sz, html) => L.divIcon({ className: '', iconSize: [sz, sz], iconAnchor: [sz / 2, sz / 2], html });
        cur.forEach((p, i) => {
          const mk = L.marker([p.lat, p.lon], { draggable: true, zIndexOffset: 1200, icon: ico(24, `<div style="width:20px;height:20px;margin:2px;border-radius:50%;background:#fff;border:3px solid ${cssv('--red')};box-sizing:border-box;cursor:move"></div>`) }).addTo(layers);
          mk.on('drag', () => { const q = mk.getLatLng(); cur[i] = { lat: q.lat, lon: q.lng }; pg.setLatLngs(cur.map((x) => [x.lat, x.lon])); });
          mk.on('dragend', () => { keep(); renderSide(); updateMap(); });
          mk.on('contextmenu', () => { if (cur.length <= 3) return toast('Sektor musi mieć co najmniej 3 narożniki', 2500); cur.splice(i, 1); keep(); renderSide(); updateMap(); });   // prawy klik: usuń narożnik
        });
        if (cur.length < SEC_MAX) cur.forEach((p, i) => {   // środek każdego boku: przeciągnij (albo kliknij), żeby dodać narożnik — do SEC_MAX
          const q = cur[(i + 1) % cur.length], mid = { lat: (p.lat + q.lat) / 2, lon: (p.lon + q.lon) / 2 };
          const mk = L.marker([mid.lat, mid.lon], { draggable: true, zIndexOffset: 1100, icon: ico(20, `<div title="Dodaj narożnik" style="width:14px;height:14px;margin:3px;border-radius:50%;background:${cssv('--red')};border:2px solid #fff;box-sizing:border-box;opacity:.85;cursor:copy"></div>`) }).addTo(layers);
          let added = false;
          const add = () => { if (!added) { added = true; cur.splice(i + 1, 0, { ...mid }); } };
          mk.on('dragstart', add);
          mk.on('drag', () => { const ll = mk.getLatLng(); cur[i + 1] = { lat: ll.lat, lon: ll.lng }; pg.setLatLngs(cur.map((x) => [x.lat, x.lon])); });
          mk.on('dragend', () => { keep(); renderSide(); updateMap(); });
          mk.on('click', () => { add(); keep(); renderSide(); updateMap(); });
        });
      }
    } else {
      /* ratownik (5.12.2026): każdy sektor ma podpis „S-03 · zespół” w kolorze statusu; mój — wyróżniony, przy górnej krawędzi
       * na ekranie (też przy obróconej mapie), żeby znacznik ratownika w środku go nie zasłaniał */
      const scr = (p) => (map ? map.latLngToContainerPoint([p.lat, p.lon]) : { y: -p.lat });
      let top = s.points.reduce((a, p) => (scr(p).y < scr(a).y ? p : a), s.points[0]);
      if (isMine && map) top = visTop(s.points, scr) || top;   // własny sektor: przy górnej krawędzi WIDOCZNEJ części (pod nagłówkiem), nie poza ekranem
      const st = (SECTOR_STATUS[s.status] || '').toLowerCase(), c2 = ss ? ss.c : col;
      if (isMine) tip(L.circleMarker([top.lat, top.lon], { radius: 0, opacity: 0, interactive: false }).addTo(layers), `<div class="seclab mysec" style="border-color:${c2}"><b>${esc(secName(s.no))}${s.team ? ' · ' + esc(teamName(s.team)) : ''}</b><span>${esc(st)}</span></div>`, 'mlbox seclabw', 'top', [0, -4]);
      else if (map && (() => { const c = map.latLngToContainerPoint(pg.getBounds().getCenter()), orr = document.querySelector('.ov-right .ibtn, .ov-right button'), r = map.getContainer().getBoundingClientRect(); return orr && c.x > orr.getBoundingClientRect().left - r.left - 60; })() && (top = visTop(s.points, scr, 4, true)))   // środek pod przyciskami z prawej — podpis w widocznej części
        tip(L.circleMarker([top.lat, top.lon], { radius: 0, opacity: 0, interactive: false }).addTo(layers), `<div class="seclab sm${grey ? ' grey' : ''}" style="border-color:${c2}"><b>${esc(secName(s.no))}${s.team ? ' · ' + esc(teamName(s.team)) : ''}</b></div>`, 'mlbox seclabw', 'right', [0, 0]);
      else tip(pg, `<div class="seclab sm${grey ? ' grey' : ''}" style="border-color:${c2}"><b>${esc(secName(s.no))}${s.team ? ' · ' + esc(teamName(s.team)) : ''}</b></div>`, 'mlbox seclabw', 'center', [0, 0]);
    }
  }
}
/* ---------- symbole mapy dowódcy (makieta „Symbole na mapie” / „Legenda symboli”) ---------- */
const kindOf = (id) => { const no = me.isCmd ? teamOf(id) : null, t = no ? A.teams.get(no) : null; return t ? t.kind || 0 : 0; };
function teamIcon(m, o) {
  const k = kindOf(m.id);
  const no = me.isCmd && m.id ? teamOf(m.id) : null;
  return L.divIcon({ className: 'mkteam', iconSize: [TEAM_S, TEAM_S], iconAnchor: [TEAM_S / 2, TEAM_S / 2], html: teamSvg({ kind: k, text: o.text ?? (o.count ? '×' + o.count : m.id), heading: headingOf(m), ring: o.ring, grey: o.grey, col: no && !o.bad ? teamCol(no) : null, pill: o.pill, bad: o.bad, k: o.k }) });
}
function drawMembers() {
  const ok = cssv('--ok'), warn = cssv('--warn'), sosC = cssv('--sos'), bg = cssv('--bg');
  { // wóz z advertu przekaźnika — tylko gdy nie znamy pozycji dowódcy (ta ma pierwszeństwo)
    const rp = carRptPos(), c0 = A.members.get(0);
    if (rp && !(c0 && c0.lat != null)) tip(L.marker([rp.lat, rp.lon], { icon: carIcon() }).addTo(layers), 'Baza (przekaźnik)', 'ml acc', 'bottom', [0, 10]);
  }
  // dowódca: ratownicy jednego zespołu stojący razem (w promieniu ~34 px) rysują się jako JEDEN znacznik zespołu z liczbą osób — po przybliżeniu rozdzielają się
  const grouped = new Set(), mks = [];   // mks: znaczniki dowódcy do postawienia — najpierw zbieramy, potem rozsuwamy te, które na siebie zachodzą
  if (me.isCmd && map) for (const t of A.teams.values()) {
    const ms = (t.ids || []).map((id) => A.members.get(id)).filter((m) => m && m.id && m.lat != null && !m.sos && isApproved(m.id) && !A.alarms.some((x) => x.kind === 'kontakt' && x.id === m.id));
    if (ms.length < 2) continue;
    const pts = ms.map((m) => map.latLngToLayerPoint([m.lat, m.lon])), cx = pts.reduce((a, q) => a + q.x, 0) / pts.length, cy = pts.reduce((a, q) => a + q.y, 0) / pts.length;
    if (pts.some((q) => Math.hypot(q.x - cx, q.y - cy) > 34)) continue;
    ms.forEach((m) => grouped.add(m.id));
    const now = Date.now(), age = Math.min(...ms.map((m) => (m.heard ? now - m.heard : Infinity))), lo = Math.min(...ms.map((m) => Math.min(m.bat || 101, m.pbat ?? 101)));
    const lead = ms.find((m) => m.id === t.nav) || ms[0], at = map.layerPointToLatLng(L.point(cx, cy));
    const pillT = visOn('podpisy') ? `${esc(t.name || teamName(t.no))} · ${ms.length} os.${lo <= 100 ? ' · ' + lo + '%' : ''}` : '';
    mks.push({ m: lead, tno: t.no, ll: [at.lat, at.lng], z: 320, col: teamCol(t.no), icon: teamIcon(lead, { ring: age > watchMin() * 60e3 || lo < rules().lowBat ? 'lost' : age > rules().lateMin * 60e3 ? 'late' : 'ok', pill: pillT, bad: false, count: ms.length, k: map.getZoom() >= 16 ? 1 : map.getZoom() >= 14 ? 0.78 : 0.6 }) });
  }
  /* 21.12.2026: na mapie dowódcy zespół = jeden znacznik nawigatora (gdy nie ma pozycji nawigatora — pierwszego ratownika zespołu z pozycją),
     podpisany nazwą zespołu, nie nazwiskiem. Pozostali ratownicy zespołu nie są rysowani, chyba że mają SOS albo brak kontaktu. */
  const navOf = new Map();
  if (me.isCmd) for (const t of A.teams.values()) {
    const ids = t.ids || [], ok = (id) => { const x = A.members.get(id); return x && x.lat != null; };
    const n = ok(t.nav) && ids.includes(t.nav) ? t.nav : ids.find(ok);
    if (n != null) navOf.set(t.no, n);
  }
  for (const m of A.members.values()) {
    if (m.lat == null) continue;
    if (grouped.has(m.id)) continue;
    const mine = m.id === me.id;
    if (mine && !me.isCmd) continue; // ja: osobny znacznik
    if (m.id === 0) { tip(L.marker([m.lat, m.lon], { icon: carIcon() }).addTo(layers), me.isCmd ? 'Baza (Ty)' : 'Baza', 'ml acc', 'bottom', [0, 10]); continue; }
    const lost = me.isCmd && A.alarms.some((x) => x.kind === 'kontakt' && x.id === m.id);
    const silent = isSilent(m) || lost;
    const unapp = me.isCmd && !isApproved(m.id);
    const col = m.sos || lost ? sosC : unapp ? cssv('--muted') : silent ? warn : ok;
    if (me.isCmd && visMapTab() && visOn('dokl') && m.acc > 0) L.circle([m.lat, m.lon], { radius: Math.min(m.acc, 500), color: col, weight: 1, fillColor: col, fillOpacity: 0.08, interactive: false }).addTo(layers);
    if (m.sos) L.circleMarker([m.lat, m.lon], { radius: 14, color: sosC, weight: 3, fill: false }).addTo(layers);
    const tno = me.isCmd && m.id ? teamOf(m.id) : null, tm = tno ? A.teams.get(tno) : null;
    if (tm && navOf.get(tno) !== m.id && !m.sos && !lost) continue;   // ratownik zespołu, który nie jest nawigatorem — zespół pokazuje nawigator
    if (me.isCmd) {   // dowódca: kształt według rodzaju zespołu, pierścień łączności, stożek kursu, etykieta z baterią
      const age = m.heard ? Date.now() - m.heard : Infinity, lowBat = Math.min(m.bat || 101, m.pbat ?? 101) < rules().lowBat;
      const ringM = m.sos || lost || age > watchMin() * 60e3 || lowBat ? 'lost' : age > rules().lateMin * 60e3 ? 'late' : 'ok';
      const tSecs = tm ? teamSectors(tno).map((x) => secName(x.no)).join(', ') : '', nOs = tm ? (tm.ids || []).length + (tm.extra || 0) : 0;
      const tLo = tm ? Math.min(...(tm.ids || []).map((i) => A.members.get(i)).filter(Boolean).map(batMin)) : 101;
      const kto = tm && !m.sos && !lost ? `${esc(tm.name || teamName(tno))}${tSecs ? ' · ' + esc(tSecs) : ''}${nOs > 1 ? ' · ' + nOs + ' os.' : ''}` : esc(label(m.id));
      const pillT = visOn('podpisy') || m.sos || lost ? `${kto}${tm && !m.sos && !lost ? (tLo <= 100 ? ' · ' + tLo + '%' : '') : m.bat ? ' · ' + m.bat + '%' : ''}${m.sos ? ' · SOS' : lost ? ' · brak kontaktu' : unapp ? ' · niezatwierdzony' : ''}` : '';
      mks.push({ m, tno: tm && !m.sos && !lost ? tno : 0, ll: [m.lat, m.lon], z: m.sos ? 900 : 300, col: m.sos || lost ? MK.rd : tm ? teamCol(tno) : kindCol(kindOf(m.id)), icon: teamIcon(m, { ring: ringM, grey: unapp && !m.sos, pill: pillT, bad: m.sos || lost, text: tm && !m.sos && !lost && [0, 7].includes(tm.kind || 0) ? nOs : undefined, k: map.getZoom() >= 16 ? 1 : map.getZoom() >= 14 ? 0.78 : 0.6 }) });
      continue;
    }
    const mk = L.circleMarker([m.lat, m.lon], { radius: 7, color: bg, weight: 2, fillColor: col, fillOpacity: 1 }).addTo(layers);
    tip(mk, `${esc(label(m.id))}${unapp && !m.sos ? ' · niezatwierdzony' : ''}${m.sos ? ' · SOS' : lost ? ' · brak kontaktu ' + heardTxt(m) : silent ? ' · ' + heardTxt(m) : ''}`, `ml ${m.sos || lost ? 'bad' : silent ? 'warn' : ''}`);
  }  if (mks.length) {   // znaczniki różnych zespołów w tym samym miejscu: stają w kolumnie obok, z kreską do prawdziwej pozycji
    const kz = map.getZoom() >= 16 ? 1 : map.getZoom() >= 14 ? 0.78 : 0.6, pills = visOn('podpisy');
    const sp = spread(map, mks.map((x) => x.ll), (pills ? 124 : 50) * kz, (pills ? 64 : 50) * kz, (pills ? 68 : 54) * kz, (pills ? 176 : 58) * kz);
    mks.forEach((x, i) => {
      if (sp[i].moved) { L.polyline([x.ll, sp[i].ll], { color: x.col, weight: 1.5, opacity: 0.75, interactive: false }).addTo(layers); L.circleMarker(x.ll, { radius: 3.5, color: MK.halo, weight: 1.5, fillColor: x.col, fillOpacity: 1, interactive: false }).addTo(layers); }
      const mk = L.marker(sp[i].ll, { icon: x.icon, interactive: !!x.m, zIndexOffset: x.z }).addTo(layers);
      const el = x.m && ((mk.getElement && mk.getElement()) || mk.__glEl); if (el) { el.dataset.mid = x.m.id; if (x.tno) el.dataset.tno = x.tno; else delete el.dataset.tno; const q = L.latLng(sp[i].ll); el.dataset.mll = q.lat + ',' + q.lng; }   // klik obsługuje memDown (znaczniki są przebudowywane co chwilę)
    });
  }
}
function drawMe() {
  if (pos.lat == null) return;
  const t = (A.members.get(me.id) || {}).track || [];
  if (t.length > 1) {
    const ll = t.map((x) => [x[0], x[1]]), c = cssv('--track');
    L.polyline(ll, { color: c, weight: 16, opacity: 0.22, lineCap: 'round', lineJoin: 'round' }).addTo(layers);
    L.polyline(ll, { color: c, weight: 3, dashArray: '6 7' }).addTo(layers);
  }
  L.marker([pos.lat, pos.lon], { icon: meIcon(), interactive: false }).addTo(layers);
}
/* znaleziska: numerowane znaczniki (numer jak w rejestrze dowódcy); odrzucone przygaszone */
const clueKey = (e) => e.id + ':' + e.seq;
const clueIcon = (n, col, dim, photo, found, st = 0) => (found
  ? L.divIcon({ className: '', iconSize: [44, 44], iconAnchor: [22, 22], html: `<svg width="44" height="44" viewBox="-22 -22 44 44" aria-hidden="true"><circle class="mkradar" r="15" fill="none" stroke="${MK.mg}" stroke-width="2"/><polygon points="${Array.from({ length: 16 }, (_, i) => { const r = i % 2 ? 9 : 18, a = (i * 22.5 - 90) * Math.PI / 180; return (r * Math.cos(a)).toFixed(1) + ',' + (r * Math.sin(a)).toFixed(1); }).join(' ')}" fill="${MK.mg}" stroke="${MK.halo}" stroke-width="1.5"/><circle r="8" fill="#000" stroke="${['#fff', MK.gr, MK.am, MK.rd][st] || '#fff'}" stroke-width="2.5"/><text y="4" font-size="11" font-weight="800" text-anchor="middle" fill="#fff" font-family="Inter,sans-serif">${FOUND_LETTER[st] || '!'}</text></svg>` })
  : L.divIcon({ className: '', iconSize: [32, 42], iconAnchor: [16, 40], html: `<svg width="32" height="42" viewBox="0 0 32 42" aria-hidden="true" style="opacity:${dim ? 0.45 : 1}"><path d="M16 40C7 27 3 23 3 16a13 13 0 0 1 26 0c0 7-4 11-13 24z" fill="${col}" stroke="${MK.halo}" stroke-width="2"/><text x="16" y="21" font-size="12" font-weight="800" text-anchor="middle" fill="#000" font-family="Inter,sans-serif">${n}</text>${photo ? `<circle cx="27" cy="6" r="5" fill="#fff" stroke="${MK.halo}"/>` : ''}</svg>` }));
/* odtwarzanie: ślady i pozycje do chwili RP.t, tropy do RP.t, miejsca utraty łączności */
function drawReplay() {
  const t = RP.t, ok = cssv('--ok'), muted = cssv('--muted'), acc = cssv('--acc'), bg = cssv('--bg');
  for (const m of A.members.values()) {
    if (!m.id || !m.track) continue;
    const tr = trackTo(m, t); if (tr.length > 1) L.polyline(tr.map((x) => [x[0], x[1]]), { color: ok, weight: 2, opacity: 0.55, interactive: false }).addTo(layers);
    const p = posAt(m, t); if (!p) continue;
    const old = t - p[2] > 5 * 60e3, tn = teamOf(m.id);
    const mk = L.circleMarker([p[0], p[1]], { radius: 7, color: bg, weight: 2, fillColor: old ? muted : ok, fillOpacity: 1, interactive: false }).addTo(layers);
    tip(mk, `${esc(tn ? teamName(tn) : label(m.id))}${old ? ' · ' + shortAgo(t - p[2]) : ''}`, 'ml', 'right', [8, 0]);
  }
  for (const e of clues()) if (e.ts <= t && e.lat != null) L.marker([e.lat, e.lon], { interactive: false, icon: L.divIcon({ className: '', iconSize: [14, 14], html: `<div style="width:12px;height:12px;background:${acc};border:2px solid #000;transform:rotate(45deg)"></div>` }) }).addTo(layers);
  drawGaps(t);
  const cm = A.members.get(0); if (cm && cm.lat != null) L.marker([cm.lat, cm.lon], { icon: carIcon(), interactive: false }).addTo(layers);
}
function drawGaps(t) {
  const c = cssv('--sos');
  for (const g of A.gaps) {
    if (g.from > t || g.lat == null) continue;
    const mk = L.marker([g.lat, g.lon], { interactive: false, icon: L.divIcon({ className: '', iconSize: [18, 18], html: `<div style="font:900 18px/18px Inter,sans-serif;color:${c};text-shadow:0 0 3px #000">✕</div>` }) }).addTo(layers);
    if (g.to <= t || t >= Date.now() - 1000) mk.bindTooltip(`${esc(label(g.id))}: cisza ${shortAgo(g.to - g.from)} (${hhmm(g.from)}–${hhmm(g.to)})`, { direction: 'top', className: 'ml bad' });
  }
}
const rpLogTxt = () => A.log.filter((e) => e.ts <= RP.t).slice(-3).reverse().map((e) => `${hhmm(e.ts)} ${esc(label(e.id))}: ${esc(e.text || REPORT_LABEL[e.code] || e.kind || '')}`).join(' · ') || 'Dziennik: brak wpisów do tej chwili';
function rpBar() {
  if (!RP.on) return '';
  const s0 = rpStart(), n = Date.now();
  return `<div id="rpBar" class="rpbar"><div class="row" style="gap:8px;align-items:center">
      <button class="btn small acc" id="rpPlay" aria-label="${RP.playing ? 'Pauza' : 'Odtwarzaj'}" style="min-width:52px">${RP.playing ? '❚❚' : '▶'}</button>
      <input type="range" id="rpRange" min="${s0}" max="${n}" step="10000" value="${RP.t}" aria-label="Czas odtwarzania" style="flex:1">
      <b id="rpTime" style="min-width:120px;text-align:right">${hhmm(RP.t)} <span class="t12 muted">(+${fmtClock(RP.t - s0).slice(0, 5)})</span></b>
      ${[[60, '×60'], [300, '×300'], [900, '×900']].map(([v, l]) => `<button class="chipsel ${RP.speed === v ? 'on' : ''}" data-rpsp="${v}">${l}</button>`).join('')}
      <button class="btn small" id="rpLive">Na żywo ✕</button></div>
    <div class="t12 muted"><span id="rpLog">${rpLogTxt()}</span> · <span class="bad">✕</span> = miejsce utraty łączności (cisza ≥ 3 min). Sektory w obecnym stanie.</div></div>`;
}
function bindRp() {
  const el = $('rpBar'); if (!el) return;
  $('rpPlay').onclick = () => { if (RP.t >= Date.now() - 1000) RP.t = rpStart(); RP.playing = !RP.playing; replay.emit('change'); };
  $('rpRange').oninput = (e) => { RP.playing = false; rpSet(+e.target.value); };
  el.querySelectorAll('[data-rpsp]').forEach((b) => (b.onclick = () => { RP.speed = +b.dataset.rpsp; replay.emit('change'); }));
  $('rpLive').onclick = () => { rpClose(); render(true); };
}
let rpDrawAt = 0;
replay.on('change', () => {
  if (!me.isCmd || dtab !== 'mapa') return;
  const el = $('rpBar');
  if (!RP.on) { if (el) render(true); return; }
  if (!el) { render(true); return; }
  // pasek: tylko wartości (żeby suwak nie gubił przeciągania)
  const r = $('rpRange'); if (r && document.activeElement !== r) { r.max = Date.now(); r.value = RP.t; }
  $('rpTime').innerHTML = `${hhmm(RP.t)} <span class="t12 muted">(+${fmtClock(RP.t - rpStart()).slice(0, 5)})</span>`;
  $('rpPlay').textContent = RP.playing ? '❚❚' : '▶';
  el.querySelectorAll('[data-rpsp]').forEach((b) => b.classList.toggle('on', +b.dataset.rpsp === RP.speed));
  const lg = $('rpLog'); if (lg) lg.innerHTML = rpLogTxt();
  if (Date.now() - rpDrawAt > 200) { rpDrawAt = Date.now(); updateMap(); }
});
function drawClues(sel) {
  const acc = cssv('--acc'), sos = cssv('--sos'), muted = cssv('--muted');
  if (me.isCmd) {   // trasa obserwacji: „widziany” w kolejności czasu zdarzenia (bez wykluczonych), strzałka kierunku ruchu
    const seen = clues().filter((e) => e.trop && e.trop.kind === 'widziany' && e.lat != null && (A.clueMeta[clueKey(e)] || {}).st !== 3).sort((a, b) => a.ts - b.ts);
    if (seen.length > 1) L.polyline(seen.map((e) => [e.lat, e.lon]), { color: '#ff4fa3', weight: 3, dashArray: '8 6', interactive: false }).addTo(layers);
    for (const e of seen) if (e.trop.dir != null) { const t = e.trop.dir * Math.PI / 180, d = 0.0012; L.polyline([[e.lat, e.lon], [e.lat + d * Math.cos(t), e.lon + d * Math.sin(t) / Math.cos(e.lat * Math.PI / 180)]], { color: '#ff4fa3', weight: 4, interactive: false }).addTo(layers); }
  }
  clues().forEach((e, i) => {
    if (e.lat == null) return;
    const meta = A.clueMeta[clueKey(e)] || {}, found = e.code === REPORT.FOUND;
    const col = found ? sos : meta.st === 2 || meta.rating === 1 ? cssv('--red') : meta.st === 3 || meta.rating === 2 ? muted : meta.st === 1 ? cssv('--warn') : acc;
    const mk = L.marker([e.lat, e.lon], { icon: clueIcon(found ? '!' : i + 1, col === acc ? MK.am : col, meta.rating === 2, hasPhoto(clueKey(e)), found, me.isCmd ? e.state || 0 : 0), zIndexOffset: sel === clueKey(e) ? 1000 : 0 }).addTo(layers);
    mk.bindTooltip(`${found ? '' : '#' + (i + 1) + ' '}${esc(e.text)} · ${esc(label(e.id))} ${hhmm(e.ts)}`, { className: 'mlbox', permanent: sel === clueKey(e), direction: 'top', offset: [0, -12] });
    if (me.isCmd) mk.on('click', () => { clueSel = clueKey(e); if (dtab === 'znaleziska') render(true); });
  });
  for (const e of A.log) if (e.code === REPORT.NO_ACCESS && e.lat != null)
    L.circleMarker([e.lat, e.lon], { radius: 6, color: muted, weight: 3, fillColor: cssv('--bg'), fillOpacity: 1 }).addTo(layers).bindTooltip(esc(e.text), { className: 'mlbox' });
}
let clueSel = null;
/* punkty akcji (sztab, dom, pustostan…): znacznik z literą rodzaju i okrąg promienia */
const POINT_IC = ['S', 'D', 'B', 'K', 'H', '!', 'W', '•', '◎'];
const POINT_COL = ['--acc', '--red', '--warn', '--ok', '--blue', '--sos', '--muted', '--muted', '--celc'];
const ptCol = (k) => (k === 8 ? '#c06bff' : cssv(POINT_COL[k] || '--muted'));   // 8 = cel do sprawdzenia, kolor celów z panelu Cele
let pointMode = false, tropMode = false;
function drawPoints() {
  for (const p of A.points.values()) {
    const col = ptCol(p.kind);
    if (p.radius) L.circle([p.lat, p.lon], { radius: p.radius, color: col, weight: 2, dashArray: '5 5', fillColor: col, fillOpacity: 0.08, interactive: false }).addTo(layers);
    const sym = me.isCmd ? pointSvg(p.kind) : null;
    const mk = L.marker([p.lat, p.lon], { icon: sym ? L.divIcon({ className: '', iconSize: [34, 34], iconAnchor: [17, 17], html: sym }) : L.divIcon({ className: '', iconSize: [28, 28], iconAnchor: [14, 14], html: `<div style="width:28px;height:28px;border-radius:7px;background:${col};color:${cssv('--bg')};font:800 14px/28px Inter,sans-serif;text-align:center;border:2px solid ${cssv('--bg')}">${POINT_IC[p.kind] || '•'}</div>` }), zIndexOffset: 400 }).addTo(layers);
    tip(mk, esc(p.name || POINT_KIND[p.kind] || ''), 'ml', 'right', [14, 0]);
    if (me.isCmd) mk.on('click', (e) => { L.DomEvent.stop(e); pointSheet(p.no); });
  }
}
function pointSheet(no, at) {
  const isNew = no == null;
  const p = isNew ? { no: nextPointNo(), kind: at.kind ?? 0, lat: at.lat, lon: at.lon, radius: at.radius || 0, name: at.name || '', note: at.note || '' } : { ...A.points.get(no) };
  const el = openSheet('', () => {});
  const draw = () => {
    const box = el.querySelector('.sheetbox');
    box.innerHTML = `<div class="row between"><div class="t17">${isNew ? 'Nowy punkt' : 'Punkt ' + esc(p.name)}</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
      <div class="t13 muted">${ll2(p.lat, p.lon)}</div>
      <div class="sec">Rodzaj</div><div class="row" style="flex-wrap:wrap;gap:6px">${POINT_KIND.map((n, i) => `<button class="chipsel ${p.kind === i ? 'on' : ''}" data-pk="${i}">${n}</button>`).join('')}</div>
      <div class="row"><div class="field grow"><label for="ptName">Nazwa (radio: 12 znaków)</label><input id="ptName" maxlength="24" value="${esc(p.name)}" placeholder="${esc(POINT_KIND[p.kind])}"></div><div class="field" style="width:34%"><label for="ptRad">Promień (m)</label><input id="ptRad" type="number" min="0" max="5000" step="10" value="${p.radius || 0}"></div></div>
      <div class="row" style="gap:6px;flex-wrap:wrap">${[0, 50, 100, 200, 500].map((r) => `<button class="chipsel ${p.radius === r ? 'on' : ''}" data-pr="${r}">${r ? r + ' m' : 'bez okręgu'}</button>`).join('')}</div>
      <div class="field"><label for="ptNote">Notatka (tylko u dowódcy)</label><input id="ptNote" value="${esc(p.note || '')}"></div>
      <div class="row">${isNew ? '' : '<button class="btn small" id="ptDel">Usuń</button>'}<button class="btn acc grow" id="ptSave">${A.action ? 'Zapisz i wyślij do zespołów' : 'Zapisz'}</button></div>`;
    if (at && at.focusName && !at._fo) { at._fo = true; setTimeout(() => { const n = box.querySelector('#ptName'); if (n) { n.focus(); n.select(); n.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const sv = box.querySelector('#ptSave'); if (sv && !sv.disabled) sv.click(); } }); } }, 60); }
    const keep = () => { p.name = box.querySelector('#ptName').value.trim(); p.radius = Math.max(0, +box.querySelector('#ptRad').value || 0); p.note = box.querySelector('#ptNote').value.trim(); };
    box.querySelector('[data-x]').onclick = () => el.remove();
    box.querySelectorAll('[data-pk]').forEach((b) => (b.onclick = () => { keep(); p.kind = +b.dataset.pk; draw(); }));
    box.querySelectorAll('[data-pr]').forEach((b) => (b.onclick = () => { keep(); p.radius = +b.dataset.pr; draw(); }));
    if (box.querySelector('#ptDel')) box.querySelector('#ptDel').onclick = () => act(async () => { await removePoint(p.no); celUnlinkPt(p.no); el.remove(); render(true); });
    box.querySelector('#ptSave').onclick = () => act(async () => { keep(); if (!p.name) p.name = POINT_KIND[p.kind]; box.querySelector('#ptSave').disabled = true; await savePoint(p); if (at && at.onSaved) at.onSaved(p.no); if (at && at.osmId) { const sent = store.get('osmSent', []); if (!sent.includes(at.osmId)) store.set('osmSent', [...sent, at.osmId].slice(-500)); } el.remove(); toast(`Punkt ${p.name}${A.action ? ' wysłany' : ' zapisany'}`, 1800); render(true); });
  };
  draw();
}
/* drony: u dowódcy z odbiornika Remote ID (ślad + pilot), u ratownika z ramki DRON */
const droneIcon = (col, txt) => L.divIcon({ className: '', iconSize: [30, 30], iconAnchor: [15, 15], html: `<svg width="30" height="30" viewBox="0 0 30 30"><g stroke="${col}" stroke-width="2.5" fill="none"><path d="M9 9l12 12M21 9L9 21"/><circle cx="7" cy="7" r="4"/><circle cx="23" cy="7" r="4"/><circle cx="7" cy="23" r="4"/><circle cx="23" cy="23" r="4"/></g><rect x="11" y="11" width="8" height="8" rx="2" fill="${col}"/></svg>` });
/* obiekty OSM (tylko dowódca): małe kolorowe znaczniki; wysłane do zespołów — z obwódką */
function drawOsm() {
  if (!OS.on || !OS.list.length) return;
  const sent = new Set(store.get('osmSent', [])), bg = cssv('--bg');
  for (const o of OS.list) {
    const c = catOf(o.cat); if (!c || !OS.cats.includes(o.cat)) continue;
    const on = sent.has(o.id);
    const mk = L.marker([o.lat, o.lon], { icon: L.divIcon({ className: '', iconSize: [22, 22], iconAnchor: [11, 11], html: `<div class="osmk${c[3] ? ' dng' : ''}${on ? ' sent' : ''}" style="background:${c[4]};border-color:${on ? cssv('--text') : bg}">${esc(c[5])}</div>` }), zIndexOffset: -100 }).addTo(layers);
    mk.on('click', () => osmObjSheet(o));
    mk.bindTooltip(esc(osmTitle(o)), { className: 'mlbox', direction: 'top', offset: [0, -10] });
  }
}
/* 19.12.2026: diagnostyka map — kafelki w tej przeglądarce (źródło, czas, błędy) i stan usługi kafli na serwerze bazy */
const ZR_NAZWA = { dysk: 'dysk serwera', pamiec: 'pamięć serwera (pobrane wcześniej)', api: 'api.mesar.pl przez serwer', zrodlo: 'źródło (OSM/GUGiK) przez serwer', brak: 'brak', serwer: 'serwer MeSAR', internet: 'internet', siec: 'błąd sieci' };
function mapDiagSheet() {
  let srv = null, srvErr = '';
  /* własne okno (#diagSheet), nie openSheet — openSheet zamyka panel warstw, z którego diagnostykę otwarto */
  document.getElementById('diagSheet')?.remove();
  const el = document.createElement('div'); el.id = 'diagSheet'; el.innerHTML = '<div class="sheetbox"></div>';
  const close = () => el.remove();
  el.onclick = (e) => { if (e.target === el) close(); };
  document.body.appendChild(el);
  {
    const box = el.querySelector('.sheetbox');
    const draw = () => {
      const D = TILE_DIAG, c = mapCfg(), b = BASES[c.base] || {};
      const rows = Object.entries(D.warstwy).sort((a, x) => x[1].n - a[1].n).map(([k, w]) => `<tr><td><b>${esc(k)}</b></td><td>${w.n}</td><td>${Math.round(w.ms / w.n)} ms</td><td>${Math.round(w.max)} ms</td><td class="t12">${Object.entries(w.co).map(([z, n]) => `${esc(ZR_NAZWA[z] || z)}: ${n}`).join(' · ')}</td></tr>`).join('');
      const sw = srv && srv.warstwy ? Object.entries(srv.warstwy).map(([k, w]) => `<tr><td><b>${esc(k)}</b></td><td>${w.dysk}</td><td>${w.pamiec}</td><td>${w.api}</td><td>${w.zrodlo}</td><td>${w.brak ? `<span class="bad">${w.brak}</span>` : 0}</td><td>${w.ms} ms</td></tr>`).join('') : '';
      box.innerHTML = `<div class="row between"><div class="t17">Diagnostyka map</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
        <div class="t13">Adres: <b>${esc(location.origin)}</b>${BAZA ? ' · wersja z serwera bazy' : ''} · ${navigator.onLine ? 'przeglądarka: online' : '<span class="warn">przeglądarka: offline</span>'}${location.protocol !== 'https:' ? ' · <span class="warn">bez HTTPS — część funkcji wyłączona, otwórz https://local.mesar.pl</span>' : ''}</div>
        <div class="t13">Podkład: <b>${esc(b.name || c.base)}</b> <span class="muted">${esc(c.base)}</span>${b.url ? `<div class="t12 muted" style="word-break:break-all">${esc(b.url)}</div>` : ''}</div>
        <div class="sec">W tej przeglądarce · od ${new Date(D.start).toLocaleTimeString('pl-PL')}</div>
        <div class="t13">Z pamięci urządzenia: <b>${D.zPamieci}</b> · zapasowe źródło: <b>${D.zapas}</b></div>
        ${rows ? `<div style="overflow:auto"><table class="t13" style="width:100%"><tr><th align="left">Warstwa</th><th>Pobrane</th><th>Średnio</th><th>Najdłużej</th><th align="left">Skąd</th></tr>${rows}</table></div>` : '<div class="t13 muted">Jeszcze nic nie pobrano z sieci (wszystko z pamięci urządzenia).</div>'}
        ${D.bledy.length ? `<div class="sec">Ostatnie błędy</div><div class="t12" style="max-height:160px;overflow:auto;word-break:break-all">${D.bledy.slice(0, 15).map((e) => `${new Date(e.at).toLocaleTimeString('pl-PL')} · <b>${esc(e.err)}</b> · ${esc(e.url)}`).join('<br>')}</div>` : ''}
        ${BAZA ? `<div class="sec">Usługa kafli na serwerze bazy</div>${srvErr ? `<div class="t13 bad">${esc(srvErr)}</div>` : !srv ? '<div class="t13 muted">Pobieram…</div>' : `
          <div class="t13">Internet z serwera: ${srv.netDown ? `<span class="warn">brak</span> <span class="t12 muted">${esc(srv.netErr || '')}</span>` : '<b>jest</b>'} · pamięć na dysku: ${srv.cacheOk ? `<b>działa</b> (zapisane ${srv.zapisane})${srv.bledy ? ` · <span class="bad">błędy usługi: ${srv.bledy}</span>` : ''}` : `<span class="bad">nie działa</span> <span class="t12">${esc(srv.srcErr && srv.srcErr.cache || '')}</span>`}</div>
          ${Object.keys(srv.srcErr || {}).filter((k) => k !== 'cache').length ? `<div class="t12 warn">Błędy źródeł: ${Object.entries(srv.srcErr).filter(([k]) => k !== 'cache').map(([k, v]) => `${esc(k)}: ${esc(v)}${srv.srcDown && srv.srcDown[k] ? ` (przerwa ${srv.srcDown[k]} s)` : ''}`).join(' · ')}</div>` : ''}
          ${sw ? `<div style="overflow:auto"><table class="t13" style="width:100%"><tr><th align="left">Warstwa</th><th>Dysk</th><th>Pamięć</th><th>api</th><th>Źródło</th><th>Brak</th><th>Średnio</th></tr>${sw}</table></div>` : '<div class="t13 muted">Serwer jeszcze nie podawał kafli.</div>'}
          ${(srv.ostatnieBraki || []).length ? `<div class="t12 muted" style="max-height:100px;overflow:auto">Ostatnie braki i błędy: ${srv.ostatnieBraki.slice(0, 10).map((x) => esc(x.p) + (x.blad ? ` <span class="bad">(${esc(x.blad)})</span>` : '')).join(', ')}</div>` : ''}`}` : ''}
        <div class="row" style="gap:8px"><button class="btn small" id="dgRef">Odśwież</button><button class="btn small" id="dgCopy">Kopiuj do schowka</button></div>`;
      box.querySelector('[data-x]').onclick = close;
      box.querySelector('#dgRef').onclick = load;
      box.querySelector('#dgCopy').onclick = () => { navigator.clipboard?.writeText(JSON.stringify({ adres: location.origin, baza: BAZA, podklad: c.base, przegladarka: D, serwer: srv }, null, 1)).then(() => toast('Skopiowane', 1500), () => toast('Nie udało się skopiować', 2000)); };
    };
    const load = async () => {
      draw();
      if (!BAZA) return;
      try { const r = await fetch(`${location.origin}/tiles/_stan`, { cache: 'no-store', credentials: 'same-origin' }); if (!r.ok) throw new Error('HTTP ' + r.status); srv = await r.json(); srvErr = ''; }
      catch (e) { srvErr = 'Usługa kafli nie odpowiada: ' + (e && e.message || e); }
      if (el.isConnected) draw();
    };
    load();
  }
}
function osmSheet() {
  openSheet('', (el, close) => {
    const box = el.querySelector('.sheetbox');
    const draw = () => {
      const groups = [...new Set(OSM_CATS.map((c) => c[2]))];
      const cnt = (k) => OS.list.filter((o) => o.cat === k).length;
      const prof = presetFor(wyw.profile), profName = (PROFILES.find((x) => x[0] === wyw.profile) || [])[1] || '';
      box.innerHTML = `<div class="row between"><div class="t17">Obiekty z OpenStreetMap</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
        <div class="t13 muted">Pobieram dla widocznego fragmentu mapy. Widzisz je tylko Ty — do ratowników idą te, które wyślesz jako punkt.</div>
        <div class="sec">Szybki wybór</div><div class="row" style="flex-wrap:wrap;gap:6px">
          <button class="chipsel" data-pre="${prof}">Pod profil: ${esc(profName)}</button><button class="chipsel" data-pre="zagrozenia">Zagrożenia dla ratowników</button><button class="chipsel" data-pre="logistyka">Logistyka</button><button class="chipsel" data-pre="all">Wszystko</button><button class="chipsel" data-pre="none">Nic</button></div>
        ${groups.map((g) => `<div class="sec">${esc(g)}</div><div class="row" style="flex-wrap:wrap;gap:6px">${OSM_CATS.filter((c) => c[2] === g).map((c) => `<button class="chipsel ${OS.cats.includes(c[0]) ? 'on' : ''}" data-oc="${c[0]}"><span class="osmk sm" style="background:${c[4]}">${esc(c[5])}</span> ${esc(c[1])}${cnt(c[0]) ? ' · ' + cnt(c[0]) : ''}</button>`).join('')}</div>`).join('')}
        ${OS.err ? `<div class="t13 bad">${esc(OS.err)}</div>` : ''}${OS.list.length && OS.src ? `<div class="t12 muted">Źródło: ${esc(OS.src)}</div>` : ''}
        <div class="row" style="gap:8px"><button class="btn small" id="osmClr" ${OS.list.length ? '' : 'disabled'}>Wyczyść</button><button class="btn small ${OS.on ? 'on' : ''}" id="osmShow" ${OS.list.length ? '' : 'disabled'}>${OS.on ? 'Ukryj' : 'Pokaż'}</button><button class="btn acc grow" id="osmGet" ${OS.busy ? 'disabled' : ''}>${OS.busy ? 'Pobieram…' : 'Pobierz dla widoku'}</button></div>
        <div class="t12 muted">Dane © współtwórcy OpenStreetMap (ODbL). Błąd w danych? Otwórz obiekt i popraw go w OSM.</div>`;
      box.querySelector('[data-x]').onclick = close;
      box.querySelectorAll('[data-oc]').forEach((b) => (b.onclick = () => { const k = b.dataset.oc; setOsmCats(OS.cats.includes(k) ? OS.cats.filter((x) => x !== k) : [...OS.cats, k]); draw(); }));
      box.querySelectorAll('[data-pre]').forEach((b) => (b.onclick = () => { const k = b.dataset.pre; setOsmCats(k === 'all' ? OSM_CATS.map((c) => c[0]) : k === 'none' ? [] : OSM_PRESETS[k]); draw(); }));
      box.querySelector('#osmClr').onclick = () => { clearOsm(); draw(); };
      box.querySelector('#osmShow').onclick = () => { setOsmOn(!OS.on); draw(); };
      box.querySelector('#osmGet').onclick = () => act(async () => {
        if (!map) throw new Error('Brak mapy');
        if (map.getZoom() < 12) throw new Error('Przybliż mapę (obszar do ok. 15 × 15 km)');
        const b = map.getBounds(); const p = loadOsm({ s: b.getSouth(), w: b.getWest(), n: b.getNorth(), e: b.getEast() }); draw();
        try { const n = await p; toast(n ? `Pobrano ${n} obiektów` : 'Brak obiektów w tym widoku', 2500); close(); } finally { if (document.body.contains(el)) draw(); }
      });
    };
    draw();
  });
}
function osmObjSheet(o) {
  const c = catOf(o.cat) || [], t = o.tags, sent = store.get('osmSent', []).includes(o.id);
  const keys = Object.keys(t).sort((a, b) => (TAG_PL[b] ? 1 : 0) - (TAG_PL[a] ? 1 : 0));
  const phone = t.phone || t['contact:phone'];
  const rows = keys.map((k) => `<tr><td class="muted" style="padding:2px 10px 2px 0;vertical-align:top">${esc(TAG_PL[k] || k)}</td><td style="word-break:break-word">${/phone/.test(k) ? `<a href="tel:${esc(t[k].replace(/[^+\d]/g, ''))}">${esc(t[k])}</a>` : esc(t[k])}</td></tr>`).join('');
  openSheet(`<div class="row between"><div class="t17">${esc(osmTitle(o))}</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
    <div class="t13 muted">${esc(c[1] || '')} · ${ll(o.lat, o.lon)}${sent ? ' · <b>wysłany do zespołów</b>' : ''}</div>
    ${o.cat === 'kolej' ? `<div class="card" style="margin:0"><b>Przejazd kolejowy${t.ref ? ' nr ' + esc(t.ref) : ''}</b><div class="t13">Zagrożenie na torach: dzwoń 112 i podaj numer z żółtej naklejki PLK na przejeździe.${t.ref ? '' : ' W OSM brak numeru — odczytaj go na miejscu.'}</div></div>` : ''}
    ${phone ? `<a class="btn small" href="tel:${esc(phone.replace(/[^+\d]/g, ''))}">Zadzwoń ${esc(phone)}</a>` : ''}
    <div style="max-height:38vh;overflow:auto"><table class="t13" style="border-collapse:collapse;width:100%">${rows || '<tr><td class="muted">Brak opisu w OSM</td></tr>'}</table></div>
    <div class="row" style="gap:8px;flex-wrap:wrap"><a class="btn small" href="${osmUrl(o)}" target="_blank" rel="noopener">Pokaż w OSM</a><a class="btn small" href="${osmEditUrl(o)}" target="_blank" rel="noopener">Edytuj w OSM</a><button class="btn acc grow" id="osmSend">${A.action ? 'Wyślij do zespołów' : 'Dodaj jako punkt'}</button></div>`, (el, close) => {
    el.querySelector('#osmSend').onclick = () => {
      close();
      const name = osmTitle(o), details = [t.ref && 'nr ' + t.ref, t.height && 'wys. ' + t.height + ' m', t.material, phone && 'tel. ' + phone].filter(Boolean).join(', ');
      pointSheet(null, { lat: o.lat, lon: o.lon, kind: c[3] ? 5 : 7, name, note: `OSM: ${c[1] || ''}${details ? ' — ' + details : ''}`, radius: c[3] ? 50 : 0, osmId: o.id });
    };
  });
}
function drawGuests() {
  const col = '#c06bff', sosC = cssv('--sos'), bg = cssv('--bg');
  for (const l of GS.locs.map(locView)) {   // lokalizator osoby zaginionej: różowy znacznik z okręgiem dokładności
    if (l.lat == null) continue;
    if (l.acc) L.circle([l.lat, l.lon], { radius: l.acc, color: '#ff4fa3', weight: 1, fillOpacity: 0.12, interactive: false }).addTo(layers);
    const mk = L.circleMarker([l.lat, l.lon], { radius: 10, color: '#fff', weight: 3, fillColor: '#ff4fa3', fillOpacity: 1 }).addTo(layers);
    tip(mk, `${esc(l.name)} (lokalizator${l.viaSms ? ', SMS' : ''})${l.state ? ' · ' + esc(LOC_STATE[l.state] || l.state) : ''}${l.posAt ? ' · ' + shortAgo(Date.now() - l.posAt) : ''}`, 'ml bad');
    mk.on('click', () => locSheet(l.lid));
  }
  for (const g of GS.list) {
    if (g.status !== 'approved' || g.lat == null) continue;
    if (g.sos) L.circleMarker([g.lat, g.lon], { radius: 14, color: sosC, weight: 3, fill: false }).addTo(layers);
    const mk = L.circleMarker([g.lat, g.lon], { radius: 7, color: bg, weight: 2, fillColor: g.sos ? sosC : col, fillOpacity: 1 }).addTo(layers);
    tip(mk, `${esc(g.name)} (gość)${g.sos ? ' · SOS' : ''}${g.posAt ? ' · ' + shortAgo(Date.now() - g.posAt) : ''}`, `ml ${g.sos ? 'bad' : ''}`);
  }
}
const hms = (ts) => new Date(ts).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
/* etykieta drona jak na zrzutach z SAR: nazwa, wysokość, bateria albo prędkość i godzina ostatniej pozycji */
const droneLabel = (d, age) => `<b>${esc(droneName(d))}${d.czyj === 'obcy' ? ' · obcy' : ''}${d.model ? ' · ' + esc(d.model) : ''}</b><br>▽ ${isFinite(d.agl) ? Math.round(d.agl) + ' m' : isFinite(d.h) ? Math.round(d.h) + ' m nad startem' : '—'}${isFinite(d.alt) && hasCam(d) ? ' | ▲ ' + Math.round(d.alt) + ' m' : ''}<br>${isFinite(d.bat) ? Math.round(d.bat) + '%' : isFinite(d.spd) ? d.spd.toFixed(1).replace('.', ',') + ' m/s' : ''} | ${hms(d.seen)}${age > 30e3 ? ' · ' + shortAgo(age) : ''}`;
function drawDrones() {
  const blue = cssv('--blue') || '#3b82f6';
  if (me.isCmd) {
    const live = [];
    for (const d of DR.list.values()) {
      const age = Date.now() - d.seen; if (age > 5 * 60e3) continue;
      const cam = hasCam(d); live.push(d);
      if (d.track.length > 1) L.polyline(d.track.map((x) => [x[0], x[1]]), { color: blue, weight: cam ? 3 : 2.5, opacity: 0.85, ...(cam ? {} : { dashArray: '4 6' }), interactive: false }).addTo(layers);
      if (cam && !map.gl && age < 60e3) {   // stara mapa (Leaflet): kadr kamery i obszar obejrzany jako zwykłe wielokąty
        for (const c of (d.cov || []).slice(-150)) L.polygon(c.fp, { stroke: false, fillColor: '#22d3ee', fillOpacity: 0.07, interactive: false }).addTo(layers);
        const fp = footprint(d); if (fp) L.polygon(fp, { color: '#22d3ee', weight: 2.5, fillColor: '#22d3ee', fillOpacity: 0.3, interactive: false }).addTo(layers);
      }
      if (isFinite(d.plat) && !d.dock) { L.circleMarker([d.plat, d.plon], { radius: 5, color: blue, weight: 2, fillColor: cssv('--bg'), fillOpacity: 1 }).addTo(layers).bindTooltip(`Pilot · ${esc(droneName(d))}`, { className: 'mlbox' }); }
      const mk = L.marker([d.lat, d.lon], { icon: droneIcon(age > 30e3 ? cssv('--muted') : tooHigh(d) ? cssv('--warn') : blue), zIndexOffset: 500 }).addTo(layers);
      mk.bindTooltip(droneLabel(d, age), { permanent: true, direction: 'right', offset: [16, 0], className: 'drlbl' + (cam ? ' dji' : '') });
    }
    if (map && map.gl) glDrones(map, live, map.is3D && map.is3D());
  } else {
    for (const d of A.drones.values()) {
      const age = Date.now() - d.at; if (age > 3 * 60e3) continue;
      const mk = L.marker([d.lat, d.lon], { icon: droneIcon(age > 90e3 ? cssv('--muted') : blue), interactive: false }).addTo(layers);
      tip(mk, `BSP ${d.no} · ${Math.round(d.h)} m · ${shortAgo(age)}`, 'ml', 'right', [14, 0]);
    }
  }
}
/* wtyczka Pilot 2: punkty z dalmierza laserowego i samoloty z ADS-B (DJI AirSense) — tylko dowódca */
const planeIcon = (col, hd) => L.divIcon({ className: '', iconSize: [28, 28], iconAnchor: [14, 14], html: `<svg width="28" height="28" viewBox="0 0 24 24" style="transform:rotate(${Math.round(hd || 0)}deg)"><path d="M12 2l1.6 7.4 7.4 4.1v2l-7.4-2.2-.5 5.2 2.4 1.8V22L12 21l-3.5 1v-1.7l2.4-1.8-.5-5.2L3 15.5v-2l7.4-4.1z" fill="${col}" stroke="#000" stroke-width="1"/></svg>` });
function drawPlug() {
  if (!me.isCmd) return;
  const now = Date.now();
  for (const l of PL.laser.values()) {
    const age = now - l.at, mk = L.marker([l.lat, l.lon], { icon: L.divIcon({ className: '', iconSize: [26, 26], iconAnchor: [13, 13], html: `<svg width="26" height="26" viewBox="0 0 26 26"><g stroke="${age > 120e3 ? '#999' : '#ff3b3b'}" stroke-width="2.5" fill="none"><circle cx="13" cy="13" r="7"/><path d="M13 1v7M13 18v7M1 13h7M18 13h7"/></g></svg>` }), zIndexOffset: 600 }).addTo(layers);
    mk.bindTooltip(`<b>Dalmierz · ${esc(extName(l.t))}</b><br>${l.dist != null ? Math.round(l.dist) + ' m od drona · ' : ''}${l.alt != null ? Math.round(l.alt) + ' m n.p.m. · ' : ''}${shortAgo(age)}<br>${l.lat.toFixed(5)}, ${l.lon.toFixed(5)}`, { direction: 'right', offset: [12, 0], className: 'mlbox' });
  }
  for (const a of PL.adsb.values()) {
    const col = a.lvl >= 3 ? cssv('--sos') || '#ef4444' : a.lvl === 2 ? cssv('--warn') || '#f59e0b' : '#e5e7eb';
    const mk = L.marker([a.lat, a.lon], { icon: planeIcon(col, a.hd), zIndexOffset: 700 }).addTo(layers);
    mk.bindTooltip(`<b>${esc(a.cs || a.icao || 'Statek powietrzny')}</b> · ADS-B<br>${a.alt != null ? Math.round(a.alt) + ' m' : 'wys. —'}${a.ralt != null ? ' (' + (a.ralt > 0 ? '+' : '') + Math.round(a.ralt) + ' m od drona)' : ''}${a.dist != null ? ' · ' + (a.dist / 1000).toFixed(1).replace('.', ',') + ' km' : ''}${a.lvl != null ? '<br>' + ADSB_LVL[a.lvl] : ''}`, { direction: 'right', offset: [14, 0], className: 'mlbox' });
  }
}
/* sektor, nad którym jest dron (do pokrycia z kamery) */
const droneSector = (d) => [...A.sectors.values()].find((s) => s.points && s.points.length > 2 && ptInPoly(d.lat, d.lon, s.points));
function ptInPoly(lat, lon, pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a.lat > lat) !== (b.lat > lat) && lon < ((b.lon - a.lon) * (lat - a.lat)) / (b.lat - a.lat) + a.lon) c = !c; } return c; }
const covMemo = new Map();
function droneItem(d) {
  const age = Date.now() - d.seen, warnH = tooHigh(d);
  if (hasCam(d)) {
    const sec = droneSector(d); let pct = null;
    if (sec) { const k = d.mac + ':' + sec.no, m = covMemo.get(k); if (m && Date.now() - m.t < 3000 && m.n === (d.cov || []).length) pct = m.p; else { pct = coverPct(d, sec.points); covMemo.set(k, { t: Date.now(), n: (d.cov || []).length, p: pct }); } }
    return `<div class="ditem ${age > 30e3 ? 'warn' : ''}"><div class="col"><b>${esc(droneName(d))}${d.model ? ' · ' + esc(d.model) : ''}</b><span class="s">▽ ${Math.round(d.agl)} m nad terenem${isFinite(d.alt) ? ' · ▲ ' + Math.round(d.alt) + ' m n.p.m.' : ''} · ${isFinite(d.spd) ? d.spd.toFixed(1).replace('.', ',') + ' m/s' : ''}</span>`
      + `<span class="s">bateria ${isFinite(d.bat) ? Math.round(d.bat) + '%' : '—'} · kamera ${d.cam === 'ir' ? 'termowizja' : 'dzienna'} ${Math.round(d.gp)}° / ${Math.round((d.gy + 360) % 360)}°${d.dock ? ' · ' + esc(d.dock) : ''}</span>`
      + (sec ? `<span class="s">pokrycie kamerą ${esc(secName(sec.no))}: <b style="color:#22d3ee">${pct}%</b></span>` : '') + `</div><span class="dot" style="background:#22d3ee"></span></div>`;
  }
  return `<div class="ditem ${age > 30e3 ? 'warn' : ''}"><div class="col"><b>${esc(droneName(d))}</b><span class="s">${isFinite(d.h) ? Math.round(d.h) + ' m nad startem' : 'wys. —'}${isFinite(d.spd) ? ' · ' + d.spd.toFixed(1).replace('.', ',') + ' m/s' : ''} · ${shortAgo(age)}${d.rssi != null ? ' · ' + d.rssi + ' dBm' : ''}${warnH ? ' · <b class="warn">> 120 m</b>' : ''}</span><span class="s" style="color:var(--muted)">Remote ID — bez kamery i baterii</span></div><span class="dot" style="background:var(--blue)"></span></div>`;
}
/* ---------- okno obrazu z kamery drona (dowódca): klik w obraz → punkt na mapie ----------
 * Obraz prawdziwy przyjdzie z serwera bazy (wideo DJI → MediaMTX); w demo i bez serwera jest poglądowy (dronview.drawCam). */
let camT = null;
function camDrone() { return [...DR.list.values()].find((d) => hasCam(d) && Date.now() - d.seen < 15e3 && (!camState.mac || d.mac === camState.mac)); }
function camTick() {   // w Wywiadzie i na wąskiej mapie okna nie ma — zasłaniałoby mapę
  const d = camDrone(), mapEl = document.querySelector('.dmap #map, #map');
  let box = document.getElementById('drCam');
  if (!me.isCmd || !d || camState.closed || !mapEl || !mapEl.parentElement || innerWidth < 900 || mapEl.clientWidth < 520 || dtab === 'wywiad') { if (box) box.remove(); return; }
  if (!box || box.parentElement !== mapEl.parentElement) {
    if (box) box.remove();
    box = document.createElement('div'); box.id = 'drCam';
    box.innerHTML = '<div class="h"><span class="live">NA ŻYWO</span><span class="tt"></span><button aria-label="Zamknij obraz z kamery">✕</button></div><canvas width="340" height="191"></canvas><div class="box"></div><div class="hint">Punkt ciepła — kliknij, żeby oznaczyć na mapie</div><div class="ft"></div>';
    mapEl.parentElement.appendChild(box);
    box.querySelector('button').onclick = () => { camState.closed = true; box.remove(); };
    box.querySelector('canvas').onclick = (e) => {
      const c = e.currentTarget, r = c.getBoundingClientRect(), dd = camDrone(); if (!dd) return;
      const x = ((e.clientX - r.left) / r.width) * c.width, y = ((e.clientY - r.top) / r.height) * c.height;
      const near = camState.hot && Math.hypot(camState.hot.x - x, camState.hot.y - y) < 28;
      const g = near ? [camState.hot.lat, camState.hot.lon] : groundAt(dd, (x / c.width) * 2 - 1, 1 - (y / c.height) * 2); if (!g) return;
      pointSheet(null, { lat: g[0], lon: g[1], kind: 7, name: near ? 'Ciepło' : 'Z kamery', note: `z kamery ${droneName(dd)} ${hms(Date.now())}` });
    };
  }
  const cv = box.querySelector('canvas');
  camState.hot = drawCam(cv, d, camState.heat, A.action ? { lat: A.action.baseLat, lon: A.action.baseLon } : null);
  box.querySelector('.tt').textContent = `${droneName(d)} · ${d.cam === 'ir' ? 'termowizja' : 'kamera'} · ${Math.round(d.gp)}°`;
  box.querySelector('.ft').textContent = 'Obraz poglądowy — wideo z drona przyjdzie przez serwer bazy';
  const hb = box.querySelector('.box'), hi = box.querySelector('.hint'), h = camState.hot;
  hb.style.display = hi.style.display = h ? 'block' : 'none';
  if (h) { const k = cv.clientWidth / cv.width; hb.style.left = (h.x * k - 17) + 'px'; hb.style.top = (cv.offsetTop + h.y * k - 17) + 'px'; }
}
/* ratownik, mapa: kolumna przycisków stoi nad dolną kartą i pod górną, choćby karty urosły (długa nazwa, mały telefon) — 22.12.2026 */
function ovFit() {
  const r = document.querySelector('.ov-right'), d = document.querySelector('.ov-bottom'), g = document.querySelector('.ov-top'); if (!r || !d || !g || !r.parentElement) return;
  if (innerHeight < 480 && innerWidth > innerHeight) { r.style.bottom = r.style.maxHeight = ''; return; }   // telefon poziomo: układ z CSS
  r.style.bottom = d.offsetHeight + 24 + 'px'; r.style.maxHeight = Math.max(90, r.parentElement.clientHeight - d.offsetHeight - g.offsetHeight - 48) + 'px';
}
addEventListener('resize', ovFit);
function camLoop() { if (camT) return; camT = setInterval(() => { try { camTick(); } catch (e) { console.warn('[kamera]', e); } }, 500); }
/* przekazywanie pozycji drona do ratowników (radio + internet), co minutę */
setInterval(() => { if (!me.isCmd || !A.action || !store.get('droneRelay', false)) return; activeDrones(30e3).forEach((d, i) => setTimeout(() => sendDrone(d).catch(() => {}), i * 2000)); }, 60e3);
function trackArrows(ll, col) {
  if (!map || ll.length < 2) return;
  let acc = 40, prev = map.latLngToLayerPoint(ll[0]), n = 0;
  for (let i = 1; i < ll.length && n < 14; i++) {
    const p = map.latLngToLayerPoint(ll[i]), d = prev.distanceTo(p);
    if (d < 1) continue;
    acc += d;
    if (acc >= 80) { acc = 0; n++; const ang = Math.atan2(p.y - prev.y, p.x - prev.x) * 180 / Math.PI, mid = map.layerPointToLatLng(L.point((prev.x + p.x) / 2, (prev.y + p.y) / 2));
      L.marker(mid, { interactive: false, icon: L.divIcon({ className: '', iconSize: [14, 14], iconAnchor: [7, 7], html: `<svg width="14" height="14" viewBox="0 0 14 14" style="transform:rotate(${ang.toFixed(0)}deg)" aria-hidden="true"><path d="M4 2l6 5-6 5" fill="none" stroke="${MK.halo}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 2l6 5-6 5" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>` }) }).addTo(layers); }
    prev = p;
  }
}
/* kreskowanie sektora „do ponownego”: wzór w SVG warstwy wektorowej Leafleta */
function hatchFill(pg) {
  const path = pg._path, svgEl = path && path.ownerSVGElement; if (!svgEl) return;
  if (!svgEl.querySelector('#mkhatch')) svgEl.insertAdjacentHTML('afterbegin', `<defs><pattern id="mkhatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="${MK.rd}" fill-opacity=".08"/><path d="M0 0v8" stroke="${MK.rd}" stroke-width="1.5" stroke-opacity=".6"/></pattern></defs>`);
  path.setAttribute('fill', 'url(#mkhatch)'); path.setAttribute('fill-opacity', '1');
}
/* sąsiednie sektory (narożniki bliżej niż 40 m) — do przycisku „Połącz” na wspólnej krawędzi */
function secNeighbours(s) {
  const out = [];
  for (const x of A.sectors.values()) {
    if (x.no === s.no || !x.points || x.points.length < 3) continue;
    let best = Infinity, mid = null;
    for (const a of s.points) for (const b of x.points) { const d = distM(a, b); if (d < best) { best = d; mid = a; } }
    if (best <= 40) { const near = s.points.filter((a) => x.points.some((b) => distM(a, b) <= 40)); const c = near.reduce((m, q) => ({ lat: m.lat + q.lat / near.length, lon: m.lon + q.lon / near.length }), { lat: 0, lon: 0 }); out.push({ no: x.no, at: near.length ? c : mid }); }
  }
  return out;
}
/* ---------- przyciąganie rysowania: narożniki i boki sektorów, drogi i ścieżki, cieki, grzbiety, wydzielenia leśne ---------- */
let snapWays = null, snapKey = '', snapBusy = false, snapErr = '';
const snapOn = () => store.get('snapOn', true);
async function loadSnap() {
  if (!map || !snapOn() || snapBusy || !(drawPts || linePts || areaPts)) return;
  const b = map.getBounds().pad(0.15), box = { w: b.getWest(), e: b.getEast(), s: b.getSouth(), n: b.getNorth() }, key = [box.w, box.s, box.e, box.n].map((x) => x.toFixed(3)).join();
  if (key === snapKey) return;
  snapBusy = true;
  /* 19.12.2026: przyciąganie także do cieków (paczki barier BDOT10k) i grzbietów (model terenu), nie tylko do dróg i wydzieleń */
  const ways = [], small = (box.e - box.w) * (box.n - box.s) < 0.004;   // ok. 4 × 6 km — większy widok: tylko drogi i wydzielenia
  try { const rd = await loadRoads(box, { localJson, getText }); for (const w of rd.ways) { const g = w[2], o = []; for (let i = 0; i + 1 < g.length; i += 2) o.push([g[i + 1] / 1e6, g[i] / 1e6]); if (o.length > 1) ways.push(Object.assign(o, { kind: 'droga' })); } snapErr = ''; }
  catch (e) { if (snapErr !== e.message) { snapErr = e.message; toast('Przyciąganie do dróg niedostępne w tym widoku — przybliż mapę. Działa dalej do narożników i boków sektorów' + (small ? ', cieków i grzbietów.' : '.'), 5000); } }
  if (small) {
    try { const bar = await barriersFor(box); for (const l of bar.lines) if (l.kind === 'ciek') ways.push(Object.assign(l.map((p) => [p.lat, p.lon]), { kind: 'ciek' })); } catch { /* bez cieków */ }
    try { const g = await TER.grid(box, 9); if (g) for (const l of TER.ridges(g, box)) ways.push(Object.assign(l.map((p) => [p.lat, p.lon]), { kind: 'grzbiet' })); } catch { /* bez grzbietów */ }
  }
  snapWays = ways.concat(forestRings(box).map((r) => Object.assign(r, { kind: 'las' })));
  snapKey = key; snapBusy = false; updateMap();
}
/* granice wydzieleń leśnych (BDL) z kafelków mapy — przyciąganie sektora do linii oddziałów i wydzieleń (od 7.12.2026) */
function forestRings(box) {
  const out = [];
  try {
    const gl = map && map.gl, sid = gl && Object.keys(gl.getStyle().sources || {}).find((k) => k === 'bdot' || /-bdot$/.test(k));   // nowa mapa: źródło podkładu ma przedrostek (v1-bdot)
    if (!gl || !sid || styleOpts().wydzielenia === false) return out;
    for (const f of gl.querySourceFeatures(sid, { sourceLayer: 'lasy' })) {
      const g = f.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
      for (const p of polys) for (const ring of p) {
        if (!ring.some(([x, y]) => x >= box.w && x <= box.e && y >= box.s && y <= box.n)) continue;
        const r = ring.map(([x, y]) => [y, x]); r.forest = true; out.push(r);
        if (out.length > 4000) return out;
      }
    }
  } catch { /* mapa bez kafelków lasów */ }
  return out;
}
/* najbliższy narożnik sektora, potem bok sektora, potem droga / ciek / grzbiet / wydzielenie w promieniu 22 px; inaczej punkt kliknięcia */
const snapInfo = () => { const c = {}; for (const w of snapWays || []) c[w.kind || 'droga'] = (c[w.kind || 'droga'] || 0) + 1; const t = [['droga', 'dróg'], ['ciek', 'cieków'], ['grzbiet', 'grzbietów'], ['las', 'wydzieleń']].filter(([k]) => c[k]).map(([k, n]) => `${n} ${c[k]}`).join(', '); return t || 'brak linii w tym widoku — przybliż'; };   // co wczytano do przyciągania (diagnostyka)
let snapLast = '';   // do czego przyciągnął ostatni punkt (napis na przycisku „Przyciąganie”)
const SNAP_NAME = { rog: 'narożnik sektora', bok: 'bok sektora', droga: 'droga', ciek: 'ciek', grzbiet: 'grzbiet', las: 'wydzielenie' };
function snapLL(ll) {
  const raw = { lat: ll.lat, lon: ll.lng };
  if (!snapOn() || !map) { snapLast = ''; return raw; }
  const P = map.latLngToLayerPoint(ll); let best = 22, out = null, kind = '';
  for (const s of A.sectors.values()) for (const p of s.points || []) { const d = P.distanceTo(map.latLngToLayerPoint([p.lat, p.lon])); if (d < best) { best = d; out = { lat: p.lat, lon: p.lon }; kind = 'rog'; } }
  if (out) { snapLast = kind; return out; }   // narożnik ma pierwszeństwo — sektory przylegają bez szpar
  const onSeg = (w, k) => {   // najbliższy punkt na łamanej w (pary [lat, lon])
    let a = map.latLngToLayerPoint(w[0]);
    for (let i = 1; i < w.length; i++) {
      const b = map.latLngToLayerPoint(w[i]), dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, ((P.x - a.x) * dx + (P.y - a.y) * dy) / l2)) : 0, q = L.point(a.x + t * dx, a.y + t * dy), d = P.distanceTo(q);
      if (d < best) { best = d; const g = map.layerPointToLatLng(q); out = { lat: g.lat, lon: g.lng }; kind = k; }
      a = b;
    }
  };
  for (const s of A.sectors.values()) { const pts = (s.points || []).map((p) => [p.lat, p.lon]); if (pts.length > 2) onSeg([...pts, pts[0]], 'bok'); }   // bok sąsiedniego sektora — wspólna granica
  if (out) { snapLast = kind; return out; }
  const pad = 0.003;
  for (const w of snapWays || []) { if (w.some((q) => Math.abs(q[0] - ll.lat) < pad && Math.abs(q[1] - ll.lng) < pad * 1.6)) onSeg(w, w.kind || 'droga'); }
  snapLast = out ? kind : '';
  return out || raw;
}
function refreshTools() { const mt = $('mtools'); if (mt) { const h = mapToolsInner(); if (h !== mt.dataset.h) { mt.dataset.h = h; mt.innerHTML = h; bindTools(); } } }
/* w czasie ruchu kamery (obrót, nachylenie, przesuwanie, zoom) nowej mapy nie przebudowujemy znaczników — raz po zakończeniu ruchu */
let umWait = false;
/* 20.12.2026 — „gumka” przy rysowaniu sektora: od ostatniego klikniętego punktu do kursora idzie przerywana linia z odległością;
 * koniec linii pokazuje, gdzie punkt wyląduje po przyciągnięciu. Tylko mysz (na ekranie dotykowym nie ma kursora). */
let rubber = null, rubberLL = null, rubberHold = false, rubberAt = 0;
function rubberOff() { if (rubber) { try { rubber.line.remove(); rubber.tip.remove(); } catch { /* mapa już usunięta */ } rubber = null; } }
function rubberDraw() {
  if (!map || !drawPts || !drawPts.length || drawPts.length >= SEC_MAX || !rubberLL || rubberHold) return rubberOff();
  const a = drawPts[drawPts.length - 1], b = snapOn() ? snapLL(rubberLL) : { lat: rubberLL.lat, lon: rubberLL.lng };
  const d = distKm(a, b) * 1000, first = drawPts.length >= 3 ? distKm(drawPts[0], b) * 1000 : null;
  const html = `<div class="rubtip">${fmtDist(d)}${first != null ? `<span> · do pierwszego ${fmtDist(first)}</span>` : ''}</div>`;
  const icon = L.divIcon({ className: 'rubtipw', iconSize: [0, 0], iconAnchor: [-16, -14], html });
  if (rubber && rubber.map !== map) rubberOff();
  if (!rubber) rubber = { map, line: L.polyline([[a.lat, a.lon], [b.lat, b.lon]], { color: cssv('--text'), weight: 2, dashArray: '6 6', interactive: false }).addTo(map), tip: L.marker([b.lat, b.lon], { icon, interactive: false, keyboard: false, zIndexOffset: 1300 }).addTo(map) };
  else { rubber.line.setLatLngs([[a.lat, a.lon], [b.lat, b.lon]]); if (rubber.tip.__glEl) rubber.tip.__glEl.innerHTML = html; else rubber.tip.setIcon(icon); rubber.tip.setLatLng([b.lat, b.lon]); }   // mapa wektorowa: znacznik ma własny element — podmieniamy sam napis
}
function rubberBind(m) {
  const el = m.getContainer();
  el.addEventListener('mousemove', (ev) => {
    if (m !== map || !drawPts || !drawPts.length) return;
    const r = el.getBoundingClientRect(); rubberLL = m.containerPointToLatLng(L.point(ev.clientX - r.left, ev.clientY - r.top));
    if (performance.now() - rubberAt < 50) return; rubberAt = performance.now(); rubberDraw();
  });
  el.addEventListener('mouseleave', () => { rubberLL = null; rubberOff(); });
}
/* 22.12.2026: podpisy na mapie. Leaflet mierzy każdy podpis zaraz po dodaniu, a każdy pomiar przelicza układ całej strony.
   W czasie rysowania odkładamy ustawianie podpisów, na końcu mierzymy wszystkie naraz i dopiero wtedy je ustawiamy. */
let tipQ = null;
if (typeof L !== 'undefined' && L.Tooltip) {
  const poz = L.Tooltip.prototype._updatePosition;
  L.Tooltip.prototype._updatePosition = function () { if (tipQ) tipQ.add(this); else poz.call(this); };
  L.Tooltip.prototype._mesarPoz = function (w, h) {
    const c = this._container; if (!c || !this._map) return;
    Object.defineProperty(c, 'offsetWidth', { value: w, configurable: true }); Object.defineProperty(c, 'offsetHeight', { value: h, configurable: true });
    try { poz.call(this); } finally { delete c.offsetWidth; delete c.offsetHeight; }
  };
}
function updateMap() {
  if (tipQ) return updateMap1();
  tipQ = new Set();
  try { return updateMap1(); } finally {
    const l = [...tipQ].filter((t) => t._container && t._map); tipQ = null;
    const m = l.map((t) => [t._container.offsetWidth, t._container.offsetHeight]); l.forEach((t, i) => t._mesarPoz(m[i][0], m[i][1]));
  }
}
function updateMap1() {
  if (!map) return;
  if (map.gl && map.gl.isMoving() && !drawPts && !linePts && !measPts && !areaPts) { if (!umWait) { umWait = true; map.gl.once('moveend', () => { umWait = false; updateMap(); }); } return; }
  refreshTools();   // pasek narzędzi nadąża za stanem (rysowanie, pomiar, liczba obiektów)
  layers.clearLayers();
  if (me.isCmd && dtab === 'wywiad') { drawSaria(); return drawLkp(); }
  if (visMapTab() && visOn('saria')) drawSaria(true);
  if (me.isCmd && (dtab === 'cele' || (oneMap() && visOn('cele')))) drawCele();
  // jedna mapa dowódcy: wszystkie tryby (Ludzie, Sektory, Tropy, Pokrycie, Dziennik) rysują to samo — o tym, co widać, decydują ptaszki „na mapie”
  if (oneMap()) drawLkp(true, store.get('ringsOn', true));
  if (oneMap()) drawPlanTheo();
  if (visOn('sektory')) drawSectors(!me.isCmd);
  if (oneMap() && visOn('pokrycie') && !RP.on) drawCovTracks();
  if (me.isCmd) drawExercise();
  if (me.isCmd && dtab === 'mapa' && RP.on) { drawReplay(); return; }
  if (me.isCmd && visMapTab() && visOn('luki')) drawGaps(Date.now());
  const cut = trackCut();
  if (me.isCmd && visOn('slady')) for (const m of A.members.values()) { const tr = cut ? m.track.filter((x) => (x[2] || 0) >= cut) : m.track; if (m.id && tr.length > 1) { const ll2 = tr.map((x) => [x[0], x[1]]), live = m.heard && Date.now() - m.heard < 10 * 60e3; L.polyline(ll2, { color: MK.halo, weight: live ? 7 : 6, opacity: 0.95, lineCap: 'round', lineJoin: 'round', interactive: false }).addTo(layers); L.polyline(ll2, { color: kindCol(kindOf(m.id)), weight: live ? 2.5 : 2, opacity: live ? 1 : 0.55, lineCap: 'round', lineJoin: 'round', interactive: false }).addTo(layers); if (live) trackArrows(ll2, '#fff'); } }
  if (!me.isCmd) { // ślady innych ratowników: cienkie i przygaszone, własny zespół wyraźniej
    const mine = (A.teams.get(me.team) || {}).ids || [], c = cssv('--muted');
    for (const m of A.members.values()) if (m.id && m.id !== me.id && m.track.length > 1) {
      const own = mine.includes(m.id);
      L.polyline(m.track.map((x) => [x[0], x[1]]), { color: c, weight: own ? 3 : 2, opacity: own ? 0.6 : 0.3, dashArray: own ? null : '4 6', lineJoin: 'round' }).addTo(layers);
    }
  }
  if (me.isCmd && (drawPts || linePts || areaPts) && snapOn()) { loadSnap(); if (snapWays && snapWays.length) for (const k of ['las', 'droga', 'ciek', 'grzbiet']) { const ws = snapWays.filter((w) => (w.kind || 'droga') === k); if (ws.length) L.polyline(ws, { color: { las: '#3c8c3c', droga: cssv('--text'), ciek: '#2f8fff', grzbiet: '#a0522d' }[k], weight: k === 'las' ? 1.2 : 2, opacity: k === 'las' ? 0.35 : 0.6, dashArray: '2 5', interactive: false }).addTo(layers); } }   // podpowiedź: do czego przyciąga (kolor = rodzaj granicy)
  if (drawPts && drawPts.length) {
    const c = cssv('--text');
    /* 20.12.2026: narożniki rysowanego sektora można przeciągać myszką jeszcze przed zapisaniem; po puszczeniu działa przyciąganie */
    const dpg = L.polygon(drawPts.map((p) => [p.lat, p.lon]), { color: c, weight: 2, fillColor: cssv('--red'), fillOpacity: 0.15, interactive: false }).addTo(layers);
    drawPts.forEach((p, i) => {
      const mk = L.marker([p.lat, p.lon], { draggable: true, zIndexOffset: 1200, title: i === 0 && drawPts.length >= 3 ? 'Kliknij, żeby zamknąć sektor · przeciągnij, żeby przesunąć' : 'Przeciągnij, żeby przesunąć narożnik', icon: L.divIcon({ className: '', iconSize: [22, 22], iconAnchor: [11, 11], html: `<div style="width:16px;height:16px;margin:3px;border-radius:50%;background:${cssv('--red')};border:3px solid #fff;box-sizing:border-box;box-shadow:0 0 0 1px rgba(0,0,0,.5);cursor:move"></div>` }) }).addTo(layers);
      mk.on('dragstart', () => { rubberOff(); rubberHold = true; });
      mk.on('drag', () => { const q = mk.getLatLng(); if (drawPts && drawPts[i]) { drawPts[i] = { lat: q.lat, lon: q.lng }; dpg.setLatLngs(drawPts.map((x) => [x.lat, x.lon])); } });
      mk.on('dragend', () => { rubberHold = false; if (drawPts && drawPts[i]) { drawPts[i] = snapLL(mk.getLatLng()); updateMap(); renderSide(); } });
      mk.on('click', (e) => { L.DomEvent.stop(e); if (i === 0 && drawPts && drawPts.length >= 3) newSecSheet(); });
    });
    rubberDraw();
  } else rubberOff();
  if (zDraw && zDraw.length) {   // zastępca / dowódca na telefonie: sektor rysowany palcem
    const c = cssv('--acc');
    (zDraw.length >= 3 ? L.polygon : L.polyline)(zDraw.map((p) => [p.lat, p.lon]), { color: c, weight: 3, fillColor: c, fillOpacity: 0.15, interactive: false }).addTo(layers);
    zDraw.forEach((p, i) => L.marker([p.lat, p.lon], { draggable: true, keyboard: false, icon: L.divIcon({ className: '', html: `<div class="zpt" style="background:${c}">${i + 1}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] }) })
      .on('dragend', (e) => { const ll = e.target.getLatLng(); if (zDraw && zDraw[i]) { zDraw[i] = { lat: ll.lat, lon: ll.lng }; updateMap(); zDrawBar(); } }).on('click', (e) => L.DomEvent.stop(e)).addTo(layers));
  }
  if (me.isCmd && dtab === 'bsp') drawBsp();
  if (me.isCmd && A.drafts.length) for (const d of A.drafts.filter((x) => x.key !== zDrawDraft)) L.polygon(d.points.map((p) => [p.lat, p.lon]), { color: '#ff9f1a', weight: 3, dashArray: '8 6', fillColor: '#ff9f1a', fillOpacity: 0.1, interactive: false }).addTo(layers).bindTooltip(`Projekt: ${esc(label(d.from))}`, { permanent: true, direction: 'center', className: 'seclab' });
  if (areaPts && areaPts.length) {   // obszar do automatycznego podziału i podgląd sektorów z czasem pracy
    const c = cssv('--text');
    if (splitPrev && splitPrev.ridges) for (const r of splitPrev.ridges) L.polyline(r.map((p) => [p.lat, p.lon]), { color: '#a0522d', weight: 2, opacity: 0.85, dashArray: '2 5', interactive: false }).addTo(layers);   // grzbiety z modelu terenu — granice do podziału
    if (splitPrev) splitPrev.forEach((q, i) => { const col = q.est && q.est.min > splitOpt.target * 1.5 ? MK.rd : q.est && q.est.min > splitOpt.target * 1.15 ? MK.am : MK.gr; q._pg = L.polygon(q.points.map((p) => [p.lat, p.lon]), { color: col, weight: 2, fillColor: col, fillOpacity: 0.16, interactive: false }).addTo(layers); q._pg.bindTooltip(`${i + 1} · ${q.est ? fmtMin(q.est.min) : '?'}`, { permanent: true, direction: 'center', className: 'seclab' }); });
    if (!(splitPrev && splitPrev.edited)) L.polygon(areaPts.map((p) => [p.lat, p.lon]), { color: c, weight: 2, dashArray: '3 6', fill: !splitPrev, fillColor: c, fillOpacity: 0.05, interactive: false }).addTo(layers);
    if (!splitPrev) areaPts.forEach((p) => L.circleMarker([p.lat, p.lon], { radius: 5, color: '#fff', weight: 2, fillColor: c, fillOpacity: 1, interactive: false }).addTo(layers));
    if (splitPrev && me.isCmd) splitHandles();
  }
  if (linePts && linePts.length) {
    const c = cssv('--text'), acc = cssv('--acc');
    if (lineFit && map && linePts.length > 1) { lineFit = false; map.fitBounds(L.latLngBounds(linePts.map((p) => [p.lat, p.lon])).pad(0.3), { animate: false, maxZoom: 17 }); }
    for (const q of corridorSectors(linePts, lineW, lineSeg)) L.polygon(q.map((p) => [p.lat, p.lon]), { color: acc, weight: 2, fillColor: acc, fillOpacity: 0.15, interactive: false }).addTo(layers);
    L.polyline(linePts.map((p) => [p.lat, p.lon]), { color: c, weight: 2, dashArray: '6 5', interactive: false }).addTo(layers);
    linePts.forEach((p) => L.circleMarker([p.lat, p.lon], { radius: 6, color: '#fff', weight: 3, fillColor: acc, fillOpacity: 1, interactive: false }).addTo(layers));
  }
  if (measPts && measPts.length && oneMap()) {
    if (measArea && measPts.length >= 3) L.polygon(measPts.map((p) => [p.lat, p.lon]), { color: '#5aa9ff', weight: 3, dashArray: '8 6', fillColor: '#5aa9ff', fillOpacity: 0.15, interactive: false }).addTo(layers);
    else L.polyline(measPts.map((p) => [p.lat, p.lon]), { color: '#5aa9ff', weight: 3, dashArray: '8 6', interactive: false }).addTo(layers);
    measPts.forEach((p) => L.circleMarker([p.lat, p.lon], { radius: 5, color: '#fff', weight: 2, fillColor: '#5aa9ff', fillOpacity: 1, interactive: false }).addTo(layers));
  }
  if (oneMap()) drawOsm();
  if (visOn('punkty')) drawPoints();
  if (visOn('ludzie')) drawMembers();
  if (visOn('tropy')) drawClues(dtab === 'znaleziska' && me.isCmd ? clueSel : undefined);
  if (me.isCmd && dtab === 'znaleziska') fitClues();
  if (visOn('drony')) { drawDrones(); drawPlug(); }
  drawExt();
  drawUnit();
  if (me.isCmd && visOn('goscie')) drawGuests();
  if (!me.isCmd) { drawMe(); fitMySector(); } else fitAll();
}
let fittedAll = null;
function fitAll() { // dowódca: pokaż sektory i ludzi (gdy pojawi się coś nowego do pokazania)
  const pts = [];
  for (const s of A.sectors.values()) (s.points || []).forEach((p) => pts.push([p.lat, p.lon]));
  for (const m of A.members.values()) if (m.lat != null) pts.push([m.lat, m.lon]);
  const ns = A.sectors.size, nm = A.members.size, prev = fittedAll || { s: -1, m: -1 };
  if (pts.length < 2 || drawPts) return;
  fittedAll = { s: ns, m: nm };
  if (ns <= prev.s && nm <= prev.m) return;   // ubyło (usunięty sektor) albo bez zmian — widok zostaje tam, gdzie dowódca pracuje
  if (prev.s >= 0 && map.getBounds().contains(L.latLngBounds(pts))) return;   // nowe obiekty i tak są w widoku
  map.fitBounds(L.latLngBounds(pts), { padding: [60, 60], maxZoom: 17 });
}
let fittedSector = null;
function fitMySector() { // po przydziale sektora pokaż go w całości (raz)
  const s = A.mySector && A.sectors.get(A.mySector);
  if (!s || !s.points || s.points.length < 3 || fittedSector === s.no) return;
  fittedSector = s.no;
  const b = L.latLngBounds(s.points.map((p) => [p.lat, p.lon]));
  if (pos.lat != null) b.extend([pos.lat, pos.lon]);
  map.fitBounds(b, { paddingTopLeft: [20, 130], paddingBottomRight: [70, 190] });
}
function centerMe() { if (map && pos.lat != null) map.setView([pos.lat, pos.lon], Math.max(map.getZoom(), 16)); }

/* ---------- ekrany: ratownik ---------- */
/* łączność ratownika z wozem (5.12.2026): dwa kolory bez czasu — radio (puls wozu co 1–5 min, ramki dowódcy, przekaźnik bazy)
 * i internet (puls dowódcy co 30 s). Czas i SNR są w Menu. */
function linkState() {
  const cm = A.members.get(0) || {}, n = Date.now();
  const r = Math.max(cm.rxRadio || 0, C.lastOk || 0), i = cm.rxNet || 0;
  const radio = !S.connected && !demo.on ? 'off' : demo.on ? 'ok' : !r ? 'bad' : n - r < 5 * 60e3 ? 'ok' : n - r < 12 * 60e3 ? 'warn' : 'bad';
  const net = demo.on ? 'ok' : NS.state !== 'on' ? 'off' : !i ? 'bad' : n - i < 75e3 ? 'ok' : n - i < 3 * 60e3 ? 'warn' : 'bad';
  return { radio, net, r, i, cm };
}
/* Menu ratownika: kiedy wóz był ostatnio słyszany radiem (z SNR i skokami) i internetem */
function wozLinkLines() {
  const L = linkState(), n = Date.now(), cm = L.cm;
  const r = L.r ? `${shortAgo(n - L.r)} temu${cm.snr != null && cm.rxRadio ? ' · SNR ' + fmtDb(cm.snr) + ' dB' : ''}${cm.hops != null && cm.rxRadio ? ' · ' + hopTxt(cm.hops) : ''}` : 'jeszcze nie';
  return `<div class="t13">Baza przez radio: <b class="${L.radio}">${r}</b></div><div class="t13">Baza przez internet: <b class="${L.net}">${L.i ? shortAgo(n - L.i) + ' temu' : 'jeszcze nie'}</b></div>`;
}
const LK_TXT = { ok: 'jest', warn: 'słabo', bad: 'brak', off: 'wyłączone' };
function carChip() {
  const L = linkState();
  return `<span class="chip lkchip" title="Radio: ${LK_TXT[L.radio]} · internet: ${LK_TXT[L.net]}">Łączność <span class="lk ${L.radio}"><span class="d"></span>R</span><span class="lk ${L.net}"><span class="d"></span>I</span></span>`;
}
const noiseTxt = () => (C.noise != null ? String(C.noise).replace('-', '−') + ' dBm' : '—');
const myTeamTxt = () => (me.team ? teamName(me.team) : 'bez zespołu');
function myTeamLine() {
  const t = A.teams.get(me.team) || {}, ids = t.ids || [];
  if (!me.team) return `Nr ${me.id} · czekasz na przydział do zespołu`;
  const nav = t.nav === me.id ? 'Ty (nawigator)' : 'Ty';
  const others = ids.filter((i) => i !== me.id).map((i) => label(i));
  return [nav, ...others].join(', ');
}
function scrMapaR() {
  const act = A.action, sec = A.mySector ? A.sectors.get(A.mySector) : null;
  const head = act
    ? `<div class="col"><div class="t12 muted" style="white-space:nowrap">${mLogo(1)} · ${act.no ? esc(act.no) + ' · ' : ''}<span data-clock="${act.startedAt}">${fmtClock(Date.now() - act.startedAt)}</span></div><div class="t17">${esc(act.name)}</div></div>`
    : `<div class="col"><div class="t12 muted">${A.offered ? (A.offered.back ? 'Wyszedłeś z akcji' : 'Nowa akcja od dowódcy') : 'Brak akcji'}</div><div class="t17">${A.offered ? esc(A.offered.name) : 'Menu → dołącz do akcji'}</div></div>`;
  const bat = battPct() ?? pos.bat ?? phoneBatt;
  const net = demo.on ? 'Tryb · <b>DEMO</b>' : S.connected ? `Sieć · <b>${S.self?.sf ? 'SF' + S.self.sf : 'OK'}</b>` : 'Radio · <b>brak</b>';
  const status = REPORT_LABEL[A.myStatus] || 'W gotowości';
  const pct = sec && sec.pct ? sec.pct : 0;
  return `<div class="screen">
    <div class="mapfull"><div id="map" class="map"></div></div>
    <div class="ov-top">
      <div class="card row between" style="padding:12px 14px;flex-direction:row;align-items:center">${head}<span class="row" style="gap:8px;align-items:center">${A.action ? chatBtn() : ''}${carChip()}</span></div>
      ${act && !amApproved() ? `<div class="card" style="padding:10px 14px;border-color:var(--warn)">${approvalLine()}</div>` : ''}
      <div class="row"><div class="pill">${esc(radioName())} · <b>${demo.on || S.connected ? batTxt(bat) : 'rozłączone'}</b></div>${qCount() ? `<button class="pill pillq" id="qBtn" aria-label="Kolejka: ${qCount()} czeka na łączność">Kolejka · <b>${qCount()}</b></button>` : `<div class="pill">Szum · <b>${demo.on ? "−112" : S.connected && C.noise != null ? String(C.noise).replace("-", "−") : "—"}</b></div>`}<div class="pill">${pos.src === 'wio' ? 'GPS Wio' : 'GPS'} · <b>${pos.acc != null ? '±' + Math.round(pos.acc) + ' m' : '—'}</b></div></div>
      <div id="lasBar">${lasBarHtml()}</div>
    </div>
    <div class="ov-right">${themeBtn()}${GL_MAP ? `<button class="ibtn ${orientCourse() ? 'on' : ''}" id="courseBtn" aria-label="${orientCourse() ? 'Kierunek marszu u góry — przełącz na północ' : 'Północ u góry — przełącz na kierunek marszu'}"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">${orientCourse() ? '<path d="M12 3l6 16-6-4-6 4z"/>' : '<circle cx="12" cy="12" r="9"/><path d="M12 5l3 8h-6z" fill="currentColor"/><text x="12" y="21" font-size="6" text-anchor="middle" fill="currentColor" stroke="none">N</text>'}</svg></button>` : ''}<button class="ibtn" id="pocketBtn" aria-label="Tryb kieszeniowy (bez mapy)"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M12 7v6M9.5 10.5L12 13l2.5-2.5"/></svg></button><button class="ibtn" id="meBtn" aria-label="Centruj na mnie">${svg(IC.me)}</button><button class="ibtn" data-layers aria-label="Warstwy mapy">${svg(IC.layers)}</button></div>
    <div class="ov-bottom">
      <div class="row between"><div class="col"><div class="t16">${esc(myTeamTxt())} · ${A.myStatus === REPORT.ST_SEARCHING && A.mySector ? 'Sprawdzanie ' + secName(A.mySector) : esc(status) + (A.mySector ? ' · ' + secName(A.mySector) : '')}${A.mySector && A.sectors.get(A.mySector) ? ` <span class="muted" style="font-weight:600">(sektor ${esc((SECTOR_STATUS[A.sectors.get(A.mySector).status] || '').toLowerCase())})</span>` : ''}</div><div class="t12 muted">${esc(myTeamLine())}${sec ? ' · pokrycie ' + pct + '%' : ''}</div>${taskLine()}</div>${sec ? `<div class="prog"><div style="width:${pct}%"></div></div>` : ''}</div>
      <div class="row" style="align-items:stretch">
        <button class="btn tint grow" data-rep="${REPORT.CLUE}">Znalezisko</button>
        <button class="btn tint grow" data-rep="${REPORT.NEED_HELP}">Wsparcie</button>
        <button class="btn dark grow" data-go="meldunki">Meldunek…</button>
        <button class="btn sos" id="sosBtn" style="width:64px;padding:0" aria-label="SOS – przytrzymaj 2 s">SOS</button>
      </div>
    </div>
  </div>`;
}
/* zadanie od dowódcy: jedna linia na mapie i karta w Meldunkach */
function taskLine() {
  const t = myTask(); if (!t || !t.sentAt) return '';
  const late = t.due && Date.now() > t.due && !t.debrief;
  return `<div class="t12" style="margin-top:2px"><b>${esc(TASK_KIND[t.kind] || 'Zadanie')}</b>${t.due ? ` · <b class="${late ? 'bad' : ''}">powrót ${hhmm(t.due)}${late ? ' – po czasie' : ''}</b>` : ''}${t.goal ? ' · ' + esc(t.goal) : ''}</div>`;
}
const PRIO = { 1: 'wysoki', 2: 'normalny', 3: 'niski' };
function taskCardR() {
  const t = myTask();
  if (!A.mySector) return '';
  if (!t || !t.sentAt) return `<div class="card"><div class="sec">Zadanie · sektor ${A.mySector}</div><div class="t13 muted">Dowódca nie przesłał jeszcze karty zadania.</div></div>`;
  const late = t.due && Date.now() > t.due && !t.debrief;
  return `<div class="card" ${late ? 'style="border-color:var(--warn)"' : ''}><div class="row between"><div class="sec">Zadanie · sektor ${t.no}</div><span class="t12 muted">priorytet ${PRIO[t.prio] || '—'}</span></div>
    <div class="t17">${esc(TASK_KIND[t.kind] || '')}</div>${t.goal ? `<div class="t13">${esc(t.goal)}</div>` : ''}
    <div class="t13 ${late ? 'bad' : 'muted'}">${t.due ? 'Powrót do ' + hhmm(t.due) + (late ? ' — minął czas, zgłoś się do dowódcy' : '') : 'Bez godziny powrotu'}</div>
    ${t.debrief ? `<div class="t13 ok">Raport wysłany ${hhmm(t.debrief.ts)}: ${t.debrief.pct}% · ${esc((DEBRIEF_COND[t.debrief.cond] || '').toLowerCase())}</div>` : ''}</div>`;
}
/* ---------- ratownik: Wiadomości — wszystko od dowódcy, zadania, alarmy i własne meldunki na jednej osi czasu ---------- */
let wFilter = 'all';
const W_KIND = { cmd: 'Od dowódcy', task: 'Zadanie', alarm: 'Alarm', sys: 'System', mine: 'Moje' };
const wCol = (k) => ({ cmd: document.documentElement.dataset.theme === 'dzien' ? 'var(--warn)' : 'var(--acc)', task: 'var(--blue)', alarm: 'var(--red)', mine: 'var(--muted)', sys: 'var(--bord2)' }[k]);
const W_VIA = { radio: 'radio', net: 'internet', oba: 'radio + internet' };
function wItems() {
  const mine = A.log.filter((e) => e.id === me.id && (e.kind === 'meldunek' || e.kind === 'sos')).map((e) => ({ key: 'mine:' + e.seq + ':' + e.ts, kind: 'mine', ts: e.ts, title: e.text, text: e.lat != null ? ll(e.lat, e.lon) : '', via: e.queued || e.ack === 'w kolejce' ? 'kolejka' : 'radio', read: true, myAck: e.ack }));
  return [...A.inbox.map((x) => ({ ...x })), ...mine].sort((a, b) => b.ts - a.ts);
}
function scrWiad() {
  const all = wItems(), cnt = (k) => all.filter((x) => k === 'all' || (k === 'cmd' ? x.kind === 'cmd' : x.kind === k)).length, nu = inboxUnread();
  const list = all.filter((x) => wFilter === 'all' || x.kind === wFilter);
  const item = (x) => {
    const col = wCol(x.kind), open = !x.read || (x.need && !x.ackAt);
    const go = x.member ? `<button class="btn small" style="min-height:44px" data-wgo="m${x.member}">Prowadź do ${esc(label(x.member))} →</button>` : x.sector ? '<button class="btn small" style="min-height:44px" data-wgo="sec">Pokaż na mapie →</button>' : x.point ? `<button class="btn small" style="min-height:44px" data-wgo="p${x.point}">Prowadź →</button>` : '';
    const ack = x.need && !x.ackAt ? `<button class="btn small" style="min-height:44px;font-weight:800;border-color:var(--acc);color:var(--acc)" data-wack="${esc(x.key)}">✓ Przyjąłem</button>` : '';
    const done = x.ackAt ? `<span class="t12 ok" style="font-weight:700">✓ przyjąłem ${hhmm(x.ackAt)}</span>` : x.kind === 'mine' && x.myAck ? `<span class="t12 ${x.myAck === 'dowódca' ? 'ok' : 'muted'}" style="font-weight:700">${x.myAck === 'dowódca' ? '✓ dowódca potwierdził' : esc(x.myAck)}</span>` : '';
    return `<div class="ditem witem" style="border-left:5px solid ${col};${open ? 'background:var(--surf2)' : ''}">
      <div class="row between" style="gap:8px"><span class="t12 wkind" style="color:${col}">${W_KIND[x.kind] || ''}</span><span class="row" style="gap:6px"><span class="wvia">${W_VIA[x.via] || esc(x.via || '')}</span><span class="t13 muted">${hhmm(x.ts)}</span></span></div>
      <b style="font-size:17px">${esc(x.title)}</b>${x.text ? `<span class="t13">${esc(x.text)}</span>` : ''}${done}${go || ack ? `<div class="row" style="gap:8px;flex-wrap:wrap">${go}${ack}</div>` : ''}</div>`;
  };
  return `<div class="hdr"><div class="col"><div class="t20">Wiadomości</div><div class="t12 muted">${A.action ? `Akcja „${esc(A.action.name || '')}”` : 'Brak akcji'} · ${nu ? nu + ' nieprzeczytane' : 'wszystko przeczytane'}</div></div></div>
  <div class="scroll"><div class="pad" style="gap:10px">
    <div class="row" style="gap:6px;overflow:auto;padding-bottom:2px">${[['all', 'Wszystkie'], ['cmd', 'Od dowódcy'], ['task', 'Zadania'], ['alarm', 'Alarmy'], ['mine', 'Moje']].map(([k, n]) => `<button class="chipsel ${wFilter === k ? 'on' : ''}" style="flex:none" data-wf="${k}">${n}${k === 'all' ? ' · ' + cnt('all') : ''}</button>`).join('')}</div>
    ${list.map(item).join('') || '<div class="t13 muted">Brak wiadomości. Tu pojawi się wszystko od dowódcy: polecenia, przydziały, zadania, alarmy innych ratowników.</div>'}
    <div class="t12 muted">Wszystko, co przyszło radiem albo internetem, zostaje w telefonie do końca akcji (działa bez zasięgu). Polecenia, wywołania, alarmy i zadania potwierdzasz „Przyjąłem” — przy wiadomościach dowódcy on widzi, że dotarło.</div>
  </div></div>`;
}
function bindWiad() {
  app.querySelectorAll('[data-wf]').forEach((b) => (b.onclick = () => { wFilter = b.dataset.wf; render(true); }));
  app.querySelectorAll('[data-wack]').forEach((b) => (b.onclick = () => act(async () => { await inboxAck(b.dataset.wack); render(true); })));
  app.querySelectorAll('[data-wgo]').forEach((b) => (b.onclick = () => { const g = b.dataset.wgo; if (g === 'sec') { fittedSector = null; go('mapa'); } else { target = g; go('punkt'); } }));
  setTimeout(() => { if (screen === 'wiad') { inboxSeen(); renderTabs(); } }, 1500);   // zwykłe wpisy liczą się jako przeczytane po obejrzeniu listy
}
/* SOS innego ratownika: czerwona karta z „Idę na pomoc” (meldunek 0x09, odniesienie = numer ratownika z SOS) — makieta 7.12.2026 */
function sosHelpCard() {
  const l = [...A.members.values()].filter((m) => m.id && m.id !== me.id && m.sos).sort((a, b) => b.sos.since - a.sos.since);
  if (!l.length) return '';
  const m = l[0], db = pos.lat != null && m.lat != null ? distBearing(pos, m) : null, going = store.get('goingTo', 0) === m.id;
  const where = db ? `${fmtDist(db.dist)} na ${db.dir}` : 'pozycja nieznana';
  return `<div class="sosbox"><div class="col" style="min-width:0;flex:1"><b>${going ? `Idziesz do: ${esc(label(m.id))}` : `SOS · ${esc(label(m.id))} (R${m.id})`}</b>
    <span>${esc((SOS_REASON[m.sos.reason] || 'SOS').toLowerCase())} · ${where} · ${shortAgo(Date.now() - m.sos.since)} temu</span></div>
    ${going ? `<button class="idebtn" data-sosmap="${m.id}">NA MAPIE</button>` : `<button class="idebtn" data-going="${m.id}">IDĘ NA POMOC</button>`}</div>`;
}
function scrMeldunki() {
  const st = [REPORT.ST_READY, REPORT.ST_SEARCHING, REPORT.ST_RETURN, REPORT.ST_DONE], brk = A.myStatus === REPORT.ST_BREAK;
  const mine = A.log.filter((e) => e.id === me.id && (e.kind === 'meldunek' || e.kind === 'status' || e.kind === 'raport')).slice(-6).reverse();
  const ackTxt = (e) => (e.ack === 'dowódca' || e.ack === 'przyjęte' ? '<span class="ok t13" style="font-weight:700">✓ Dowódca</span>' : e.ack === 'brak potwierdzenia' ? '<span class="bad t13" style="font-weight:700">Brak ACK</span>' : '<span class="warn t13" style="font-weight:700">Czeka na ACK</span>');
  return `${subHeader('Meldunek', `Do dowódcy · pozycja dołączona${pos.acc != null ? ' ±' + Math.round(pos.acc) + ' m' : ''}`)}
  <div class="scroll"><div class="pad">
    ${sosHelpCard()}
    <div class="sec row between" style="align-items:center">Status · ${esc(myTeamTxt())}<button class="brkpill ${brk ? 'on' : ''}" id="brkBtn" aria-pressed="${brk}"><i class="pz"></i>Przerwa</button></div>
    ${brk ? `<div class="brkbar"><span><b>Przerwa</b> od ${hhmm(store.get('brkAt', Date.now()))} · ${Math.max(0, Math.round((Date.now() - store.get('brkAt', Date.now())) / 60000))} min</span><button class="brkpill on" id="brkEnd">Koniec przerwy</button></div>` : ''}
    <div class="grid4" style="${brk ? 'opacity:.55' : ''}">${st.map((c) => `<button class="stbtn ${A.myStatus === c ? 'on' : ''}" data-st="${c}">${REPORT_LABEL[c]}</button>`).join('')}</div>
    ${taskCardR()}
    <button class="found" data-rep="${REPORT.FOUND}">ODNALEZIONO<span>pozycja idzie do dowódcy</span></button>
    ${voiceSupported() ? '<button class="btn" id="voiceBtn" style="min-height:64px;font-size:18px;font-weight:800">🎤 MELDUNEK GŁOSEM</button>' : ''}
    <div class="grid2">${[REPORT.CLUE, REPORT.NO_ACCESS, REPORT.NEED_HELP, REPORT.CALL_ME, REPORT.SECTOR_DONE, REPORT.LOW_BATT, REPORT.OK].map((c) => `<button class="repbtn" data-rep="${c}">${svg(IC[c])}${c === REPORT.CLUE ? 'Znalezisko…' : REPORT_LABEL[c]}</button>`).join('')}<button class="repbtn" data-debrief>${svg(IC.clip)}Raport z sektora…</button></div>
    <label for="repText">Krótki opis (opcjonalnie, do 12 znaków)</label>
    <input id="repText" maxlength="24" placeholder="np. but, rozm. 42">
    <div class="sec" style="margin-top:6px">Ostatnie</div>
    <div class="list">${mine.map((e) => `<div class="item"><div class="col"><b>${esc(e.text)}</b><span class="s">${hhmm(e.ts)}</span></div>${ackTxt(e)}</div>`).join('') || '<div class="t13 muted">Brak meldunków</div>'}</div>
  </div></div>`;
}
let target = null;
function targets() {
  const t = [];
  const car = A.members.get(0), acc = cssv('--acc');
  if (car && car.lat != null) t.push({ key: 'w', name: 'Baza dowódcy', sub: 'miejsce zbiórki', lat: car.lat, lon: car.lon, col: acc });
  else if (A.action) t.push({ key: 'w', name: 'Punkt bazowy akcji', sub: 'baza', lat: A.action.baseLat, lon: A.action.baseLon, col: acc });
  for (const p of A.points.values()) t.push({ key: 'p' + p.no, name: p.name || POINT_KIND[p.kind], sub: POINT_KIND[p.kind] + (p.radius ? ' · promień ' + p.radius + ' m' : ''), lat: p.lat, lon: p.lon, col: ptCol(p.kind) });
  A.log.forEach((e, i) => { if (!e.deleted && (isClue(e.code) || e.code === REPORT.NO_ACCESS || e.code === REPORT.FOUND) && e.lat != null) t.push({ key: 'l' + i, name: e.text, sub: `${e.code === REPORT.NO_ACCESS ? 'niedostępne' : 'znalezisko'} · ${label(e.id)} · ${hhmm(e.ts)}`, lat: e.lat, lon: e.lon, col: e.code === REPORT.NO_ACCESS ? cssv('--muted') : cssv('--warn') }); });
  { const u = unitBase(); t.push({ key: 'r', name: 'Remiza', sub: u.name + ' · powrót do bazy', lat: u.lat, lon: u.lon, col: cssv('--muted') }); }
  for (const m of A.members.values()) if (m.id && m.id !== me.id && m.lat != null) t.push({ key: 'm' + m.id, name: label(m.id), sub: m.sos ? 'SOS' : 'słyszany ' + heardTxt(m) + ' temu', lat: m.lat, lon: m.lon, col: m.sos ? cssv('--sos') : cssv('--ok') });
  return t;
}
function scrPunkt() {
  const t = targets();
  if (!target || !t.find((x) => x.key === target)) target = t[0] ? t[0].key : null;
  const cur = t.find((x) => x.key === target);
  const ticks = [0, 90, 180, 270].map((a) => `<line x1="100" y1="8" x2="100" y2="20" stroke="var(--muted)" stroke-width="2" transform="rotate(${a} 100 100)"/>`).join('');
  return `${subHeader('Prowadź do punktu', cur ? esc(cur.name) + ' · ' + esc(cur.sub) : 'Brak punktów')}
  <div class="scroll"><div class="pad">
    <div class="card" style="padding:18px 14px">
      <svg class="compass" viewBox="0 0 200 200" role="img" aria-label="Kierunek do celu"><circle cx="100" cy="100" r="92" fill="none" stroke="var(--bord)" stroke-width="2"/><circle cx="100" cy="100" r="70" fill="none" stroke="var(--bord)" stroke-width="1"/>${ticks}<g id="arrow"><path d="M100 34 L122 128 L100 110 L78 128 Z" fill="var(--acc)"/></g><circle cx="100" cy="100" r="6" fill="var(--text)"/></svg>
      <div class="nums"><div><b id="tgDist">—</b><span>odległość</span></div><div><b id="tgBrg">—</b><span>azymut</span></div></div>
      <div class="t13 muted" style="text-align:center" id="tgHint"></div>
    </div>
    <div class="sec">Punkty akcji</div>
    <div class="list">${t.map((x) => `<button class="item ${x.key === target ? 'sel' : ''}" data-tg="${x.key}"><span class="row" style="gap:12px;min-width:0"><span class="sq" style="background:${x.col}"></span><span class="col"><b>${esc(x.name)}</b><span class="s">${esc(x.sub)}</span></span></span><b>${pos.lat != null ? fmtDist(distBearing(pos, x).dist) : ''}</b></button>`).join('') || '<div class="t13 muted">Brak punktów</div>'}</div>
  </div></div>
  <div style="padding:12px 16px 16px"><button class="btn tint big" style="width:100%;font-size:16px" data-rep="${REPORT.CLUE}" data-text="punkt">Oznacz punkt w moim miejscu</button></div>`;
}
function drawCompass() {
  const t = targets().find((x) => x.key === target);
  if (!t || pos.lat == null || !$('arrow')) return;
  const { dist, bearing } = distBearing(pos, t);
  $('tgDist').textContent = fmtDist(dist); $('tgBrg').textContent = Math.round(bearing) + '°';
  const rot = heading == null ? bearing : bearing - heading;
  $('arrow').setAttribute('transform', `rotate(${rot} 100 100)`);
  $('tgHint').textContent = heading == null ? 'Brak kompasu — strzałka względem północy' : 'Kompas telefonu · trzymaj płasko';
}
function approvalLine() {
  if (!A.action) return '';
  return amApproved() ? `<div class="t13 ok">Zatwierdzony przez dowódcę · kod <b>${A.myApproval.code}</b></div>`
    : '<div class="t13 warn"><b>Czekasz na zatwierdzenie dowódcy.</b> Zgłoszenie idzie co minutę radiem i internetem.</div>';
}
function scrStart() {
  const bat = battPct() ?? pos.bat ?? phoneBatt;
  const car = A.members.get(0);
  const offer = A.offered && !A.action ? `<div class="card acc"><div class="sec" style="color:var(--acc)">${A.offered.back ? 'Wyszedłeś z akcji — możesz wrócić' : 'Nowa akcja od dowódcy'}</div><div class="t20">${esc(A.offered.name)}</div><div class="t13 muted">Pozycja co ${A.offered.interval} s · Twój numer: ${me.id}${me.team ? ' · zespół: ' + esc(myTeamTxt()) : ' · zespół przydzieli dowódca'}</div>${A.offered.back ? '' : navForm()}<button class="btn acc big" id="joinBtn" style="font-size:17px">${A.offered.back ? 'Wróć do akcji' : 'Dołącz jako nawigator'}</button></div>` : '';
  const action = A.action ? `<div class="card"><div class="sec">Akcja</div><div class="t17">${esc(A.action.name)}</div><div class="t13 muted">Start ${hhmm(A.action.startedAt)} · pozycja co ${A.action.interval} s</div>${approvalLine()}<button class="btn small" id="endBtn">Opuść akcję</button></div>` : '';
  const android = window.Capacitor?.getPlatform?.() === 'android';
  return `<div class="scroll"><div class="pad" style="padding-top:16px">
    <div class="row between"><div class="t20" style="font-size:24px;font-weight:800">MeSAR</div><span class="t13 muted">${esc(label(me.id))} · nr ${me.id} · ${esc(myTeamTxt())}</span></div>
    <div class="card"><div class="sec">Radio</div><div class="kv">
      <span>${esc(radioName())} <b class="${S.connected || demo.on ? 'ok' : 'bad'}">${demo.on ? 'demo' : S.connected ? 'połączony' : 'rozłączony'}</b></span><span>Bateria <b>${batTxt(bat)}</b></span>
      <span>Sieć <b>${S.self?.sf ? 'SF' + S.self.sf : '—'} · ${esc(channelCfg().name)}</b></span><span>GPS <b>${pos.acc != null ? '±' + Math.round(pos.acc) + ' m' : '—'}</b></span>
      <span>Pozycja z <b>${pos.src === 'wio' ? 'LoRa' : 'telefonu'}</b></span><span>Szum <b>${S.connected || demo.on ? noiseTxt() : '—'}</b></span>
      <span>Internet <b class="${NS.state === 'on' ? 'ok' : ''}">${NS.state === 'on' ? 'połączono' : netEnabled() ? 'brak' : 'wyłączony'}</b></span><span></span>
    </div>${A.action && !me.isCmd ? wozLinkLines() : ''}${carLinkLine()}</div>
    ${offer}${action}
    <button class="menuitem" data-go="mapa">${svg(IC.map)}MAPA</button>
${ZR() ? `<button class="menuitem" data-go="meldunki">${svg(IC.msg)}MELDUNKI</button><button class="menuitem" data-go="punkt">${svg(IC.pin)}PUNKTY</button>` : ''}
    <button class="menuitem" data-go="slady">${svg(IC.route)}MOJE ŚLADY</button>
    ${A.action ? `<button class="menuitem" data-chat>${svg(IC.route).replace(/<path[^>]*>/g, '')}CZAT${chatUnread() ? ` <span class="badge">${chatUnread()}</span>` : ''}</button>` : ''}
    ${demo.full ? `<button class="menuitem" id="fullDemoBtn">${svg(IC.map)}ZAKOŃCZ DEMO AKCJI</button>` : ''}
    <button class="menuitem" data-go="ustawienia">${svg(IC.gear)}USTAWIENIA</button>
    <div class="t12 muted" style="text-align:center;padding:6px 0 2px">MeSAR ${esc(APP_VERSION)}${APP_BUILT ? ' · ' + esc(APP_BUILT) : ''}${S.dev?.version ? ' · radio fw ' + esc(S.dev.version) : ''}</div>
  </div></div>
  ${android ? `<div style="padding:12px 16px 16px"><div class="banner">${svg(IC.warn).replace('<svg', '<svg width="18" height="18" style="fill:none;stroke:currentColor;stroke-width:2;flex:none"')}Android: wyłącz optymalizację baterii dla MeSAR, inaczej telefon zatrzyma śledzenie</div></div>` : ''}`;
}
function carLinkLine() {
  if (!C.rpt) return `<div class="t13 muted">Przekaźnik bazy: nie wybrano (Ustawienia → Przekaźnik bazy)</div>`;
  const l = C.last;
  if (!l) return `<div class="t13 muted">Przekaźnik bazy ${esc(C.rpt.name)}: jeszcze nie sprawdzano</div>`;
  // 21.12.2026: pojedynczy brak odpowiedzi to zwykle limit odpowiedzi przekaźnika (publiczna sieć), nie brak zasięgu — ostrzeżenie dopiero po 10 min bez odpowiedzi
  if (!l.ok && C.lastOk && Date.now() - C.lastOk < 10 * 60e3) return `<div class="t13 muted">Przekaźnik bazy ${esc(C.rpt.name)}: ostatnia odpowiedź ${hhmm(C.lastOk)}</div>`;
  if (!l.ok) return `<div class="t13 warn">Przekaźnik bazy ${esc(C.rpt.name)}: brak odpowiedzi ${hhmm(l.at)}${l.err ? ' · ' + esc(l.err) : ''}</div>`;
  return `<div class="t13">Baza <b class="${snrClass(l.snrDown)}">↓ ${fmtDb(l.snrDown)} dB</b> · <b class="${snrClass(l.snrUp)}">↑ ${fmtDb(l.snrUp)} dB</b> · ${l.hops ? l.hops + ' hop · ' + l.ms + ' ms' : 'bezpośrednio'} · ${hhmm(l.at)}</div>`;
}
function scrSlady() {
  const t = (A.members.get(me.id) || {}).track || [];
  let d = 0; for (let i = 1; i < t.length; i++) d += distBearing({ lat: t[i - 1][0], lon: t[i - 1][1] }, { lat: t[i][0], lon: t[i][1] }).dist;
  return `${subHeader('Moje ślady', 'bieżąca akcja', 'start')}<div class="scroll"><div class="pad">
    <div class="card"><div class="kv"><span>Punkty śladu <b>${t.length}</b></span><span>Długość <b>${fmtDist(d)}</b></span><span>Od <b>${t[0] ? hhmm(t[0][2]) : '—'}</b></span><span>Ostatni <b>${t.length ? hhmm(t[t.length - 1][2]) : '—'}</b></span></div></div>
    <button class="btn acc" id="gpxBtn" ${t.length > 1 ? '' : 'disabled'}>Zapisz mój ślad (GPX)</button>
    <div class="t13 muted">Plik GPX otworzysz w mapach (np. Locus, OsmAnd, Mapy.com) albo wyślesz dowódcy. Przez radio idą tylko punkty co ${A.action ? A.action.interval : 60} s — w telefonie ślad jest gęstszy.</div>
  </div></div>`;
}


/* ---------- ustawienia companiona i przekaźnika wozu (dowódca) — bez presetu radia ---------- */
const rcDraft = {};   // pola w trakcie edycji (przetrwają przerysowanie ekranu)
const rcV = (k, cur) => (k in rcDraft ? rcDraft[k] : cur ?? '');
const rcIn = (k, cur, attrs = '') => `<input data-rc="${k}" value="${esc(String(rcV(k, cur)))}" ${attrs}>`;
const rcSel = (k, cur, opts) => `<select data-rcs="${k}">${opts.map(([v, n]) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
const rcChk = (k, on, label) => `<label class="row" style="gap:10px;align-items:center"><input type="checkbox" data-rcc="${k}" ${on ? 'checked' : ''} style="width:22px;height:22px;min-height:0;flex:none"><span class="t13">${label}</span></label>`;
const presetTxt = () => (S.self && S.self.sf ? `${(S.self.freqKhz / 1000).toFixed(3)} MHz · BW ${S.self.bwHz / 1000} kHz · SF${S.self.sf} · CR${S.self.cr}` : '—');
/* ---------- radio bazy przez serwer (20.12.2026) ----------
 * Companion i przekaźnik są wpięte po USB w serwer bazy. Aplikacja dowódcy otwarta z serwera bazy łączy się z companionem sama (most radiowy),
 * a w Łączności pokazuje tylko informacje o urządzeniach; zarządzanie nimi jest w panelu serwera (zakładka LoRa). */
const BZ = { stan: null, at: 0, baza: false, key: '', zdalny: false, wiek: 0, reczne: false };   // reczne: dowódca sam rozłączył radio bazy przez internet (np. łączy własne) — nie łączymy ponownie sami
setBazaApi((path, opts) => apiCall(path, opts));   // zdalny: podgląd przez internet (app.mesar.pl) — stan wysłany przez serwer bazy do chmury
/* 21.12.2026: oszczędzanie zapytań do chmury (dzienny limit Cloudflare). „W użyciu” = trwa akcja albo ktoś dotykał tej karty w ostatnich
   10 minutach i karta jest widoczna. Karta zostawiona na noc nie trzyma radia bazy przez internet i rzadziej pyta o stan. */
let uzycieAt = Date.now();
['pointerdown', 'keydown', 'touchstart'].forEach((e) => window.addEventListener(e, () => { const spal = !wUzyciu(); uzycieAt = Date.now(); if (spal) setTimeout(() => { bzTick(); zmPoked = true; }, 50); }, { passive: true, capture: true }));
document.addEventListener('visibilitychange', () => { if (!document.hidden) { uzycieAt = Date.now(); setTimeout(() => { bzTick(); zmPoked = true; }, 50); } });
const wUzyciu = () => !!A.action || (!document.hidden && Date.now() - uzycieAt < 600e3);
const bazaRadio = () => !!(me.isCmd && BZ.stan && !BZ.zdalny && (BZ.stan.companion.jest || (ble.device && ble.device.baza)));
/* bilet do radia bazy przez tunel: jedno zapytanie do api.mesar.pl na 12 h (zapamiętany w tej przeglądarce); konto bez serwera bazy pyta raz na 6 h */
let biletAt = 0;
async function bazaBilet(odnow = false) {
  let t = store.get('bazaBilet', null);
  if (odnow) t = null;
  if (t && t.bilet && t.exp - Date.now() > 600e3) { setBazaTunel(t); return t; }
  if (t && t.brak && Date.now() - t.at < 6 * 3600e3 && !odnow) return null;
  if (Date.now() - biletAt < 600e3) return null;
  biletAt = Date.now();
  try {
    const r = await apiCall('/auth/radio/bilet');
    if (r.ok && r.bilet) { t = { url: r.url, bilet: r.bilet, exp: r.exp }; store.set('bazaBilet', t); setBazaTunel(t); return t; }
    if (r.ok && r.brak) store.set('bazaBilet', { brak: true, at: Date.now() });
  } catch { /* brak sieci */ }
  setBazaTunel(null); return null;
}
async function bzTick() {
  if (!me.isCmd || demo.on) return;
  let j = await bazaStan(), zdalny = false, wiek = 0;
  if (!j && ACC.web && ACC.user) {   // poza serwerem bazy (app.mesar.pl): ten sam most radiowy przez tunel serwera bazy, z biletem z konta
    if (await bazaBilet()) {
      j = await bazaStan(true);
      if (j && j.bilet === false) { j = null; if (await bazaBilet(true)) j = await bazaStan(true); if (j && j.bilet === false) j = null; }
      if (j) zdalny = true;
    }
  }
  BZ.at = Date.now(); BZ.stan = j; BZ.zdalny = zdalny; BZ.wiek = wiek; if (j) BZ.baza = true;
  if (ble.device && ble.device.zdalna && ble.state === 'on' && !wUzyciu()) { try { await disconnect(); } catch { /* nic */ } }   // nieużywana karta zwalnia radio bazy przez internet (wróci po pierwszym dotknięciu)
  if (j && zdalny && j.companion.jest && wiek < 90e3 && wUzyciu() && ble.state === 'off' && !BZ.reczne && !ble.native) { try { await connectBaza(true); } catch (e) { console.warn('Radio bazy przez internet:', (e && e.message) || e); } }
  if (j && !zdalny && j.companion.jest && ble.state === 'off') { try { await connectBaza(); } catch (e) { console.warn('Radio bazy:', (e && e.message) || e); } }
  // kanał akcji nieustawiony po połączeniu przez serwer (np. odpowiedź radia przyszła za późno) — próbujemy ponownie
  if (S.connected && !S.self && ble.device && ble.device.baza && !BZ.kanal) { BZ.kanal = true; rehandshake().catch(() => {}).finally(() => { BZ.kanal = false; }); }   // radio nie odpowiedziało na powitanie (np. właśnie startowało) — witamy się ponownie
  else if (S.connected && !S.channelOk && ble.device && ble.device.baza && channelCfg().secret && !BZ.kanal) { BZ.kanal = true; ensureChannel().catch((e) => console.warn('Kanał akcji:', (e && e.message) || e)).finally(() => { BZ.kanal = false; }); }
  // pozycja wozu (dowódcy) z GPS przekaźnika w wozie — gdy to urządzenie nie ma własnej pozycji (laptop / tablet w sztabie)
  const g = j && j.rpt && j.rpt.gps;
  if (g && g.fix && !G.src && wiek < 120e3) setMyPos({ lat: g.lat, lon: g.lon, alt: g.wys || 0, acc: 10, src: 'woz', bat: battPct() ?? phoneBatt, pbat: phoneBatt, batRadio: battPct() != null });
  const key = j ? [j.companion.jest, j.rpt.jest, S.connected].join() : '';
  if (dtab === 'lacznosc' && BZ.baza) render(true);
  else if (dtab === 'ustawienia' && key !== BZ.key && !(document.activeElement && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName))) render(true);
  BZ.key = key;
}
setInterval(() => { const co = BZ.baza && !BZ.zdalny ? 10e3 : wUzyciu() ? (BZ.baza ? 30e3 : 120e3) : 300e3; if (Date.now() - BZ.at >= co - 500) bzTick(); }, 10000);   // lokalnie (serwer bazy) co 10 s; przez chmurę co 30 s, a w nieużywanej karcie co 5 min
setTimeout(bzTick, 2500);
/* odbiornik Remote ID wpięty w serwer bazy (21.12.2026): drony co 2 s, gdy coś leci, inaczej co 10 s; tylko używana karta dowódcy */
let ridAt = 0, ridBusy = false;
setInterval(async () => {
  const r = BZ.stan && BZ.stan.rid; if (!me.isCmd || demo.on || EX.on || ridBusy || !wUzyciu()) return;
  if (!r || !r.jest) { if (DR.via === 'serwer') dronesFromServer(null); return; }
  if (Date.now() - ridAt < (activeDrones(90e3).length || r.n ? 1900 : 10e3)) return;
  ridAt = Date.now(); ridBusy = true;
  try { const j = await bazaRid(BZ.zdalny); if (j) dronesFromServer(j); } finally { ridBusy = false; }
}, 1000);
const bazaNote = (co) => `<div class="t13 muted">${co} jest wpięty w serwer bazy — tutaj widać tylko informacje (zakładka Łączność). Nazwę, advert, discovery, restart, zegar i firmware ustawia się w panelu serwera, pod elementem <b>Przekaźnik</b> albo <b>Companion</b>.</div><a class="btn small" href="${BZ.zdalny ? 'https://baza.mesar.pl/admin/#Przekaźnik' : '/admin/#Przekaźnik'}" target="_blank" rel="noopener">Otwórz panel serwera — radia</a>`;
function radioCfgCard() {
  if (!me.isCmd) return '';
  if (bazaRadio()) return '';   // 21.12.2026: radio w serwerze — odsyłacz do panelu jest w karcie „Radio”
  const head = '<div class="sec">Ustawienia radia (companion)</div>';
  if (!S.connected || !S.self) return `<div class="card" id="rcCard">${head}<div class="t13 muted">Połącz radio dowódcy, żeby zmienić jego nazwę, pozycję, GPS, adverty i zegar. Presetu radia (częstotliwość, pasmo, SF, CR) aplikacja nie zmienia.</div></div>`;
  const s = S.self, o = otherParams(), v = RC.vars, d = clockDrift(), busy = RC.busy ? 'disabled' : '';
  const tel = [[0, 'Nie'], [1, 'Wybranym kontaktom'], [2, 'Wszystkim']];
  const extra = v ? Object.keys(v).filter((k) => !/^sar_/i.test(k) && k !== 'gps' && k !== 'gps_interval') : [];
  const sarVars = v ? Object.keys(v).filter((k) => /^sar_/i.test(k)) : [];
  return `<div class="card" id="rcCard">${head}
    <div class="t12 muted">${esc(S.dev?.model || 'Radio')}${S.dev?.version ? ' · ' + esc(S.dev.version) : ''} · klucz ${esc(s.pubKey.slice(0, 8).toUpperCase())}<br>Preset radia: <b>${presetTxt()}</b> — tylko do odczytu, wspólny dla całej sieci (zmienia się go w firmware).</div>
    <div class="row"><button class="btn small grow" id="rcRead" ${busy}>${RC.busy ? esc(RC.busy) : RC.readAt ? 'Odczytaj ponownie' : 'Odczytaj z radia (GPS, zegar)'}</button></div>
    <div class="field"><label>Nazwa radia (widać ją w advertach)</label><div class="row">${rcIn('name', s.name, 'maxlength="31" id="rcName"')}<button class="btn small" id="rcNameSave" ${busy}>Zapisz</button></div></div>
    <div class="field"><label>Pozycja radia (do advertu i jako pozycja stała)</label><div class="row">${rcIn('lat', s.hasPos ? s.lat.toFixed(6) : '', 'inputmode="decimal" placeholder="szer. 49.8123" id="rcLat" aria-label="Szerokość"')}${rcIn('lon', s.hasPos ? s.lon.toFixed(6) : '', 'inputmode="decimal" placeholder="dług. 19.0456" id="rcLon" aria-label="Długość"')}</div>
      <div class="row"><button class="btn small grow" id="rcPosGps" ${pos.lat != null ? '' : 'disabled'}>Wstaw pozycję tego urządzenia</button><button class="btn small grow" id="rcPosSave" ${busy}>Zapisz pozycję</button></div></div>
    <div class="sec" style="margin-top:6px">Adverty</div>
    <div class="row"><button class="btn small grow" id="rcAdv0" ${busy}>Wyślij advert lokalny</button><button class="btn small grow" id="rcAdv1" ${busy}>Wyślij advert flood</button></div>
    <div class="field"><label>Pozycja w advercie</label>${rcSel('advLoc', o.advLoc ? 1 : 0, [[0, 'Nie wysyłaj (zalecane)'], [1, 'Wysyłaj pozycję radia']])}</div>
    <div class="t12 muted">Advert nie jest szyfrowany — odczyta go każde radio MeshCore w zasięgu. Pozycje ratowników idą wyłącznie kanałem akcji, więc w radiach ratowników zostaw „Nie wysyłaj”.</div>
    <div class="sec" style="margin-top:6px">GPS radia</div>
    ${v == null ? '<div class="t13 muted">Naciśnij „Odczytaj z radia”, żeby zobaczyć GPS i zegar.</div>' : 'gps' in v ? `${rcChk('gps', v.gps === '1', 'GPS w radiu włączony')}
      ${'gps_interval' in v ? `<div class="field"><label>Odświeżanie pozycji z GPS radia (s, 0 = bez automatu)</label><div class="row">${rcIn('gps_interval', v.gps_interval, 'type="number" min="0" max="86400" inputmode="numeric" id="rcGpsInt"')}<button class="btn small" id="rcGpsIntSave" ${busy}>Zapisz</button></div></div>` : ''}` : '<div class="t13 muted">To radio nie zgłasza GPS.</div>'}
    <div class="sec" style="margin-top:6px">Zegar</div>
    <div class="row between"><span class="t13">${RC.time ? `Radio: <b>${hhmm(RC.time * 1000 + (Date.now() - RC.timeAt))}</b> · różnica <b class="${Math.abs(d) > 30 ? 'warn' : 'ok'}">${d > 0 ? '+' : ''}${d} s</b>` : 'Zegar radia: nie odczytano'}</span><button class="btn small" id="rcClock" ${busy}>Ustaw czas z tego urządzenia</button></div>
    <div class="sec" style="margin-top:6px">Telemetria i kontakty</div>
    <div class="rulegrid">
      <label class="rule"><span>Bateria i stan — komu</span>${rcSel('telBase', o.telBase, tel)}</label>
      <label class="rule"><span>Pozycja — komu</span>${rcSel('telLoc', o.telLoc, tel)}</label>
      <label class="rule"><span>Czujniki — komu</span>${rcSel('telEnv', o.telEnv, tel)}</label>
    </div>
    ${rcChk('manualAdd', o.manualAdd, 'Nowe kontakty dodawaj tylko ręcznie (bez automatu z advertów)')}
    ${rcChk('multiAcks', o.multiAcks, 'Podwójne potwierdzenia (multi ACK)')}
    <div class="sec" style="margin-top:6px">Moc nadawania</div>
    <div class="field"><label>Moc (dBm, najwyżej ${s.txMax} dla tego radia)</label><div class="row">${rcIn('tx', s.txPower, `type="number" min="-9" max="${s.txMax}" inputmode="numeric" id="rcTx"`)}<button class="btn small" id="rcTxSave" ${busy}>Zapisz</button></div></div>
    ${extra.length ? `<div class="sec" style="margin-top:6px">Inne ustawienia firmware</div>${extra.map((k) => `<div class="field"><label>${esc(k)}</label><div class="row">${rcIn('var:' + k, v[k], 'maxlength="24"')}<button class="btn small" data-rcvar="${esc(k)}" ${busy}>Zapisz</button></div></div>`).join('')}` : ''}
    ${sarVars.length ? `<div class="t12 muted">Zmienne MeSAR (ustawia je sama aplikacja): ${sarVars.map((k) => `${esc(k)}=${esc(v[k])}`).join(' · ')}</div>` : ''}
    <button class="btn small" id="rcReboot" ${busy}>Zrestartuj radio</button>
  </div>`;
}
function rptCfgCard() {
  if (!me.isCmd) return '';
  const head = '<div class="sec">Przekaźnik bazy — ustawienia</div>';
  if (bazaRadio() || (BZ.stan && BZ.stan.rpt.jest)) return '';
  if (!C.rpt) return `<div class="card" id="rptCard">${head}<div class="t13 muted">Wybierz najpierw przekaźnik bazy (karta „Przekaźnik bazy”). Po zalogowaniu hasłem administratora zmienisz tu jego nazwę, pozycję, adverty, GPS, zegar i tryb MeSAR — bez presetu radia.</div></div>`;
  const mine = RPT.pk === C.rpt.pk, on = mine && RPT.loggedIn && S.connected, busy = RPT.busy ? 'disabled' : '', vals = mine ? RPT.vals : {};
  if (!on) return `<div class="card" id="rptCard">${head}
    <div class="t13">Przekaźnik: <b>${esc(C.rpt.name)}</b> <span class="muted">${esc(C.rpt.pk.slice(0, 8).toUpperCase())}</span></div>
    <div class="field"><label for="rptPw">Hasło administratora przekaźnika</label><div class="row"><input id="rptPw" type="password" autocomplete="off" maxlength="15" ${S.connected ? '' : 'disabled'}><button class="btn small acc" id="rptLogin" ${S.connected && !RPT.busy ? '' : 'disabled'}>${RPT.busy ? 'Loguję…' : 'Zaloguj'}</button></div></div>
    <div class="t12 muted">${RPT.busy ? esc(RPT.busy) : S.connected ? 'Hasło zostaje tylko w pamięci aplikacji do jej zamknięcia — nie jest zapisywane w urządzeniu ani w dzienniku. Logowanie idzie radiem: baza musi być w zasięgu.' : 'Połącz najpierw radio dowódcy.'}</div></div>`;
  const f = (k, attrs = '') => `<div class="field"><label>${RPT_FIELDS.find(([x]) => x === k)[1]}</label><div class="row">${rcIn('rpt:' + k, vals[k], attrs)}<button class="btn small" data-rptset="${k}" ${busy}>Zapisz</button></div></div>`;
  const fs = (k, opts) => `<div class="field"><label>${RPT_FIELDS.find(([x]) => x === k)[1]}</label><div class="row"><select data-rc="rpt:${k}">${opts.map(([v, n]) => `<option value="${v}" ${rcV('rpt:' + k, vals[k]) === v ? 'selected' : ''}>${n}</option>`).join('')}</select><button class="btn small" data-rptset="${k}" ${busy}>Zapisz</button></div></div>`;
  const cb = (c, label, cls = '') => `<button class="btn small grow ${cls}" data-rptcmd="${c}" ${busy}>${label}</button>`;
  return `<div class="card" id="rptCard">${head}
    <div class="row between"><span class="t13"><b>${esc(C.rpt.name)}</b> · <b class="${RPT.admin ? 'ok' : 'warn'}">${RPT.admin ? 'zalogowano (administrator)' : 'zalogowano jako gość — tylko podgląd'}</b>${RPT.ver ? ` · <span class="muted">${esc(RPT.ver)}</span>` : ''}</span><button class="btn small" id="rptLogout">Wyloguj</button></div>
    <div class="row"><button class="btn small grow ${RPT.readAt ? '' : 'acc'}" id="rptRead" ${busy}>${RPT.busy ? esc(RPT.busy) : RPT.readAt ? 'Odczytaj ponownie' : 'Odczytaj ustawienia przekaźnika'}</button></div>
    <div class="t12 muted">Odczyt to kilkanaście krótkich pytań radiem (ok. pół minuty) — rób go przed akcją, nie w jej trakcie. Presetu radia przekaźnika aplikacja nie zmienia.</div>
    ${RPT.readAt || Object.keys(vals).length ? `
    ${f('name', 'maxlength="31"')}
    <div class="rulegrid">${f('lat', 'inputmode="decimal"')}${f('lon', 'inputmode="decimal"')}</div>
    <div class="row"><button class="btn small grow" id="rptPosHere" ${pos.lat != null ? '' : 'disabled'}>Wstaw pozycję tego urządzenia</button>${cb('gps setloc', 'Pozycja z GPS przekaźnika')}</div>
    ${fs('advert.loc', [['none', 'Bez pozycji'], ['share', 'Pozycja z GPS (baza na mapie)'], ['prefs', 'Pozycja wpisana ręcznie']])}
    <div class="rulegrid">${f('advert.interval', 'type="number" min="0" max="240" inputmode="numeric"')}${f('flood.advert.interval', 'type="number" min="0" max="168" inputmode="numeric"')}</div>
    <div class="t12 muted">0 wyłącza advert. Lokalny: co najmniej 60 min; flood: 3–168 h.</div>
    <div class="rulegrid">${fs('repeat', [['on', 'Włączone'], ['off', 'Wyłączone']])}${f('flood.max', 'type="number" min="0" max="64" inputmode="numeric"')}${f('tx', 'type="number" min="-9" max="30" inputmode="numeric"')}</div>
    <div class="sec" style="margin-top:6px">Adverty, zegar, GPS</div>
    <div class="row">${cb('advert.zerohop', 'Advert lokalny')}${cb('advert', 'Advert flood')}${cb('clock sync', 'Ustaw zegar')}</div>
    <div class="t13">Zegar: <b>${esc(RPT.clock || '—')}</b></div>
    <div class="t13">GPS: <b>${esc(RPT.gps || '—')}</b></div>
    <div class="row">${cb('gps on', 'GPS włącz')}${cb('gps off', 'GPS wyłącz')}${cb('gps', 'Stan GPS')}</div>
    <div class="sec" style="margin-top:6px">MeSAR w przekaźniku</div>
    <div class="t13">${esc(RPT.sar || '—')}</div>
    <div class="row">${cb('sar mode osp', 'Tryb OSP')}${cb('sar mode high', 'Tryb high')}${cb('sar mode car', 'Tryb baza')}</div>
    <div class="row">${cb('sar on', 'Akcja: włącz')}${cb('sar off', 'Akcja: wyłącz')}${cb('sar auto on', 'Auto wł.')}${cb('sar auto off', 'Auto wył.')}</div>
    <div class="t12 muted">OSP: obcy ruch z limitem · high: obcy ruch bez limitu, SAR pierwszy · baza: w akcji tylko SAR.</div>` : ''}
    <div class="sec" style="margin-top:6px">Inne polecenie</div>
    <div class="field"><div class="row">${rcIn('rptcli', '', 'id="rptCli" placeholder="np. get flood.max albo neighbors" autocomplete="off" autocapitalize="off" spellcheck="false"')}<button class="btn small" id="rptCliSend" ${busy}>Wyślij</button></div></div>
    ${RPT.log.length ? `<div class="rptlog" id="rptLog">${RPT.log.slice(-12).map((l) => `<div class="${l.dir}"><span>${hhmm(l.ts)}</span> ${l.dir === 'out' ? '› ' : ''}${esc(l.text)}</div>`).join('')}</div>` : ''}
    <button class="btn small" id="rptReboot" ${busy}>Zrestartuj przekaźnik</button>
  </div>`;
}
/* klucz publiczny companiona w całości (5.12.2026): do dodania radia jako kontaktu / w ACL przekaźnika, porównania z mapą sieci */
let pkShow = false;
function pkBox() {
  const k = S.self.pubKey.toUpperCase();
  if (!pkShow) return `<div class="row" style="align-items:center"><span class="t13 muted grow">Klucz publiczny radia: <b>${esc(k.slice(0, 8))}…</b></span><button class="btn small" id="pkShow">Pokaż cały klucz</button></div>`;
  return `<div class="field"><label>Klucz publiczny radia (64 znaki)</label><div style="font-family:ui-monospace,Menlo,Consolas,monospace;word-break:break-all;font-size:14px;line-height:1.5;user-select:all;padding:8px 10px;border:1px solid var(--bord);border-radius:10px">${esc(k.match(/.{1,8}/g).join(' '))}</div>
    <div class="row"><button class="btn small grow" id="pkCopy">Kopiuj</button><button class="btn small grow" id="pkHide">Ukryj</button></div><div class="t12 muted">Klucz publiczny można pokazywać — to nie jest klucz kanału akcji.</div></div>`;
}
/* nowa akcja (6.12.2026): sektory i zespoły zostałe z archiwum / poprzedniej akcji — wybór, co usunąć; domyślnie wszystko zaznaczone */
function leftoversBox() {
  const ns = A.sectors.size, nt = A.teams.size;
  if (A.action || (!ns && !nt)) return '';
  const nppl = [...A.teams.values()].reduce((n, t) => n + (t.ids || []).length, 0);
  return `<div class="field"><label>Zostało z poprzedniej akcji — przy starcie usuń:</label>
    ${ns ? `<label class="row t13" style="gap:8px;align-items:center"><input type="checkbox" id="acClrSec" checked> sektory (${ns})</label>` : ''}
    ${nt ? `<label class="row t13" style="gap:8px;align-items:center"><input type="checkbox" id="acClrTeam" checked> zespoły (${nt}${nppl ? ', osób ' + nppl : ''})</label>` : ''}</div>`;
}
/* 21.12.2026: dołącza nawigator zespołu — imię i nazwisko, telefon (obowiązkowe, do raportu), liczba osób w zespole, jednostka (podpowiedź dla dowódcy) */
function navForm() {
  const n = navInfo() || {}, u = (ACC.user || {});
  const full = n.full || (u.kind !== 'device' && u.name) || '', phone = n.phone || u.phone || '', cnt = n.persons || 1;
  return `<div class="field"><label for="navFull">Imię i nazwisko nawigatora</label><input id="navFull" maxlength="32" autocomplete="name" value="${esc(full)}" placeholder="np. Jan Kowalski"></div>
    <div class="field"><label for="navPhone">Telefon</label><input id="navPhone" type="tel" inputmode="tel" maxlength="16" autocomplete="tel" value="${esc(phone)}" placeholder="np. 600 123 456"></div>
    <div class="field"><label>Ile osób prowadzisz (z Tobą)</label><div class="row" style="gap:10px;align-items:center"><button class="btn" id="navMinus" aria-label="Mniej osób" style="width:52px">−</button><b id="navCnt" class="t20" style="min-width:36px;text-align:center">${cnt}</b><button class="btn" id="navPlus" aria-label="Więcej osób" style="width:52px">+</button></div></div>
    <div class="field"><label for="navUnit">Jednostka (opcjonalnie)</label><input id="navUnit" maxlength="20" value="${esc(n.unit || '')}" placeholder="np. OSP Kozy"></div>
    <div class="t12 muted">Reszta zespołu nie potrzebuje telefonu. Dane idą tylko do dowódcy — do zatwierdzenia i raportu z akcji.</div>`;
}
function navFormRead() {
  const full = ($('navFull').value || '').trim().replace(/\s+/g, ' '), phone = ($('navPhone').value || '').replace(/[^\d+]/g, '');
  const persons = Math.max(1, Math.min(PERSONS_MAX, +($('navCnt').textContent) || 1)), unit = ($('navUnit').value || '').trim();
  return { full, phone, persons, unit };
}
/* ---------- ustawienia (ratownik i dowódca) ---------- */
let scanList = [], rptList = null, offN = null;
tileCount().then((n) => { offN = n; });
ble.on('scan', (d) => { if (!scanList.find((x) => x.id === d.id)) { scanList.push(d); if (screen === 'ustawienia' || dtab === 'ustawienia') render(true); } });
function settingsBody() {
  const cfg = channelCfg();
  return `<div class="card"><div class="sec">Radio</div>
      <div class="t13 muted">${S.connected ? `Połączono: ${esc(ble.device?.name || '')}${S.self ? ' · ' + esc(S.self.name) : ''} · bateria ${batTxt(battPct())}` : demo.on ? 'Tryb demo (bez radia)' : 'Nie połączono'}</div>
      ${S.connected && S.self && S.self.pubKey && !bazaRadio() ? pkBox() : ''}
      ${me.isCmd && BZ.stan && BZ.zdalny ? `<div class="t13">Radio bazy (na serwerze): companion <b class="${BZ.stan.companion.jest ? 'ok' : 'bad'}">${BZ.stan.companion.jest ? 'podłączony' : 'niepodłączony'}</b>, przekaźnik <b class="${BZ.stan.rpt.jest ? 'ok' : 'bad'}">${BZ.stan.rpt.jest ? 'podłączony' : 'niepodłączony'}</b>${BZ.wiek > 120e3 ? ` · <span class="warn">serwer bazy nie zgłasza się od ${shortAgo(BZ.wiek)}</span>` : ''}. Szczegóły w zakładce Łączność. ${ble.device && ble.device.zdalna && S.connected ? 'To urządzenie nadaje i odbiera radiem bazy przez internet.' : BZ.reczne ? 'Radio bazy przez internet rozłączone ręcznie — <button class="btn small" id="bzZdalne">Połącz ponownie</button>' : 'Aplikacja połączy się z radiem bazy przez internet sama.'}</div>` : ''}
      ${bazaRadio() ? `<div class="t13">Radio bazy: companion wpięty w serwer — <b class="${S.connected ? 'ok' : 'warn'}">${S.connected ? 'połączone przez serwer' : 'łączę…'}</b>. Każde urządzenie dowódcy zalogowane na serwerze bazy używa tego samego radia, bez kabla i bez Bluetooth.</div>` : S.connected ? '<button class="btn small" id="discBtn">Rozłącz</button>' : `<div class="row">${me.isCmd && ble.serialAvailable() ? '<button class="btn acc grow" id="usbBtn">Połącz przez USB</button>' : ''}<button class="btn ${me.isCmd && ble.serialAvailable() ? '' : 'acc'} grow" id="connBtn">${ble.native ? 'Szukaj radia' : 'Bluetooth'}</button></div>`}
      ${bazaRadio() ? bazaNote('Companion i przekaźnik') .replace('Companion i przekaźnik jest wpięty w serwer bazy — tutaj widać tylko informacje (zakładka Łączność).', 'Companion i przekaźnik bazy są wpięte w serwer — stan widać w zakładce Łączność.') : ''}
      ${scanList.map((d) => `<button class="item" data-dev="${esc(d.id)}"><b>${esc(d.name || d.id)}</b></button>`).join('')}
    </div>
    <div class="card"><div class="sec">Demo i pokaz</div>
      <div class="row"><button class="btn small grow ${demo.full ? '' : 'acc'}" id="fullDemoBtn">${demo.full ? 'Zakończ demo akcji' : 'Demo akcji — ćwiczenie ze wszystkim'}</button>${demo.full ? '' : `<button class="btn small grow" id="demoBtn">${demo.on ? 'Wyłącz demo' : 'Tryb demo (bez radia)'}</button>`}</div>
      ${me.isCmd && !demo.full ? '<button class="btn small" id="planDemoBtn">Demo planowania — krok po kroku (wywiad → wędrówka → sektory → POA)</button>' : ''}
      ${me.isCmd && !demo.full && !show.on ? `<button class="btn small ${EX.on ? '' : 'acc'}" id="exBtn">${EX.on ? 'Zakończ ćwiczenie' : 'Ćwiczenie dowódcy — symulator z zespołami AI'}</button>` : ''}
      <div class="t12 muted">Demo akcji działa tylko w tym urządzeniu: symulowani ratownicy, zespoły, sektory, zgłoszenia do zatwierdzenia, znaleziska, dron, SOS, raport z sektora, goście. Nic nie idzie radiem ani internetem.</div>
      ${me.isCmd ? `<button class="btn small ${show.on ? '' : 'acc'}" id="showBtn" style="width:100%">${show.on ? 'Zakończ pokaz' : 'POKAZ 10 min — symulowani ratownicy + prawdziwe radio'}</button>
      <div class="t12 muted">Pokaz: akcja idzie normalnie radiem (prawdziwy ratownik z radiem dołącza i dostaje sektor), a obok niej 6 symulowanych ratowników w trzech kierunkach, dron, znaleziska, SOS i odnalezienie — tylko na tym ekranie, bez zajmowania eteru.</div>` : ''}
    </div>
    ${radioCfgCard()}
    <div class="card"><div class="sec">Aplikacja</div><div class="t13">Wersja <b>${esc(APP_VERSION)}</b>${APP_BUILT ? ` <span class="muted">· ${esc(APP_BUILT)}</span>` : ''}${S.dev?.version ? ` · radio fw <b>${esc(S.dev.version)}</b>` : ''}</div></div>
    ${ACC.web && ACC.user ? `<div class="card"><div class="sec">Konto</div>
      <div class="t13">${esc(ACC.user.name || ACC.user.email)} · <span class="muted">${isDevice() ? 'telefon z bazy' : esc({ admin: 'administrator', dowodca: 'dowódca', ratownik: 'ratownik' }[ACC.user.role] || ACC.user.role)}</span></div>
      <div class="t12 muted">${esc(ACC.user.email || '')}${ACC.user.netno ? ` · numer w sieci ${ACC.user.netno}` : ''}${ACC.user.phone ? ` · tel. ${esc(ACC.user.phone)}` : ''}</div>
      ${isDevice() ? `<div class="field"><label for="accHolder">Kto ma teraz ten telefon (imię)</label><input id="accHolder" maxlength="30" value="${esc(ACC.user.holder || '')}" placeholder="np. Paweł"></div>` : ''}
      <div class="row"><button class="btn small grow" id="accPhone">${ACC.user.phone ? 'Zmień numer telefonu' : 'Podaj numer telefonu'}</button><button class="btn small grow" id="logoutBtn">${isDevice() ? 'Odłącz telefon' : 'Wyloguj'}</button></div></div>` : ''}
    <div class="card"><div class="sec">Kim jestem</div>
      <div class="field"><label for="myRole">Rola</label><select id="myRole"><option value="cmd" ${me.isCmd ? 'selected' : ''}>Dowódca (baza)</option><option value="r" ${me.isCmd ? '' : 'selected'}>Ratownik</option></select></div>
      ${ACC.web && ACC.user && !me.isCmd ? '' : `<div class="field"><label for="myName">Kryptonim (do 12 znaków, widzi go dowódca)</label><input id="myName" maxlength="20" value="${esc(roster()[me.id] || '')}" placeholder="np. Żbik-3"></div>`}
      ${me.isCmd ? '<button class="btn small" id="pinBtn">Zmień PIN dowódcy</button>' : ACC.web && ACC.user && ACC.user.netno ? `<div class="t13">Numer w sieci <b>${ACC.user.netno}</b> (stały, z konta) · kryptonim <b>${esc(roster()[me.id] || '')}</b><br><span class="muted">Zespół: <b>${esc(myTeamTxt())}</b> — przydziela dowódca.</span></div>` : `<div class="row" style="align-items:flex-end"><div class="field" style="width:40%"><label for="myNo">Numer w sieci (1–${MAX_ID})</label><input id="myNo" type="number" min="1" max="${MAX_ID}" value="${me.id}"></div><div class="t13 muted grow">Zespół: <b>${esc(myTeamTxt())}</b><br>przydziela dowódca. Numer wybrany losowo; gdy ktoś ma ten sam, aplikacja sama zmieni.</div></div>`}
    </div>
    ${bazaRadio() ? '' : `<div class="card"><div class="sec">Przekaźnik bazy</div>
      <div class="t13 muted">Repeater w bazie musi być zapisany w kontaktach radia. Aplikacja co minutę sprawdza go discovery (SNR w obie strony), a gdy jest dalej — trace po zapamiętanej trasie.</div>
      <div class="t13">${C.rpt ? `Wybrany: <b>${esc(C.rpt.name)}</b> <span class="muted">${esc(C.rpt.pk.slice(0, 8).toUpperCase())}</span>` : 'Nie wybrano'}</div>
      ${carLinkLine()}
      <div class="row"><button class="btn small grow" id="rptLoad" ${S.connected ? '' : 'disabled'}>${rptList ? 'Odśwież listę' : 'Wybierz z kontaktów radia'}</button>${C.rpt ? `<button class="btn small grow" id="rptPing" ${S.connected && !C.busy ? '' : 'disabled'}>${C.busy ? 'Sprawdzam…' : 'Sprawdź teraz'}</button>` : ''}</div>
      ${rptList ? (rptList.length ? `<div class="list">${rptList.map((c) => `<button class="item ${C.rpt && C.rpt.pk === c.pubKey ? 'sel' : ''}" data-rpt="${c.pubKey}"><span class="col"><b>${esc(c.name)}</b><span class="s">${c.pubKey.slice(0, 8).toUpperCase()} · ${c.outPathLen < 0 ? 'trasa nieznana' : c.outPathLen === 0 ? 'bezpośrednio' : (c.outPathLen & 63) + ' hop'}</span></span></button>`).join('')}</div>` : '<div class="t13 muted">Brak przekaźników MeSAR w kontaktach radia (nazwa musi zawierać „MeSAR”) — dodaj RPT bazy w MeshSpeed albo poczekaj na jego advert.</div>') : ''}
      ${C.rpt ? '<button class="btn small" id="rptClear">Usuń wybór</button>' : ''}
    </div>`}
    ${rptCfgCard()}
    <div class="card"><div class="sec">Łącze internetowe</div>
      <div class="t13 muted">Drugie łącze obok radia: gdy jest zasięg komórkowy, ramki idą też przez internet (szyfrowane kluczem kanału akcji). ${me.isCmd ? 'Dowódca przekazuje ramki między radiem a internetem (most w bazie).' : ''}</div>
      <div class="t13">Stan: <b class="${NS.state === 'on' ? 'ok' : NS.state === 'off' ? '' : 'warn'}">${{ on: 'połączono', off: 'wyłączone', connecting: 'łączę…', reconnecting: 'łączę ponownie…', offline: 'brak internetu', 'brak serwera': 'brak adresu serwera' }[NS.state] || NS.state}</b>${NS.state === 'on' ? ` · w akcji online: ${NS.peers}` : ''}${NS.lastRx ? ' · ostatnia ramka ' + hhmm(NS.lastRx) : ''}${pendingPhotos() ? ' · zdjęcia w kolejce: ' + pendingPhotos() : ''}</div>
      <div class="field"><label for="netUrlIn">Adres serwera</label><div class="row"><input id="netUrlIn" value="${esc(store.get('netUrl', ''))}" placeholder="${esc(netUrl() || 'wss://api.<domena>')}"><button class="btn small" id="netSave">Zapisz</button></div></div>
      <button class="btn small ${netEnabled() ? '' : 'acc'}" id="netOnBtn">${netEnabled() ? 'Wyłącz łącze internetowe' : 'Włącz łącze internetowe'}</button>
    </div>
    ${me.isCmd ? `<div class="card"><div class="sec">Odbiornik dronów (ESP32 · Remote ID)</div>
      ${DR.via === 'serwer' ? `<div class="t13">Odbiornik jest wpięty w serwer bazy, drony przychodzą same. Nazwy, oznaczenie nasz / obcy i zapis przelotów są w panelu serwera, pod elementem <b>Odbiornik dronów</b>.</div><a class="btn small" href="${BZ.zdalny ? 'https://baza.mesar.pl' : ''}/admin/#Odbiornik%20Remote%20ID" target="_blank" rel="noopener">Otwórz panel serwera — odbiornik dronów</a>` : ''}
      <div class="t13 muted ${DR.via === 'serwer' ? 'hidden' : ''}">ESP32 z firmware MeSAR-RID odbiera Remote ID dronów (DJI i inne klasy C1/C2) — bez internetu, zasięg zwykle kilkaset metrów od bazy. Laptop: przez USB; tablet: przez Bluetooth.</div>
      <div class="t13">Stan: <b class="${DR.state === 'on' ? 'ok' : ''}">${DR.state === 'on' ? 'połączono · ' + esc(DR.name) : 'rozłączony'}</b>${DR.hb ? ` · kanał Wi-Fi ${DR.hb.ch} · drony w zasięgu: ${DR.hb.n} · firmware ${esc(DR.hb.v || '')}` : ''}${DR.err ? ` · <span class="bad">${esc(DR.err)}</span>` : ''}</div>
      ${DR.via === 'serwer' ? '' : DR.state === 'on' ? '<button class="btn small" id="drOff">Rozłącz odbiornik</button>' : `<div class="row">${droneUsbOk() ? '<button class="btn small grow" id="drUsb">Połącz przez USB</button>' : ''}${droneBleOk() ? '<button class="btn small grow" id="drBle">Połącz przez Bluetooth</button>' : ''}</div>`}
      <div class="t13">Przed lotem sprawdź strefy: <a href="https://dronemap.pansa.pl/" target="_blank" rel="noopener">DroneMap PAŻP</a>. Akcje ratownicze mogą latać w strefach na zasadach z wytycznych ULC — zgłoszenie w DroneTower.</div>
      <label class="row" style="gap:10px;align-items:center"><input type="checkbox" id="drRelay" ${store.get('droneRelay', false) ? 'checked' : ''} style="width:22px;height:22px;min-height:0"><span class="t13">Wysyłaj pozycję drona zespołom co minutę (radio + internet, ok. 14 B)</span></label>
      ${[...DR.list.values()].map((d) => `<div class="row"><span class="t13" style="min-width:110px">${esc(d.id || d.mac)}</span><input data-drname="${esc(d.mac)}" value="${esc(droneName(d))}" placeholder="nazwa, np. BSP-1"></div>`).join('')}
    </div>` : ''}
    ${me.isCmd ? (() => { const u = unitBase(); return `<div class="card"><div class="sec">Remiza — punkt wyjazdu</div>
      <div class="t13 muted">Start mapy przed akcją, dojazd do miejsca zdarzenia w Wywiadzie (km i czas), cel „Remiza” u ratowników w „Prowadź do punktu”.</div>
      <div class="row"><div class="field grow"><label for="ubName">Nazwa</label><input id="ubName" value="${esc(u.name)}"></div></div>
      <div class="field"><label for="ubAddr">Adres</label><input id="ubAddr" value="${esc(u.addr || '')}"></div>
      <div class="row"><div class="field grow"><label for="ubLat">Szerokość</label><input id="ubLat" inputmode="decimal" value="${u.lat}"></div><div class="field grow"><label for="ubLon">Długość</label><input id="ubLon" inputmode="decimal" value="${u.lon}"></div></div>
      <div class="row"><button class="btn small grow" id="ubSave">Zapisz</button><button class="btn small grow" id="ubDef">Przywróć OSP Stare Bielsko</button></div>
    </div>`; })() : ''}
    ${me.isCmd ? (() => { const c = sariaCfg(); return `<div class="card"><div class="sec">Źródło planu</div>
      <div class="t13 muted">Kto liczy plan poszukiwań (pierścienie, strefy, później sektory i POA). W akcji działa zawsze jedno źródło; zmiana w trakcie akcji wymaga PIN-u i trafia do dziennika. „SARIA z zapasem”: plan z SARIA, a gdy SARIA nie odpowiada albo nie ma internetu — MeSAR od ostatniego stanu.</div>
      ${planSrcHtml()}<div class="t12 muted">Teraz liczy: <b>${PSRC[planEff().src]}</b>${planEff().why ? ' · ' + esc(planEff().why) : ''}</div></div>
    <div class="card"><div class="sec">SARIA (planowanie)</div>
      <div class="t13 muted">Plan akcji z SARIA: strefy, klin kierunku, punkty, zadania. Docelowo przez serwer MeSAR (klucz SARIA zostaje na serwerze), do testów — bezpośrednio do atrapy.</div>
      <div class="row" style="gap:6px">${[['proxy', 'Przez serwer MeSAR'], ['direct', 'Bezpośrednio (test)']].map(([k, n]) => `<button class="stbtn ${c.mode === k ? 'on' : ''}" style="font-size:13px;flex:1" data-srmode="${k}">${n}</button>`).join('')}</div>
      ${c.mode === 'proxy' ? `<div class="field"><label for="srTok">Token dowódcy (X-MeSAR-Token, z sekretu SARIA_PROXY_TOKEN)</label><input id="srTok" type="password" value="${esc(c.token)}"></div>` : `<div class="field"><label for="srUrl">Adres API</label><input id="srUrl" value="${esc(c.url)}"></div><div class="field"><label for="srKey">Klucz testowy</label><input id="srKey" type="password" value="${esc(c.key)}"></div>`}
      <label class="row" style="gap:10px;align-items:center"><input type="checkbox" id="srAuto" ${c.auto ? 'checked' : ''} style="width:22px;height:22px;min-height:0"><span class="t13">Wysyłaj znaleziska do skrzynki obserwacji SARIA</span></label>
      <div class="row"><button class="btn small grow" id="srSave">Zapisz</button><button class="btn small grow" id="srTest">Sprawdź połączenie</button></div>
      ${SP.err ? `<div class="t13 bad">${esc(SP.err)}</div>` : SP.actions ? `<div class="t13 ok">Połączono · aktywnych akcji: ${SP.actions.length}</div>` : ''}
    </div>`; })() : ''}
    <div class="card"><div class="sec">Kanał akcji (prywatny)</div>
      <div class="t13">${cfg.secret ? `<b>${esc(cfg.name)}</b>${S.channelOk ? ' · w radiu' : ''}` : '<span class="bad">Brak klucza kanału</span>'}</div>
      <div class="t12 muted">Ramki SAR idą tylko kanałem prywatnym z losowym kluczem. ${ACC.web && ACC.user ? 'Klucz przychodzi z Twojego konta.' : 'Klucz podaje dowódca (32 znaki) — po zalogowaniu w aplikacji przyjdzie sam.'}</div>
      ${ACC.web && ACC.user ? (canCommand() ? `<div class="row"><button class="btn small grow" id="chShow">${showKey ? 'Ukryj klucz' : 'Pokaż klucz (dla radia bez aplikacji)'}</button></div>
        ${showKey && cfg.secret ? `<div class="t13" style="word-break:break-all;font-family:monospace">${esc(cfg.secret)}</div>` : ''}` : '')
        : `<div class="field"><label for="chName">Nazwa kanału</label><input id="chName" value="${esc(cfg.name || 'mesar')}"></div>
      <div class="field"><label for="chKey">Klucz kanału (32 znaki 0–9 a–f)</label><input id="chKey" placeholder="od dowódcy" autocomplete="off"></div>
      <button class="btn small" id="chSave">Zapisz kanał</button>`}
    </div>
    <div class="card"><div class="sec">Pozycja</div>
      <div class="grid4" style="grid-template-columns:repeat(3,minmax(0,1fr))">${[['auto', 'Auto'], ['wio', 'GPS LoRa'], ['telefon', 'Telefon']].map(([k, n]) => `<button class="stbtn ${G.mode === k ? 'on' : ''}" style="font-size:13px" data-gps="${k}">${n}</button>`).join('')}</div>
      <div class="t13">${pos.lat != null ? `Współrzędne: <b>${esc(ll(pos.lat, pos.lon))}</b>${pos.acc != null ? ' · ±' + Math.round(pos.acc) + ' m' : ''} · z ${pos.src === 'wio' ? 'radia LoRa' : 'telefonu'}` : '<span class="muted">Brak pozycji — GPS jeszcze nie złapał sygnału</span>'}</div>
      <div class="t13 muted">${esc(gpsStatus().text)}${G.bg ? ' · śledzenie w tle włączone' : ble.native ? '' : ' · w przeglądarce tylko z włączonym ekranem'}</div>
      <div class="t13 muted">${G.mode === 'telefon' ? 'Pozycja z telefonu. Działa w kieszeni, ale dokładność spada pod kurtką.' : 'GPS radia LoRa jest dokładniejszy tylko z widokiem nieba: radio na zewnątrz – szelka plecaka albo ramię kurtki, antena w górę.'}</div>
      ${S.connected && G.mode !== 'telefon' && G.wioGpsOn === false ? '<button class="btn small acc" id="wioGpsOn">Włącz GPS w radiu</button>' : ''}
      <div class="field" style="margin-top:6px"><label>Pozycja przez internet co</label><div class="grid4">${NETPOS_OPTS.map((v) => `<button class="stbtn ${netPosIv() === v ? 'on' : ''}" style="font-size:13px" data-netpos="${v}">${v ? v + ' s' : 'wył.'}</button>`).join('')}</div></div>
      <div class="t12 muted">Radiem LoRa pozycja idzie jak dotąd — co ${A.action ? A.action.interval || 60 : 60} s (ustawia dowódca). Gdy jest internet, dodatkowo co tyle sekund — tylko internetem, kanał radiowy tego nie widzi. Działa z GPS telefonu i GPS radia.</div>
      ${G.err ? `<div class="t13 bad">${esc(G.err)}</div>${ble.native ? '<button class="btn small" id="gpsSettings">Ustawienia lokalizacji</button>' : ''}` : ''}
    </div>
    <div class="card"><div class="sec">Powiadomienia i ekran</div>
      <label class="row" style="gap:10px;align-items:center"><input type="checkbox" id="notifOn" ${notifCfg().on ? 'checked' : ''} style="width:22px;height:22px;min-height:0;flex:none"><span class="t13">Powiadomienia, gdy aplikacji nie widać (wiadomości, przydział, SOS, czuwak)</span></label>
      ${notifCfg().on && NT.perm !== 'granted' ? `<div class="t13 ${NT.perm === 'denied' ? 'bad' : 'warn'}">${NT.perm === 'denied' ? 'Powiadomienia są zablokowane w ustawieniach telefonu — włącz je dla MeSAR.' : NT.perm === 'brak' ? 'To urządzenie nie obsługuje powiadomień.' : 'Brak zgody na powiadomienia.'}</div>${NT.perm === 'denied' || NT.perm === 'brak' ? '' : '<button class="btn small acc" id="notifAsk">Zezwól na powiadomienia</button>'}` : ''}
      <label class="row" style="gap:10px;align-items:center"><input type="checkbox" id="keepOn" ${notifCfg().keep ? 'checked' : ''} style="width:22px;height:22px;min-height:0;flex:none"><span class="t13">Nie gaś ekranu i nie blokuj telefonu w czasie akcji</span></label>
      <div class="t12 muted">W tle (ekran wygaszony przyciskiem, telefon w kieszeni) aplikacja dalej wysyła pozycję i odbiera wiadomości${ble.native ? '' : ' — w przeglądarce tylko przy włączonym ekranie'}. Włączony ekran szybciej zużywa baterię.</div>
    </div>
    ${me.isCmd ? '' : `<div class="card"><div class="sec">Czuwak (brak ruchu)</div>
      <div class="t13 muted">Podczas „Sprawdzania sektora”: gdy przez ustalony czas nie ruszasz się i nie dotykasz telefonu, aplikacja pyta „Wszystko w porządku?”. Bez odpowiedzi przez 60 s wysyła SOS z przyczyną „brak ruchu”.</div>
      <div class="row" style="gap:6px;flex-wrap:wrap"><button class="stbtn ${czuwak.on ? 'on' : ''}" style="font-size:13px;flex:1" data-czon="1">Włączony</button><button class="stbtn ${czuwak.on ? '' : 'on'}" style="font-size:13px;flex:1" data-czon="0">Wyłączony</button></div>
      ${czuwak.on ? `<div class="row" style="gap:6px;flex-wrap:wrap">${[10, 15, 20, 30].map((v) => `<button class="chipsel ${czuwak.min === v ? 'on' : ''}" data-czmin="${v}">${v} min</button>`).join('')}</div>` : ''}</div>`}
    <div class="card"><div class="sec">Mapy</div>
      <div class="t13 muted">Podkład i nakładki wybierasz przyciskiem warstw na mapie. Obejrzane kafelki zostają w telefonie (teraz: ${offN == null ? '…' : offN}).</div>
      <div class="field"><label>${me.isCmd ? 'Pobierz obszar akcji offline (ortofotomapa i cieniowanie GUGiK; topograficzna, mapa OpenStreetMap, mapa wektorowa BDOT10k i zagłębienia terenu z serwera MeSAR)' : 'Pobierz obszar akcji offline (mapa OpenStreetMap z serwera MeSAR)'}</label><div class="row"><select id="offR" style="width:40%"><option value="1">1 km</option><option value="2" selected>2 km</option><option value="3">3 km</option><option value="5">5 km</option></select><button class="btn small grow" id="offGet">Pobierz (~${estimateTiles(2, OFFLINE_KEYS)} kafelków)</button></div></div>
      <div class="t12 muted">Pobieraj na Wi-Fi przed wyjazdem albo w bazie. OpenStreetMap i Mapy.com nie pozwalają pobierać obszarów — tylko to, co obejrzysz.</div>
      <div class="field"><label for="mapyKey">Klucz API Mapy.com (mapa turystyczna, opcjonalnie)</label><div class="row"><input id="mapyKey" value="${esc(mapyKey())}" placeholder="z developer.mapy.com"><button class="btn small" id="mapyKeySave">Zapisz</button></div></div>
      <div class="field"><label for="aipKey">Klucz API openAIP (przestrzeń powietrzna: CTR, ATZ, strefy R/D/P — bezpłatny z openaip.net)</label><div class="row"><input id="aipKey" value="${esc(store.get('openaipKey', ''))}" placeholder="z openaip.net → konto → API"><button class="btn small" id="aipKeySave">Zapisz</button></div></div>
      <div class="sec">Własne warstwy (KML, GPX, GeoJSON)</div>
      <div class="t12 muted">Np. strefy dla dronów zapisane z DroneMap, plan z SARIA, trasy, granice gmin. Warstwa zostaje w telefonie i działa bez sieci.</div>
      ${userLayers().map((u) => `<div class="row between"><span class="row" style="gap:8px"><span class="sq" style="background:${u.color}"></span><span class="t13">${esc(u.name)} · ${u.gj.features.length} obiektów</span></span><button class="btn small" data-ulrm="${u.id}">Usuń</button></div>`).join('')}
      <label class="btn small" style="display:inline-flex;align-items:center;justify-content:center;cursor:pointer">Wczytaj plik…<input type="file" id="ulFile" accept=".kml,.gpx,.geojson,.json,application/vnd.google-earth.kml+xml,application/gpx+xml,application/geo+json,application/json" hidden></label>
      <button class="btn small" id="offClear">Usuń zapisane mapy</button>
      ${me.isCmd ? `<div class="row between" style="gap:10px;margin-top:6px"><span class="col"><b>Nowa mapa (test)</b><span class="t12 muted">Silnik MapLibre: obrót i pochylenie mapy (prawy przycisk / dwa palce), szybki wektor. Część nakładek jeszcze nie działa. Po zmianie aplikacja się przeładuje.</span></span><label class="vischk"><input type="checkbox" id="glMapChk" ${store.get('glMap', false) ? 'checked' : ''}> włączona</label></div>` : `<div class="row between" style="gap:10px;margin-top:6px"><span class="col"><b>Mapa wektorowa</b><span class="t12 muted">Ciemna mapa BDOT10k (drogi leśne, ścieżki, cieki, rowy, bagna, budynki) — szybka i lekka do pobrania. Gdy obszar akcji nie ma jeszcze BDOT na serwerze albo telefon nie ma WebGL — mapa OSM jak dotąd. Bez 3D. Po zmianie aplikacja się przeładuje.</span></span><label class="vischk"><input type="checkbox" id="rescVecChk" ${store.get('rescVec', true) ? 'checked' : ''}> włączona</label></div>
      <div class="row between" style="gap:10px;margin-top:6px"><span class="col"><b>Ostrzegaj przed stromizną</b><span class="t12 muted">Wibracja i komunikat, gdy przed tobą stok powyżej ${store.get('steepDeg', 30)}° (z modelu wysokości, ok. 12 m — skarpy i urwiska bywają bardziej strome; brak ostrzeżenia nie znaczy, że jest bezpiecznie).</span></span><label class="vischk"><input type="checkbox" id="steepChk" ${store.get('steepOn', true) ? 'checked' : ''}> włączone</label></div>`}
    </div>
    ${me.isCmd && ACC.user && ACC.user.role !== 'ratownik' && apiReady() ? `<div class="card" id="bdotCard"><div class="sec">Mapy na serwerze (BDOT10k)</div>
      <div class="t12 muted">Mapa wektorowa lasów, dróg, ścieżek, cieków i budynków z BDOT10k oraz wysokość z NMT GUGiK (rzeźba terenu, 3D) dla wybranych województw — szybkie w całej Polsce i lekkie offline. Budowę i usuwanie województw włącza administrator.</div>
      <div id="bdotBody" class="t13 muted">Wczytuję stan…</div></div>` : ''}
    <div class="card"><div class="sec">Wygląd</div><div class="grid4" style="grid-template-columns:repeat(3,minmax(0,1fr))">${[['auto', 'Auto (słońce)'], ['noc', 'Noc'], ['dzien', 'Dzień']].map(([k, n]) => `<button class="stbtn ${store.get('theme', 'auto') === k ? 'on' : ''}" style="font-size:13px" data-thm="${k}">${n}</button>`).join('')}</div></div>
    <div class="card"><div class="sec">Format współrzędnych</div><div class="grid2" style="gap:8px">${COORD_FMTS.map(([k, n, ex]) => `<button class="stbtn ${store.get('coordFmt', 'dd') === k ? 'on' : ''}" style="font-size:13px" data-cfmt="${k}">${n}<span class="t12 muted" style="display:block;font-weight:400">${ex}</span></button>`).join('')}</div>
      <div class="t12 muted">Tak aplikacja pokazuje współrzędne punktów, znalezisk i Twojej pozycji. Wpisywać można w każdym z tych formatów.</div></div>
    ${diagCard()}
    <div class="t12 muted">MeSAR MVP · protokół 0.1 · transport tekstowy kanału</div>`;
}
function diagCard() {
  const i = diagInfo(), d = (t) => (t ? new Date(t).toLocaleString('pl-PL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');
  return `<div class="card" id="diagCard"><div class="row between"><div class="sec">Dziennik diagnostyczny</div><label class="row" style="gap:6px"><input type="checkbox" id="diagOn" ${diagOn() ? 'checked' : ''}><span class="t13">zapisuj</span></label></div>
    <div class="t13">${i.n} zdarzeń · ${(i.bytes / 1024).toFixed(0)} kB · od ${d(i.from)} do ${d(i.to)}</div>
    <div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn small acc" id="diagSave">Zapisz / wyślij plik</button><button class="btn small" id="diagCopy">Kopiuj</button><button class="btn small" id="diagClr">Wyczyść</button></div>
    <div class="t12 muted">Ramki radia i internetu (odebrane i wysłane), Bluetooth, internet, polecenia, błędy, stan co minutę — do sprawdzenia, czy wszystko działa. Plik prześlij Claude. Bez klucza kanału i bez danych z SARIA.</div></div>`;
}
const diagHeader = () => ({ app: APP_VERSION, built: APP_BUILT, platform: window.Capacitor?.getPlatform?.() || 'web', role: me.isCmd ? 'dowodca' : isDeputy() ? 'zastepca' : 'ratownik', id: me.id, name: label(me.id), radio: S.connected ? radioName() : null, fw: S.dev?.version || null, act: A.action ? { id: A.action.id, name: A.action.name } : null, snap: diagSnap() });
function diagSnap() {
  const ms = [...A.members.values()].map((m) => ({ id: m.id, hrd: m.heard ? Date.now() - m.heard : null, rxR: m.rxRadio ? Date.now() - m.rxRadio : null, rxN: m.rxNet ? Date.now() - m.rxNet : null, st: m.status, sec: m.sector, bat: m.bat, pbat: m.pbat, hops: m.hops, snr: m.snr, sos: m.sos ? 1 : 0, tr: (m.track || []).length, via: m.posVia }));
  return { scr: me.isCmd ? dtab : screen, act: A.action ? { id: A.action.id, name: A.action.name, joined: A.action.joined, iv: A.action.interval } : null, offered: A.offered ? A.offered.id : null, preset: A.preset || 0,
    ble: { on: !!S.connected, name: S.connected ? radioName() : null, sf: S.self?.sf, fw: S.dev?.version, bat: battPct() }, net: { st: NS.state, peers: NS.peers, err: NS.err }, gps: { acc: pos.acc, src: pos.src, age: pos.at ? Date.now() - pos.at : null },
    me: { id: me.id, team: me.team, sec: A.mySector, st: A.myStatus, perms: A.myPerms, appr: amApproved() }, deps: [...A.deputies], drafts: A.drafts.length, asks: A.permAsks.length,
    n: { mem: A.members.size, sec: A.sectors.size, teams: A.teams.size, tasks: A.tasks.size, log: A.log.length, inbox: A.inbox.length, alarms: A.alarms.length, pend: A.pending.size, appr: A.approved.size, q: qCount() }, ms, air: +myAirPct().toFixed(2), demo: demo.on ? (demo.full ? 'full' : 1) : 0, vis: document.visibilityState };
}
let diagSig = '';
setInterval(() => {   // zmiany stanu co 2 s, pełny obraz co minutę
  const sig = JSON.stringify([A.action && A.action.id, A.action && A.action.joined, A.offered && A.offered.id, A.preset, !!S.connected, NS.state, NS.peers, me.id, me.team, A.mySector, A.myPerms, [...A.deputies], me.isCmd ? dtab : screen, amApproved(), document.visibilityState]);
  if (sig !== diagSig) { diagSig = sig; dlog('st', { s: JSON.parse(sig) }); }
}, 2000);
setInterval(() => dlog('snap', diagSnap()), 60000);
setTimeout(() => dlog('snap', { start: 1, ...diagHeader() }), 3000);
/* Ustawienia dowódcy na szerokim ekranie: kategorie z lewej, karty w dwóch kolumnach (te same karty co na telefonie, tylko poukładane) */
const SET_CATS = [
  ['radio', 'Radio i łączność', ['Radio', 'Ustawienia radia', 'Przekaźnik bazy', 'Łącze internetowe', 'Kanał akcji', 'Odbiornik dronów']],
  ['jedn', 'Jednostka i konto', ['Konto', 'Kim jestem', 'Remiza']],
  ['akcja', 'Akcja i alarmy', ['Reguły akcji', 'Demo i pokaz', 'Powiadomienia i ekran', 'Czuwak', 'Pozycja', 'Przekazanie zmiany']],
  ['mapy', 'Mapy', ['Mapy', 'Własne warstwy', 'Format współrzędnych']],
  ['integ', 'SARIA i integracje', ['SARIA']],
  ['app', 'Aplikacja i wygląd', ['Wygląd', 'Dziennik diagnostyczny']],
];
function arrangeSettings() {
  const pad = app.querySelector('.scroll > .pad:not(.ekpad)'); if (!pad || !me.isCmd || innerWidth < 900 || pad.dataset.arr) return;
  const cards = [...pad.children], cat = (c) => { const t = (c.querySelector('.sec') || {}).textContent || ''; const hit = SET_CATS.find(([, , keys]) => keys.some((k) => t.trim().startsWith(k))); return hit ? hit[0] : 'app'; };
  const cur = SET_CATS.some(([k]) => k === store.get('setCat', 'radio')) ? store.get('setCat', 'radio') : 'radio', by = new Map(SET_CATS.map(([k]) => [k, []]));
  cards.forEach((c) => by.get(cat(c)).push(c));
  pad.dataset.arr = '1'; pad.classList.add('setwrap');
  const nav = document.createElement('nav'); nav.className = 'setnav'; nav.setAttribute('aria-label', 'Kategorie ustawień');
  const used = SET_CATS.filter(([k]) => by.get(k).length);
  nav.innerHTML = used.map(([k, n]) => `<button class="${k === cur ? 'on' : ''}" data-setcat="${k}">${n}</button>`).join('');
  const body = document.createElement('div'); body.className = 'setbody';
  const tab = used.some(([k]) => k === cur) ? cur : used[0][0];
  for (const [k, n] of used) {   // zakładki: widać tylko wybraną kategorię
    const sec = document.createElement('section'); sec.className = 'setpane'; sec.dataset.pane = k; sec.setAttribute('aria-label', n); sec.hidden = k !== tab;
    const g = document.createElement('div'); g.className = 'setgrp'; by.get(k).forEach((c) => g.appendChild(c));
    sec.appendChild(g); body.appendChild(sec);
  }
  pad.append(nav, body);
  nav.setAttribute('role', 'tablist');
  const show = (k) => { body.querySelectorAll('.setpane').forEach((x) => { x.hidden = x.dataset.pane !== k; }); nav.querySelectorAll('button').forEach((b) => { b.classList.toggle('on', b.dataset.setcat === k); b.setAttribute('aria-selected', b.dataset.setcat === k); }); };
  nav.querySelectorAll('[data-setcat]').forEach((b) => { b.setAttribute('role', 'tab'); b.onclick = () => { store.set('setCat', b.dataset.setcat); show(b.dataset.setcat); const sc = pad.closest('.scroll'); if (sc) sc.scrollTop = 0; }; });
  show(tab);
}

/* ---------- Ustawienia → Mapy na serwerze (BDOT10k): stan województw, budowa i usuwanie (administrator) ---------- */
const WOJ_N = { '02': 'dolnośląskie', '04': 'kujawsko-pomorskie', '06': 'lubelskie', '08': 'lubuskie', '10': 'łódzkie', '12': 'małopolskie', '14': 'mazowieckie', '16': 'opolskie', '18': 'podkarpackie', '20': 'podlaskie', '22': 'pomorskie', '24': 'śląskie', '26': 'świętokrzyskie', '28': 'warmińsko-mazurskie', '30': 'wielkopolskie', '32': 'zachodniopomorskie' };
let bdotSt = null, bdotBusy = false, bdotTimer = null, bdotAt = 0;
async function bdotLoad() {
  if (bdotBusy) return; bdotBusy = true; bdotAt = Date.now();
  try { const r = await apiCall('/mapy/woj'); bdotSt = r.ok ? r : { err: r.message || 'Nie udało się pobrać stanu map z serwera.' }; } catch (e) { bdotSt = { err: e.message }; }
  bdotBusy = false; bdotDraw();
  clearTimeout(bdotTimer);
  if (bdotSt && (bdotSt.runs || []).some((x) => x.status !== 'completed') && $('bdotBody')) bdotTimer = setTimeout(bdotLoad, 30000);   // trwa budowa: odświeżaj co 30 s
}
function bdotDraw() {
  const el = $('bdotBody'); if (!el || !bdotSt) return;
  if (bdotSt.err) { el.innerHTML = `<span class="bad">${esc(bdotSt.err)}</span>`; return; }
  const admin = ACC.user && ACC.user.role === 'admin', W = bdotSt.woj || {}, runs = bdotSt.runs || [];
  const tot = Object.values(W).reduce((a, e) => a + (e.bytes || 0), 0);
  const row = (k) => {
    const e = W[k], nm = (bdotSt.nmt || {})[k], rs = runs.filter((x) => x.woj === k), going = rs.find((x) => x.status !== 'completed');
    const run = rs.find((x) => x.kind === 'bdot'), rn = rs.find((x) => x.kind === 'nmt');
    const failed = [run, rn].find((x) => x && x.status === 'completed' && x.conclusion !== 'success' && x.at.slice(0, 10) >= ((x.kind === 'nmt' ? nm : e) || { built: '' }).built);
    const st = going ? `<a href="${esc(going.url)}" target="_blank" rel="noopener" class="warn">buduje się (${going.kind === 'nmt' ? 'wysokość' : 'mapa'})…</a>`
      : e || nm ? `${e ? `mapa ${esc(e.built)} · ${Math.round(e.bytes / 1e6)} MB` : 'mapa: brak'} · ${nm ? `rzeźba ${esc(nm.built)}${nm.complete === false ? ' (niepełna)' : ''}` : 'rzeźba: brak'}` : '<span class="muted">brak</span>';
    const btn = !admin ? '' : `<button class="btn small" data-bdot="${k}" ${going || !bdotSt.can ? 'disabled' : ''}>${e || nm ? 'Odśwież' : 'Zbuduj'}</button>${e || nm ? `<button class="btn small" data-bdotdel="${k}" ${going ? 'disabled' : ''}>Usuń</button>` : ''}`;
    return `<div class="row between" style="gap:8px;padding:4px 0;border-bottom:1px solid var(--bord)"><span class="col"><b>${WOJ_N[k]}</b><span class="t12">${st}${failed ? ` · <a href="${esc(failed.url)}" target="_blank" rel="noopener" class="bad">ostatnia budowa (${failed.kind === 'nmt' ? 'wysokość' : 'mapa'}): błąd</a>` : ''}</span></span><span class="row" style="gap:6px">${btn}</span></div>`;
  };
  el.innerHTML = `<div class="t12 muted">Na serwerze: ${Object.keys(W).length} z 16 województw · ${(tot / 1e9).toLocaleString('pl-PL', { maximumFractionDigits: 1 })} GB${admin ? '' : ' · zmiany: administrator'}</div>
    ${admin && !bdotSt.can ? '<div class="t12 warn">Budowanie z aplikacji jest wyłączone: brak sekretu GH_ACTIONS_TOKEN na serwerze (GitHub → Settings → Secrets → Actions, token z prawem Actions: odczyt i zapis do repozytorium).</div>' : ''}
    <div>${Object.keys(WOJ_N).map(row).join('')}</div>`;
  el.querySelectorAll('[data-bdot]').forEach((b) => (b.onclick = () => act(async () => {
    const k = b.dataset.bdot; if (!await askConfirm(`Zbudować mapę BDOT10k i wysokość (rzeźba terenu, 3D) dla województwa ${WOJ_N[k]}? Trwa to zwykle 1–3 godziny na serwerze GitHub.`)) return;
    const r = await apiCall('/mapy/woj/' + k, { method: 'POST' }); if (!r.ok) throw new Error(r.message || 'Serwer nie uruchomił budowy');
    toast(`Budowa: ${WOJ_N[k]} — uruchomiona`, 3000); setTimeout(bdotLoad, 4000);
  })));
  el.querySelectorAll('[data-bdotdel]').forEach((b) => (b.onclick = () => act(async () => {
    const k = b.dataset.bdotdel; if (!await askConfirm(`Usunąć mapę BDOT10k i wysokość województwa ${WOJ_N[k]} z serwera? Można je potem zbudować ponownie.`)) return;
    const r = await apiCall(`/mapy/woj/${k}/usun`, { method: 'POST' }); if (!r.ok) throw new Error(r.message || 'Nie udało się usunąć');
    toast(`Usunięto: ${WOJ_N[k]}`, 2500); bdotLoad();
  })));
}
function scrUstawienia() { return `${subHeader('Ustawienia', '', 'start')}<div class="scroll"><div class="pad">${settingsBody()}</div></div>`; }

/* ---------- dowódca: wspólny nagłówek ---------- */
const DSUB = { pulpit: 'własny układ okien', lacznosc: 'radio dowódcy, przekaźnik bazy, eter, słyszalność ratowników', warunki: 'pogoda IMGW, warunki BSP, prognoza, słońce, ostrzeżenia', wywiad: 'przygotowanie akcji', zespoly: 'zespoły i kontrola czasu', sektory: 'rysowanie sektora', zadania: 'karty zadań i raporty po powrocie', znaleziska: 'rejestr znalezisk', pokrycie: 'pokrycie terenu ze śladów', ustawienia: 'ustawienia', ekrany: 'co pokazują telewizory i linki' };
/* znaczki stanu w nagłówku (Internet, Radio, BSP, szum) — odświeżane także wtedy, gdy reszta ekranu się nie przerysowuje */
/* ---------- stan akcji na koncie (stan.js): jedno urządzenie prowadzi, pozostałe podglądają ---------- */
/* etap 2 (zmiany.js): gdy konto ma rekordy, wszystkie urządzenia edytują naraz; „nadaje” jedno (ZM.lead), reszta przekazuje mu polecenia */
const zmMode = () => ZM.on && zmKnown() && !ZM.conflict;
const stanFollower = () => me.isCmd && !demo.on && !zmMode() && ST.on && !ST.lead;   // tylko etap 1 (stara migawka): podgląd bez nadawania
setTxGate(() => (stanFollower() ? `To urządzenie tylko podgląda akcję — prowadzi ją ${ST.label || 'inne urządzenie'}. Kliknij „Przejmij prowadzenie” u góry.` : ''));
/* etap 2: wszystkie urządzenia konta są równorzędne — każde wysyła polecenia swoim łączem. Automaty (potwierdzenia, puls, ponowienia) robi jedno,
   wybierane przez serwer bez udziału dowódcy (ZM.lead); pozostałe tylko je wyciszają. */
setAutoGate(() => me.isCmd && !demo.on && zmMode() && !ZM.lead);
const txqLen = () => store.get('txq', []).length;
function stanChip() {
  if (!me.isCmd || demo.on) return '';
  if (ZM.conflict) return '<button class="chip warn" data-stan="conflict" title="Na koncie i na tym urządzeniu są różne dane akcji. Kliknij i wybierz, które zostają.">Konto: wybierz dane</button>';
  if (zmMode()) {
    const n = ZM.devs.length, q = txqLen(), solo = ZM.src === 'baza';   // odpowiada serwer bazy bez internetu
    const live = ZM.err ? 'Konto: brak połączenia' : solo ? 'Na żywo · tylko w bazie' : 'Na żywo';
    const tip = `${solo ? 'Serwer bazy nie ma teraz internetu — urządzenia w sieci bazy synchronizują się ze sobą; z chmurą wyrównają się po powrocie łącza. ' : ''}Akcja jest wspólna dla wszystkich urządzeń Twojego konta — pracujesz na każdym jednocześnie, zmiany widać od razu.${n > 1 ? ' Teraz: ' + ZM.devs.map((d) => d.label + (d.radio ? ' (radio)' : '')).join(', ') + '.' : ''}${ZM.err ? ' Bez połączenia zmiany zostają na tym urządzeniu i wejdą po powrocie sieci.' : ''}`;
    return `<span class="chip ${ZM.err || solo ? 'warn' : 'ok'}" title="${esc(tip)}"><span class="d"></span>${live}${n > 1 ? ` · ${n} urządz.` : ''}${q ? ` · czeka: ${q}` : ''}</span>`;
  }
  if (!ST.on) return '';
  if (!ST.lead) return `<button class="chip warn" data-stan="take" title="Akcję prowadzi inne urządzenie Twojego konta. To urządzenie nie nadaje. Kliknij, żeby prowadzić stąd.">Podgląd · prowadzi ${esc(ST.label || 'inne urządzenie')}${ST.cloud > ST.ver ? ' · są nowsze dane' : ''} · <b>Przejmij prowadzenie</b></button>`;
  return `<span class="chip ${ST.err ? 'warn' : 'ok'}" title="Stan akcji zapisuje się na Twoim koncie — zobaczysz go po zalogowaniu na innym urządzeniu (telefon, tablet, serwer bazy)."><span class="d"></span>${ST.err ? 'Konto: brak zapisu' : 'Konto ✓' + (ST.pushedAt ? ' ' + hhmm(ST.pushedAt) : '')}</span>`;
}
let stanInput = Date.now(), stanAsked = false;
addEventListener('pointerdown', () => { stanInput = Date.now(); }, true); addEventListener('keydown', () => { stanInput = Date.now(); }, true);
/* ślady (końcówki) idą na konto najwyżej co 5 minut i zawsze przy przejęciu — reszta stanu częściej (plan: co ok. 12 s, w akcji: co 45 s) */
let stanTrkAt = 0;
const stanExtras = (always) => { if (!always && Date.now() - stanTrkAt < 300000) return {}; stanTrkAt = Date.now(); return { tracks: [...A.members.values()].filter((m) => m.track && m.track.length).map((m) => [m.id, m.track.slice(-300)]), gaps: A.gaps || [] }; };
const stanDue = () => Date.now() - ST.pushedAt > (A.action ? 45000 : 10000);
const stanHdr = () => { if ($('hdrChips')) $('hdrChips').innerHTML = hdrChips(); };
async function stanLoad(msg) {   // wczytaj stan z konta i przeładuj aplikację
  const o = await stanPull(); if (!o) return false;
  if (o.tracks && o.tracks.length) { const k = 'akcja:' + (JSON.parse(o.data.action || 'null') || {}).id; await new Promise((res) => { const q = indexedDB.open('mesar-replay', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => { const t = q.result.transaction('kv', 'readwrite'); t.objectStore('kv').put({ tracks: o.tracks, gaps: o.gaps || [], at: Date.now() }, k); t.oncomplete = res; t.onerror = res; }; q.onerror = res; }); }
  store.set('stanRole', 'follow'); toast(msg || 'Wczytano akcję z konta — przeładowuję', 2000); setTimeout(() => location.reload(), 700); return true;
}
async function stanTake() {   // przejmij prowadzenie: najpierw najnowszy stan, potem zapis z tego urządzenia
  if (zmMode()) return zmTake();
  if (ST.cloud > ST.ver) { sessionStorage.setItem('mesar.stanTake', '1'); await stanLoad('Wczytuję najnowszy stan i przejmuję prowadzenie…'); return; }
  const r = await stanPush({ ...stanExtras(true), take: true });
  if (r.ok) { store.set('stanRole', 'lead'); toast('Prowadzisz akcję z tego urządzenia', 2500); render(true); }
  else if (r.why === 'stale') { sessionStorage.setItem('mesar.stanTake', '1'); await stanLoad('Wczytuję najnowszy stan i przejmuję prowadzenie…'); }
}
function stanConflictSheet() {
  if (stanAsked) return; stanAsked = true;
  const el = openSheet(`<div class="t17">Akcja na koncie i na tym urządzeniu</div>
    <div class="t13">Na Twoim koncie jest stan akcji zapisany z: <b>${esc(ST.label || 'innego urządzenia')}</b> (${ST.at ? new Date(ST.at).toLocaleString('pl-PL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'}). Na tym urządzeniu są dane, których na koncie nie ma.</div>
    <div class="col" style="gap:8px"><button class="btn acc" id="stLoad">Wczytaj z konta (to, co jest tutaj, przepadnie)</button><button class="btn" id="stKeep">Zostaw to, co tutaj, i prowadź stąd (nadpisze konto)</button><button class="btn small" data-x>Zdecyduję później</button></div>`, () => {});
  el.querySelector('#stLoad').onclick = () => act(async () => { el.remove(); await stanLoad(); });
  el.querySelector('#stKeep').onclick = () => act(async () => { el.remove(); const r = await stanPush({ ...stanExtras(true), take: true, force: true }); if (r.ok) { store.set('stanRole', 'lead'); toast('Stan z tego urządzenia zapisany na koncie', 2500); render(true); } });
}
let stanFirst = true;
async function stanTick() {
  if (!me.isCmd || demo.on || !stanReady() || ST.busy) return;
  /* 20.12.2026 (noc): urządzenie, które już zna rekordy konta (zmKnown), NIGDY nie wczytuje migawki. Wcześniej tuż po przeładowaniu strony
     (zanim rekordy zdążyły się uzgodnić) pierwsze sprawdzenie brało migawkę sprzed nawet minuty i nadpisywało nią stan — a potem to
     urządzenie wysyłało stare dane jako nowe zmiany: zakończona akcja wracała na wszystkich urządzeniach, kasował się też znacznik końca. */
  if (zmMode() || zmKnown()) {   // etap 2: migawka zostaje jako kopia zapasowa i nośnik śladów — zapisuje ją tylko urządzenie nadające
    stanFirst = false;
    if (zmMode() && ZM.lead && stanDirty() && Date.now() - ST.pushedAt > 60000) { ST.busy = true; try { if (!ST.key) await stanMeta(); await stanPush({ ...stanExtras(), take: true, force: true }); } catch { /* następnym razem */ } finally { ST.busy = false; } }
    return;
  }
  ST.busy = true; const first = stanFirst; stanFirst = false;
  try {
    const was = ST.lead, m = await stanMeta(), mine = m.dev === stanDev();
    if (sessionStorage.getItem('mesar.stanTake') && m.ver === ST.ver) { sessionStorage.removeItem('mesar.stanTake'); const r = await stanPush({ ...stanExtras(true), take: true }); if (r.ok) { store.set('stanRole', 'lead'); toast('Prowadzisz akcję z tego urządzenia', 2500); } }
    else if (!m.ver) { if (stanHasContent()) { const r = await stanPush(stanExtras()); if (r.ok) store.set('stanRole', 'lead'); } }
    else if (mine) { if (m.ver > ST.ver) await stanPush({ ...stanExtras(), take: true, force: true }); else if (stanDirty() && stanDue()) { const r = await stanPush(stanExtras()); if (!r.ok && r.why === 'not_lead') toast(`Prowadzenie akcji przejęło: ${ST.label || 'inne urządzenie'}. To urządzenie teraz podgląda.`, 6000); } }
    else {   // prowadzi inne urządzenie
      if (was && store.get('stanRole', '') === 'lead') { store.set('stanRole', 'follow'); if (stanDirty() && stanHasContent()) stanConflictSheet(); else toast(`Akcję prowadzi teraz: ${ST.label}. To urządzenie podgląda.`, 6000); }
      if (m.ver > ST.ver && !stanAsked) {
        const lostLead = store.get('stanRole', '') === 'lead', fresh = !store.get('stanVer', 0);
        if (fresh && stanHasContent()) stanConflictSheet();                                            // inna, lokalna akcja — pytamy
        else if (lostLead && stanDirty() && stanHasContent()) stanConflictSheet();                      // były tu niezapisane zmiany prowadzącego
        else if (first || !stanHasContent() || (!A.action && Date.now() - stanInput > 20000)) { await stanLoad(first || !stanHasContent() ? `Wczytuję akcję z konta (${ST.label})` : 'Nowsze dane z prowadzącego urządzenia — odświeżam'); return; }
      }
    }
    if (was !== ST.lead) render(true); else stanHdr();
  } catch { stanHdr(); }
  finally { ST.busy = false; }
}
setTimeout(stanTick, 1500); setInterval(stanTick, 12000);
document.addEventListener('click', (ev) => { const b = ev.target.closest && ev.target.closest('[data-stan]'); if (!b) return; if (b.dataset.stan === 'take') act(stanTake); if (b.dataset.stan === 'conflict') zmConflictSheet(); });

/* ---------- etap 2: równoczesna edycja (zmiany.js) ---------- */
let zmPoked = false, zmAt = 0, zmDefer = false, zmQn = 0, zmDraining = false, zmSheet = false;
function zmRefresh() {   // dane z innego urządzenia są już w pamięci; ekran przerysowujemy, gdy nikt akurat nie pisze w polu
  if (typing()) { zmDefer = true; return; }
  zmDefer = false; render(true);
}
addEventListener('focusout', () => { if (zmDefer) setTimeout(() => { if (zmDefer && !typing()) zmRefresh(); }, 150); });
async function zmTracks() {   // ślady z migawki (pierwsze wczytanie akcji na nowym urządzeniu)
  try { const r = await apiCall('/auth/state'); if (!r.ok || !r.body) return; const o = await stanOpen(r.key, r.body); if (!o.tracks || !o.tracks.length) return;
    const k = 'akcja:' + (store.get('action', null) || {}).id;
    await new Promise((res) => { const q = indexedDB.open('mesar-replay', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => { const t = q.result.transaction('kv', 'readwrite'); t.objectStore('kv').put({ tracks: o.tracks, gaps: o.gaps || [], at: Date.now() }, k); t.oncomplete = res; t.onerror = res; }; q.onerror = res; });
  } catch { /* bez śladów */ }
}
zmSetup({
  radio: () => !!S.connected,
  hasContent: () => stanHasContent(),
  seedOk: () => !ST.on || !ST.cloud || ST.ver >= ST.cloud,   // najpierw migawka z etapu 1, potem rekordy
  status: () => { setSeqSlot(zmMode() && ZM.devs.length > 1 ? parseInt(stanDev().slice(0, 6), 36) % 8 : null); stanHdr(); },
  applied: zmApplied,
});
/* 20.12.2026 (noc): druga karta tej samej przeglądarki pod tym samym adresem dzieli z tą kartą pamięć (localStorage), ale nie stan w pamięci.
   Bez tego karta ze starym stanem nadpisywała zmiany drugiej: zakończona akcja „wracała”, nowa akcja znikała. Zmianę z innej karty wczytujemy
   tak samo jak zmianę z innego urządzenia konta (start / koniec akcji → czyste przeładowanie tej karty). */
let tabKeys = new Set(), tabT = 0;
addEventListener('storage', (e) => {
  if (e.storageArea !== localStorage || !e.key || !e.key.startsWith('mesar.')) return;
  const k = e.key.slice(6);
  if (k === 'actEnded' && A.action && me.isCmd && !demo.on && A.action.id === endedId()) freezeState();
  if (k === 'action') { let id = 0; try { id = (JSON.parse(e.newValue || 'null') || {}).id || 0; } catch { /* nic */ }
    if (id && me.isCmd && !demo.on && id === endedId()) { store.set('action', null); return; }   // stara karta zapisała z powrotem zakończoną akcję — kasujemy ją ponownie
    if (id !== ((A.action && A.action.id) || 0) && me.isCmd && !demo.on) freezeState(); }   // od razu: ta karta nie może już zapisać starej akcji
  if (zmIsLocal(k) || /^(stan|zm|acct|account|authToken|cmdSeed|pack|bdot|wms|water|wxGrid|net)/.test(k)) return;
  tabKeys.add(k); clearTimeout(tabT);
  tabT = setTimeout(() => { const t = tabKeys; tabKeys = new Set(); if (me.isCmd && !demo.on) zmApplied(t, { first: false, tab: true }); }, 400);
});
sar.on('actionGone', () => { toast('Akcja została zakończona na innym urządzeniu albo w innej karcie — odświeżam', 2500); setTimeout(() => location.reload(), 700); });
function zmApplied(touched, info) {
    let act = store.get('action', null);
    if (act && me.isCmd && act.id === endedId()) { store.set('action', null); act = null; touched.add('action'); }   // ktoś zapisał z powrotem akcję, którą już zakończono — usuwamy ją ponownie
    const structural = (touched.has('action') && ((A.action && A.action.id) || 0) !== ((act && act.id) || 0)) || touched.has('channel');
    if (info.first || structural) {   // nowe urządzenie albo start / koniec akcji gdzie indziej: czysty start aplikacji
      if (!touched.size) { render(true); return; }
      freezeState();   // do przeładowania nic stąd nie zapisujemy (stan z pamięci jest już nieaktualny)
      toast(info.first ? 'Wczytuję akcję z konta…' : act ? `Akcja wystartowała ${info.tab ? 'w innej karcie' : 'na innym urządzeniu'} — odświeżam` : `Akcja zakończona ${info.tab ? 'w innej karcie' : 'na innym urządzeniu'} — odświeżam`, 2500);
      (info.first && act ? zmTracks() : Promise.resolve()).finally(() => setTimeout(() => location.reload(), 600));
      return;
    }
    if (touched.size) {
      for (const k of touched) { if (k.startsWith('chat:')) chatReload(); if (k.startsWith('wt:')) wtReload(); }
      if (touched.has('wywiad')) { const w = store.get('wywiad', { profile: 'demencja' }); for (const k of Object.keys(wyw)) delete wyw[k]; Object.assign(wyw, w); }
      reloadState();   // → zwykłe odświeżenie ekranu (bez przebudowy mapy)
      /* pełne przerysowanie tylko tam, gdzie zwykłe nie wystarcza: formularz wywiadu po zmianie wywiadu na innym urządzeniu */
      if (touched.has('wywiad') && dtab === 'wywiad') zmRefresh();
    }
    if (touched.has('txq') || info.leadChanged) txqDrain();
}
setTxRelay((frame) => { const q = store.get('txq', []); q.push([`${stanDev()}:${Date.now().toString(36)}:${zmQn++}`, { f: frame, at: Date.now(), from: stanDev() }]); store.set('txq', q); stanHdr(); setTimeout(zmTick, 30); });
/* urządzenie nadające wysyła polecenia odłożone przez pozostałe (najwyżej 10 min stare) */
async function txqDrain() {
  if (zmDraining || !zmMode() || !ZM.lead || demo.on || !A.action) return;
  const q = store.get('txq', []); if (!q.length) return;
  zmDraining = true; store.set('txq', []);
  const back = [];
  try {
    for (const [id, x] of q) {
      if (!x || !x.f || Date.now() - x.at > 600000) { addLog({ id: me.id, kind: 'akcja', text: 'Polecenie z innego urządzenia nie zostało nadane (czekało ponad 10 min)' }); continue; }
      try { await txRelayed(x.f); await new Promise((r) => setTimeout(r, 400)); } catch { back.push([id, x]); }
    }
  } finally { if (back.length) store.set('txq', [...back, ...store.get('txq', [])]); zmDraining = false; stanHdr(); }
}
async function zmTake() {
  bumpSeq(1000);   // licznik ramek ponad poprzednie urządzenie — ratownicy nie odrzucą nowych ramek jako powtórek
  const r = await zmSync({ take: true }); if (!r) throw new Error(ZM.err || 'Brak połączenia z kontem');
  if (ZM.lead) txqDrain(); stanHdr();
}
function zmConflictSheet() {
  if (zmSheet) return; zmSheet = true;
  const el = openSheet(`<div class="t17">Akcja na koncie i na tym urządzeniu</div>
    <div class="t13">Na Twoim koncie jest już akcja z innego urządzenia (nadaje: <b>${esc(ZM.leadLabel || '—')}</b>). Na tym urządzeniu są inne dane — nie da się ich połączyć automatycznie.</div>
    <div class="col" style="gap:8px"><button class="btn acc" id="zmLoad">Wczytaj z konta (to, co jest tutaj, przepadnie)</button><button class="btn" id="zmKeep">Zostaw to, co tutaj (zastąpi konto na wszystkich urządzeniach)</button><button class="btn small" data-x>Zdecyduję później</button></div>`, () => { zmSheet = false; });
  el.querySelector('#zmLoad').onclick = () => act(async () => { el.remove(); zmSheet = false; await zmSync({ mode: 'adopt' }); });
  el.querySelector('#zmKeep').onclick = () => act(async () => { el.remove(); zmSheet = false; bumpSeq(1000); const r = await zmSync({ mode: 'reset' }); if (r) { toast('Stan z tego urządzenia jest teraz na koncie', 2500); render(true); } });
}
async function zmTick() {
  if (!me.isCmd || demo.on || ZM.busy) return;
  const dirty = zmKnown() && !ZM.conflict && zmDirty();
  if (dirty) zmNote();   // czas zmiany zapamiętany także bez sieci
  if (!zmReady()) { if (ZM.on && !ZM.err) { ZM.err = 'brak sieci'; stanHdr(); } return; }
  if (stanFirst && stanReady()) return;   // pierwsze uzgodnienie migawki (etap 1) jeszcze trwa
  if (ZM.conflict) { if (!zmSheet && !stanAsked) zmConflictSheet(); return; }
  const due = Date.now() - zmAt > (!wUzyciu() ? 120000 : zmLiveOn() ? 30000 : (BZ.baza && !BZ.zdalny) ? 5000 : 8000);   // 21.12.2026: z kanałem na żywo zmiany przychodzą od razu — okresowe uzgodnienie tylko jako zabezpieczenie
  if (!dirty && !zmPoked && !due) return;
  zmPoked = false; zmAt = Date.now();
  const r = await zmSync();
  if (!r) { stanHdr(); return; }
  if (r.conflict) { zmConflictSheet(); stanHdr(); return; }
  if (r.sent) zmPoke();
  zmLive(netUrl(), () => { zmPoked = true; setTimeout(zmTick, 120); setTimeout(() => { zmPoked = true; zmTick(); }, 2600); }).catch(() => {});   // drugi raz: zmiana idąca przez serwer bazy dociera do chmury z opóźnieniem lustra
  if (zmMode() && ZM.lead) txqDrain();
  stanHdr();
}
setInterval(zmTick, 2000);
sar.on('change', () => { if (zmMode()) setTimeout(zmTick, 400); });
function hdrChips() {
  const radio = demo.on ? `<span class="chip acc">${demo.ex ? 'ĆWICZENIE' : 'DEMO'}</span>` : S.connected ? `<span class="chip ${S.channelOk ? 'ok' : 'warn'}"><span class="d"></span>${esc(radioName())} · ${S.channelOk ? 'kanał OK' : 'brak kanału'}</span>` : '<span class="chip bad"><span class="d"></span>Radio rozłączone</span>';
  const noise = S.connected && C.noise != null ? `<span class="chip">Szum ${noiseTxt()}</span>` : '';
  const dchip = DR.state === 'on' ? `<span class="chip ${activeDrones(30e3).length ? 'ok' : ''}"><span class="d"></span>BSP · ${activeDrones(30e3).length}</span>` : '';
  const inet = netEnabled() ? `<span class="chip ${NS.state === 'on' ? 'ok' : 'warn'}"><span class="d"></span>${NS.state === 'on' ? 'Internet' + (NS.peers ? ' · ' + NS.peers : '') : 'Internet —'}</span>` : '';
  if (LK() && !PH()) return `${stanChip()}${planChip()}${dchip}${noise}${demo.on ? radio : ''}`;   // 15.12.2026: radio i internet są kropkami przy nazwie akcji
  return `${stanChip()}${planChip()}${dchip}${noise}${inet}${radio}`;
}
const RIC = { cel: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>', hide: '<path d="M14 6l-6 6 6 6"/>', show: '<path d="M10 6l6 6-6 6"/>', sek: '<path d="M4 7l8-3 8 4-2 10-9 2z"/>', trop: '<path d="M4 19c4-1 3-6 7-7s4-6 9-7"/><circle cx="4" cy="19" r="1.5"/><circle cx="20" cy="5" r="1.5"/>', pok: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 14l6-6M9 20 20 9M4 20l3-3"/>', lud: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2 0 4 1.5 4 4"/>', log: '<path d="M5 4h14v16H5zM9 9h6M9 13h6M9 17h3"/>' };
const RAIL = [['plan', 'Plan', '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>'], ['mapa', 'Zespoły', RIC.lud], ['sektory', 'Sektory', RIC.sek], ['znaleziska', 'Tropy', RIC.trop], ['pokrycie', 'Pokrycie', RIC.pok], ['cele', 'Cele', RIC.cel], ['bsp', 'BSP', '<path d="M12 10v4M8 12h8M5 7a2 2 0 1 0 0 .1M19 7a2 2 0 1 0 0 .1M5 17a2 2 0 1 0 0 .1M19 17a2 2 0 1 0 0 .1M7 8.5l3 2.5M17 8.5l-3 2.5M7 15.5l3-2.5M17 15.5l-3-2.5"/>'], ['teren', 'Teren', '<path d="M3 19l6-10 4 6 3-4 5 8z"/>'], ['pogoda', 'Pogoda', '<path d="M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 18z"/>']];
const railN = (k) => (k === 'dziennik' ? logUnacked() : k === 'znaleziska' ? clues().length : k === 'sektory' ? A.sectors.size : 0);
const rail = () => `<nav class="rail" aria-label="Tryby mapy">${RAIL.map(([k, n, ic]) => `<button data-go="${k}" class="${dtab === k ? 'on' : ''}">${svg(ic)}<span>${n}</span><span class="badge q ${railN(k) ? '' : 'hidden'}" data-railb="${k}">${railN(k)}</span></button>`).join('')}</nav>`;
const panelHid = () => store.get('panelHid', false);
const onemapCls = () => `dbody onemap${panelHid() ? ' phid' : ''}`;
/* jeden pasek narzędzi nad mapą we wszystkich panelach; narzędzie należące do innego panelu samo go otwiera */
function mapToolsInner() {
  const b = (to, t, on = false, key = '') => `<button class="btn small ${on ? 'on' : ''}" data-mt="${to}">${key && keysOn() ? `<kbd>${key}</kbd>` : ''}${t}</button>`;
  return b('sektory:drawBtn', drawPts ? `Rysuję… ${drawPts.length}/${SEC_MAX}` : 'Nowy sektor', !!drawPts, 'N') + (drawPts && drawPts.length ? b('sektory:undoBtn', 'Cofnij punkt') : '')
    + (drawPts ? '' : b('sektory:lineBtn', linePts ? 'Rysuję linię…' : 'Pas wzdłuż linii', !!linePts)) + (linePts && linePts.length ? b('sektory:lineUndo', 'Cofnij punkt') : '')
    + (drawPts || linePts || areaPts ? `<button class="btn small ${snapOn() ? 'on' : ''}" id="snapBtn" title="Punkt kliknięty do 22 px od narożnika lub boku sektora, drogi, ścieżki, cieku, grzbietu albo granicy wydzielenia trafia dokładnie na nią. Kropkowane linie na mapie pokazują, do czego przyciąga.">Przyciąganie: ${snapOn() ? 'wł.' + (snapLast ? ' · ' + SNAP_NAME[snapLast] : '') + (snapBusy ? ' · wczytuję…' : snapWays ? ` · ${snapInfo()}` : '') : 'wył.'}</button>` : '')
    + b('mapa:ptBtn', pointMode ? 'Dotknij mapy…' : 'Punkt', pointMode) + b('znaleziska:tropBtn', tropMode ? 'Dotknij mapy…' : 'Trop', tropMode) + b('cele:celAddBtn', celAdd ? 'Dotknij mapy…' : 'Cel', celAdd)
    + b('mapa:measBtn', 'Pomiar', !!measPts, 'P') + b('mapa:osmBtn', 'Obiekty OSM' + (OS.on && OS.list.length ? ' · ' + OS.list.length : ''), OS.on && OS.list.length > 0)
    + (wyw.lkp ? b('mapa:ringsBtn', 'Kręgi', store.get('ringsOn', true)) : '') + b('mapa:printBtn', 'Drukuj') + (A.action && RP.on ? b('mapa:rpBtn', 'Odtwarzanie', true) : '');
}
function windChip() {
  const st = (lastConditions() || {}).station; if (!st || st.wind == null || st.dir == null) return '';
  const to = (st.dir + 180) % 360;   // IMGW podaje, SKĄD wieje; strzałka pokazuje, DOKĄD niesie zapach
  return `<div class="windchip" title="Kierunek, w którym wiatr niesie zapach (ważne dla psów i drona)"><svg width="26" height="26" viewBox="-13 -13 26 26" style="transform:rotate(${to}deg)" aria-hidden="true"><path d="M0 9V-8M0 -9l-5 6M0 -9l5 6" fill="none" stroke="${MK.halo}" stroke-width="5" stroke-linecap="round"/><path d="M0 9V-8M0 -9l-5 6M0 -9l5 6" fill="none" stroke="${MK.bl}" stroke-width="2.4" stroke-linecap="round"/></svg><span>wiatr ${Math.round(st.wind * 3.6)} km/h → ${dirName(to) || ''}</span></div>`;
}
const mapTools = () => `<button id="railHide" class="phandle" aria-label="${panelHid() ? 'Pokaż panel' : 'Schowaj panel'}" title="${panelHid() ? 'Pokaż panel' : 'Schowaj panel'}">${svg(panelHid() ? RIC.show : RIC.hide)}</button><div class="mtools ${mtActive() ? 'act' : ''}" id="mtools">${mapToolsInner()}</div>${mapSide()}${tlBar()}${windChip()}
  <button class="btn small phonly phtoolsbtn" id="phToolsBtn">☰ Narzędzia</button><button class="btn small phonly phfullbtn" id="phFullBtn">⤢ Pełna mapa</button>
  <button class="btn small phonly phzwin" id="phZwin">⤡ Zwiń</button><div class="phonly phstat" id="phStat">${phStatHtml()}</div>`;
/* ---------- telefon dowódcy (< 900 px, makieta K1): na mapie tylko „Narzędzia”, warstwy, kompas i przybliżanie; reszta w menu od dołu;
 * „Pełna mapa” chowa listy pod mapą. Przyciski z menu klikają te same (ukryte) przyciski paska narzędzi — jedna logika dla obu układów. */
const PH = () => me.isCmd && innerWidth < 900;
/* wygląd „lekki” (8.12.2026, makieta docs/makiety/lekki/A): jedna listwa 48 px z nazwą akcji, menu i przyciskami — dowódca na szerokim ekranie */
const LK = () => me.isCmd && innerWidth >= 1440;
let lkWas = null; addEventListener('resize', () => { if (!PH() && LK() !== lkWas && typeof render === 'function') render(true); else if (lkWas) lkFit(); });
// Lekki pasek: zakładki na środku ekranu; gdy prawa strona się nie mieści, chowamy kafelki stanu.
function lkFit() {
  const h = document.querySelector('.dhead.lk'); if (!h) return;
  const t = h.querySelector('.dtabs'), r = h.querySelector('.lkr'); if (!t || !r) return;
  const pills = [...h.querySelectorAll('.stbar > span')]; pills.forEach((x) => { x.hidden = false; });
  const half = (h.clientWidth - t.offsetWidth) / 2 - 32;
  for (const x of pills) { if (r.scrollWidth <= half) break; x.hidden = true; }   // od lewej: czas akcji (jest też obok nazwy na mapie), zachód, pogoda, w terenie
}
let phFull = false;
const mtActive = () => !!(drawPts || linePts || measPts || pointMode || tropMode || celAdd || areaPts);
function phStatHtml() {
  const n = A.action ? attnItems().length : 0, inField = membersList().filter((m) => m.id !== 0 && m.lat != null).length;
  return `<span style="color:${n ? 'var(--sos)' : 'var(--ok)'}">●</span> Wymaga uwagi: ${n} · ${inField} w terenie · ${A.sectors.size} sekt.`;
}
function phSheet(title, groups) {
  phShClose();
  const sh = document.createElement('div'); sh.id = 'phSheet'; sh.className = 'phsheet';
  sh.innerHTML = `<div class="phsheetbox" role="dialog" aria-label="${esc(title)}"><div class="grab"></div><div class="row between"><b style="font-size:17px">${esc(title)}</b><button class="ibtn" id="phX" aria-label="Zamknij">✕</button></div>
    ${groups.filter((g) => g[1].length).map(([h, items]) => `<div class="sec">${esc(h)}</div><div class="row" style="flex-wrap:wrap;gap:8px">${items.map((it, i) => `<button class="btn small ${it.on ? 'on' : ''}" data-phi="${h}|${i}">${esc(it.t)}</button>`).join('')}</div>`).join('')}</div>`;
  document.body.appendChild(sh);
  sh.onclick = (e) => { if (e.target === sh) phShClose(); };
  sh.querySelector('#phX').onclick = phShClose;
  sh.querySelectorAll('[data-phi]').forEach((b) => (b.onclick = () => { const [h, i] = b.dataset.phi.split('|'), it = groups.find((g) => g[0] === h)[1][+i]; phShClose(); setTimeout(it.go, 30); }));
}
function phShClose() { const x = $('phSheet'); if (x) x.remove(); }
const phClick = (sel) => () => app.querySelector(sel)?.click();
function phTools() {
  const mt = (k, t) => { const b = app.querySelector(`[data-mt="${k}"]`); return b ? { t, on: b.classList.contains('on'), go: phClick(`[data-mt="${k}"]`) } : null; };
  const ms = (k, t, on) => (app.querySelector(`[data-ms="${k}"]`) ? { t, on: !!on, go: phClick(`[data-ms="${k}"]`) } : null);
  phSheet('Narzędzia', [
    ['Narzędzia rysowania', [mt('sektory:drawBtn', 'Nowy sektor'), mt('sektory:lineBtn', 'Pas wzdłuż linii'), mt('mapa:ptBtn', 'Punkt'), mt('znaleziska:tropBtn', 'Trop'), mt('cele:celAddBtn', 'Cel'), mt('mapa:measBtn', 'Pomiar')].filter(Boolean)],
    ['Mapa', [mt('mapa:ringsBtn', 'Kręgi'), mt('mapa:osmBtn', 'Obiekty OSM'), ms('szuk', 'Szukaj adresu'), ms('vis', 'Co widać'), ms('leg', 'Legenda'), ms('foto', 'Zdjęcia z terenu'), mt('mapa:printBtn', 'Drukuj')].filter(Boolean)],
    ['Widok', [ms('d3', '3D (teren i budynki)', map && map.is3D && map.is3D()), ms('fit', 'Dopasuj do akcji'), $('tlBtn') ? { t: 'Oś czasu', go: phClick('#tlBtn') } : null, mt('mapa:rpBtn', 'Odtwarzanie')].filter(Boolean)],
  ]);
}
function phMore() {
  const it = (sel, t) => (app.querySelector(sel) ? { t, go: phClick(sel) } : null);
  phSheet('Więcej', [
    ['Akcja', [it('[data-chat]', 'Czat')].filter(Boolean)],
    ['Aplikacja', [it('[data-themetg]', curTheme() === 'dzien' ? 'Tryb nocny' : 'Tryb dzienny'), it('.dhead [data-go="ustawienia"]', 'Ustawienia')].filter(Boolean)],
  ]);
  const box = $('phSheet')?.querySelector('.phsheetbox'); if (box) box.insertAdjacentHTML('beforeend', `<div class="sec">Stan</div><div class="row" style="flex-wrap:wrap;gap:6px">${hdrChips()}</div>`);
}
function phSetFull(on) { phFull = on; document.body.classList.toggle('phfull', PH() && on); if (map) setTimeout(() => map.invalidateSize(), 60); }
function bindTools() {
  if ($('phToolsBtn')) $('phToolsBtn').onclick = phTools;
  if ($('phFullBtn')) $('phFullBtn').onclick = () => phSetFull(true);
  if ($('phZwin')) $('phZwin').onclick = () => phSetFull(false);
  if ($('snapBtn')) $('snapBtn').onclick = () => { store.set('snapOn', !snapOn()); snapKey = ''; updateMap(); };
  app.querySelectorAll('[data-mt]').forEach((b) => (b.onclick = () => {
    const [mode, id] = b.dataset.mt.split(':'), run = () => { $(id)?.click(); setTimeout(() => { if ($('mtools')) { $('mtools').innerHTML = mapToolsInner(); $('mtools').classList.toggle('act', mtActive()); bindTools(); } }, 80); };
    if (dtab !== mode) { go(mode); setTimeout(run, 80); } else run();
  }));
}
/* pasek stanu akcji w górnym menu: czas, zachód słońca, pogoda, siły */
function statusPills() {
  const a = A.action, c = wxPoint(), out = [];
  if (a && !LK()) out.push(`czas akcji <b data-clock="${a.startedAt}">${fmtClock(Date.now() - a.startedAt)}</b>`);
  if (c) { const noon = new Date(); noon.setHours(12, 0, 0, 0); const sun = sunInfo(c.lat, c.lon, noon), raw = sun && sun.set ? sun.set - Date.now() : null, left = raw != null && raw > 12 * 3600e3 && new Date().getHours() >= 12 ? -1 : raw;   // wieczorem obliczenie potrafi wskazać jutrzejszy zachód
    if (left != null) out.push(left > 0 ? `zachód ${hhmm(sun.set)} · za <b class="${left < 3600e3 ? 'warn' : ''}">${fmtClock(left).slice(0, 5)}</b>` : '<b class="warn">po zachodzie</b>'); }
  const st = (lastConditions() || {}).station;
  if (st && st.temp != null) out.push(`${st.wind != null ? `wiatr ${Math.round(st.wind * 3.6)} km/h ${dirName(st.dir) || ''} · ` : ''}${Math.round(st.temp)}°C`);
  if (a) { const n = membersList().filter((m) => m.id !== 0 && m.heard).length; out.push(`<b class="ok">${n}</b> w terenie · ${A.teams.size} zesp.`); }
  return out.length ? `<span class="stbar">${out.map((x) => `<span>${x}</span>`).join('')}</span>` : '';
}
function updRail() { document.querySelectorAll('[data-railb]').forEach((b) => { const n = railN(b.dataset.railb); b.textContent = n; b.classList.toggle('hidden', !n); }); }
const visChk = (k) => `<label class="vischk"><input type="checkbox" data-visq="${k}" ${visOn(k) ? 'checked' : ''}> na mapie</label>`;
Object.assign(RIC, { szuk: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>', oko: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', druk: '<path d="M7 8V3h10v5M7 17H4v-7h16v7h-3M7 14h10v7H7z"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', play: '<path d="M8 5l11 7-11 7z"/>' });
let sidePop = '';   // '' | 'vis' | 'szuk'
function mapSide() {
  const ib = (k, ic, t) => `<button data-ms="${k}" class="${sidePop === k ? 'on' : ''}" aria-label="${t}" title="${t}">${svg(ic)}</button>`;
  const pop = sidePop === 'vis' ? `<div class="mspop"><div class="sec">Co widać na mapie</div>${VIS.map(([k, n]) => `<label class="vischk" style="font-size:13px"><input type="checkbox" data-visq="${k}" ${visOn(k) ? 'checked' : ''}> ${n}</label>`).join('')}</div>`
    : sidePop === 'leg' ? `<div class="mspop legpop"><div class="sec">Legenda</div>${[
      [`<rect x="-9" y="-9" width="18" height="18" fill="${MK.cy}" transform="rotate(45)"/>`, 'Zespół — kolor zespołu, liczba osób w środku (kształt: rodzaj zespołu)'], [`<rect x="-15" y="-10" width="30" height="20" rx="3" fill="${MK.cy}"/><path d="M-7 -5v10M0 -5v10M7 -5v10" stroke="#000" stroke-width="2.5"/>`, 'Tyraliera'], [`<circle r="12" fill="${MK.am}"/>`, 'Zespół z psem (T tropiący, R rewirowy)'], [`<path d="M-9 -9L9 9M9 -9L-9 9" stroke="${MK.am}" stroke-width="3"/><circle cx="-10" cy="-10" r="5" fill="none" stroke="${MK.am}" stroke-width="2"/><circle cx="10" cy="-10" r="5" fill="none" stroke="${MK.am}" stroke-width="2"/><circle cx="-10" cy="10" r="5" fill="none" stroke="${MK.am}" stroke-width="2"/><circle cx="10" cy="10" r="5" fill="none" stroke="${MK.am}" stroke-width="2"/>`, 'Dron'], [`<rect x="-15" y="-9" width="30" height="18" rx="6" fill="${MK.bl}"/>`, 'Pojazd terenowy'],
      [`<circle r="13" fill="none" stroke="${MK.cy}" stroke-width="2.5"/>`, 'Pakiet świeży'], [`<circle r="13" fill="none" stroke="${MK.am}" stroke-width="2.5" stroke-dasharray="5 4"/>`, `Cisza ${rules().lateMin}–${watchMin()} min`], [`<circle class="mkpulse" r="13" fill="none" stroke="${MK.rd}" stroke-width="2.5"/>`, `Brak łączności ponad ${watchMin()} min, SOS albo bateria poniżej ${rules().lowBat}%`],
      [`<circle r="11" fill="none" stroke="${MK.mg}" stroke-width="2.5"/><path d="M-16 0h32M0 -16v32" stroke="${MK.mg}" stroke-width="1.5"/>`, 'Ostatnie znane miejsce i kręgi'], [`<path d="M0 15C-8 4-11 0-11-5a11 11 0 0 1 22 0c0 5-3 9-11 20z" fill="${MK.am}"/>`, 'Trop (biała kropka = zdjęcie)'], [`<polygon points="0,-15 4,-6 14,-6 6,1 9,12 0,6 -9,12 -6,1 -14,-6 -4,-6" fill="${MK.mg}"/>`, 'Odnalezienie'],
      [`<rect x="-15" y="-8" width="30" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="6 6"/>`, 'Sektor do przeszukania'], [`<rect x="-15" y="-8" width="30" height="16" fill="rgba(255,171,0,.15)" stroke="${MK.am}" stroke-width="2.5"/>`, 'Sektor w trakcie'], [`<rect x="-15" y="-8" width="30" height="16" fill="rgba(0,230,118,.18)" stroke="${MK.gr}" stroke-width="2"/>`, 'Sektor przeszukany'], [`<rect x="-15" y="-8" width="30" height="16" fill="rgba(255,23,68,.18)" stroke="${MK.rd}" stroke-width="2.5" stroke-dasharray="10 4"/>`, 'Sektor do ponownego'],
      [`<path d="M0 -12l13 22h-26z" fill="${MK.rd}"/>`, 'Zagrożenie'], [`<rect x="-10" y="-10" width="20" height="20" rx="3" fill="${MK.bl}"/>`, 'Punkt: PZ zbiórka, H lądowisko, B budynek'], [`<path d="M-14 6L12 -6M12 -6l-7 0M12 -6l-3 6" fill="none" stroke="${MK.bl}" stroke-width="2.4"/>`, 'Wiatr: dokąd niesie zapach'],
      [`<path d="M-16 0h32" stroke="${MK.cy}" stroke-width="14" opacity=".25"/><path d="M-16 0h32" stroke="${MK.cy}" stroke-width="2.5"/>`, 'Ślad i bufor pokrycia'],
    ].map(([g, t]) => `<div class="legrow"><svg width="40" height="36" viewBox="-20 -18 40 36" aria-hidden="true">${g}</svg><span>${t}</span></div>`).join('')}</div>`
    : sidePop === 'szuk' ? '<div class="mspop"><div class="sec">Szukaj na mapie</div><div class="row"><input id="msQ" placeholder="adres, współrzędne albo 197d" aria-label="Adres, współrzędne albo adres leśny"><button class="btn small acc" id="msGo">Pokaż</button></div><div id="msRes" class="t12 muted">Współrzędne (DD, DMS, UTM, MGRS) i adres leśny (np. 197d) działają bez internetu.</div></div>' : '';
  return `<div class="mside"><div class="grp">${ib('szuk', RIC.szuk, 'Szukaj adresu lub współrzędnych')}${ib('vis', RIC.oko, 'Co widać na mapie')}${ib('fit', RIC.fit, 'Dopasuj do całej akcji (F)')}${ib('druk', RIC.druk, 'Drukuj mapę')}${ib('foto', '<rect x="3" y="6" width="18" height="13" rx="2"/><circle cx="12" cy="12.5" r="3.5"/><path d="M8 6l1.5-2h5L16 6"/>', 'Zdjęcia z terenu')}${ib('leg', '<path d="M5 6h2M5 12h2M5 18h2M11 6h8M11 12h8M11 18h8"/>', 'Legenda symboli')}</div>${GL_MAP ? `<div class="grp">${me.isCmd ? ib('d3', '<text x="12" y="16" text-anchor="middle" font-size="11" font-weight="800" fill="currentColor" stroke="none">3D</text>', 'Widok 3D: teren i budynki (pochylenie: prawy przycisk albo dwa palce)').replace('class="', `class="${map && map.is3D && map.is3D() ? 'on ' : ''}`) : ''}${ib('north', '<g id="northIc" style="transform-origin:12px 12px;transform:rotate(${map && map.getBearing ? -map.getBearing() : 0}deg)"><path d="M12 3l4.5 9h-9z" fill="currentColor" stroke="none"/><path d="M12 21l-4.5-9h9z"/></g>', 'Północ u góry (obróć mapę prawym przyciskiem albo dwoma palcami)')}</div>` : ''}<div class="grp">${ib('in', RIC.plus, 'Przybliż')}${ib('out', RIC.minus, 'Oddal')}</div></div>${pop}`;
}
async function mapSearch() {
  const q = ($('msQ') || {}).value || '', res = $('msRes'); if (!q.trim() || !map) return;
  const show = (lat, lon, name) => { map.setView([lat, lon], Math.max(map.getZoom(), 16)); map.openPopup(L.popup().setLatLng([lat, lon]).setContent(`<b>${esc(name)}</b><br>${esc(ll(lat, lon))}`)); };
  const c = parseCoords(q); if (c) return show(c.lat, c.lon, 'Współrzędne');
  if (parseForestQuery(q) && await forestSearch(q, res)) return;   // „197d” — adres leśny (8.12.2026)
  if (res) res.textContent = 'Szukam adresu…';
  const m = map.getCenter(), list = await addrSearch(q, { lat: m.lat, lon: m.lng });
  if (!list.length) { if (res) res.textContent = navigator.onLine === false ? 'Bez internetu szukam w adresach pobranych dla okolicy remizy i akcji — tu nic nie znalazłem.' : 'Nie znalazłem takiego adresu.'; return; }
  if (res) { res.innerHTML = addrList(list, 'msi'); res.querySelectorAll('[data-msi]').forEach((b) => (b.onclick = () => { const x = list[+b.dataset.msi]; show(x.lat, x.lon, x.label); })); }
}
function bindSide() {
  app.querySelectorAll('[data-ms]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.ms;
    if (k === 'in') return map && map.zoomIn(); if (k === 'out') return map && map.zoomOut();
    if (k === 'north') return map && map.resetNorth && map.resetNorth();
    if (k === 'd3') { if (!map || !map.set3D || !me.isCmd) return; const on = !map.is3D(); store.set('gl3d', on); map.set3D(on); b.classList.toggle('on', on); return; }
    if (k === 'fit') { fittedAll = -1; return fitAll(); }
    if (k === 'druk') return app.querySelector('[data-mt="mapa:printBtn"]')?.click();
    if (k === 'foto') return phWin.open ? phClose() : phOpen();
    sidePop = sidePop === k ? '' : k; render(true); if (sidePop === 'szuk') setTimeout(() => $('msQ')?.focus(), 60);
  }));
  if ($('tlBtn')) $('tlBtn').onclick = () => { tlOpen = !tlOpen; render(true); };
  if ($('msGo')) { $('msGo').onclick = mapSearch; $('msQ').onkeydown = (e) => { if (e.key === 'Enter') mapSearch(); }; }
}
/* ---------- okno „Zdjęcia z terenu”: pływa nad mapą, otwiera się samo przy nowym zdjęciu (dowódca, ekran od 900 px) ----------
   Okno jest poza #app, więc przebudowa ekranu go nie zamyka. Zdjęcie przychodzi internetem (photos.js); radio niesie tylko trop. */
const phWin = { open: false, key: null, min: false };
const phList = () => clues().filter((e) => hasPhoto(clueKey(e))).sort((a, b) => b.ts - a.ts);
function phOpen(key) {
  const l = phList(); phWin.key = key || (l[0] ? clueKey(l[0]) : null); phWin.open = true; phWin.min = false; phRender();
}
function phClose() { phWin.open = false; const el = $('phWin'); if (el) el.remove(); }
function phRender() {
  let el = $('phWin');
  if (!phWin.open || !me.isCmd) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'phWin'; el.className = 'phwin'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Zdjęcia z terenu'); document.body.appendChild(el); }
  const l = phList(), i = Math.max(0, l.findIndex((e) => clueKey(e) === phWin.key)), e = l[i];
  if (e) phWin.key = clueKey(e);
  el.classList.toggle('min', phWin.min);
  el.innerHTML = `<div class="phhead"><b>Zdjęcia z terenu${l.length ? ' · ' + (i + 1) + '/' + l.length : ''}</b><span class="row" style="gap:4px"><button class="pwb-b" data-ph="min" aria-label="${phWin.min ? 'Rozwiń' : 'Zwiń'}">${phWin.min ? '▴' : '▾'}</button><button class="pwb-b" data-ph="x" aria-label="Zamknij">✕</button></span></div>
    ${phWin.min ? '' : e ? `<img class="phimg" src="${photoSync(clueKey(e))}" alt="${esc(e.text)}">
    <div class="phcap"><b>${esc(e.text)}</b><span>${hhmm(e.ts)} · ${esc(label(e.id))}${e.lat != null ? ' · ' + esc(ll(e.lat, e.lon)) : ''}</span></div>
    <div class="row" style="gap:6px;padding:0 10px 10px">${l.length > 1 ? '<button class="btn small" data-ph="prev" aria-label="Nowsze">‹</button><button class="btn small" data-ph="next" aria-label="Starsze">›</button>' : ''}${e.lat != null ? '<button class="btn small acc" data-ph="show">Pokaż na mapie</button>' : ''}<button class="btn small" data-ph="clue">Otwórz trop</button></div>`
    : '<div class="t13 muted" style="padding:14px">Nie ma jeszcze zdjęć. Ratownik dodaje zdjęcie do tropu w aplikacji; idzie internetem.</div>'}`;
  el.querySelectorAll('[data-ph]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.ph;
    if (k === 'x') return phClose();
    if (k === 'min') { phWin.min = !phWin.min; return phRender(); }
    if (k === 'prev' || k === 'next') { const j = (i + (k === 'next' ? 1 : -1) + l.length) % l.length; phWin.key = clueKey(l[j]); return phRender(); }
    if (k === 'show' && e) { if (!MAPTABS.includes(dtab)) go('@mapa'); setTimeout(() => map && map.setView([e.lat, e.lon], Math.max(map.getZoom(), 17)), 80); }
    if (k === 'clue' && e) { clueSel = clueKey(e); go('znaleziska'); }
  }));
}
photos.on('change', (key) => { if (!me.isCmd || innerWidth < 900) return; if (store.get('phAuto', true) && key && clues().some((e) => clueKey(e) === key)) phOpen(key); else if (phWin.open) phRender(); });

/* oś czasu akcji na dole mapy: start → teraz, znaczniki SOS; ▶ włącza odtwarzanie */
let tlOpen = false;
function tlBar() {
  const a = A.action; if (!a || RP.on) return '';
  if (!tlOpen) return '<button class="btn small tlbtn" id="tlBtn">Oś czasu</button>';
  const t0 = a.startedAt, span = Math.max(1, Date.now() - t0), sos = A.log.filter((e) => e.kind === 'sos' && e.text === 'SOS' && e.ts >= t0);
  return `<div class="tlbar"><button class="tlplay" data-mt="mapa:rpBtn" aria-label="Odtwórz przebieg akcji" title="Odtwórz przebieg akcji">${svg(RIC.play)}</button><div class="col" style="gap:0"><span class="tll">OŚ CZASU AKCJI</span><b class="t12">na żywo</b></div><span class="t12 muted">${hhmm(t0)}</span>
    <div class="tlline">${sos.map((e) => `<i style="left:${Math.min(100, ((e.ts - t0) / span) * 100).toFixed(1)}%" title="SOS ${esc(label(e.id))} ${hhmm(e.ts)}"></i>`).join('')}</div><span class="t12 muted">teraz</span>${sos.length ? `<span class="chip bad" style="font-size:12px">${hhmm(sos[sos.length - 1].ts)} SOS ${esc(label(sos[sos.length - 1].id))}</span>` : ''}<button id="tlBtn" aria-label="Schowaj oś czasu" style="background:none;border:0;color:var(--muted);min-width:36px;min-height:36px;font-size:16px">✕</button></div>`;
}
const layersBtn = () => `<div style="position:absolute;right:12px;top:12px;z-index:601"><button class="ibtn" data-layers aria-label="Warstwy mapy">${svg(IC.layers)}</button></div>`;
/* nagłówek (15.12.2026, makieta „nowy nagłówek”, wariant A): logo MeSAR, numer i nazwa akcji, czas akcji, kropki radio / internet */
function nextActNo() {   // rok / kolejna akcja w tym roku (licznik w tym laptopie)
  const y = new Date().getFullYear(), c = store.get('actNo', null), n = c && c.y === y ? (c.n || 0) + 1 : 1;
  store.set('actNo', { y, n }); return `${y}/${n}`;
}
const mLogo = (sm) => `<span class="mlogo${sm ? ' sm' : ''}" aria-label="MeSAR">Me<b>SAR</b></span>`;
function cmdLink() {   // stan łączności dowódcy: radio USB / kanał, serwer internetowy
  if (demo.on) return { radio: 'ok', net: 'ok' };
  const radio = !S.connected ? 'bad' : S.channelOk ? 'ok' : 'warn';
  const net = !netEnabled() ? 'off' : NS.state === 'on' ? 'ok' : NS.state === 'connecting' ? 'warn' : 'bad';
  return { radio, net };
}
function lkDots(short = false) {
  const L = me.isCmd ? cmdLink() : linkState(), t = { ok: 'jest', warn: 'słabo', bad: 'brak', off: 'wyłączone' };
  return `<span class="lk ${L.radio}" title="Radio: ${t[L.radio]}"><span class="d"></span>${short ? 'R' : 'Radio'}</span><span class="lk ${L.net}" title="Internet: ${t[L.net]}"><span class="d"></span>${short ? 'I' : 'Internet'}</span>`;
}
const actNoTxt = (act) => (act && act.no ? 'Akcja ' + esc(act.no) : 'Akcja');
function dHeader() {
  const act = A.action;
  const sub = dtab === 'mapa' && act ? `<span data-clock="${act.startedAt}">${fmtClock(Date.now() - act.startedAt)}</span> · ${S.self?.sf ? 'SF' + S.self.sf : 'SF6'} · ${esc(channelCfg().name)} · tryb akcji` : act && dtab !== 'wywiad' ? DSUB[dtab] || '' : DSUB[dtab] || 'brak akcji';
  const name = `<h1>${act ? `<button class="actname" id="actRename" title="Zmień nazwę akcji" aria-label="Zmień nazwę akcji: ${esc(act.name)}">${esc(act.name)} <span aria-hidden="true">✎</span></button>` : '[Nazwa akcji]'}</h1>`;
  const tabs = DTABS.map(([k, n]) => `<button data-go="${k}" class="${dtab === k || (k === '@mapa' && MAPTABS.includes(dtab) && dtab !== 'plan') ? 'on' : ''}">${n}${k === 'dziennik' ? ` <span class="badge ${logUnacked() ? '' : 'hidden'}" data-railb="dziennik">${logUnacked()}</span>` : ''}</button>`).join('');
  const keys = innerWidth >= 900 && keysOn() ? '<button class="ibtn" id="keysBtn" aria-label="Skróty klawiszowe" title="Skróty klawiszowe (?)" style="font-weight:800;font-size:18px">?</button>' : '';
  const tail = `${pHead() ? `<button class="btn small ${pEdit ? 'acc' : ''}" id="pEditBtn" style="min-height:44px">${pEdit ? 'Gotowe' : LK() && innerWidth < 1700 ? 'Układ' : 'Edytuj układ'}</button>` : ''}${PH() && deskView() ? '<button class="btn small acc" id="phViewBtn" style="min-height:44px">Widok telefonu</button>' : ''}`;
  if (LK()) {   // jedna listwa: nazwa · menu · stan i przyciski
    const l2 = act ? `<span data-clock="${act.startedAt}">${fmtClock(Date.now() - act.startedAt)}</span> w akcji ·<span class="lkdots" data-lkdots>${lkDots()}</span>` : `<span>${esc(DSUB[dtab] || 'brak akcji')}</span><span class="lkdots" data-lkdots>${lkDots()}</span>`;
    const l1 = act ? `<span class="muted">${actNoTxt(act)} ·</span>${name}` : `<span class="muted">Brak akcji</span>`;
    return `<div class="dhead lk"><div class="row lkl">${mLogo()}<i class="lksep" aria-hidden="true"></i><div class="lkact"><div class="l1">${l1}</div><div class="l2">${l2}</div></div>${pHead() ? pChips() : ''}</div>
      <div class="dtabs">${tabs}</div>
      <div class="row lkr">${pHead() ? '' : statusPills()}<span id="hdrChips" class="row">${hdrChips()}</span>${A.action ? chatBtn() : ''}${themeBtn()}${keys}<button class="ibtn ${dtab === 'ekrany' ? 'on' : ''}" data-go="ekrany" title="Ekrany: telewizory w bazie, linki przez internet, drugie okno" aria-label="Ekrany">${svg('<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/>')}</button>${tail}<button class="ibtn" data-go="ustawienia" aria-label="Ustawienia" title="Ustawienia">${svg(IC.gear)}</button><button class="btn acc small" id="apelBtn">Apel</button></div></div>
      <div id="alarmBar">${alarmBar()}</div>`;
  }
  const phl1 = act ? `${act.no ? esc(act.no) + ' · ' : ''}<span data-clock="${act.startedAt}">${fmtClock(Date.now() - act.startedAt)}</span> ·` : 'brak akcji ·';
  return `<div class="dhead"><div class="row hl" style="gap:14px;min-width:0">${mLogo()}<div class="lkact ph"><div class="l1 t12 muted">${phl1}<span class="lkdots" data-lkdots data-short="1">${lkDots(true)}</span></div><h1>${act ? `<button class="actname" id="actRename" title="Zmień nazwę akcji" aria-label="Zmień nazwę akcji: ${esc(act.name)}">${esc(act.name)} <span aria-hidden="true">✎</span></button>` : '[Nazwa akcji]'}</h1></div>${act && dtab === 'mapa' ? '' : `<span class="t13 muted dsub" style="white-space:nowrap">${sub}</span>`}${pHead() ? pChips() : ''}</div>
    <div class="row"><span id="hdrChips" class="row">${hdrChips()}</span>${A.action ? chatBtn() : ''}${themeBtn()}<button class="ibtn ${dtab === 'ekrany' ? 'on' : ''}" data-go="ekrany" title="Ekrany: telewizory w bazie, linki przez internet, drugie okno" aria-label="Ekrany">${svg('<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/>')}</button>${innerWidth >= 900 && keysOn() ? '<button class="ibtn" id="keysBtn" aria-label="Skróty klawiszowe" title="Skróty klawiszowe (?)" style="font-weight:800;font-size:18px">?</button>' : ''}${pHead() ? `<button class="btn small ${pEdit ? 'acc' : ''}" id="pEditBtn" style="min-height:44px">${pEdit ? 'Gotowe' : 'Edytuj układ'}</button>` : ''}${PH() && deskView() ? '<button class="btn small acc" id="phViewBtn" style="min-height:44px">Widok telefonu</button>' : ''}<button class="ibtn" data-go="ustawienia" aria-label="Ustawienia">${svg(IC.gear)}</button><button class="ibtn phonly" id="phMoreBtn" aria-label="Więcej: czat, ustawienia" style="font-weight:800;font-size:20px">⋯</button><button class="btn acc small" id="apelBtn" style="min-height:44px;min-width:80px">Apel</button></div></div>
    <div class="dtabs">${DTABS.map(([k, n]) => `<button data-go="${k}" class="${dtab === k || (k === '@mapa' && MAPTABS.includes(dtab) && dtab !== 'plan') ? 'on' : ''}">${n}${k === 'dziennik' ? ` <span class="badge ${logUnacked() ? '' : 'hidden'}" data-railb="dziennik">${logUnacked()}</span>` : ''}</button>`).join('')}${statusPills()}</div>
    <div id="alarmBar">${alarmBar()}</div>`;
}
/* pasek alarmów kontroli czasu: brak kontaktu z ratownikiem, spóźniony powrót */
const adsbAcked = new Set(); // odnotowane ostrzeżenia ADS-B („samolot:poziom”)
const wxAcked = new Set(); // odnotowane ostrzeżenia pogodowe („rodzaj:godzina startu”)
const wtAcked = new Set(); // odnotowane ostrzeżenia zmęczenia („nr:poziom”)
function alarmBar() {
  const act = activeAlarms();
  const tired = me.isCmd ? tiredTeams().filter(({ t, w }) => !wtAcked.has(t.no + ':' + w.level)) : [];
  if (!act.length && !tired.length) return '';
  return `<div class="alarms">${tired.map(({ t, w }) => `<div class="alarm" style="${w.level === 'warn' ? 'border-color:var(--warn)' : ''}"><span class="d" style="${w.level === 'warn' ? 'background:var(--warn)' : ''}"></span><b style="${w.level === 'warn' ? 'color:var(--warn)' : ''}">${esc(t.name || teamName(t.no))}: ${w.level === 'total' ? `łącznie ${wtHm(w.total)} w terenie — czas na zmianę` : `${wtHm(w.cont)} w terenie bez przerwy`}</b><span style="flex:1"></span><button class="btn small" data-go="zespoly">Zespoły</button><button class="btn small acc" data-wtack="${t.no}:${w.level}">Odnotuj</button></div>`).join('')}${act.map((a) => `<div class="alarm"><span class="d"></span><b>${esc(alarmText(a))}</b><span style="flex:1"></span>${a.kind === 'gsos' || a.kind === 'loc' ? `<button class="btn small" data-go="mapa">Mapa</button>` : a.kind === 'kontakt' ? `<button class="btn small" data-call="${a.id}">Wywołaj</button>` : ['powrot', 'praca'].includes(a.kind) ? `<button class="btn small" data-go="zadania" data-tsel="${a.id}">Karta</button>` : `<button class="btn small" data-alshow="${a.id}">Pokaż</button>`}<button class="btn small acc" data-alack="${a.kind}:${a.id}">Przyjmij</button></div>`).join('')}</div>`;
}

/* ---------- dowódca: Wywiad ---------- */
const wyw = store.get('wywiad', { profile: 'demencja' });
/* remiza zawsze na mapie (9.12.2026) — nie liczy się do „Dopasuj do całej akcji” (fitAll bierze tylko sektory i ludzi), żeby nie oddalała widoku */
function drawUnit() {
  if (!layers || layers.getLayers().some((l) => l.options && l.options.unit)) return;
  const u = unitBase();
  L.marker([u.lat, u.lon], { unit: true, zIndexOffset: -100, icon: L.divIcon({ className: '', iconSize: [28, 28], iconAnchor: [14, 14], html: '<div style="width:28px;height:28px;border-radius:8px;background:var(--surf);border:2px solid var(--acc);display:grid;place-items:center;font-size:16px">🚒</div>' }) })
    .addTo(layers).bindTooltip('Remiza · ' + esc(u.name), { className: 'mlbox' });
}
/* ---------- remiza: punkt wyjazdu do planowania (dojazd do miejsca zdarzenia, start mapy, „powrót do bazy”) ----------
 * Domyślnie OSP Stare Bielsko; dowódca może zmienić w Ustawieniach. Adres jednostki, nie dane osobowe. */
const UNIT_DEF = { name: 'OSP Stare Bielsko', addr: 'ul. Jana III Sobieskiego 307a, Bielsko-Biała', lat: 49.820372, lon: 18.995509 };
const unitBase = () => { const u = { ...UNIT_DEF, ...store.get('unitBase', {}) }; return isFinite(u.lat) && isFinite(u.lon) ? u : UNIT_DEF; };
const driveCache = new Map(); // „lat,lon→lat,lon” → { km, min, src }
function driveEst(from, to) {
  const k = [from.lat, from.lon, to.lat, to.lon].map((v) => v.toFixed(5)).join(',');
  if (driveCache.has(k)) return driveCache.get(k);
  const line = distBearing(from, to).dist / 1000;
  const est = { km: line * 1.35, min: Math.round((line * 1.35) / 45 * 60 + 2), line, src: 'szac' }; // drogą ~1,35 × prosta, średnio 45 km/h + wyjazd
  driveCache.set(k, est);
  const done = (r) => { driveCache.set(k, { ...r, line }); const el = document.getElementById('driveInfo'); if (el) el.outerHTML = driveLine(); };
  /* serwer bazy w wozie: trasa z jego grafu Valhalla (cała Polska, bez internetu, 18.12.2026), a jak nie odpowie — OSRM w internecie */
  const osrm = () => {
    if (navigator.onLine === false) return;
    fetch(`https://router.project-osrm.org/route/v1/driving/${from.lon},${from.lat};${to.lon},${to.lat}?overview=false`)
      .then((r) => (r.ok ? r.json() : null)).then((j) => { const rt = j && j.routes && j.routes[0]; if (rt) done({ km: rt.distance / 1000, min: Math.round(rt.duration / 60), src: 'osrm' }); })
      .catch(() => {});
  };
  if (BAZA) {
    const q = { locations: [{ lat: from.lat, lon: from.lon }, { lat: to.lat, lon: to.lon }], costing: 'auto', units: 'kilometers', directions_type: 'none' };
    fetch(`${location.origin}/trasy/route?json=${encodeURIComponent(JSON.stringify(q))}`, { credentials: 'same-origin', signal: AbortSignal.timeout(8000) })
      .then((r) => (r.ok ? r.json() : null)).then((j) => { const s = j && j.trip && j.trip.summary; if (s) done({ km: s.length, min: Math.round(s.time / 60), src: 'osrm' }); else osrm(); })
      .catch(osrm);
    return est;
  }
  if (navigator.onLine !== false) {
    fetch(`https://router.project-osrm.org/route/v1/driving/${from.lon},${from.lat};${to.lon},${to.lat}?overview=false`)
      .then((r) => (r.ok ? r.json() : null)).then((j) => { const rt = j && j.routes && j.routes[0]; if (rt) { driveCache.set(k, { km: rt.distance / 1000, min: Math.round(rt.duration / 60), line, src: 'osrm' }); const el = document.getElementById('driveInfo'); if (el) el.outerHTML = driveLine(); } })
      .catch(() => {});
  }
  return est;
}
function driveLine() {
  if (!wyw.lkp) return '';
  const u = unitBase(), d = driveEst(u, wyw.lkp);
  const nav = `https://www.google.com/maps/dir/?api=1&origin=${u.lat},${u.lon}&destination=${wyw.lkp.lat},${wyw.lkp.lon}&travelmode=driving`;
  return `<div class="t13" id="driveInfo" title="Dojazd z remizy ${esc(u.name)} — ${d.src === 'osrm' ? (BAZA ? 'trasa drogowa (serwer bazy: Valhalla, w razie braku OSRM), bez korków' : 'trasa drogowa OSRM, bez korków') : 'szacunek: 1,35 × linia prosta (' + nf1(d.line) + ' km), 45 km/h'}">🚒 Z remizy: <b>${nf1(d.km)} km · ~${d.min} min</b> ${d.src === 'osrm' ? 'drogą' : '(szacunek)'} · <a href="${nav}" target="_blank" rel="noopener">trasa</a></div>`;
}
wyw.profile = normProfile(wyw.profile); wyw.teren ||= 'gory';
const myRingInfo = () => ringInfo(wyw.profile, wyw.teren, wyw.own, { plec: wyw.plec, transport: wyw.transport });
const myRings = () => myRingInfo().r;
/* ---------- planowanie P1 (docs/PLANOWANIE.md): źródło planu, wspólny model, pilność ---------- */
const agoHM = (ms) => (ms < 3600e3 ? Math.max(1, Math.round(ms / 60e3)) + ' min' : Math.floor(ms / 3600e3) + ' h ' + Math.round((ms % 3600e3) / 60e3) + ' min');
const planSrc = () => store.get('planSrc', 'mesar');   // domyślnie MeSAR, dopóki nie ma API SARIA (decyzja 13.12.2026)
const planEff = () => effSrc(planSrc(), { on: sariaOn() && !!sariaCfg().actionId, plan: SP.plan, at: SP.at, err: SP.err });
const lkpTime = () => parseKiedy(wyw.kiedy);   // 15.12.2026: także data, „wczoraj”, „3 h temu” (wywiad.js)
function planWx() {   // temperatura i opady przy ostatnim znanym miejscu z siatki pogody (Pogoda), jeśli jest
  const g = WX.g, q = wyw.lkp || (A.action && { lat: A.action.baseLat, lon: A.action.baseLon }); if (!g || !q) return {};
  const h = wxHour(g), t = wxSample(g, 'tmp', q.lat, q.lon, h), pr = wxSample(g, 'pr', q.lat, q.lon, h);
  return { tempC: t == null ? null : t, rain: pr != null && pr >= 0.3 };
}
function planUrg() {
  const q = wyw.lkp || (A.action && { lat: A.action.baseLat, lon: A.action.baseLon }), noon = new Date(); noon.setHours(12, 0, 0, 0); const sun = q ? sunInfo(q.lat, q.lon, noon) : null;   // dzisiejszy zachód (wieczorem: ujemnie = po zachodzie)
  return urgency({ w: wyw, cat: wyw.profile, ...planWx(), sunsetH: sun && sun.set ? ((h) => (h > 12 && new Date().getHours() >= 12 ? -1 : h))((sun.set - Date.now()) / 3600e3) : null, terrain: wyw.teren });
}
const curPlan = () => (planEff().src === 'saria' ? SP.plan : mesarPlan({ lkp: wyw.lkp, profile: wyw.profile, terrain: wyw.teren, own: !!parseOwn(wyw.own), rings: myRings(), ringsSrc: myRingInfo().src, urg: planUrg(), w: { ...wyw, lkpTime: lkpTime() && new Date(lkpTime()).toISOString() } }));
/* przejęcie planowania przez MeSAR (SARIA z zapasem) i powrót — raz na zmianę, do dziennika */
function planWatch() {
  const e = planEff(), last = store.get('planEffLast', null);
  if (last && last.src === e.src && last.mode === planSrc()) return;
  store.set('planEffLast', { src: e.src, mode: planSrc(), at: Date.now(), why: e.why });
  if (!last || last.mode !== planSrc() || !A.action) return;   // zmianę ustawienia loguje planSetSrc
  if (e.src === 'mesar' && e.fallback) {
    if (!wyw.lkp) { const p = planPls(); if (p) { wyw.lkp = { lat: p.lat, lon: p.lon }; store.set('wywiad', wyw); } }
    const nT = planTakeFromSaria();   // P5: wykonane zadania SARIA (POD) zostają przy sektorach
    addLog({ id: 0, kind: 'plan', text: `Plan: ${e.why} — MeSAR przejął planowanie${nT ? ` (POD z SARIA dla ${nT} sektorów)` : ''}` }); toast(`SARIA niedostępna — planuje MeSAR (${e.why})`, 6000);
  } else if (e.src === 'saria') addLog({ id: 0, kind: 'plan', text: 'Plan: SARIA znów odpowiada — plan z SARIA' });
}
setInterval(() => { if (me.isCmd) planWatch(); }, 5000);
async function planSetSrc(k) {
  if (k === planSrc()) return;
  if (A.action && !(await checkCmdPin())) return;   // w trakcie akcji tylko z PIN-em dowódcy
  const before = planEff(), prev = planSrc();
  store.set('planSrc', k);
  const e = planEff();
  if (e.src === 'mesar' && before.src === 'saria' && !wyw.lkp) { const p = planPls(); if (p) { wyw.lkp = { lat: p.lat, lon: p.lon }; store.set('wywiad', wyw); } }
  if (e.src === 'mesar' && before.src === 'saria') planTakeFromSaria();   // przejęcie: ostatnie znane miejsce z planu SARIA
  store.set('planEffLast', { src: e.src, mode: k, at: Date.now(), why: e.why });
  if (A.action) addLog({ id: 0, kind: 'plan', text: `Źródło planu: ${PSRC[prev]} → ${PSRC[k]}${k === 'zapas' ? ` (teraz liczy ${PSRC[e.src]})` : ''} · dowódca, PIN` });
  toast(`Źródło planu: ${PSRC[k]}${k === 'zapas' ? ` — teraz liczy ${PSRC[e.src]}` : ''}`, 3500); render(true);
}
const kmTxt = (m) => (m / 1000).toLocaleString('pl-PL', { maximumFractionDigits: m < 1000 ? 2 : 1 }) + ' km';
/* kalendarz „Kiedy widziany” (15.12.2026): wartość datetime-local w czasie lokalnym; wybór wpisuje „15.12.2026 13:30” do pola tekstowego */
const calVal = (ts) => { if (!ts) return ''; const d = new Date(ts), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const wf = (k, lbl, ph) => `<div class="field"><label for="w_${k}">${lbl}</label><input id="w_${k}" data-w="${k}" value="${esc(wyw[k] || '')}" placeholder="${ph}"></div>`;
const DOT_DIRS = [[0, 'północ'], [45, 'północny wschód'], [90, 'wschód'], [135, 'południowy wschód'], [180, 'południe'], [225, 'południowy zachód'], [270, 'zachód'], [315, 'północny zachód']];
/* 20.12.2026 — układ W2: po lewej pola w krótkich grupach, po prawej duża mapa z jednym polem szukania (podpowiedzi w trakcie pisania),
   na dole stały pasek z pilnością i startem akcji. */
function scrWywiad() {
  const tl = teamList(), people = tl.reduce((n, t) => n + (t.ids || []).length + (t.extra || 0), 0);
  const obsada = tl.map((t) => `<b>${esc(t.name)}</b> · ${esc(TEAM_TYPE[t.kind] || '')}${t.unit ? ' · ' + esc(t.unit) : ''}: ${(t.ids || []).map((i) => esc(label(i)) + (i === t.nav ? ' ★' : '')).join(', ')}${t.extra ? `${(t.ids || []).length ? ' + ' : ''}${t.extra} os. bez radia` : ''}`).join('<br>') || 'Brak zespołów — dodaj w zakładce Zespoły';
  const saria = planEff().src === 'saria', u = planUrg(), g = suggestCat(wyw), w = (k, lbl, ph, st) => wf(k, lbl, ph).replace('class="field"', `class="field" style="${st}"`);
  const qs = wywQuestions(wyw.profile), odp = wyw.odp || {}, a = wywAnswered(wyw.profile, odp), warn = wywWarnings(wyw, wyw.profile), places = wyw.miejsca || [], st = wyw.lkp;
  const catName = (PROFILES.find((x) => x[0] === wyw.profile) || [])[1] || '';
  return `${dHeader()}<div class="dgrid wy2">
    <div class="wy2l">
      <div class="card"><div class="sec">Zgłoszenie</div><div class="wrow">${w('zglaszajacy', 'Zgłaszający', 'imię, telefon', 'flex:1.6')}${w('swd', 'Nr zdarzenia / SWD', 'z dyspozytorni', 'flex:1')}</div></div>
      <div class="card"><div class="sec">Osoba zaginiona</div>
        <div class="wrow">${w('kto', 'Imię lub kryptonim', 'np. Pan Jan', 'flex:1.5')}${w('wiek', 'Wiek', 'np. 78', 'width:84px;flex:none')}<div class="field" style="width:150px;flex:none"><label for="w_plec">Płeć</label><select id="w_plec" data-w="plec"><option value="">—</option><option value="M" ${wyw.plec === 'M' ? 'selected' : ''}>mężczyzna</option><option value="K" ${wyw.plec === 'K' ? 'selected' : ''}>kobieta</option></select></div>${w('tel', 'Telefon zaginionego', 'przekazać Policji (lokalizacja)', 'flex:1.3')}</div>
        <div class="wrow">${w('ubior', 'Ubiór i wygląd', 'kurtka czerwona, czapka, laska', 'flex:1')}${w('zdrowie', 'Zdrowie, leki, ograniczenia', 'np. demencja, cukrzyca', 'flex:1')}</div>
        <div class="row" style="flex-wrap:wrap;gap:6px"><span class="t12 muted">Ma przy sobie (do oceny pilności):</span>${EQUIP.map(([k, n]) => `<button class="chipsel ${(wyw.wypos || []).includes(k) ? 'on' : ''}" data-wyp="${k}">${n}</button>`).join('')}<button class="chipsel ${wyw.zagrozenia ? 'on' : ''}" data-wzag="1">zagrożenia w terenie (woda, urwiska)</button></div></div>
      <div class="card"><div class="sec">Okoliczności</div>
        <div class="wrow"><div class="field" style="flex:1.1"><label for="kiedyCal">Kiedy widziany — dzień i godzina</label><input type="datetime-local" id="kiedyCal" value="${calVal(lkpTime())}" max="${calVal(Date.now())}" step="300"></div>${w('ktoWidzial', 'Kto widział', 'sąsiadka', 'flex:1')}${w('kierunek', 'Kierunek / cel wyjścia', 'do lasu na grzyby', 'flex:1.3')}</div>
        ${wyw.kiedy ? `<div class="t12 ${lkpTime() ? 'muted' : 'warn'}" id="kiedyHint">${lkpTime() ? `Liczę od: <b>${new Date(lkpTime()).toLocaleString('pl-PL', { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}</b> — ${shortAgo(Date.now() - lkpTime())} temu` : 'Wybierz dzień i godzinę z kalendarza — wcześniejszy wpis nie jest datą.'}</div>` : ''}
        <div class="wrow"><div class="field" style="flex:1"><label for="w_transport">Środek transportu</label><select id="w_transport" data-w="transport">${TRANSPORT.map((t) => `<option ${(wyw.transport || 'nie wiadomo') === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
          <div class="field" style="flex:1"><label for="w_dot">Znany kierunek odejścia</label><select id="w_dot" data-w="dot"><option value="">nie wiadomo</option>${DOT_DIRS.map(([d, n]) => `<option value="${d}" ${String(wyw.dot ?? '') === String(d) ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
          <div class="field" style="flex:1.2"><label>Teren</label><div class="row" style="gap:6px">${[['gory', 'górzysty'], ['plaski', 'płaski']].map(([k, n]) => `<button class="chipsel ${wyw.teren === k ? 'on' : ''}" data-teren="${k}" ${saria ? 'disabled' : ''}>${n}</button>`).join('')}</div></div></div></div>
      <div class="card"><div class="row between" style="flex-wrap:wrap"><div class="sec">Kategoria zachowania</div><span class="t12 muted">statystyki ISRID i Grampian</span></div>
        ${g && g.cat !== wyw.profile ? `<div class="ditem" style="gap:8px;border-color:var(--acc-b)"><span class="t13" style="flex:1">Wywiad wskazuje kategorię <b>${esc(g.label)}</b> (${esc(g.why)})</span><button class="btn small" data-prof="${g.cat}">Przyjmij</button></div>` : ''}
        <div class="row" style="flex-wrap:wrap;gap:6px">${PROFILES.map(([k, n]) => `<button class="chipsel ${wyw.profile === k ? 'on' : ''}" data-prof="${k}">${n}</button>`).join('')}</div>
        <details class="wyhint"><summary class="t13">Gdzie szukać · ${esc(catName)}</summary><ul class="hints">${(HINTS[wyw.profile] || []).map((h) => `<li>${esc(h)}</li>`).join('')}</ul></details></div>
      <div class="card" id="wywQ"><div class="row between" style="flex-wrap:wrap"><div class="sec">Pytania do wywiadu · ${esc(catLabel(wyw.profile))}</div><span class="t12 muted" id="wqCount">odpowiedzi ${a.n}/${a.of}${a.star ? ` · <b class="warn">★ bez odpowiedzi: ${a.star}</b>` : ''}</span></div>
        ${warn.map((x) => `<div class="ditem" data-wwarn="${x.k}" style="flex-direction:column;align-items:stretch;gap:2px;border-color:var(${x.k === 'pilne' ? '--sos' : '--warn'})"><b class="${x.k === 'pilne' ? 'bad' : 'warn'}">${esc(x.t)}</b><span class="t13">${esc(x.b)}</span></div>`).join('')}
        <div class="wqgrid">${[...qs].sort((x, y) => (y.star ? 1 : 0) - (x.star ? 1 : 0)).map((q) => `<div class="field wq"><label for="wq_${q.id}">${q.star ? '<b class="acc">★</b> ' : ''}${esc(q.t)}</label><input id="wq_${q.id}" data-wq="${q.id}" value="${esc(odp[q.id] || '')}" placeholder="odpowiedź"></div>`).join('')}</div>
        <div class="t12 muted">Pytania zmieniają się z kategorią; ważne (★) są na górze. Odpowiedzi zapisują się same.</div></div>
      <div class="card"><div class="sec">Zespoły i start</div><div class="t13" style="line-height:1.7">${obsada}</div>
        ${A.action ? '' : `${leftoversBox()}<div class="t12 muted">Dane osobowe usuwane po zamknięciu akcji. Do radiów idzie tylko punkt bazowy${wyw.lkp ? ' (ostatnie znane miejsce)' : ' (pozycja bazy)'} i numer akcji. Demo akcji i pokaz: Ustawienia → Akcja i alarmy.</div>`}</div>
    </div>
    <div class="wy2r">
      <div class="card wymap"><div class="wyfind"><div class="field grow" style="position:relative;margin:0"><label for="lkpQ">Szukaj miejsca — adres, nazwa albo współrzędne (także UTM, MGRS, PUWG 1992)</label>
          <input id="lkpQ" placeholder="np. Lajkonika 7, Bielsko-Biała · Błatnia · 49.7805 18.9752" autocomplete="off" aria-label="Adres, nazwa albo współrzędne" role="combobox" aria-expanded="false" aria-controls="lkpRes">
          <div id="lkpRes" class="wysug hidden" role="listbox"></div></div>
          <button class="btn ${wyw.lkp ? '' : 'acc'}" id="lkpGo" title="Ustawia wyszukane miejsce (albo wpisane współrzędne) jako ostatnie znane miejsce osoby">Ostatnie znane miejsce</button>
          <div class="field" style="width:170px;margin:0"><label for="wpTyp">Miejsce z wywiadu</label><select id="wpTyp">${PLACE_TYPES.map(([k, n]) => `<option value="${k}" ${wyw.wpTyp === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
          <button class="btn ${wyw.lkp ? 'acc' : ''}" id="wpGo" title="Dodaje wyszukane miejsce jako miejsce z wywiadu (od razu Cel na mapie)">+ Dodaj</button></div>
        <div class="t12 muted" id="wyPickInfo">${wyPickTxt()}</div>
        <div id="lkpBox" class="lkpbox ${lkpFull ? 'full' : ''}"><div id="map" class="map"></div>
          <div style="position:absolute;right:10px;top:10px;z-index:601;display:flex;gap:6px"><button class="btn small" id="lkpFull" aria-label="Mapa na cały ekran">${lkpFull ? 'Gotowe' : 'Cały ekran'}</button>${wyw.lkp ? '<button class="btn small" id="lkpDel" aria-label="Usuń ostatnie znane miejsce">Usuń punkt</button>' : ''}</div>
          <div style="position:absolute;left:10px;bottom:10px;z-index:600" class="chip" id="lkpHint">${lkpHint()}</div></div></div>
      <div class="wy2b">
        <div class="card" id="wyPlaces"><div class="sec">Miejsca z wywiadu → Cele · ${places.length}</div>
          ${places.map((p) => `<div class="ditem" style="gap:8px"><span class="sq" style="background:#c06bff"></span><span style="flex:1;min-width:0"><b>${esc(placeType(p.typ)[1])}</b>${placeType(p.typ)[2] > 1 ? ' <span class="t12 muted">· waga ×2</span>' : ''}<span class="t12 muted" style="display:block">${esc(p.opis || '')}${p.lat != null ? ' · ' + ll(p.lat, p.lon) + (st ? ' · ' + fmtDist(distM(st, p)) + ' od PLS' : '') : ' · <span class="warn">bez położenia</span>'}</span></span><button class="ibtn" data-wpdel="${p.id}" aria-label="Usuń miejsce">✕</button></div>`).join('') || '<div class="t13 muted">Brak miejsc. Wyszukaj wyżej dom, dawne adresy, pracę, działkę, kościół, groby bliskich, miejsce poprzedniego odnalezienia i kliknij „+ Dodaj”.</div>'}
          <div class="t12 muted">Każde miejsce z położeniem jest od razu Celem i w planie MeSAR dostaje razem ${Math.round(PLACE_SHARE * 100)}% POA w promieniu 200 m (dom, cel wyjścia i poprzednie odnalezienie podwójnie).</div></div>
        <div class="card"><div class="sec">Kręgi</div>
          ${saria ? '<div class="t12 warn">Źródło planu: SARIA — pierścienie i strefy pochodzą z planu SARIA (niżej). Zmiana źródła: mapa → Plan.</div>' : ''}
          <div class="rings">${myRings().map((r, i) => `<div><span>${RING_PCT[i]}%</span><b>${kmTxt(r)}</b></div>`).join('')}</div>
          ${(() => { const ri = myRingInfo(); return `<div class="t12 muted" id="ringSrc" title="Odległość w linii prostej od miejsca ostatniego widzenia, w której odnaleziono 25/50/75/95% osób z tej grupy. Grampian: dane z płcią i środkiem transportu (demencja, depresja); ISRID (Koester): pozostałe kategorie, z terenem. Wartości orientacyjne — kręgi nie zastępują rozpoznania terenu.">Kręgi: <b>${esc(ri.src)}</b> — odległość, w której odnaleziono 25/50/75/95% osób z grupy, orientacyjnie.</div>${ri.note ? `<div class="t12 warn">${esc(ri.note)}</div>` : ''}`; })()}
          <div class="field"><label for="w_own">Własne promienie, km (25/50/75/95%) — puste = z profilu</label><input id="w_own" data-w="own" value="${esc(wyw.own || '')}" placeholder="np. 0,3 / 0,8 / 1,9 / 8,3" ${saria ? 'disabled' : ''}></div>
          ${wyw.own && !parseOwn(wyw.own) ? '<div class="t12 warn">Wpisz 4 rosnące liczby, np. 0,3 / 0,8 / 1,9 / 8,3</div>' : ''}
          ${driveLine()}</div>
      </div>
    </div>
    ${sariaCard()}
    <div class="wybar"><div class="wyurg ${{ wysoka: 'bad', średnia: 'warn', niska: 'ok' }[u.level]}" title="${esc(u.reasons.join('; '))} · szczegóły i ręczna korekta: mapa → Plan"><b>Pilność ${u.level} · ${u.score}/${u.max}</b><span class="t12">${u.reasons.length ? esc(u.reasons.join(' · ')) : esc(URG_TXT[u.level])}</span></div>
      <div class="wykv"><span>Kategoria</span><b>${esc(catName)}</b></div>
      <div class="wykv"><span>Od zaginięcia</span><b>${lkpTime() ? shortAgo(Date.now() - lkpTime()) : '—'}</b></div>
      <div class="wykv"><span>Zespoły</span><b>${tl.length}${people ? ' · ' + people + ' os.' : ''}</b></div>
      <div class="wykv"><span>Braki</span><b class="${a.star || !wyw.lkp ? 'warn' : 'ok'}">${[!wyw.lkp ? 'brak miejsca' : '', a.star ? `★ ${a.star} ${a.star === 1 ? 'pytanie' : a.star < 5 ? 'pytania' : 'pytań'}` : ''].filter(Boolean).join(' · ') || 'komplet'}</b></div>
      <span style="flex:1"></span>
      ${A.action ? `<div class="note-ok" style="margin:0">Akcja „${esc(A.action.name)}” trwa od ${hhmm(A.action.startedAt)}.</div><button class="btn big" data-go="mapa">Przejdź do mapy</button>`
        : `<div class="field" style="width:250px;margin:0"><label for="acName">Nazwa akcji</label><input id="acName" placeholder="[Nazwa akcji]" value="${esc(wyw.nazwa || '')}"></div><div class="field" style="width:100px;margin:0"><label for="acIv">Pozycja co</label><select id="acIv"><option value="30">30 s</option><option value="60" selected>60 s</option><option value="120">120 s</option></select></div>
        <button class="btn acc big" id="startBtn" style="font-size:16px">Utwórz akcję i wyślij do zespołów</button>`}
    </div></div>`;
}
/* ---------- szukanie miejsca z podpowiedziami w trakcie pisania (wywiad) ---------- */
let wpRes = null, wyPick = null, wySug = [], wySel = 0, wySeq = 0, wyT1 = 0, wyT2 = 0, wyPickL = null;
const wyFold = (ch) => (ch === 'ł' || ch === 'Ł' ? 'l' : ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() || ch);
function wyHl(label, q) {   // pogrubia w trafieniu to, co wpisano (bez względu na polskie znaki)
  const flat = [...label].map(wyFold).join(''), marks = new Array(label.length).fill(false);
  for (const t of normGeo(q).split(' ').filter((x) => x.length > 1)) { let i = flat.indexOf(t); while (i >= 0) { for (let k = i; k < i + t.length; k++) marks[k] = true; i = flat.indexOf(t, i + t.length); } }
  let out = '', on = false; [...label].forEach((ch, i) => { if (marks[i] !== on) { out += marks[i] ? '<mark>' : '</mark>'; on = marks[i]; } out += esc(ch); }); return out + (on ? '</mark>' : '');
}
const wyTag = (x) => (x.coords ? 'WSPÓŁRZ.' : /adres/.test(x.sub || '') ? 'ADRES' : /ulica/.test(x.sub || '') ? 'ULICA' : x.src === 'Nominatim' ? 'INTERNET' : 'MIEJSCE');
const wyDist = (x) => (wyw.lkp ? fmtDist(distM(wyw.lkp, x)) + ' od PLS' : x.d != null ? distTxt(x.d) : '');
const wyPickTxt = () => (wyPick ? `Wybrano: ${wyPick.label}${wyDist(wyPick) ? ' · ' + wyDist(wyPick) : ''} — kliknij „Ostatnie znane miejsce” albo wybierz rodzaj i „+ Dodaj”.` : 'Wpisz co najmniej 3 litery — trafienia pojawią się pod polem. Najbliższe są na górze.');
function wySugDraw(q, busy) {
  const box = $('lkpRes'), inp = $('lkpQ'); if (!box) return;
  const open = q.length >= 3; box.classList.toggle('hidden', !open); if (inp) inp.setAttribute('aria-expanded', open ? 'true' : 'false'); if (!open) return;
  box.innerHTML = (wySug.map((x, i) => `<button class="wysi ${i === wySel ? 'on' : ''}" data-i="${i}" role="option" aria-selected="${i === wySel}"><span class="tg">${wyTag(x)}</span><span class="g">${wyHl(x.label, q)}${x.sub ? ` <span class="t12 muted">· ${esc(x.sub)}</span>` : ''}</span><span class="t12 muted">${esc(wyDist(x))}</span></button>`).join('')
    || `<div class="t13 muted" style="padding:9px 12px">${busy ? 'Szukam…' : navigator.onLine === false ? 'Bez internetu szukam w adresach pobranych dla okolicy remizy i akcji — tu nic nie znalazłem. Współrzędne działają zawsze.' : `Nie znalazłem. Dopisz miejscowość albo <button class="lnk" data-wpnoloc="1">dodaj „${esc(q.slice(0, 40))}” jako miejsce bez położenia</button>.`}</div>`)
    + '<div class="wysh">↑ ↓ wybór · Enter = pokaż na mapie · potem „Ostatnie znane miejsce” albo „+ Dodaj” jako miejsce z wywiadu</div>';
  box.querySelectorAll('[data-i]').forEach((b) => (b.onmousedown = (e) => { e.preventDefault(); wyChoose(+b.dataset.i); }));
  box.querySelectorAll('[data-wpnoloc]').forEach((b) => (b.onmousedown = (e) => { e.preventDefault(); wywPlaceAdd(($('wpTyp') || {}).value || 'inne', q, null, null); }));
}
async function wySuggest(q, web) {
  const id = ++wySeq, c = parseCoords(q);
  if (c) { wySug = [{ label: ll(c.lat, c.lon), sub: 'wpisane współrzędne', lat: c.lat, lon: c.lon, coords: true }]; wySel = 0; return wySugDraw(q); }
  const m = wyw.lkp || (map ? { lat: map.getCenter().lat, lon: map.getCenter().lng } : unitBase());
  if (!wySug.length) wySugDraw(q, true);
  const list = await (web ? addrSearch(q, m) : offlineSearch(q.trim(), m, 7).catch(() => []));
  if (id !== wySeq) return;   // w międzyczasie wpisano coś nowego
  if (web && !list.length && wySug.length) return;
  wySug = list; wySel = 0; wySugDraw(q);
}
function wyChoose(i) {
  const x = wySug[i]; if (!x) return;
  wyPick = { lat: x.lat, lon: x.lon, label: x.coords ? x.label : x.label.split(',').slice(0, 2).join(',') };
  if ($('lkpQ')) $('lkpQ').value = x.label; if ($('lkpRes')) $('lkpRes').classList.add('hidden'); if ($('wyPickInfo')) $('wyPickInfo').textContent = wyPickTxt();
  wyPickShow();
}
function wyPickShow() {   // podgląd wybranego trafienia na mapie — przerywany znacznik „?”
  if (wyPickL) { try { wyPickL.remove(); } catch { /* mapa przebudowana */ } wyPickL = null; }
  if (!wyPick || !map || !window.L) return;
  try { wyPickL = L.marker([wyPick.lat, wyPick.lon], { interactive: false, icon: L.divIcon({ className: '', iconSize: [26, 26], iconAnchor: [13, 13], html: '<div class="wypin">?</div>' }) }).addTo(map); } catch { wyPickL = null; }
  try { map.setView([wyPick.lat, wyPick.lon], Math.max(map.getZoom(), 15)); } catch { /* mapa w budowie */ }
}
/* cel dla przycisków: wpisane współrzędne albo wybrane trafienie; gdy nic nie wybrano — pełne szukanie i lista */
async function wyTarget() {
  const q = (($('lkpQ') || {}).value || '').trim(), c = parseCoords(q);
  if (c) return { lat: c.lat, lon: c.lon, label: '' };
  if (wyPick) return wyPick;
  if (q.length < 3) { toast('Wpisz adres, nazwę albo współrzędne', 2500); return null; }
  await wySuggest(q, true);
  if (wySug.length === 1) { wyChoose(0); return wyPick; }
  toast(wySug.length ? 'Wybierz trafienie z listy' : 'Nie znalazłem takiego miejsca', 2500); return null;
}
async function wyAsLkp() { const t = await wyTarget(); if (!t) return; wyPick = null; setLkp(t.lat, t.lon, 15); toast(`Ostatnie znane miejsce: ${t.label || ll(t.lat, t.lon)}`, 2500); render(true); }
async function wyAsPlace() {
  const typ = ($('wpTyp') || {}).value || 'inne'; wyw.wpTyp = typ; store.set('wywiad', wyw);
  const t = await wyTarget(); if (!t) return; wyPick = null; await wywPlaceAdd(typ, t.label, t.lat, t.lon);
}
function wyBind() {
  const inp = $('lkpQ'); if (!inp) return;
  inp.oninput = () => { const q = inp.value.trim(); wyPick = null; if ($('wyPickInfo')) $('wyPickInfo').textContent = wyPickTxt(); if (wyPickL) { try { wyPickL.remove(); } catch { /* nic */ } wyPickL = null; }
    clearTimeout(wyT1); clearTimeout(wyT2); if (q.length < 3) { wySeq++; wySug = []; return wySugDraw(q); }
    wyT1 = setTimeout(() => wySuggest(q, false), 120);                                                         // od razu: adresy i nazwy z pamięci urządzenia
    wyT2 = setTimeout(() => { if (inp.value.trim() === q && wySug.length < 5 && navigator.onLine !== false && !parseCoords(q)) wySuggest(q, true); }, 800); };   // po chwili: także internet
  inp.onkeydown = (e) => {
    const open = $('lkpRes') && !$('lkpRes').classList.contains('hidden');
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!wySug.length) return; e.preventDefault(); wySel = (wySel + (e.key === 'ArrowDown' ? 1 : wySug.length - 1)) % wySug.length; wySugDraw(inp.value.trim()); }
    else if (e.key === 'Enter') { e.preventDefault(); if (open && wySug.length) wyChoose(wySel); else act(async () => { const t = await wyTarget(); if (t && !wyPick) { wyPick = { ...t, label: t.label || ll(t.lat, t.lon) }; if ($('wyPickInfo')) $('wyPickInfo').textContent = wyPickTxt(); wyPickShow(); } }); }
    else if (e.key === 'Escape') { if ($('lkpRes')) $('lkpRes').classList.add('hidden'); }
  };
  inp.onblur = () => setTimeout(() => { if ($('lkpRes')) $('lkpRes').classList.add('hidden'); }, 150);
  inp.onfocus = () => { if (wySug.length && inp.value.trim().length >= 3 && !wyPick) wySugDraw(inp.value.trim()); };
  if ($('lkpGo')) $('lkpGo').onclick = () => act(wyAsLkp);
  if ($('wpGo')) $('wpGo').onclick = () => act(wyAsPlace);
  if (wyPick) setTimeout(wyPickShow, 300);
}
function wywPlacesSync() {
  const own = celeOwn().filter((c) => !String(c.id).startsWith('wyw:'));
  const fromW = (wyw.miejsca || []).filter((p) => p.lat != null).map((p) => ({ id: 'wyw:' + p.id, name: `${placeType(p.typ)[1]}${p.opis ? ': ' + p.opis : ''}`.slice(0, 48), lat: p.lat, lon: p.lon, wyw: true }));
  store.set('celeOwn', [...own, ...fromW]);
}
async function wywPlaceAdd(typ, opis, lat, lon) {
  wyw.miejsca = [...(wyw.miejsca || []), { id: Date.now().toString(36), typ, opis: String(opis || '').slice(0, 80), lat, lon }];
  store.set('wywiad', wyw); wywPlacesSync(); wpRes = null; dlog('wywiad', { miejsce: typ });
  toast(`Dodano: ${placeType(typ)[1]} — także jako Cel`, 2200); render(true);
}
/* ---------- plan z SARIA (strefy-okręgi, klin, punkty, zadania) ---------- */
const ZONE_COL = { 25: '--red', 50: '--warn', 75: '--acc', 95: '--blue' };
function sariaCard() {
  const c = sariaCfg();
  if (!sariaOn()) return `<div class="card" style="grid-column:1/-1"><div class="sec">Plan z SARIA</div><div class="t13 muted">Nie połączono. Ustawienia → SARIA (przez serwer MeSAR po uruchomieniu domeny albo bezpośrednio do atrapy testowej).</div></div>`;
  const pls = planPls(), zones = planZones(), tasks = planTasks(), pts = planPoints(), info = planInfo();
  const acts = SP.actions, pct = (v) => (v == null ? '—' : Math.round(v * 100) + '%');
  return `<div class="card" style="grid-column:1/-1"><div class="row between" style="flex-wrap:wrap"><div class="sec">Plan z SARIA${SP.version ? ' · wersja ' + SP.version : ''}${SP.at ? ' · ' + hhmm(SP.at) : ''}</div>
      <div class="row" style="gap:6px"><button class="btn small" id="srList">${acts ? 'Odśwież listę' : 'Pokaż aktywne akcje'}</button>${c.actionId ? '<button class="btn small" id="srLoad">Pobierz plan</button>' : ''}<button class="btn small ${c.show ? 'on' : ''}" id="srShow">${c.show ? 'Na mapie: tak' : 'Na mapie: nie'}</button></div></div>
    ${SP.err ? `<div class="t13 bad">${esc(SP.err)}</div>` : ''}
    ${acts ? `<div class="row" style="flex-wrap:wrap;gap:6px">${acts.map((a) => `<button class="chipsel ${c.actionId === a.id ? 'on' : ''}" data-sract="${esc(a.id)}">${esc(a.name)}${a.test ? ' · test' : ''} · ${esc(a.profile_category || a.profile || '')}</button>`).join('') || '<span class="t13 muted">Brak aktywnych akcji w SARIA.</span>'}</div>` : ''}
    ${SP.plan && c.actionId ? `
      ${info && info.blocked ? `<div class="t13 bad"><b>Plan zablokowany w SARIA</b>${info.blocked_reason ? ': ' + esc(info.blocked_reason) : ''} — brak stref i klina.</div>` : ''}
      ${info && info.notices && info.notices.length ? `<div class="ditem" style="flex-direction:column;align-items:stretch;gap:4px;border-color:var(--warn)"><b class="warn">Uwagi metodyczne SARIA</b>${info.notices.map((n) => `<div class="t13">${esc(n)}</div>`).join('')}</div>` : ''}
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px">
        <div class="kpi"><span>Ostatnio widziany (PLS)</span><b>${pls && pls.time ? hhmm(Date.parse(pls.time)) : '—'}</b><div class="t12 muted">${pls ? ll(pls.lat, pls.lon) : ''}</div></div>
        ${zones.map((z) => `<div class="kpi"><span>${z.code ? esc(z.code) + ' · ' : ''}${z.percentile_min != null ? z.percentile_min + '–' : ''}${z.percentile}%${info && info.twin_track ? ' · ' + esc(z.track_label || z.track) : ''}</span><b>${kmTxt(z.radius_m)}</b><div class="t12 muted">POA ${pct(z.poa)}${z.poa_residual != null ? ' · resztkowe ' + pct(z.poa_residual) : ''}</div></div>`).join('')}</div>
      ${tasks.length ? `<div class="t13"><b>Zadania SARIA:</b> ${tasks.map((t) => `${esc(t.id)} ${t.sensitive ? '<span class="warn">' + esc(t.name) + '</span>' : esc(t.name)} (${esc(String(t.status || 'nowe').replace('_', ' '))}${t.pod_pct ? ', POD ' + Math.round(t.pod_pct) + '%' : ''})`).join(' · ')}</div>` : ''}
      ${planCele().length ? `<div class="t13"><b>Cele wg kolejności SARIA:</b> ${planCele().map((x) => `${x.priority ?? '•'}. ${esc(x.label || x.task_id)}${x.poa != null ? ' (waga ' + Math.round(x.poa * 100) + '%)' : ''}`).join(' · ')} <span class="warn">— waga i kolejność to założenie projektowe SARIA, niezwalidowane na polskich danych.</span></div>` : ''}
      ${planPosts().length ? `<div class="t13"><b>Punkty blokad SARIA:</b> ${planPosts().length} (${planPosts().filter((x) => x.choke).length} gardeł) — lista z kolejnością obsadzania w zakładce Cele.</div>` : ''}
      ${pts.filter((p) => !p.task_id).length ? `<div class="t13"><b>Punkty:</b> ${pts.filter((p) => !p.task_id).map((p) => (p.sensitive ? '<span class="warn">punkt istotny (tylko dowódca)</span>' : esc(p.label || p.category))).join(' · ')}</div>` : ''}
      <div class="row" style="flex-wrap:wrap;gap:6px">${pls ? '<button class="btn small" id="srPls">Ustaw jako ostatnie znane miejsce</button>' : ''}<button class="btn small" data-go="sektory">Zadania SARIA → sektory →</button><button class="btn small" data-go="cele">Cele i trasy →</button></div>
      <div class="t12 muted">Strefy, klin i POA liczy wyłącznie SARIA — MeSAR je tylko pokazuje. Plan zmienia dowódca w SARIA; MeSAR sprawdza nową wersję co 90 s. Znaleziska ${c.auto ? 'idą automatycznie' : 'nie idą'} do skrzynki SARIA „do zatwierdzenia”, raporty z sektorów powiązanych z zadaniem SARIA też. Punkty istotne nie są wysyłane ratownikom.</div>` : ''}
  </div>`;
}
const PT_COL = { woda: '--blue', cel: '--acc', koncentracja: '--ok', istotny: '--warn' };
function drawSaria(light) {
  if (!sariaCfg().show || !SP.plan || !sariaCfg().actionId || planEff().src === 'mesar') return;   // P1: na mapie zawsze jeden plan — z aktywnego źródła
  for (const z of [...planZones()].reverse()) {
    const col = cssv(ZONE_COL[z.percentile] || '--muted');
    if (z.geometry) L.geoJSON(z.geometry, { style: { color: col, weight: light ? 1.5 : 2, dashArray: '2 6', fill: false }, interactive: false }).addTo(layers);
    else if (z.lat != null) L.circle([z.lat, z.lon], { radius: z.radius_m, color: col, weight: light ? 1.5 : 2, dashArray: '2 6', fill: false, interactive: false }).addTo(layers);
    if (z.lat != null) tip(L.circleMarker([z.lat + z.radius_m / 111320, z.lon], { radius: 0, opacity: 0, interactive: false }).addTo(layers), `SARIA ${z.percentile}%${z.poa_residual != null ? ' · POA ' + Math.round(z.poa_residual * 100) + '%' : ''}`, 'ml', 'top', [0, -2]);
  }
  for (const f of planFeatures('wedge')) L.geoJSON(f.geometry, { style: { color: cssv('--acc'), weight: 1.5, fillOpacity: 0.08, dashArray: '4 4' }, interactive: false }).addTo(layers);
  const linked = new Set([...A.sectors.values()].map((x) => x.sariaTask).filter(Boolean));
  for (const t of planTasks()) if (t.kind === 'shape' && !linked.has(t.id)) { const g = L.geoJSON(t.geometry, { style: { color: cssv('--purple') || '#c06bff', weight: 2, dashArray: '6 4', fillOpacity: 0.06 }, interactive: false }).addTo(layers); tip(g, `SARIA ${esc(t.id)} · ${esc(t.name)}`, 'ml', 'center'); }
  for (const p of planPoints()) { const col = cssv(PT_COL[p.category] || '--muted'); L.circleMarker([p.lat, p.lon], { radius: 6, color: col, weight: 3, fillColor: cssv('--bg'), fillOpacity: 1 }).addTo(layers).bindTooltip(p.sensitive ? 'Punkt istotny (SARIA, tylko dowódca)' : `SARIA: ${esc(p.label || p.category)}`, { className: 'mlbox' }); }
  for (const p of planPosts()) {
    const m = L.marker([p.lat, p.lon], { icon: L.divIcon({ className: '', html: `<div class="postmk ${p.choke ? 'choke' : ''} ${celSel && celSel.id === p.id ? 'sel' : ''}"><span>${p.rank}</span></div>`, iconSize: [26, 26], iconAnchor: [13, 13] }) }).addTo(layers);
    m.bindTooltip(`SARIA · blokada ${esc(p.post_id)} (kolejność ${p.rank}): ${esc(p.line_class || '')}${p.name ? ' — ' + esc(p.name) : ''}${p.choke ? ' · gardło' : ''}`, { className: 'mlbox' });
    if (dtab === 'cele') m.on('click', () => pickCel({ type: 'post', id: p.id, name: `Blokada ${p.post_id}`, lat: p.lat, lon: p.lon, post: p }));
  }
  const pls = planPls(); if (pls) L.circleMarker([pls.lat, pls.lon], { radius: 8, color: '#fff', weight: 3, fillColor: cssv('--acc'), fillOpacity: 1 }).addTo(layers).bindTooltip(`SARIA: PLS${pls.time ? ' · ' + hhmm(Date.parse(pls.time)) : ''}`, { className: 'mlbox' });
}
/* pierścienie ISRID wokół ostatniego znanego miejsca; light = na mapie akcji (cienkie, bez dopasowania widoku) */
function drawLkp(light, rings = true) {   // LKP zawsze na mapie (od 5.12.2026); kręgi ISRID tylko z włączonymi „Kręgami”
  if (!wyw.lkp) return;
  const p = [wyw.lkp.lat, wyw.lkp.lon], acc = cssv('--acc'), R = rings && planEff().src === 'mesar' ? myRings() : [];   // plan z SARIA: kręgi rysuje drawSaria (strefy SARIA)
  R.forEach((r, i) => {
    const day = light && isDayTheme();   // tryb jasny: kręgi grubsze i pełne — kropkowane ginęły na jasnej mapie (13.12.2026)
    const c = L.circle(p, { radius: r, color: light ? MK.mg : acc, weight: day ? 2.5 : light ? 1.5 : i === 1 ? 2.5 : 1.5, opacity: day ? 0.95 : light ? 0.6 : 0.9, dashArray: day ? '8 5' : light ? '2 6' : i === 1 ? null : '6 6', fill: !light && i < 2, fillColor: acc, fillOpacity: i === 0 ? 0.12 : 0.06, interactive: false }).addTo(layers);
    const ang = (-30 + i * 25) * Math.PI / 180; // etykiety pierścieni rozłożone po łuku, żeby się nie nakładały
    const lab = L.circleMarker([p[0] + r * Math.cos(ang) / 111320, p[1] + r * Math.sin(ang) / (111320 * Math.cos(p[0] * Math.PI / 180))], { radius: 0, opacity: 0, interactive: false }).addTo(layers);
    tip(lab, `${RING_PCT[i]}% · ${kmTxt(r)}`, 'ml', 'top', [0, -2]); void c;
  });
  if (light) L.marker(p, { zIndexOffset: 200, icon: L.divIcon({ className: 'mklkp', iconSize: [44, 44], iconAnchor: [22, 22], html: `<svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true"><circle class="mkradar" cx="22" cy="22" r="13" fill="none" stroke="${MK.mg}" stroke-width="2"/><circle cx="22" cy="22" r="13" fill="rgba(5,7,10,.35)" stroke="${MK.mg}" stroke-width="2.5"/><circle cx="22" cy="22" r="6" fill="none" stroke="${MK.mg}" stroke-width="2.5"/><path d="M2 22h40M22 2v40" stroke="${MK.mg}" stroke-width="1.5"/></svg>` }) }).addTo(layers).bindTooltip('Ostatnie znane miejsce', { className: 'mlbox' });
  else L.circleMarker(p, { radius: 10, color: '#fff', weight: 3, fillColor: cssv('--red'), fillOpacity: 1 }).addTo(layers).bindTooltip('Ostatnie znane miejsce', { className: 'mlbox' });
  if (!light) { const u = unitBase(); L.polyline([[u.lat, u.lon], p], { color: acc, weight: 2, dashArray: '4 8', opacity: 0.8, interactive: false }).addTo(layers); drawUnit(); }
  const fitR = R[2] || (zonesOf(curPlan())[2] || {}).radius_m;   // plan z SARIA: dopasuj do jej stref
  if (!light && fitR && drawLkp.fit !== String(fitR)) { drawLkp.fit = String(fitR); map.fitBounds(L.latLng(p).toBounds(fitR * 2), { padding: [10, 10] }); }
}

/* ---------- dowódca: Mapa ---------- */
/* bateria radia i telefonu osobno; starsza aplikacja albo samo radio podaje jedną wartość */
const bat2 = (m) => (m.batRadio ? `radio ${batTxt(m.bat)}${m.pbat != null ? ` · tel. ${m.pbat}%` : ''}` : m.pbat != null ? `tel. ${m.pbat}%` : batTxt(m.bat));
const batMin = (m) => Math.min(m.bat || 101, m.pbat ?? 101);
/* lista Zespoły: nagłówek zespołu (sektory, najsłabsza bateria, ostatni pakiet), pod nim ratownicy */
/* 21.12.2026 (makieta „Zespoły na mapie”): na mapie dowódcy lista zespołów zamiast listy ludzi — od najpilniejszych (SOS, brak kontaktu,
   cisza), w kolorze zespołu; łączność radiem i internetem, postęp sektora, najsłabsza bateria. Klik: mapa na zespół i jego karta. */
const agoOr = (t) => (t ? shortAgo(Date.now() - t) : '—');
function teamLink(ms) {
  const r = Math.max(0, ...ms.map((m) => m.rxRadio || 0)), n = Math.max(0, ...ms.map((m) => m.rxNet || 0));
  const cls = (t, lim) => (!t ? 'off' : Date.now() - t < lim * 60e3 ? 'ok' : Date.now() - t < watchMin() * 60e3 ? 'warn' : 'bad');
  return { r, n, rc: cls(r, rules().lateMin), nc: cls(n, rules().lateMin) };
}
function teamMini(t, n, bad) {
  const c = bad ? MK.rd : teamCol(t.no);
  return `<svg width="30" height="30" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="14" fill="${c}" stroke="#fff" stroke-width="2"/><text x="17" y="22" text-anchor="middle" fill="#fff" font-size="13" font-weight="800">${n}</text></svg>`;
}
function teamCardHtml(ti) {
  const t = ti.t, nav = ti.ms.find((m) => m.id === t.nav) || ti.ms[0], lk = teamLink(ti.ms), lo = ti.ms.length ? Math.min(...ti.ms.map(batMin)) : 101;
  const sec = ti.secs[0], pct = sec ? Math.round(sec.pct || 0) : null, bad = ti.level === 2, warn = ti.level === 1;
  const chip = bad ? `<span class="tmchip bad">${esc(ti.why.split(' · ')[0])}</span>` : warn ? `<span class="tmchip warn">${esc(ti.why)}</span>` : `<span class="tmchip ${ti.inField ? 'ok' : ''}">${esc((REPORT_LABEL[ti.st.status] || 'w gotowości').toLowerCase())}</span>`;
  const sub = [TEAM_TYPE[t.kind || 0], nav ? 'nawigator ' + label(nav.id) : t.unit, ti.secs.map((x) => secName(x.no)).join(', ')].filter(Boolean).map(esc).join(' · ');
  return `<div class="tmcard ${bad ? 'bad' : warn ? 'warn' : ''}" data-tmcard="${t.no}" role="button" tabindex="0" style="--tc:${teamCol(t.no)}">
    <div class="row" style="gap:10px;align-items:center">${teamMini(t, ti.persons, bad)}<div class="col grow" style="gap:0;min-width:0"><b class="tmname">${esc(t.name || teamName(t.no))}${bad && ti.sos ? ` <span class="bad t12">${esc(ti.why)}</span>` : ''}</b><span class="t12 muted tmsub">${sub || 'bez sektora'}</span></div>${chip}</div>
    ${pct != null ? `<div class="tmbar"><i style="width:${Math.min(100, pct)}%"></i></div>` : ''}
    <div class="tmmeta"><span><i class="lkd ${lk.rc}"></i>radio ${agoOr(lk.r)}</span><span><i class="lkd ${lk.nc}"></i>internet ${agoOr(lk.n)}</span>${pct != null ? `<span>sektor ${pct}%</span>` : ''}<span class="${lo < rules().lowBat ? 'bad' : ''}">bat. ${lo <= 100 ? lo + '%' : '—'}</span></div>${ti.ms.filter((m) => m.sos || A.alarms.some((x) => x.kind === 'kontakt' && x.id === m.id)).map(obsadaItem).join('')}</div>`;   // SOS / brak kontaktu: ratownik z przyciskiem „Przyjmij” / „Wywołaj” w karcie zespołu
}
const obsTitle = (list) => { const n = teamList().filter((t) => (t.ids || []).length || t.extra).length; return n ? `Zespoły · ${n} · ${list.length} os.` : `Obsada · ${list.length}`; };
function obsadaHtml(list) {
  const tis = zesSorted().filter((ti) => ti.ids.length || ti.persons);
  const used = new Set(tis.flatMap((ti) => ti.ids));
  const rest = list.filter((m) => !used.has(m.id));
  if (!tis.length && !rest.length) return '<div class="t13 muted">Nikt jeszcze nie nadaje</div>';
  return tis.map(teamCardHtml).join('') + (rest.length ? (tis.length ? '<div class="tmhead"><b>Bez zespołu</b></div>' : '') + rest.map(obsadaItem).join('') : '');
}
function obsadaItem(m) {
  const sec = m.sector ? ` · sektor ${secName(m.sector)}` : '';
  if (m.sos) return `<div class="ditem sos"><div class="col"><b>${esc(label(m.id))} · SOS</b><span class="s">${esc((SOS_REASON[m.sos.reason] || 'SOS').toLowerCase())} · ${shortAgo(Date.now() - m.sos.since)} temu</span></div>${m.sos.acked ? '<span class="t12 ok" style="font-weight:700">przyjęte</span>' : `<button class="btn sos small" style="font-size:13px;letter-spacing:0" data-ack="${m.id}:${m.sos.seq}">Przyjmij</button>`}</div>`;
  const lost = A.alarms.find((a) => a.kind === 'kontakt' && a.id === m.id);
  if (lost) return `<div class="ditem sos"><div class="col"><b>${esc(label(m.id))} · brak kontaktu</b><span class="s">${heardTxt(m)} cisza · ${bat2(m)}${lost.acked ? ' · przyjęte' : ''}</span></div><button class="btn small" style="font-size:12px;min-height:34px" data-call="${m.id}">Wywołaj</button></div>`;
  if (isSilent(m)) return `<div class="ditem warn"><div class="col"><b>${esc(label(m.id))}${A.deputies.has(m.id) ? ' <span class="ztag">ZASTĘPCA</span>' : ''}${sec}</b><span class="s">${heardTxt(m)} bez sygnału · ${bat2(m)}${sigTxt(m) ? ' · ' + sigTxt(m) : ''}</span></div><span class="dot warn"></span></div>`;
  return `<div class="ditem"><div class="col"><b>${esc(label(m.id))}${A.deputies.has(m.id) ? ' <span class="ztag">ZASTĘPCA</span>' : ''}${sec}</b><span class="s">${m.heard ? heardTxt(m) : 'nie słyszany'} · ${bat2(m)}${m.hops != null && m.rxRadio ? ' · ' + hopTxt(m.hops) : ''}${linkTxt(m) ? ' · ' + linkTxt(m) : ''}${sigTxt(m) ? ' · ' + sigTxt(m) : ''}</span></div><span class="dot ${m.heard ? '' : 'off'}"></span></div>`;
}
const LOG_COL = ['#85B7EB', '#5DCAA5', '#ED93B1', '#AFA9EC', '#F0997B', '#97C459', '#FAC775', '#9FE1CB'];
const LOG_SYS = ['akcja', 'apel', 'zatwierdzenie', 'kontakt', 'alarm', 'punkt', 'plan'];
let logFilter = 'all';
/* kolory: SOS czerwony, dowódca w kolorze akcentu, każdy ratownik swój kolor, wpisy systemowe szare i mniejsze */
function logItem(e) {
  const sosWait = e.kind === 'sos' && e.ack === 'czeka';
  if (LOG_SYS.includes(e.kind)) return `<div class="lg sys">${hhmm(e.ts)} · system · ${e.id ? esc(label(e.id)) + ' · ' : ''}${esc(e.text)}</div>`;
  const need = logNeedsAck(e), cls = e.kind === 'sos' ? 'sos' : e.id ? '' : 'cmd';
  return `<div class="lg ${cls} ${need ? 'new' : ''}" ${e.id && cls !== 'sos' ? `style="--lc:${LOG_COL[e.id % LOG_COL.length]}"` : ''} ${need ? `data-logack="${logKey(e)}" role="button" tabindex="0" title="Kliknij, aby potwierdzić"` : ''}><div class="t13"><b>${hhmm(e.ts)} ${e.id ? esc(label(e.id)) : 'Dowódca'}</b> · ${esc(e.text)}${e.las ? ` <span class="muted">· ${esc(e.las)}</span>` : ''}${e.acks && e.acks.length ? ` <span class="ok" style="font-weight:700">· przyjęli: ${e.acks.map((i) => esc(label(i))).join(', ')}</span>` : ''}</div>${need && !sosWait ? '<span class="lgdot" aria-label="niepotwierdzone"></span>' : ''}${sosWait && me.isCmd ? `<button class="btn sos small" style="margin-left:auto;font-size:12px;letter-spacing:0;min-height:34px" data-ack="${e.id}:${e.seq}">Przyjmij</button>` : ''}</div>`;
}
let logWho = null;   // filtr: numer ratownika albo null
const logMatch = (e) => (logWho != null ? e.id === logWho && !LOG_SYS.includes(e.kind) : logFilter === 'all' ? true : logFilter === 'sys' ? LOG_SYS.includes(e.kind) : logFilter === 'cmd' ? !LOG_SYS.includes(e.kind) && !e.id : !LOG_SYS.includes(e.kind) && !!e.id);
const logList = (n) => A.log.filter(logMatch).slice(-n).reverse().map(logItem).join('') || '<div class="t13 muted">Pusto</div>';
/* 20.12.2026 — Dziennik od nowa (makieta D1): po lewej „Wymaga reakcji” (alarmy i meldunki czekające na dowódcę, z przyciskami),
 * po prawej oś czasu w blokach 10-minutowych z filtrami typu i szukaniem. Te same statusy w bloku są zwinięte w jeden wiersz,
 * wpisy systemowe w jeden wiersz na blok (rozwijany). Pole wiadomości do wszystkich na dole osi. */
const DZ_T = { al: ['ALARM', 'bad'], zn: ['ZNALEZISKO', 'warn'], me: ['MELDUNEK', ''], cmd: ['DOWÓDCA', 'acc'], st: ['STATUS', 'ok'], sys: ['SYSTEM', ''] };
const dzType = (e) => (e.kind === 'sos' || e.kind === 'kontakt' || e.kind === 'alarm' || e.kind === 'bat' ? 'al'
  : isClue(e.code) || e.kind === 'znalezisko' || e.kind === 'trop' || ((e.kind === 'gość' || e.kind === 'lokalizator') && /ZNALEZISKO/.test(e.text || '')) ? 'zn'
  : LOG_SYS.includes(e.kind) || e.kind === 'sys' ? 'sys'
  : e.id && e.code >= 0x20 && e.code <= 0x24 ? 'st'
  : !e.id && e.kind !== 'gość' && e.kind !== 'lokalizator' ? 'cmd' : 'me');
let logQ = '';
const dzOpen = new Set();   // rozwinięte bloki wpisów systemowych
const dzBadge = (t) => `<span class="chip dzb ${DZ_T[t][1]}">${DZ_T[t][0]}</span>`;
const dzWho = (e) => (e.id ? esc(label(e.id)) + (teamOf(e.id) ? ` <span class="muted" style="font-weight:400">· ${esc(teamName(teamOf(e.id)))}</span>` : '') : dzType(e) === 'cmd' ? 'Dowódca' : e.kind === 'gość' ? 'Gość' : e.kind === 'lokalizator' ? 'Lokalizator' : 'System');
const dzPass = (e) => { const t = dzType(e); if (logWho != null && e.id !== logWho) return false; if (logFilter !== 'all' && t !== logFilter) return false; return !logQ || ((e.text || '') + ' ' + (e.id ? label(e.id) : '')).toLowerCase().includes(logQ); };
function dzRow(e) {
  const t = dzType(e), need = logNeedsAck(e), col = t === 'al' ? 'var(--red)' : t === 'zn' ? 'var(--warn)' : t === 'cmd' ? 'var(--acc)' : t === 'st' ? 'var(--ok)' : 'var(--bord)';
  return `<div class="dzr lg ${t === 'cmd' ? 'cmd' : ''} ${need ? 'new' : ''}" style="--dc:${col}" ${need ? `data-logack="${logKey(e)}" role="button" tabindex="0" title="Kliknij, aby potwierdzić"` : ''}><span class="t13 muted dzt">${hhmm(e.ts)}</span>${dzBadge(t)}
    ${e.id ? `<button class="dzwho" data-lwho="${e.id}" title="Pokaż tylko wpisy tej osoby">${dzWho(e)}</button>` : `<b class="dzwho">${dzWho(e)}</b>`}
    <span class="dztx">${esc(e.text || '')}${e.las ? ` <span class="muted">· ${esc(e.las)}</span>` : ''}</span>
    ${need ? '<span class="zpill bad">czeka</span>' : e.acks && e.acks.length ? `<span class="t12 ok" style="font-weight:700;white-space:nowrap">przyjęli: ${e.acks.map((i) => esc(label(i))).join(', ')}</span>` : e.seen && e.id ? '<span class="t12 ok" style="font-weight:700;white-space:nowrap">potwierdzone</span>' : ''}
    ${e.lat != null ? `<button class="btn small dzm" data-dzmap="${e.lat},${e.lon}" aria-label="Pokaż na mapie" title="Pokaż na mapie">mapa</button>` : ''}</div>`;
}
function dzTimeline() {
  const list = A.log.filter(dzPass).slice(-400).reverse();
  if (!list.length) return `<div class="t13 muted" style="padding:10px 2px">${A.log.length ? 'Nic nie pasuje do filtra.' : 'Dziennik jest pusty.'}</div>`;
  const out = []; let i = 0;
  while (i < list.length) {
    const bk = Math.floor(list[i].ts / 600e3), blk = []; while (i < list.length && Math.floor(list[i].ts / 600e3) === bk) blk.push(list[i++]);
    const t0 = bk * 600e3;
    out.push(`<div class="sec dzh">${hhmm(t0)} – ${hhmm(t0 + 600e3)}</div>`);
    const sys = [], done = new Set();
    for (const e of blk) {
      const t = dzType(e);
      if (t === 'sys' && logFilter === 'all' && !logQ && !dzOpen.has(bk)) { sys.push(e); continue; }
      if (t === 'st' && logWho == null && !logQ) {   // te same statusy z jednego bloku w jednym wierszu
        if (done.has(e.code)) continue; done.add(e.code);
        const same = blk.filter((x) => dzType(x) === 'st' && x.code === e.code);
        if (same.length > 1) { const names = [...new Set(same.map((x) => label(x.id)))]; out.push(`<div class="dzr lg" style="--dc:var(--ok)"><span class="t13 muted dzt">${hhmm(e.ts)}</span>${dzBadge('st')}<b class="dzwho">${names.length} ${names.length < 5 ? 'osoby' : 'osób'}</b><span class="dztx">${esc(REPORT_LABEL[e.code] || e.text || '')} <span class="muted">— ${names.map(esc).join(', ')}</span></span></div>`); continue; }
      }
      out.push(dzRow(e));
    }
    if (sys.length) out.push(`<button class="lg sys dzsys" data-dzsys="${bk}">${hhmm(sys[0].ts)} · system · ${sys.length === 1 ? esc(sys[0].text || '') : `${sys.length} wpisów: ${esc((sys[0].text || '').slice(0, 70))}… · pokaż`}</button>`);
    else if (dzOpen.has(bk) && logFilter === 'all') out.push(`<button class="lg sys dzsys" data-dzsys="${bk}">zwiń wpisy systemowe</button>`);
  }
  return out.join('');
}
function dzBind() {
  app.querySelectorAll('#dziennik [data-dzsys]').forEach((b) => (b.onclick = () => { const k = +b.dataset.dzsys; dzOpen.has(k) ? dzOpen.delete(k) : dzOpen.add(k); $('dziennik').innerHTML = dzTimeline(); dzBind(); }));
  app.querySelectorAll('.dz2 [data-dzmap]').forEach((b) => (b.onclick = (ev) => { ev.stopPropagation(); const [la, lo] = b.dataset.dzmap.split(',').map(Number); showOnMap([[la, lo]], 16); }));
  app.querySelectorAll('#dziennik [data-lwho]').forEach((b) => (b.onclick = (ev) => { ev.stopPropagation(); logWho = b.dataset.lwho === '' || logWho === +b.dataset.lwho ? null : +b.dataset.lwho; render(true); }));
}
function scrDziennik() {
  const wait = A.log.filter(logNeedsAck).reverse(), n = wait.length, attn = attnItems().length;
  const cnt = { all: A.log.length }; for (const e of A.log) { const t = dzType(e); cnt[t] = (cnt[t] || 0) + 1; }
  if (!DZ_T[logFilter] && logFilter !== 'all') logFilter = 'all';
  const recent = A.log.filter((e) => e.seen && e.id && ['meldunek', 'raport', 'sos'].includes(e.kind)).slice(-5).reverse();
  const card = (e) => { const t = dzType(e); return `<div class="dzcard ${t === 'al' ? 'k-bad' : t === 'zn' ? 'k-warn' : ''}"><div class="row" style="gap:8px;flex-wrap:nowrap">${dzBadge(t)}<b style="font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${dzWho(e)}</b><span class="grow"></span><span class="t12 muted" style="white-space:nowrap">${hhmm(e.ts)} · ${ago(e.ts)}</span></div>
      <div style="font-size:16px">${esc(e.text || '')}</div>
      <div class="row" style="gap:6px"><button class="btn acc small" data-logok="${logKey(e)}">Potwierdź</button>${e.lat != null ? `<button class="btn small" data-dzmap="${e.lat},${e.lon}">Na mapie</button>` : ''}${A.action ? `<button class="btn small" data-dzreply="${e.id}">Odpowiedz</button>` : ''}${e.kind === 'sos' ? `<button class="btn small" data-call="${e.id}">Wywołaj</button>` : ''}</div></div>`; };
  const fch = (k, name, cls = '') => `<button class="chipsel ${logWho == null && logFilter === k ? 'on' : ''}" data-lf="${k}">${name} <b class="${cls}">${cnt[k] || 0}</b></button>`;
  return `${dHeader()}<div class="dgrid dz2">
    <div class="zbar"><b style="font-size:22px">Dziennik</b><span class="t13 muted">${A.log.length} wpisów${n ? ` · <span class="bad">${n} czeka na potwierdzenie</span>` : ''}</span></div>
    <div class="card dzleft"><div class="row" style="gap:8px"><div class="sec" style="${n + attn ? 'color:var(--red-t);font-weight:800' : ''}">Wymaga reakcji</div>${n + attn ? `<span class="zpill bad">${n + attn}</span>` : ''}<span class="grow"></span><button class="btn small ${n ? '' : 'hidden'}" id="logAckAll">Potwierdź wszystkie</button></div>
      ${attn ? attnHtml() : ''}
      <div class="list" id="logWait">${wait.map(card).join('') || (attn ? '' : '<div class="note-ok">Nic nie czeka — meldunki potwierdzone, alarmów brak.</div>')}</div>
      ${recent.length ? `<div class="sec" style="margin-top:6px">Potwierdzone ostatnio</div>${recent.map((e) => `<div class="row t13" style="gap:8px;flex-wrap:nowrap"><span class="muted" style="width:40px">${hhmm(e.ts)}</span><b style="white-space:nowrap">${esc(label(e.id))}</b><span style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(e.text || '')}</span></div>`).join('')}` : ''}
      <div class="t12 muted" style="margin-top:auto">Tu trafia to, co czeka na decyzję dowódcy: SOS, brak kontaktu, meldunki i raporty z sektorów. Licznik przy „Dziennik” pokazuje, ile czeka.</div></div>
    <div class="card dzright">
      <div class="row" style="gap:6px;flex-wrap:wrap">${fch('all', 'Wszystko')}${fch('zn', 'Znaleziska', 'warn')}${fch('al', 'Alarmy', 'bad')}${fch('me', 'Meldunki')}${fch('cmd', 'Dowódca')}${fch('st', 'Statusy')}${fch('sys', 'System')}
        ${logWho != null ? `<button class="btn small on" data-lwho="">${esc(label(logWho))} ✕</button>` : ''}<span class="grow"></span>
        <input id="dzQ" type="search" value="${esc(logQ)}" placeholder="Szukaj w dzienniku…" aria-label="Szukaj w dzienniku" style="width:230px;min-height:36px;font-size:14px"></div>
      <div class="list" id="dziennik" data-n="400">${dzTimeline()}</div>
      <div class="row" style="gap:8px;flex-wrap:nowrap"><input id="bcText" maxlength="24" placeholder="Wiadomość do wszystkich, np. zbiórka przy bazie" aria-label="Wiadomość do wszystkich (do 12 znaków)" style="flex:1"><button class="btn acc small" id="bcBtn" style="min-height:48px" ${A.action ? '' : 'disabled'}>Wyślij</button>${A.action ? '<button class="btn small" data-chatopen style="min-height:48px">Czat z zespołami</button>' : ''}</div></div>
  </div>`;
}
const secChips = () => [...A.sectors.values()].map((s) => `<span class="chip ${SEC_CLS[s.status] || ''}" style="${SEC_CLS[s.status] ? '' : `border-color:${secCol(s.status)}`}">${secName(s.no)} · ${(SECTOR_STATUS[s.status] || '').toLowerCase()}${s.pct ? ' · ' + s.pct + '%' : ''}</span>`).join('');
const droneListHtml = () => {
  const l = activeDrones(5 * 60e3), pts = [...A.points.values()];
  return (l.length ? `<div class="sec" style="margin-top:6px">Drony · ${l.length}${store.get('droneRelay', false) ? ' · do zespołów' : ''}</div><div class="list">${l.map(droneItem).join('')}</div>` : '')
    + (pts.length ? `<div class="sec" style="margin-top:6px">Punkty · ${pts.length}</div><div class="list">${pts.map((p) => `<button class="ditem" data-ptedit="${p.no}" style="text-align:left"><div class="col"><b>${esc(p.name)}</b><span class="s">${esc(POINT_KIND[p.kind] || '')}${p.radius ? ' · ' + p.radius + ' m' : ''}</span></div><span class="sq" style="background:${ptCol(p.kind)}"></span></button>`).join('')}</div>` : '');
};
/* ---------- „Wymaga uwagi”: tylko to, co odbiega od normy, od najpilniejszego, z akcją jednym kliknięciem ---------- */
const ATT_PRI = { adsb: 0, wx: 6, draft: 2, perm: 3, sos: 0, kontakt: 1, gsos: 1, geo: 2, teren: 3, bezruch: 4, powrot: 5, praca: 6, bat: 7, zmeczenie: 8 };
function attnItems() {
  if (!me.isCmd || !A.action) return [];
  const out = [], n = Date.now(), at = (lat, lon) => (lat != null ? `${(+lat).toFixed(6)},${(+lon).toFixed(6)}` : '');
  for (const m of A.members.values()) if (m.id && m.sos) out.push({ k: 'sos', id: m.id, col: 'var(--sos)', t: `SOS · ${label(m.id)}`, b: `${esc((SOS_REASON[m.sos.reason] || 'SOS').toLowerCase())} · ${shortAgo(n - m.sos.since)} temu${m.sos.acked ? ' · przyjęte' : ''}`, show: at(m.lat, m.lon) });
  for (const a of activeAlarms()) {
    const m = A.members.get(a.id) || {}, nm = esc(label(a.id)), tm = teamList().find((x) => (x.ids || []).includes(a.id)), sec = tm ? [...A.sectors.values()].find((x) => x.team === tm.no) : null;
    if (a.kind === 'kontakt') out.push({ k: a.kind, id: a.id, col: 'var(--sos)', t: `${nm} — brak kontaktu`, b: `cisza ${heardTxt(m)}${m.lat != null ? ' · ostatnia pozycja na mapie' : ''}`, show: at(m.lat, m.lon), call: a.id });
    else if (a.kind === 'geo') out.push({ k: a.kind, id: a.id, col: 'var(--sos)', t: `${nm} poza sektorem${sec ? ' ' + secName(sec.no) : ''}`, b: 'Kilka kolejnych pozycji za granicą — tyraliera mogła znieść azymut.', show: at(m.lat, m.lon), back: a.id });
    else if (a.kind === 'teren') out.push({ k: a.kind, id: a.id, col: 'var(--sos)', t: `${nm} blisko zagrożenia`, b: esc(a.what || 'stromy stok albo woda'), show: at(m.lat, m.lon), warnTo: a.id });
    else if (a.kind === 'bezruch') out.push({ k: a.kind, id: a.id, col: 'var(--warn)', t: `${nm} nie rusza się od ${Math.max(1, Math.round((n - a.since) / 60e3))} min`, b: `Status „Szuka”, pozycje dochodzą (${heardTxt(m)} temu${m.posVia === 'net' ? ', internetem' : ''}). Może trop albo uraz.`, show: at(m.lat, m.lon), call: a.id });
    else if (a.kind === 'powrot') { const s = A.sectors.get(a.id); out.push({ k: a.kind, id: a.id, col: 'var(--warn)', t: `${secName(a.id)}: minął czas powrotu`, b: 'Zespół nie złożył raportu po powrocie.', show: s && s.points && s.points[0] ? at(s.points[0].lat, s.points[0].lon) : '' }); }
    else if (a.kind === 'praca') { const s = A.sectors.get(a.id); out.push({ k: a.kind, id: a.id, col: 'var(--muted)', t: `${secName(a.id)}: czas pracy przekroczony`, b: esc(a.what || ''), show: s && s.points && s.points[0] ? at(s.points[0].lat, s.points[0].lon) : '' }); }
    else if (a.kind === 'bat') out.push({ k: a.kind, id: a.id, col: 'var(--warn)', t: `${nm} — słaba bateria`, b: bat2(m), show: at(m.lat, m.lon) });
    else if (a.kind === 'gsos') out.push({ k: a.kind, id: a.id, col: 'var(--sos)', t: 'SOS od gościa', b: '', show: '' });
  }
  for (const { t, w } of tiredTeams().filter(({ t, w }) => !wtAcked.has(t.no + ':' + w.level))) out.push({ k: 'zmeczenie', id: t.no, col: 'var(--warn)', t: `${esc(t.name || teamName(t.no))}: długo w terenie`, b: `bez przerwy ${wtHm(w.cont)} · łącznie ${wtHm(w.total)}`, wt: t.no + ':' + w.level });
  for (const d of A.drafts) { const c = d.points.reduce((o, p) => ({ lat: o.lat + p.lat / d.points.length, lon: o.lon + p.lon / d.points.length }), { lat: 0, lon: 0 }); out.push({ k: 'draft', id: d.from, col: 'var(--warn)', t: `Projekt sektora od ${esc(label(d.from))}`, b: `${d.points.length} narożników · ${hhmm(d.at)} · na mapie przerywana pomarańczowa linia`, show: at(c.lat, c.lon), draft: d.key }); }
  // pogoda: ostrzeżenia, które zaczną się w ciągu 2 h albo już trwają (prognoza dociągana w tle, panel Pogoda — szczegóły)
  if (A.action) for (const a of wxSoon(A.action.baseLat, A.action.baseLon)) if (!wxAcked.has(a.key)) out.push({ k: 'wx', id: a.key, col: a.k === 'gust' || a.k === 'dron' || a.k === 'cape' ? 'var(--sos)' : 'var(--warn)', t: `Pogoda: ${esc(a.b)}`, b: esc(a.t), wx: a.key });
  for (const a of adsbAlerts()) { const key = a.k + ':' + (a.lvl ?? 'd'); if (!adsbAcked.has(key)) out.push({ k: 'adsb', id: a.k, col: a.lvl >= 3 || a.lvl == null ? 'var(--sos)' : 'var(--warn)', t: `Samolot blisko drona ${esc(extName(a.by))}`, b: `${esc(a.cs || a.icao || 'ADS-B')}${a.dist != null ? ' · ' + (a.dist / 1000).toFixed(1).replace('.', ',') + ' km' : ''}${a.ralt != null ? ' · ' + (a.ralt > 0 ? '+' : '') + Math.round(a.ralt) + ' m' : ''}${a.lvl != null ? ' · AirSense: ' + ADSB_LVL[a.lvl] : ''}`, show: at(a.lat, a.lon), ad: key }); }
  for (const q of A.permAsks) out.push({ k: 'perm', id: q.id, col: 'var(--warn)', t: `${esc(label(q.id))} prosi o uprawnienie`, b: esc(PERM_LABEL[q.bit] || ''), perm: q.id + ':' + q.bit });
  return out.sort((a, b) => (ATT_PRI[a.k] ?? 9) - (ATT_PRI[b.k] ?? 9));
}
function attnHtml(compact = false) {
  const it = attnItems();
  if (!it.length) return A.action ? '<div class="note-ok">Wszystko w normie — pakiety, ruch i sektory bez uwag.</div>' : '';
  const btn = (txt, attr, acc) => `<button class="btn small ${acc ? 'acc' : ''}" ${attr}>${txt}</button>`;
  return it.map((x) => `<div class="attn" style="border-left-color:${x.col}"><b>${x.t}</b>${x.b && !compact ? `<span>${x.b}</span>` : ''}<div class="row" style="gap:6px;flex-wrap:wrap">${[
    x.call != null ? btn('Wywołaj', `data-call="${x.call}"`, true) : '',
    x.back != null ? btn('Wyślij: wróć', `data-attback="${x.back}"`, true) : '',
    x.warnTo != null ? btn('Ostrzeż', `data-attwarn="${x.warnTo}"`, true) : '',
    x.draft ? btn('Zatwierdź', `data-dfok="${x.draft}"`, true) + btn('Popraw', `data-dfed="${x.draft}"`) + btn('Odrzuć', `data-dfno="${x.draft}"`) : '',
    x.perm ? btn('Nadaj', `data-pmok="${x.perm}"`, true) + btn('Odmów', `data-pmno="${x.perm}"`) : '',
    x.show ? btn('Pokaż', `data-attshow="${x.show}"`, x.call == null && x.back == null && x.warnTo == null && !x.draft) : '',
    x.wx ? btn('Pogoda', 'data-wxgo="1"') + btn('Wiem', `data-wxack="${x.wx}"`) : x.ad ? btn('Wiem', `data-adack="${x.ad}"`) : x.wt ? btn('Wiem', `data-wtack="${x.wt}"`) : x.k !== 'sos' && !x.draft && !x.perm ? btn('Wiem', `data-alack="${x.k}:${x.id}"`) : '',
  ].join('')}</div></div>`).join('');
}
const apelTxt = (list) => (A.apel ? `Ostatni apel ${hhmm(A.apel.at)} · ${A.apel.replies.size}/${list.filter((m) => m.heard).length} odpowiedzi` : 'Apel: jeszcze nie było');
function scrMapaD() {
  const list = membersList().filter((m) => m.id !== 0);
  return `${dHeader()}<div class="${onemapCls()}">${rail()}
    <div class="dcol l">${A.action ? `<div class="sec" id="attN">Wymaga uwagi · ${attnItems().length}</div><div class="list" id="attn">${attnHtml()}</div>` : ''}<div class="row between"><div class="sec" id="obsN">${obsTitle(list)}</div>${visChk('ludzie')}</div><div class="list" id="obsada">${obsadaHtml(list)}</div>
      <div id="droneList">${droneListHtml()}</div>
      <div style="flex:1"></div><div class="t12 muted" id="apelInfo" style="border:1px dashed var(--bord);border-radius:12px;padding:10px 12px">${apelTxt(list)}</div>
      <div class="row"><input id="bcText" maxlength="24" placeholder="Wiadomość do wszystkich" aria-label="Wiadomość do wszystkich (do 12 znaków)"><button class="btn acc small" id="bcBtn" style="min-height:48px">Wyślij</button></div>
      <div class="row"><button class="btn small grow" data-report ${A.action ? '' : 'disabled'}>Raport + GPX</button><button class="btn small grow" data-handover ${A.action ? '' : 'disabled'}>Przekaż zmianę</button><button class="btn small grow" id="endBtn" ${A.action ? '' : 'disabled'}>Zakończ akcję</button></div></div>
    <div class="dmap"><div id="map" class="map"></div>${mapTools()}
            <div class="rt" style="position:absolute;right:12px;top:12px;z-index:601;display:flex;flex-direction:column;gap:8px;align-items:flex-end"><button class="ibtn" data-layers aria-label="Warstwy mapy">${svg(IC.layers)}</button>${wyw.lkp ? `<button class="btn small ${store.get('ringsOn', true) ? 'on' : ''}" id="ringsBtn" style="background:var(--surf)">Kręgi ISRID</button>` : ''}<button class="btn small ${pointMode ? 'on' : ''}" id="ptBtn" style="background:var(--surf)">${pointMode ? 'Dotknij mapy…' : '+ Punkt'}</button><button class="btn small ${OS.on && OS.list.length ? 'on' : ''}" id="osmBtn" style="background:var(--surf)">Obiekty OSM${OS.on && OS.list.length ? ' · ' + OS.list.length : ''}</button><button class="btn small ${measPts ? 'on' : ''}" id="measBtn" style="background:${measPts ? '' : 'var(--surf)'}">Pomiar</button><button class="btn small" id="printBtn" style="background:var(--surf)">Drukuj</button>${A.action ? `<button class="btn small ${RP.on ? 'on' : ''}" id="rpBtn" style="background:${RP.on ? '' : 'var(--surf)'}">Odtwarzanie</button>` : ''}</div>${rpBar()}
      <div id="measBox" class="measbox hidden"></div>
      <div class="br"><span class="chip" id="airChip" style="border-radius:10px;padding:8px 12px">Kanał zajęty ${myAirPct().toFixed(1)}% · ostatnia godzina</span></div>
    </div>
    </div>`;
}

/* ---------- dowódca: Zespoły (dowolna liczba, rodzaj, jednostka, ratownicy z radiem i bez) ---------- */
const TEAM_IC = ['🚶', '🐕', '🚁', '🏍️', '🐎', '🚤', '•', '◆', '▮▮▮', 'T', 'R'];
const ST_ORDER = [REPORT.ST_READY, REPORT.ST_SEARCHING, REPORT.ST_RETURN, REPORT.ST_DONE];
const teamsOfSec = (s) => (s && s.team ? [teamName(s.team)] : []);
/* ratownicy słyszani w akcji, którzy nie są w żadnym zespole */
const freeRescuers = () => membersList().filter((m) => m.id && !teamOf(m.id));
/* 20.12.2026 — Zespoły od nowa (makieta B): po lewej krótka lista sortowana od najpilniejszych, po prawej pełny obraz wybranego zespołu.
 * Narzędzia (zgłoszenia, lokalizator, goście, trackery, paczka, ekrany, zastępca) pod jednym przyciskiem, progi alarmów w osobnym oknie. */
let zesSel = 0, zesFilter = 'all', zesDismiss = false;
function teamInfo(t) {
  const ids = t.ids || [], ms = ids.map((i) => A.members.get(i)).filter(Boolean);
  const heard = ms.filter((m) => m.heard).map((m) => silentFor(m));
  const minAgo = heard.length ? Math.min(...heard) : null;
  const lost = ms.find((m) => A.alarms.some((x) => x.kind === 'kontakt' && x.id === m.id)), sos = ms.find((m) => m.sos);
  const st = teamStatus(t), secs = teamSectors(t.no);
  const task = secs.map((x) => A.tasks.get(x.no)).find((k) => k && k.sentAt && !k.debrief);
  const late = !!(task && task.due && Date.now() > task.due);
  const w = teamWork(t.no), wBad = w.level === 'alarm' || w.level === 'total', quiet = minAgo != null && minAgo > 3 * 60e3;
  const level = sos || lost || late || wBad ? 2 : quiet || w.level === 'warn' ? 1 : 0;
  const why = sos ? `SOS · ${label(sos.id)}` : lost ? `BRAK KONTAKTU · ${label(lost.id)}` : late ? `po czasie powrotu ${shortAgo(Date.now() - task.due)}` : wBad ? (w.level === 'total' ? 'do zmiany — czas łączny' : `${wtHm(w.cont)} bez przerwy`) : quiet ? `cisza ${shortAgo(minAgo)}` : w.level === 'warn' ? `${wtHm(w.cont)} bez przerwy` : '';
  const inField = st.status === REPORT.ST_SEARCHING || st.status === REPORT.ST_RETURN;
  return { t, ids, ms, minAgo, lost, sos, st, secs, task, late, w, level, why, inField, mesh: ids.length > 0, persons: ids.length + (t.extra || 0) };
}
const zesSorted = () => teamList().map(teamInfo).sort((a, b) => b.level - a.level || (b.inField - a.inField) || a.t.no - b.t.no);
const ST_COL = (s) => (s === REPORT.ST_SEARCHING ? 'var(--acc)' : s === REPORT.ST_RETURN ? 'var(--blue)' : s === REPORT.ST_DONE ? 'var(--muted)' : 'var(--ok-t)');
const wtTxt = (w) => (w.inField ? wtHm(w.cont) : w.brk ? 'przerwa ' + wtHm(w.brk) : '—');
const secTag = (x) => `<span class="stag" style="border-color:${secCol(x.status)}">${secName(x.no)}</span>`;
function zesRow(i) {
  const t = i.t, edge = i.level === 2 ? 'bad' : i.level === 1 ? 'warn' : '';
  return `<button class="zl ${edge} ${t.no === zesSel ? 'sel' : ''}" data-zsel="${t.no}" aria-pressed="${t.no === zesSel}">
    <span class="zic" title="${esc(TEAM_TYPE[t.kind] || '')}">${TEAM_IC[t.kind] || '•'}</span>
    <span class="zn"><b>${esc(t.name)}</b><span class="t12 ${i.level === 2 ? 'bad' : i.level === 1 ? 'warn' : 'muted'}">${esc(i.why || [t.unit, i.persons + ' os.'].filter(Boolean).join(' · '))}</span></span>
    <span class="zs">${i.secs.slice(0, 2).map(secTag).join(' ')}${i.secs.length > 2 ? ` <span class="t12 muted">+${i.secs.length - 2}</span>` : ''}${i.secs.length ? '' : '<span class="t12 muted">bez sektora</span>'}</span>
    <b class="zst" style="color:${ST_COL(i.st.status)}">${esc(REPORT_LABEL[i.st.status] || '')}</b>
    <span class="zc t13">${i.mesh ? `<span class="dot ${i.lost || i.sos ? 'bad' : i.minAgo != null && i.minAgo > 3 * 60e3 ? 'warn' : i.minAgo == null ? 'off' : 'ok'}"></span> ${i.minAgo == null ? 'nie słyszany' : shortAgo(i.minAgo)}` : '<span class="muted">bez radia</span>'}</span>
    <b class="zw t13 ${i.w.level === 'alarm' || i.w.level === 'total' ? 'bad' : i.w.level === 'warn' ? 'warn' : ''}">${wtTxt(i.w)}</b></button>`;
}
/* 20.12.2026: w szczegółach zespołu prawdziwa mała mapa (zwykła, rastrowa, z najszybszym podkładem — jak mini-mapa Pulpitu) zamiast szkicu:
 * sektory zespołu, końcówki śladów, ostatnie pozycje ratowników i gości. Mapa żyje poza szablonem ekranu (jeden element przepinany po każdym
 * odświeżeniu), więc nie przeładowuje kafli przy każdej ramce. Kadr zmienia się tylko przy zmianie zespołu albo jego sektorów. */
let zMap = null, zMapEl = null, zMapGroup = null, zMapKey = '';
const zMapHold = {};
function zMapMount() {
  const slot = $('zMapSlot');
  if (!slot) return;
  const t = A.teams.get(+slot.dataset.zno); if (!t) return;
  if (!zMapEl) { zMapEl = document.createElement('div'); zMapEl.className = 'map'; zMapEl.style.cssText = 'width:100%;height:100%'; }
  slot.appendChild(zMapEl);
  if (!zMap) {
    zMap = L.map(zMapEl, { zoomControl: false, attributionControl: false, fadeAnimation: false }).setView([unitBase().lat, unitBase().lon], 13);
    applyLayers(zMap, zMapHold, { fast: true }); zMapGroup = L.layerGroup().addTo(zMap); L.control.zoom({ position: 'bottomright' }).addTo(zMap);
  }
  zMap.invalidateSize({ pan: false });
  const i = teamInfo(t), fit = [];
  zMapGroup.clearLayers();
  for (const x of i.secs) if (x.points && x.points.length > 2) {
    const ll = x.points.map((p) => [p.lat, p.lon]); fit.push(...ll);
    L.polygon(ll, { color: secCol(x.status), weight: 3, fillColor: secCol(x.status), fillOpacity: 0.14, interactive: false }).addTo(zMapGroup).bindTooltip(secName(x.no), { permanent: true, direction: 'center', className: 'seclab' });
  }
  for (const m of i.ms) {
    const tr = (m.track || []).slice(-120).map((q) => [q[0], q[1]]);
    if (tr.length > 1) { L.polyline(tr, { color: '#1a1a1a', weight: 7, opacity: 0.55, lineCap: 'round', lineJoin: 'round', interactive: false }).addTo(zMapGroup); L.polyline(tr, { color: '#ffd400', weight: 4, opacity: 1, lineCap: 'round', lineJoin: 'round', interactive: false }).addTo(zMapGroup); }   // 21.12.2026: ślad zespołu żółty z ciemną obwódką (był kropkowany, ledwo widoczny)
    if (m.lat != null) { const bad = m.sos || A.alarms.some((x) => x.kind === 'kontakt' && x.id === m.id); fit.push([m.lat, m.lon]); L.circleMarker([m.lat, m.lon], { radius: 7, color: '#fff', weight: 2.5, fillColor: cssv(bad ? '--red' : '--ok'), fillOpacity: 1, interactive: false }).addTo(zMapGroup).bindTooltip(esc(label(m.id)), { permanent: true, direction: 'right', offset: [8, 0], className: 'seclab' }); }
  }
  for (const g of GS.list) if (g.status === 'approved' && g.team === t.name && g.lat != null) { fit.push([g.lat, g.lon]); L.circleMarker([g.lat, g.lon], { radius: 6, color: '#000', weight: 2, fillColor: '#fff', fillOpacity: 1, interactive: false }).addTo(zMapGroup).bindTooltip(esc(String(g.name).split(' ')[0]), { permanent: true, direction: 'right', offset: [8, 0], className: 'seclab' }); }
  const key = t.no + '|' + i.secs.map((x) => x.no + ':' + (x.points || []).length).join(',') + '|' + (fit.length > 0);
  if (key !== zMapKey) {   // nowy zespół albo inne sektory — nowy kadr; pozycje same kadru nie ruszają (dowódca mógł przesunąć mapę)
    zMapKey = key;
    if (fit.length > 1) zMap.fitBounds(L.latLngBounds(fit), { padding: [26, 26], maxZoom: 16, animate: false });
    else if (fit.length) zMap.setView(fit[0], 15, { animate: false });
    else if (A.action) zMap.setView([A.action.baseLat, A.action.baseLon], 13, { animate: false });
  }
}
function zesDetail(i) {
  const t = i.t, callId = (i.sos || i.lost || i.ms.find((m) => m.id === t.nav) || i.ms[0] || {}).id;
  const guests = GS.list.filter((g) => g.status === 'approved' && g.team && g.team === t.name);
  const secNos = i.secs.map((x) => x.no);
  const hist = A.log.filter((e) => (e.id && i.ids.includes(e.id)) || (e.sector && secNos.includes(e.sector)) || (e.text && e.text.includes(t.name))).slice(-8).reverse();
  const cov = i.secs.length ? Math.round(i.secs.reduce((a, x) => a + coverage(x), 0) / i.secs.length) : null;
  const ha = i.secs.reduce((a, x) => a + areaHa(x.points), 0);
  const tile = (l, v, sub, cls = '') => `<div class="ztile"><span class="t12 muted">${l}</span><b class="${cls}">${v}</b><span class="t12 muted">${sub}</span></div>`;
  const alarm = i.level === 2 ? `<span class="zpill bad">${esc(i.why)}</span>` : i.level === 1 ? `<span class="zpill warn">${esc(i.why)}</span>` : '';
  return `<div class="row" style="gap:12px;flex-wrap:nowrap"><span class="zic big">${TEAM_IC[t.kind] || '•'}</span>
      <div class="col grow" style="gap:0;min-width:0"><b style="font-size:26px;line-height:1.15">${esc(t.name)}</b><span class="t13 muted">${esc([TEAM_TYPE[t.kind], t.unit, i.persons + (i.persons === 1 ? ' osoba' : ' os.'), t.nav ? 'nawigator ' + label(t.nav) : '', i.mesh ? '' : 'bez radia'].filter(Boolean).join(' · '))}${t.phone ? ` · <a href="tel:${esc(t.phone.replace(/\s/g, ''))}">${esc(t.phone)}</a>` : ''}</span></div>${alarm}</div>
    <div class="row" style="gap:8px;flex-wrap:wrap">
      ${callId ? `<button class="btn acc small" data-call="${callId}">Wywołaj zespół</button>` : t.phone ? `<a class="btn acc small" href="tel:${esc(t.phone.replace(/\s/g, ''))}">Zadzwoń</a>` : ''}
      <button class="btn small" data-zmap="${t.no}">Pokaż na mapie</button><span class="grow"></span>
      <span class="row" style="gap:4px;flex-wrap:nowrap"><button class="btn small" style="padding:0 10px" data-tst="${t.no}:-1" aria-label="Poprzedni status">‹</button><b style="color:${ST_COL(i.st.status)};white-space:nowrap;min-width:96px;text-align:center">${esc(REPORT_LABEL[i.st.status] || '')}</b><button class="btn small" style="padding:0 10px" data-tst="${t.no}:1" aria-label="Następny status">›</button></span>
      <button class="btn small" data-zcard="${t.no}">Karta zadania</button><button class="btn small" data-tedit="${t.no}">Edycja</button></div>
    <div class="ztiles">
      ${tile('Kontakt', i.mesh ? (i.minAgo == null ? '—' : shortAgo(i.minAgo)) : 'ręcznie', i.mesh ? `alarm po ${watchMin()} min ciszy` : 'zespół bez radia — status strzałkami', i.lost || i.sos ? 'bad' : i.minAgo != null && i.minAgo > 3 * 60e3 ? 'warn' : '')}
      ${tile('Czas pracy', wtTxt(i.w), `łącznie ${wtHm(i.w.total)}${i.w.level === 'total' ? ' · do zmiany' : ''}`, i.w.level === 'alarm' || i.w.level === 'total' ? 'bad' : i.w.level === 'warn' ? 'warn' : '')}
      ${tile('Powrót', i.task ? (i.task.due ? hhmm(i.task.due) : 'bez godz.') : '—', i.task ? (i.late ? 'po czasie ' + shortAgo(Date.now() - i.task.due) : i.task.due ? 'za ' + shortAgo(i.task.due - Date.now()) : 'zadanie wysłane') : 'brak wysłanego zadania', i.late ? 'bad' : '')}
      ${tile('Pokrycie śladem', cov == null ? '—' : cov + '%', i.secs.length ? `${i.secs.map((x) => secName(x.no)).join(', ')} · ${ha.toFixed(1).replace('.', ',')} ha` : 'bez sektora')}</div>
    <div class="zcols"><div class="col" style="gap:6px;min-width:0">
      <div class="sec">Skład</div>
      ${i.ms.map((m) => { const bad = m.sos || A.alarms.some((x) => x.kind === 'kontakt' && x.id === m.id); return `<div class="zmem"><span class="dot ${bad ? 'bad' : isSilent(m) ? 'warn' : m.heard ? 'ok' : 'off'}"></span><b>${esc(label(m.id))} · nr ${m.id}</b><span class="t13 muted">${m.id === t.nav ? 'nawigator' : 'ratownik'}${A.deputies.has(m.id) ? ' · zastępca' : ''}</span><span class="t13 ${bad ? 'bad' : ''}">${m.sos ? 'SOS' : m.heard ? heardTxt(m) + ' temu' : 'nie słyszany'}</span><span class="t13 muted">${bat2(m)}</span><button class="btn small" style="min-height:32px" data-call="${m.id}">Wywołaj</button></div>`; }).join('')}
      ${i.ids.filter((id) => !A.members.has(id)).map((id) => `<div class="zmem"><span class="dot off"></span><b>${esc(label(id))} · nr ${id}</b><span class="t13 muted">nie słyszany w tej akcji</span></div>`).join('')}
      ${guests.map((g) => `<div class="zmem"><span class="dot ${g.sos ? 'bad' : g.posAt && Date.now() - g.posAt < 180e3 ? 'ok' : 'off'}"></span><b>${esc(g.name)}</b><span class="t13 muted">gość QR${g.unit ? ' · ' + esc(g.unit) : ''}</span><span class="t13">${g.posAt ? shortAgo(Date.now() - g.posAt) + ' temu' : 'bez pozycji'}</span>${g.phone ? `<a class="t13" href="tel:${esc(String(g.phone).replace(/\s/g, ''))}">${esc(g.phone)}</a>` : ''}</div>`).join('')}
      ${t.extra ? `<div class="zmem"><span class="dot off"></span><b>+ ${t.extra} ${t.extra === 1 ? 'osoba' : 'os.'} bez radia</b></div>` : ''}
      ${i.persons + guests.length ? '' : '<div class="t13 muted">Zespół nie ma jeszcze ludzi — dodaj ich w „Edycja” albo przydziel z listy „Do przydziału”.</div>'}
      <div class="sec" style="margin-top:8px">Zadanie</div>
      <div class="t13">${i.secs.length ? i.secs.map(secTag).join(' ') : '<span class="muted">Bez sektora.</span>'}${i.task ? ` · ${esc(i.task.goal || 'przeszukanie sektora')} · wysłane ${hhmm(i.task.sentAt)}${(i.task.acks || []).length ? ', przyjęte' : ', bez potwierdzenia'}` : i.secs.length ? ' <span class="muted">· zadanie jeszcze nie wysłane (zakładka Zadania)</span>' : ''}</div>
      ${t.comment ? `<div class="t13"><span class="muted">Uwagi:</span> ${esc(t.comment)}</div>` : ''}
      <div class="sec" style="margin-top:8px">Historia zespołu</div>
      ${hist.map((e) => `<div class="zev t13"><span class="muted">${hhmm(e.ts)}</span><span class="dot ${e.kind === 'sos' || e.kind === 'kontakt' || e.kind === 'alarm' ? 'bad' : isClue(e.code) ? 'warn' : 'ok'}"></span><span>${e.id ? esc(label(e.id)) + ': ' : ''}${esc(e.text || '')}</span></div>`).join('') || '<div class="t13 muted">Brak wpisów w dzienniku.</div>'}
    </div>
    <div class="col" style="gap:6px;min-width:0"><div class="sec">Sektor i ostatnie pozycje</div><div class="zmap" id="zMapSlot" data-zno="${t.no}"></div></div></div>`;
}
/* 20.12.2026 (makieta Z2): narzędzia w stałej kolumnie po prawej — nazwa i stan każdego w dwóch liniach; kliknięcie otwiera panel w miejscu szczegółów zespołu */
function zesToolsBar() {
  const pend = A.pending.size, gp = GS.list.filter((g) => g.status === 'pending').length, gok = GS.list.filter((g) => g.status === 'approved').length;
  const locOn = GS.locs.map(locView).filter((l) => !l.stopped), locPos = locOn.some((l) => l.posAt), c = wtCfg();
  const it = (k, name, sub, cls = 'muted') => `<button class="ztool ${extTab === k ? 'on' : ''}" data-ext="${k}" aria-pressed="${extTab === k}"><b>${name}</b><span class="t12 ${cls}">${sub || '&nbsp;'}</span></button>`;
  return `<div class="ztools card"><div class="sec">Narzędzia</div>
    ${it('zgl', 'Zgłoszenia', pend ? pend + ' czeka' : `zatwierdzonych ${A.approved.size}`, pend ? 'bad' : 'muted')}
    ${it('gos', 'Goście QR', GS.act ? (gp ? gp + ' czeka' : gok ? gok + ' w akcji' : 'otwarte') : 'zamknięte', gp ? 'bad' : GS.act ? 'ok' : 'muted')}
    ${it('lok', 'Lokalizator SMS', locOn.length ? (locPos ? 'pozycja' : locOn.length + ' link') : 'brak linków', locPos ? 'ok' : locOn.length ? 'warn' : 'muted')}
    ${it('trk', 'Trackery', extDevs().length ? extActive().length + '/' + extDevs().length + ' aktywne' : 'brak', extDevs().length ? 'ok' : 'muted')}
    ${it('pak', 'Paczka misji', A.action ? 'promień ' + packInfo().r + ' km' : 'po starcie akcji', A.action ? 'ok' : 'muted')}
    ${it('ekr', 'Ekrany', SCR.links.length ? SCR.links.length + (SCR.links.length === 1 ? ' link' : ' linki') : 'brak linków', SCR.links.length ? 'ok' : 'muted')}
    ${A.action ? it('zas', 'Zastępca', A.deputies.size ? [...A.deputies.keys()].map((id) => esc(label(id))).slice(0, 2).join(', ') : 'brak') : ''}
    <button class="ztool" id="zLimits"><b>Progi alarmów</b><span class="t12 muted">${watchMin()} min · ${c.warn / 60} h</span></button>
    <div class="t12 muted" style="margin-top:auto">Kliknięcie otwiera panel w miejscu szczegółów zespołu.</div></div>`;
}
/* progi alarmów: brak kontaktu i czas pracy — w oknie, nie na ekranie zespołów */
function zesLimitsSheet() {
  const el = openSheet('', () => {});
  const draw = () => {
    const box = el.querySelector('.sheetbox'), c = wtCfg(), ch = (key, vals, cur, fmt) => vals.map((v) => `<button class="chipsel ${cur === v ? 'on' : ''}" data-zl="${key}:${v}">${fmt(v)}</button>`).join('');
    box.innerHTML = `<div class="row between"><div class="t17">Progi alarmów</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
      <div class="sec">Brak kontaktu</div><div class="row" style="flex-wrap:wrap;gap:6px">${ch('watch', [5, 10, 15, 20, 30], watchMin(), (v) => v + ' min')}</div>
      <div class="t12 muted">Po tylu minutach bez żadnej ramki od ratownika — alarm. Zespoły bez radia prowadzisz ręcznie (status strzałkami).</div>
      <div class="sec">Czas pracy bez przerwy — ostrzeżenie</div><div class="row" style="flex-wrap:wrap;gap:6px">${ch('warn', [120, 180, 240], c.warn, (v) => v / 60 + ' h')}</div>
      <div class="sec">Czas pracy bez przerwy — alarm</div><div class="row" style="flex-wrap:wrap;gap:6px">${ch('alarm', [180, 240, 300], c.alarm, (v) => v / 60 + ' h')}</div>
      <div class="sec">Do zmiany po łącznym czasie w terenie</div><div class="row" style="flex-wrap:wrap;gap:6px">${ch('total', [480, 600, 720], c.total, (v) => v / 60 + ' h')}</div>
      <div class="t12 muted">Przerwa liczy się od ${c.minBreak} min. Skład zespołu z radiem idzie do telefonów i radiów ramką ZESPÓŁ.</div>`;
    box.querySelector('[data-x]').onclick = () => el.remove();
    box.querySelectorAll('[data-zl]').forEach((b) => (b.onclick = () => { const [k, v] = b.dataset.zl.split(':'); if (k === 'watch') setWatchMin(+v); else { setWtCfg(k, +v); if (wtCfg().alarm <= wtCfg().warn) setWtCfg('alarm', wtCfg().warn + 60); } draw(); render(true); }));
  };
  draw();
}
/* osoba z sieci bez zespołu → wybór zespołu */
function zesAssignSheet(id) {
  const teams = teamList();
  const el = openSheet(`<div class="row between"><div class="t17">${esc(label(id))} · nr ${id}</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
    <div class="t13 muted">Wybierz zespół. Sektor i zadanie osoba przejmuje z zespołu.</div>
    <div class="col" style="gap:6px">${teams.map((t) => `<button class="btn" data-zas="${t.no}" style="justify-content:space-between">${esc(t.name)}<span class="t12 muted">${teamSectors(t.no).map((x) => secName(x.no)).join(', ') || 'bez sektora'}</span></button>`).join('') || '<div class="t13 muted">Nie ma jeszcze zespołów.</div>'}
    <button class="btn acc" data-zas="new">+ Nowy zespół</button></div>`, () => {});
  el.querySelectorAll('[data-zas]').forEach((b) => (b.onclick = () => act(async () => {
    if (b.dataset.zas === 'new') { el.remove(); return teamSheet(null); }
    const t = A.teams.get(+b.dataset.zas); await saveTeam({ ...t, ids: [...new Set([...(t.ids || []), id])], nav: t.nav || id });
    el.remove(); zesSel = t.no; toast(`${label(id)} → ${t.name}`, 1800); render(true);
  })));
}
/* zastępca dowódcy na komputerze: lista zastępców, nadanie roli */
function deputyCard() {
  const deps = [...A.deputies], cand = membersList().filter((m) => m.id && !A.deputies.has(m.id));
  return `<div class="card" style="grid-column:1/3"><div class="row between" style="flex-wrap:wrap;gap:8px"><div class="sec">Zastępca dowódcy</div>
    <span class="row" style="gap:6px">${cand.length ? `<select id="zDepSel" aria-label="Ratownik">${cand.map((m) => `<option value="${m.id}">${esc(label(m.id))} · nr ${m.id}</option>`).join('')}</select><button class="btn small acc" id="zDepAdd">Ustaw jako zastępcę</button>` : ''}</span></div>
    ${deps.length ? `<div class="row" style="flex-wrap:wrap;gap:8px">${deps.map(([id, p]) => `<button class="btn small" data-zdep="${id}"><span class="ztag">ZASTĘPCA</span> ${esc(label(id))} · ${permCount(p)}/${PERM_LABEL.length} ✎</button>`).join('')}</div>` : '<div class="t13 muted">Brak. Zastępca pracuje na telefonie — najpierw ustal przez radio, potem nadaj uprawnienia. Jego polecenia wykonuje ten komputer; projekty sektorów trafiają do „Wymaga uwagi”.</div>'}</div>`;
}
function scrZespoly() {
  const list = zesSorted(), free = freeRescuers().filter((m) => !A.pending.has(m.id)), freeSec = [...A.sectors.values()].filter((s) => !s.team);
  const persons = list.reduce((n, i) => n + i.persons, 0), inField = list.filter((i) => i.inField).length;
  const groups = { all: list, uw: list.filter((i) => i.level > 0), ter: list.filter((i) => i.inField), baz: list.filter((i) => !i.inField), br: list.filter((i) => !i.mesh) };
  if (!groups[zesFilter]) zesFilter = 'all';
  const shown = groups[zesFilter];
  if (!A.pending.size) zesDismiss = false; else if (!extTab && !zesDismiss) extTab = 'zgl';   // czekające zgłoszenia otwierają się same — raz, do zamknięcia
  if (!list.some((i) => i.t.no === zesSel)) zesSel = list.length ? list[0].t.no : 0;
  const cur = list.find((i) => i.t.no === zesSel);
  const gPend = GS.list.filter((g) => g.status === 'pending'), wait = A.pending.size + gPend.length + free.length;
  const panel = extTab === 'zgl' ? approvalCard() : extTab === 'lok' ? locatorCard() : extTab === 'gos' ? guestsCard() : extTab === 'pak' ? packCard() : extTab === 'trk' ? extCard() : extTab === 'zas' && A.action ? deputyCard() : '';
  const fch = (k, name, cls = '') => `<button class="chipsel ${zesFilter === k ? 'on' : ''}" data-zf="${k}">${name} <b class="${cls}">${groups[k].length}</b></button>`;
  return `${dHeader()}<div class="dgrid zes2">
    <div class="zbar"><b style="font-size:22px">Zespoły</b><span class="t13 muted">${list.length} · osób ${persons} · w terenie ${inField}</span><span class="grow"></span>
      <button class="btn acc small" id="teamAdd">+ Nowy zespół</button>
</div>
    <div class="zleft">
      <div class="row" style="gap:6px;flex-wrap:wrap">${fch('all', 'Wszystkie')}${fch('uw', 'Wymaga uwagi', groups.uw.length ? 'bad' : '')}${fch('ter', 'W terenie')}${fch('baz', 'W bazie')}${groups.br.length ? fch('br', 'Bez radia') : ''}</div>
      <div class="zlist">${shown.map(zesRow).join('') || `<div class="t13 muted" style="padding:10px 2px">${list.length ? 'Żaden zespół nie pasuje do tego filtra.' : 'Brak zespołów. Dodaj zespół i przypisz do niego ratowników słyszanych w sieci albo podaj liczbę osób bez radia (np. PSP, policja).'}</div>`}</div>
      <div class="card zwait"><div class="row" style="gap:8px"><div class="sec">Do przydziału</div>${wait ? `<span class="zpill bad">${wait}</span>` : ''}<span class="grow"></span>
          <label class="row" style="gap:6px;align-items:center" title="Zatwierdzanie zgłoszeń z radia automatycznie (duże akcje)"><input type="checkbox" id="autoAppr" ${autoApprove() ? 'checked' : ''} style="width:20px;height:20px;min-height:0"><span class="t12">auto</span></label></div>
        <div class="row" style="flex-wrap:wrap;gap:6px">
          ${[...A.pending.entries()].map(([id, p]) => `<button class="chip bad" data-ext="zgl" data-keep="1">${p.nav ? `Nawigator · ${esc(p.nav.full)} · ${p.nav.persons} os.` : `Radio · ${esc(label(id))} nr ${id}`}</button>`).join('')}
          ${gPend.map((g) => `<button class="chip bad" data-ext="gos" data-keep="1">QR · ${esc(g.name)}${g.unit ? ', ' + esc(g.unit) : ''}</button>`).join('')}
          ${free.map((m) => `<button class="chip warn" data-zfree="${m.id}">W sieci · ${esc(label(m.id))} nr ${m.id}</button>`).join('')}
          ${wait ? '' : '<span class="t13 muted">Nikt nie czeka.</span>'}</div>
        ${freeSec.length ? `<div class="row" style="flex-wrap:wrap;gap:6px;align-items:center"><span class="t12 muted">Sektory bez zespołu:</span>${freeSec.slice(0, 12).map((x) => `<span class="stag">${secName(x.no)}</span>`).join('')}${freeSec.length > 12 ? `<span class="t12 muted">+${freeSec.length - 12}</span>` : ''}</div>` : ''}</div>
    </div>
    <div class="zright">${panel ? `<div class="row"><button class="btn small" id="zBack">← Wróć do zespołu</button></div>${panel}` : cur ? `<div class="card zdet">${zesDetail(cur)}</div>` : '<div class="card zdet"><div class="t13 muted">Wybierz zespół z listy albo dodaj nowy.</div></div>'}</div>
    ${zesToolsBar()}
  </div>`;
}
let showApproved = false;
let extTab = '';
/* ---------- kierunek marszu, Course-Up, stromizna, tryb kieszeniowy (od 5.12.2026) ---------- */
const myTrack = () => (A.members && A.members.get(me.id) ? A.members.get(me.id).track : []);
const curHeading = () => myHeading(myTrack());
const orientCourse = () => !me.isCmd && GL_MAP && store.get('orient', 'north') === 'course';
let courseT = 0;
function applyCourse() {
  if (!orientCourse() || !map || !map.gl || pos.lat == null || Date.now() - courseT < 250) return;
  const h = curHeading(); if (!h) return;
  courseT = Date.now();
  map.gl.easeTo({ bearing: h.deg, center: [pos.lon, pos.lat], duration: 240, essential: true });
}
compass.on('change', () => { applyCourse(); if (pocketOn) pocketDraw(); });
async function toggleCourse() {
  const on = store.get('orient', 'north') !== 'course';
  store.set('orient', on ? 'course' : 'north');
  if (on) { const ok = await startCompass(); toast(ok ? 'Mapa obraca się kierunkiem marszu (w ruchu z GPS, w miejscu z kompasu)' : 'Bez zgody na kompas — obrót tylko w ruchu, z GPS', 3500); applyCourse(); }
  else { if (map && map.gl) map.gl.easeTo({ bearing: 0, duration: 300 }); toast('Północ u góry', 1500); }
  render(true);
}
/* ostrzeżenie przed stromizną: co 10 s, gdy ratownik przeszedł ≥ 8 m */
let stP = null, stT = 0, stBusy = false;
async function steepTick() {
  if (me.isCmd || demo.on || !store.get('steepOn', true) || pos.lat == null || stBusy || Date.now() - stT < 10000) return;
  if (stP && distM(stP, pos) < 8) return;
  stBusy = true; stT = Date.now(); stP = { lat: pos.lat, lon: pos.lon };
  try {
    const h = curHeading(), hit = await steepest(elevAt, stP, h ? h.deg : null), lim = store.get('steepDeg', 30);
    if (shouldWarn(hit, lim)) {
      navigator.vibrate?.([300, 120, 300, 120, 300]);
      const txt = `Stromo ${h ? 'przed tobą' : 'obok'}: ok. ${Math.round(hit.deg)}° za ${hit.d} m (${dirName(hit.b)})`;
      toast(txt + ' — model wygładza skarpy, uważaj', 7000); pushNote?.({ title: 'Stromizna', body: txt });
    }
  } catch { /* brak modelu wysokości */ } finally { stBusy = false; }
}
gps.on('fix', () => { if (demo.on) return; applyCourse(); steepTick(); if (pocketOn) pocketDraw(); });

/* tryb kieszeniowy: czarny ekran bez mapy — azymut marszu, strzałka do sektora (albo do punktu akcji), odległość do
 * krawędzi, kolejka. Mapa nie rysuje się w tle (oszczędza baterię). Wyjście: przytrzymaj ekran 1 s. */
let pocketOn = false, pocketEl = null, pocketIv = null;
function sectorGeo() {
  const sc = A.mySector != null && A.sectors.get(A.mySector);
  const pts = sc && sc.points && sc.points.length >= 3 ? sc.points : null;
  if (!pts || pos.lat == null) return null;
  const k = Math.cos(pos.lat * Math.PI / 180), X = (p) => [(p.lon - pos.lon) * 111320 * k, (p.lat - pos.lat) * 111320];
  const q = pts.map(X); let inside = false, best = null;
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
    const [xi, yi] = q[i], [xj, yj] = q[j];
    if ((yi > 0) !== (yj > 0) && 0 < ((xj - xi) * (0 - yi)) / (yj - yi) + xi) inside = !inside;
    const dx = xj - xi, dy = yj - yi, L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, -(xi * dx + yi * dy) / L2));
    const px = xi + t * dx, py = yi + t * dy, d = Math.hypot(px, py);
    if (!best || d < best.d) best = { d, b: (Math.atan2(px, py) * 180 / Math.PI + 360) % 360 };
  }
  return { inside, d: best.d, b: best.b, name: secName ? secName(A.mySector) : 'sektor ' + A.mySector };
}
function pocketDraw() {
  if (!pocketEl) return;
  const h = curHeading(), g = sectorGeo(), base = A.action && pos.lat != null ? { d: distM(pos, { lat: A.action.baseLat, lon: A.action.baseLon }), b: bearing(pos, { lat: A.action.baseLat, lon: A.action.baseLon }) } : null;
  const tgt = g && !g.inside ? { ...g, t: 'do sektora' } : g ? { ...g, t: 'do krawędzi' } : base ? { ...base, t: 'do punktu akcji' } : null;
  const rot = tgt ? tgt.b - (h ? h.deg : 0) : 0, qn = qCount();
  const m = (v) => (v >= 1000 ? (v / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(v) + ' m');
  pocketEl.querySelector('.pk-az').textContent = h ? Math.round(h.deg) + '°' : '—';
  pocketEl.querySelector('.pk-azs').textContent = h ? (h.src === 'gps' ? 'kurs z GPS' : 'kompas') : COMP.on ? 'stój chwilę albo idź' : 'dotknij „Kompas”';
  pocketEl.querySelector('.pk-arr').style.transform = `rotate(${rot}deg)`;
  pocketEl.querySelector('.pk-arr').style.opacity = tgt ? 1 : 0.2;
  pocketEl.querySelector('.pk-d').textContent = tgt ? m(tgt.d) : '—';
  pocketEl.querySelector('.pk-t').textContent = tgt ? (g ? (g.inside ? `w sektorze ${g.name} · ` : `${g.name} · `) : '') + tgt.t + (h ? '' : ' · strzałka od północy') : pos.lat == null ? 'czekam na pozycję GPS' : 'bez akcji — strzałka pojawi się po dołączeniu';
  pocketEl.querySelector('.pk-q').textContent = qn ? `Kolejka · ${qn}` : 'Wszystko wysłane';
  pocketEl.querySelector('.pk-q').className = 'pk-q' + (qn ? ' warn' : '');
}
function pocketOpen() {
  if (pocketOn) return;
  pocketOn = true; document.body.classList.add('pocket');
  pocketEl = document.createElement('div'); pocketEl.id = 'pocket'; pocketEl.setAttribute('role', 'dialog'); pocketEl.setAttribute('aria-label', 'Tryb kieszeniowy');
  pocketEl.innerHTML = `<div class="pk-top"><span class="pk-azs"></span><button class="btn small" id="pkComp">Kompas</button></div>
    <div class="pk-az" aria-label="Azymut marszu"></div>
    <svg class="pk-arr" viewBox="-50 -50 100 100" width="190" height="190" aria-hidden="true"><path d="M0 -44 L22 18 L0 6 L-22 18 Z" fill="currentColor"/></svg>
    <div class="pk-d"></div><div class="pk-t"></div><div class="pk-q"></div>
    <div class="pk-exit">Przytrzymaj ekran 1 s, aby wrócić do mapy</div>`;
  document.body.appendChild(pocketEl);
  pocketEl.querySelector('#pkComp').onclick = async (e) => { e.stopPropagation(); const ok = await startCompass(); toast(ok ? 'Kompas włączony' : 'Brak zgody na kompas', 2000); pocketDraw(); };
  let hold = null;
  const down = (e) => { if (e.target.closest('button')) return; hold = setTimeout(pocketClose, 1000); };
  const up = () => clearTimeout(hold);
  pocketEl.addEventListener('pointerdown', down); pocketEl.addEventListener('pointerup', up); pocketEl.addEventListener('pointercancel', up); pocketEl.addEventListener('pointerleave', up);
  startCompass().catch(() => {});
  pocketDraw(); pocketIv = setInterval(pocketDraw, 1000);
  navigator.vibrate?.(60);
}
function pocketClose() {
  pocketOn = false; clearInterval(pocketIv); document.body.classList.remove('pocket');
  if (pocketEl) pocketEl.remove(); pocketEl = null;
  navigator.vibrate?.([40, 60, 40]);
  setTimeout(() => { if (map) { map.invalidateSize?.(); map.gl?.resize?.(); } }, 50);
}
/* ---------- trackery zewnętrzne: Traccar / OsmAnd i Garmin inReach przez serwer MeSAR ---------- */
function extCard() {
  const devs = extDevs(), net = netOn();
  const row = (d) => { const x = EXT.list.get(d.t) || {}, age = x.at ? Date.now() - x.at : null;
    return `<div class="row" style="flex-wrap:wrap;gap:8px;align-items:center;border-top:1px solid var(--bord);padding:8px 0">
      <b style="min-width:120px">${esc(d.n)}</b><span class="t12 muted">${d.kind === 'inreach' ? 'Garmin inReach · MapShare ' + esc(d.ms) : 'Traccar / OsmAnd · kod <code>' + d.t + '</code>'}</span>
      <span class="t13 ${age == null ? 'muted' : age > 10 * 60e3 ? 'warn' : 'ok'}" style="margin-left:auto">${age == null ? 'brak pozycji' : shortAgo(age) + (x.batt != null ? ' · bateria ' + Math.round(x.batt) + '%' : '') + (x.spd != null ? ' · ' + Math.round(x.spd * 3.6) + ' km/h' : '')}</span>
      ${x.lat != null ? `<button class="btn small" data-extgo="${d.t}">Pokaż</button>` : ''}<button class="btn small" data-extdel="${d.t}">Usuń</button></div>`; };
  return `<div class="card" style="grid-column:1/3"><div class="sec">Trackery spoza radia · pojazdy, quady, Garmin inReach</div>
    <div class="t13">Pozycje przychodzą przez serwer MeSAR (internet albo satelita Garmina) i są widoczne tylko na mapie dowódcy. ${net ? '' : '<b class="warn">Potrzebny internet.</b>'}</div>
    <div class="t12 muted">Urządzenie nie zna klucza kanału, więc jego pozycje leżą na serwerze jawnie przez 48 h (bez nazw — nazwy są tylko tutaj). Nie dodawaj trackera osoby zaginionej.</div>
    ${devs.map(row).join('') || '<div class="t13 muted" style="padding:8px 0">Brak trackerów.</div>'}
    <div style="display:grid;grid-template-columns:2fr 1.3fr 1.3fr 1.3fr auto;gap:8px;margin-top:8px;border-top:1px solid var(--bord);padding-top:10px;align-items:center">
      <input id="extN" placeholder="Nazwa, np. Quad OSP" maxlength="30" aria-label="Nazwa trackera">
      <select id="extK" aria-label="Rodzaj"><option value="osmand">Traccar / OsmAnd</option><option value="inreach">Garmin inReach</option></select>
      <input id="extMs" placeholder="MapShare ID (inReach)" aria-label="Identyfikator MapShare">
      <input id="extPw" type="password" placeholder="hasło MapShare" autocomplete="off" aria-label="Hasło MapShare (jeśli ustawione)">
      <button class="btn acc" id="extAddBtn" ${net ? '' : 'disabled'}>Dodaj</button></div>
    <div class="t12 muted" style="margin-top:6px"><b>Traccar Client</b> (telefon w pojeździe, Android / iPhone) albo tracker z protokołem OsmAnd: adres serwera <code>${esc(osmandUrl())}</code>, identyfikator urządzenia = kod z listy, częstotliwość 30 s.
      <b>inReach</b>: identyfikator z adresu share.garmin.com/<i>ID</i>, w ustawieniach MapShare włączone udostępnianie; serwer sprawdza go co minutę.</div></div>`;
}
function bindExt() {
  if ($('extAddBtn')) $('extAddBtn').onclick = () => act(async () => {
    const kind = $('extK').value, t = await extAdd({ n: $('extN').value, kind, ms: $('extMs').value, pw: $('extPw').value });
    toast(kind === 'inreach' ? 'Dodano inReach — pierwsza pozycja do minuty' : `Dodano — w Traccar Client wpisz identyfikator ${t}`, 4000); render(true);
  });
  app.querySelectorAll('[data-extdel]').forEach((b) => (b.onclick = () => act(async () => { await extDel(b.dataset.extdel); render(true); })));
  app.querySelectorAll('[data-extgo]').forEach((b) => (b.onclick = () => { const x = EXT.list.get(b.dataset.extgo); if (x) { dtab = 'mapa'; render(true); setTimeout(() => map && map.setView([x.lat, x.lon], Math.max(map.getZoom(), 15)), 300); } }));
}
function drawExt() {
  if (!me.isCmd) return;
  const col = cssv('--blue') || '#3b82f6';
  for (const x of extActive(6 * 3600e3)) {
    const age = Date.now() - x.at, old = age > 10 * 60e3;
    const mk = L.circleMarker([x.lat, x.lon], { radius: 8, color: cssv('--bg') || '#000', weight: 2, fillColor: old ? cssv('--muted') : col, fillOpacity: 1 }).addTo(layers);
    tip(mk, `${esc(extName(x.t))} · ${shortAgo(age)}${x.batt != null ? ' · ' + Math.round(x.batt) + '%' : ''}`, 'ml', 'right', [12, 0]);
  }
}
/* ---------- paczka misji (offline-first, etap 4) ----------
 * Kod QR (albo samo „Dołącz”) daje ratownikowi: akcję i obszar mapy do pobrania (wektor BDOT + wysokość, albo OSM).
 * Sektor, punkty IPP/LKP i zespół przychodzą zaszyfrowanym kanałem akcji i zostają w telefonie (działa bez sieci).
 * W kodzie NIE ma klucza kanału (członek grupy ma go w aplikacji, gość nigdy), danych osoby z SARIA ani punktów wrażliwych. */
function packInfo() {
  const a = A.action; if (!a) return { r: 0 };
  let far = 0; const d = (lat, lon) => distM({ lat: a.baseLat, lon: a.baseLon }, { lat, lon });
  for (const sc of A.sectors.values()) for (const q of sc.points || []) far = Math.max(far, d(q.lat, q.lon));
  for (const pt of A.points.values()) if (pt.lat != null) far = Math.max(far, d(pt.lat, pt.lon) + (pt.radius || 0));
  return { a: a.id, n: a.name || '', c: [+a.baseLat.toFixed(5), +a.baseLon.toFixed(5)], r: Math.min(10, Math.max(3, Math.ceil(far / 1000 + 1))) };
}
const b64u = (t) => btoa(unescape(encodeURIComponent(t))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (t) => decodeURIComponent(escape(atob(t.replace(/-/g, '+').replace(/_/g, '/'))));
const packUrl = () => `${/^https?:$/.test(location.protocol) ? location.origin + location.pathname.replace(/[^/]*$/, '') : 'https://app.mesar.pl/'}index.html#pm=${b64u(JSON.stringify({ v: 1, ...packInfo() }))}`;
function packCard() {
  if (!A.action) return `<div class="card" style="grid-column:1/3"><div class="sec">Paczka misji</div><div class="t13 muted">Najpierw rozpocznij akcję.</div></div>`;
  const pi = packInfo();
  return `<div class="card" style="grid-column:1/3"><div class="row between" style="flex-wrap:wrap;gap:12px;align-items:flex-start">
    <div class="col" style="flex:1;min-width:260px;gap:6px"><div class="sec">Paczka misji — przed wyjściem w teren</div>
      <div class="t13">Ratownik skanuje kod aparatem telefonu (albo po prostu dołącza do akcji) — telefon sam pobiera <b>mapę obszaru akcji</b> (promień ${pi.r} km wokół punktu akcji, obejmuje sektory i punkty) do pracy bez zasięgu.</div>
      <div class="t12 muted">Sektor, punkty IPP / LKP i skład zespołu przychodzą zaszyfrowanym kanałem akcji i zostają w telefonie. W kodzie nie ma klucza kanału ani danych osoby zaginionej — gość z samym kodem nie dołączy do kanału grupy.</div>
      <div class="t12 muted">Najlepiej pobrać w remizie albo w bazie, na Wi-Fi lub dobrym LTE.</div></div>
    <div style="padding:8px;background:#fff;border-radius:12px">${qrSvg(packUrl(), 220)}</div></div></div>`;
}
/* ratownik: pobranie mapy obszaru akcji (z kodu QR albo przy „Dołącz”) — raz na akcję */
let packBusy = false;
async function packDownload(pk, quiet = false) {
  if (packBusy || !pk || !pk.c) return;
  if (store.get('packDone', null) === pk.a + ':' + pk.r + ':' + (rescVecOn() ? 'v' : 'r')) { if (!quiet) toast('Mapa obszaru akcji jest już w telefonie', 2200); return; }
  packBusy = true;
  try {
    if (!quiet) toast('Pobieram mapę obszaru akcji…', 2000);
    const res = await downloadArea({ lat: pk.c[0], lon: pk.c[1] }, pk.r, rescKeys(), null);
    if (res.ok && res.fail < res.total * 0.2) store.set('packDone', pk.a + ':' + pk.r + ':' + (rescVecOn() ? 'v' : 'r'));
    toast(res.fail >= res.total * 0.2 ? `Mapa obszaru pobrana częściowo (${res.ok}/${res.total}) — spróbuj na lepszym zasięgu` : `Mapa obszaru akcji w telefonie (${pk.r} km, ${res.ok} kafelków)`, 3500);
  } catch (e) { if (!quiet) toast('Nie pobrano mapy: ' + e.message, 3000); } finally { packBusy = false; }
}
function packFromHash() {
  const m = /[#&]pm=([A-Za-z0-9_-]+)/.exec(location.hash); if (!m) return;
  let pk; try { pk = JSON.parse(unb64u(m[1])); } catch { return; }
  history.replaceState(null, '', location.pathname + location.search);
  if (!pk || pk.v !== 1 || !Array.isArray(pk.c) || !(pk.r > 0 && pk.r <= 10)) return;
  store.set('pack', pk);
  if (me.isCmd) return;
  openSheet(`<div class="row between"><div class="t17">Paczka misji</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
    <div class="t15"><b>${esc(pk.n || 'Akcja ' + pk.a)}</b></div>
    <div class="t13">Mapa obszaru akcji: promień ${pk.r} km${rescVecOn() || (GL_MAP && store.get('rescVec', true)) ? ' · wektor BDOT10k z wysokością' : ' · mapa OSM'}. Sektor, punkty i zespół przyjdą zaszyfrowanym kanałem po dołączeniu.</div>
    <button class="btn acc big" id="pkGo" style="width:100%">Pobierz mapę obszaru</button>`, (el, close) => {
    el.querySelector('#pkGo').onclick = () => { close(); checkRescVecAt(pk.c[0], pk.c[1]).then(() => packDownload(pk)); };
  });
}
async function checkRescVecAt(lat, lon) { if (me.isCmd || !GL_MAP) return; const on = await bdotCovers(lat, lon); store.set('rescVecLast', on); if (setRescVec(on) && map) applyMapLayers(); }
/* 21.12.2026 (makieta P4): jeden wiersz na nawigatora — dane z telefonu, liczba osób, sektor jednym kliknięciem, zatwierdzenie = nowy zespół */
const AP = { sec: new Map(), cnt: new Map(), team: new Map() };
function navRow(id, p, teams) {
  const n = p.nav || null, w = whoIs(id), cnt = AP.cnt.get(id) || (n && n.persons) || 1, pick = AP.sec.get(id) || 0, tsel = AP.team.get(id) || '';
  const free = [...A.sectors.values()].filter((x) => !x.team && x.status !== 2 && x.status !== 5).sort((a, b) => a.no - b.no);
  const nextName = `STP-${String(nextTeamNo()).padStart(2, '0')}`;
  const btn = tsel ? `Zatwierdź → ${esc(teamName(+tsel))}` : pick ? `Zatwierdź → ${nextName}` : 'Zatwierdź bez sektora';
  return `<div class="card navrow" style="flex-direction:row;background:var(--bg);gap:16px;align-items:center;flex-wrap:wrap;border-color:${pick || tsel ? 'var(--acc)' : 'var(--bord)'}">
    <div style="min-width:220px;flex:1 1 220px"><div class="t17"><b>${esc(n ? n.full : (w && w.name) || label(id))}</b> <span class="muted">· nr ${id}${p.name && n ? ' · ' + esc(p.name) : ''}</span></div>
      <div class="t13">${n && n.phone ? `<a href="tel:${esc(n.phone)}">${esc(n.phone)}</a>` : w && w.phone ? `<a href="tel:${esc(w.phone.replace(/\s/g, ''))}">${esc(w.phone)}</a>` : '<span class="warn">brak telefonu — starsza aplikacja</span>'} · zgłosił się ${hhmm(p.ts)}</div>
      ${n && n.unit ? `<div class="t13 muted">wpisał: <i>${esc(n.unit)}</i></div>` : ''}</div>
    <div style="text-align:center"><div class="t12 muted">osób w zespole</div><div class="row" style="gap:6px;align-items:center"><button class="btn small" data-apcnt="${id}" data-d="-1" aria-label="Mniej osób" style="width:44px">−</button><b class="t20" style="min-width:30px;text-align:center">${cnt}</b><button class="btn small" data-apcnt="${id}" data-d="1" aria-label="Więcej osób" style="width:44px">+</button></div></div>
    <div style="flex:2 1 300px;min-width:0"><div class="t12 muted">sektor — jedno kliknięcie</div><div class="row" style="gap:6px;flex-wrap:wrap">${free.length ? free.map((x) => `<button class="btn small ${pick === x.no ? 'acc' : ''}" data-apsel="${id}" data-no="${x.no}" style="min-width:64px">${esc(secName(x.no))}</button>`).join('') : '<span class="t13 muted">brak wolnych sektorów</span>'}</div></div>
    <div style="display:flex;flex-direction:column;gap:6px;width:240px">
      <button class="btn ${pick || tsel ? 'acc' : ''}" data-appr="${id}">${btn}</button>
      <div class="row" style="gap:6px"><select data-aptm="${id}" style="flex:1;min-width:0;min-height:34px;padding:2px 8px;font-size:13px"><option value="">do zespołu…</option>${teams.map((t) => `<option value="${t.no}" ${+tsel === t.no ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select><button class="btn small" data-rej="${id}">Odrzuć</button></div></div></div>`;
}
function approvalCard() {
  const pend = [...A.pending.entries()].sort((a, b) => a[1].ts - b[1].ts);
  const appr = [...A.approved.keys()].sort((a, b) => a - b);
  const teams = teamList(), secs = [...A.sectors.values()];
  const who = (id) => { const w = whoIs(id); return `${esc(label(id))} · nr ${id}${w && w.name && w.name !== label(id) ? ` · <span class="muted">${esc(w.name)}</span>` : ''}${w && w.phone ? ` · <a href="tel:${esc(w.phone.replace(/\s/g, ''))}">${esc(w.phone)}</a>` : ''}`; };
  return `<div class="card" style="grid-column:1/3"><div class="row between" style="flex-wrap:wrap"><div class="sec">Zgłoszenia do akcji${pend.length ? ` · <span class="bad">${pend.length} czeka</span>` : ''}</div>
      <span class="t12 muted">„auto” na pasku — zatwierdzanie automatyczne (duże akcje)</span></div>
    ${pend.length ? pend.map(([id, p]) => navRow(id, p, teams)).join('')
      : '<div class="t13 muted">Nikt nie czeka. Ratownik po dołączeniu do akcji zgłasza się sam (radiem i internetem) — tu go zatwierdzasz i przydzielasz.</div>'}
    <div class="row" style="gap:8px;align-items:center"><button class="btn small" id="apprList">${showApproved ? 'Ukryj' : 'Pokaż'} zatwierdzonych (${appr.length})</button></div>
    ${showApproved ? `<div class="row" style="flex-wrap:wrap;gap:6px">${appr.map((id) => `<span class="chip">${esc(label(id))} · nr ${id} · kod ${A.approved.get(id).code} <button class="btn small" style="min-height:28px;padding:0 8px" data-revoke="${id}">Odbierz dostęp</button><button class="btn small" style="min-height:28px;padding:0 8px;color:var(--red)" data-mdel="${id}">Usuń z akcji</button></span>`).join('') || '<span class="t13 muted">Brak</span>'}</div>` : ''}
  </div>`;
}
const LOC_SAY = ['Zostań w miejscu, idziemy do Ciebie', 'Włącz latarkę w telefonie', 'Krzyknij lub zagwiżdż co minutę', 'Jesteśmy blisko — odezwij się', 'Oszczędzaj baterię, nie zamykaj strony'];
function locatorCard() {
  const on = guestsAvailable() || (GS.act && GS.act.demo);
  return `<div class="card" style="grid-column:1/3"><div class="row between" style="flex-wrap:wrap"><div class="sec">Lokalizator osoby zaginionej</div>
      <div class="row" style="gap:6px"><button class="btn small" id="locSms">Nanieś SMS z pozycją</button><button class="btn small ${on ? 'acc' : ''}" id="locNew" ${on ? '' : 'disabled'}>+ Nowy link</button></div></div>
    ${GS.locs.length ? GS.locs.map(locView).map((l) => `<div class="row" style="flex-wrap:wrap;gap:8px;align-items:center;border-top:1px solid var(--bord);padding-top:8px">
        <span class="t13 grow"><b>${esc(l.name)}</b> · ${l.stopped ? 'zatrzymany' : l.posAt ? `<span class="ok">pozycja${l.viaSms ? ' z SMS' : ''} ${shortAgo(Date.now() - l.posAt)} temu</span> · ±${Math.round(l.acc || 0)} m${l.batt != null ? ' · bateria ' + l.batt + '%' : ''}` : l.opened ? '<span class="warn">link otwarty, czekam na pozycję</span>' : 'link jeszcze nieotwarty'}${l.state ? ` · <b class="${l.state === 'ok' || l.state === 'slysze' ? '' : 'bad'}">${esc(LOC_STATE[l.state] || l.state)}</b>` : ''}</span>
        <button class="btn small acc" data-loc="${l.lid}">Otwórz</button></div>`).join('') : `<div class="t13 muted">Gdy masz kontakt telefoniczny z zaginionym (albo jego numer): utwórz link i wyślij go SMS-em ze swojego telefonu. Osoba otwiera link w przeglądarce, naciska jeden przycisk i jej pozycja pojawia się na mapie. Może też dać znać, że jest ranna albo nie może iść, a Ty odsyłasz krótkie polecenia. ${on ? '' : 'Wymaga internetu i konta dowódcy.'}</div>`}
  </div>`;
}
/* SMS z pozycją (14.12.2026): strona lokalizatora bez internetu przygotowuje SMS „MESAR 49.81234 19.04567 +-12m 21:50 bat 34% STAN”;
 * dowódca wkleja go tutaj (przyjmuje też inne zapisy współrzędnych i linki map). Pozycja z SMS zostaje w tym urządzeniu. */
const LOCSMS_K = () => 'locSms:' + (GS.act ? GS.act.code : '-');
const locSmsAll = () => store.get(LOCSMS_K(), {}) || {};
function locView(l) {
  if (!l) return l; const m = locSmsAll()[l.lid];
  return m && m.at > (l.posAt || 0) ? { ...l, lat: m.lat, lon: m.lon, acc: m.acc, posAt: m.at, batt: m.batt ?? l.batt, state: m.state || l.state, viaSms: true } : l;
}
function parseSmsPos(txt) {
  const t = String(txt || '').replace(/\s+/g, ' ').trim(); if (!t) return null;
  let p = null; const m = t.match(/(-?\d{1,2}[.]\d{3,})\s*[ ,;/]\s*(-?\d{1,3}[.]\d{3,})/);
  if (m) p = okLL(+m[1], +m[2]); else p = parseCoords(t.replace(/^MESAR\s*/i, ''));
  if (!p) return null;
  const acc = t.match(/(?:\+-|±)\s*(\d+)\s*m/i), tm = t.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/), bat = t.match(/bat\w*\s*(\d{1,3})\s*%/i);
  let at = Date.now(); if (tm) { const d = new Date(); d.setHours(+tm[1], +tm[2], 0, 0); if (d.getTime() > Date.now() + 5 * 60e3) d.setDate(d.getDate() - 1); at = d.getTime(); }
  const st = /NIE MOG/i.test(t) ? 'nie_moge_isc' : /RANN/i.test(t) ? 'ranny' : /SŁYSZ|SLYSZ/i.test(t) ? 'slysze' : /nic mi nie jest/i.test(t) ? 'ok' : '';
  return { ...p, acc: acc ? +acc[1] : null, at, batt: bat ? Math.min(100, +bat[1]) : null, state: st };
}
function locSmsSheet(lid0 = null) {
  openSheet('', (el, close) => {
    const box = el.querySelector('.sheetbox');
    box.innerHTML = `<div class="row between"><div class="t17">SMS z pozycją</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
      <div class="t13 muted">Wklej SMS od osoby zaginionej — z lokalizatora („MESAR 49.81234 19.04567 …”) albo dowolne współrzędne lub link mapy.</div>
      <div class="field"><label for="smsIn">Treść SMS</label><textarea id="smsIn" rows="3" placeholder="MESAR 49.81234 19.04567 +-12m 21:50 bat 34%"></textarea></div>
      <div class="field"><label for="smsLoc">Do kogo</label><select id="smsLoc">${GS.locs.map((l) => `<option value="${l.lid}" ${l.lid === lid0 ? 'selected' : ''}>${esc(l.name)} (lokalizator)</option>`).join('')}<option value="" ${GS.locs.length ? '' : 'selected'}>— tylko punkt na mapie —</option></select></div>
      <div class="t13" id="smsOut"></div>
      <div class="row" style="gap:8px"><button class="btn grow" data-x>Anuluj</button><button class="btn acc grow" id="smsOk">Nanieś</button></div>`;
    box.querySelectorAll('[data-x]').forEach((b) => (b.onclick = close));
    const inp = box.querySelector('#smsIn'), out = box.querySelector('#smsOut');
    inp.oninput = () => { const p = parseSmsPos(inp.value); out.innerHTML = !inp.value.trim() ? '' : p ? `<span class="ok">${ll(p.lat, p.lon)}</span>${p.acc != null ? ' · ±' + p.acc + ' m' : ''} · ${hhmm(p.at)}${p.batt != null ? ' · bateria ' + p.batt + '%' : ''}${p.state ? ' · <b>' + esc(LOC_STATE[p.state]) + '</b>' : ''}` : '<span class="warn">Nie widzę współrzędnych w tym tekście</span>'; };
    box.querySelector('#smsOk').onclick = () => {
      const p = parseSmsPos(inp.value); if (!p) return toast('Nie widzę współrzędnych w tym tekście', 2500);
      const lid = box.querySelector('#smsLoc').value;
      if (!lid) { close(); pointSheet(null, { lat: p.lat, lon: p.lon, kind: 7, name: 'SMS', note: `SMS z pozycją ${hhmm(p.at)}${p.acc != null ? ' · ±' + p.acc + ' m' : ''}`, radius: Math.max(50, Math.min(500, Math.round((p.acc || 50) / 50) * 50)) }); return; }
      const all = locSmsAll(); all[+lid] = p; store.set(LOCSMS_K(), all);
      const nm = locName(+lid);
      addLog({ id: 0, kind: 'lokalizator', text: `${nm}: pozycja z SMS ${ll(p.lat, p.lon)}${p.acc != null ? ' ±' + p.acc + ' m' : ''} (${hhmm(p.at)})${p.state ? ' · ' + LOC_STATE[p.state] : ''}`, lat: p.lat, lon: p.lon });
      close(); updateMap(); render(true); locSheet(+lid);
    };
    inp.focus();
  });
}
function locSheet(lid) {
  openSheet('', (el, close) => {
    const box = el.querySelector('.sheetbox');
    const draw = () => {
      const l0 = GS.locs.find((x) => x.lid === lid); if (!l0) return close(); const l = locView(l0);
      const sms = `Tu ratownicy OSP. Szukamy Cię. Otwórz link i naciśnij przycisk, wyślesz nam swoją lokalizację: ${l.url}`;
      box.innerHTML = `<div class="row between"><div class="t17">Lokalizator · ${esc(l.name)}</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
        <div class="t13">${l.posAt ? `<b class="ok">Pozycja ${shortAgo(Date.now() - l.posAt)} temu</b> · ${ll(l.lat, l.lon)} · dokładność ±${Math.round(l.acc || 0)} m${l.batt != null ? ' · bateria ' + l.batt + '%' : ''}` : l.opened ? '<b class="warn">Link otwarty — czekam na pozycję</b> (osoba musi zezwolić na lokalizację)' : 'Link jeszcze nieotwarty.'}${l.state ? `<br>Stan: <b>${esc(LOC_STATE[l.state] || l.state)}</b>` : ''}</div>
        <div class="sec">Wyślij link</div>
        <div class="row" style="gap:6px;flex-wrap:wrap"><a class="btn small acc" href="sms:?&body=${encodeURIComponent(sms)}">SMS z tego telefonu</a><button class="btn small" id="lCopy">Kopiuj link</button><button class="btn small" id="lCopySms">Kopiuj treść SMS</button></div>
        <div class="t12 muted" style="word-break:break-all">${esc(l.url)}</div>
        <div class="t12 muted">${l.tel ? `SMS awaryjny: gdy osoba straci internet, jej strona przygotuje SMS z pozycją na numer <b>${esc(l.tel)}</b>.` : 'SMS awaryjny: gdy osoba straci internet, jej strona przygotuje SMS z pozycją — odeśle go na numer, z którego dostała link.'} <button class="btn small" id="lSmsIn">Nanieś SMS</button></div>
        <div class="sec">Polecenie dla osoby (pokaże się na jej ekranie)</div>
        <div class="row" style="gap:6px;flex-wrap:wrap">${LOC_SAY.map((t, i) => `<button class="chipsel" data-say="${i}">${esc(t)}</button>`).join('')}</div>
        <div class="row" style="gap:6px"><input id="lTxt" maxlength="160" placeholder="własna treść…" class="grow"><button class="btn small" id="lSend">Wyślij</button></div>
        ${l.msgs.length ? `<div style="max-height:22vh;overflow:auto">${l.msgs.slice().reverse().map((m) => `<div class="t13">${hhmm(m.ts)} · ${m.dir === 'cmd' ? 'Ty' : '<b>' + esc(l.name) + '</b>'}: ${esc(LOC_STATE[m.text.replace(/[\[\]]/g, '')] || m.text)}</div>`).join('')}</div>` : ''}
        <div class="row" style="gap:8px;flex-wrap:wrap">${l.posAt ? '<button class="btn acc grow" id="lPoint">Punkt dla zespołów (radio)</button><button class="btn small" id="lLkp">Ustaw jako ostatnie znane miejsce</button>' : ''}<button class="btn small" id="lStop" ${l.stopped ? 'disabled' : ''}>Zatrzymaj</button></div>`;
      box.querySelector('[data-x]').onclick = close;
      const copy = (t) => navigator.clipboard.writeText(t).then(() => toast('Skopiowano', 1500)).catch(() => toast('Nie udało się skopiować', 2000));
      box.querySelector('#lCopy').onclick = () => copy(l.url);
      box.querySelector('#lSmsIn').onclick = () => { close(); locSmsSheet(lid); };
      box.querySelector('#lCopySms').onclick = () => copy(sms);
      box.querySelectorAll('[data-say]').forEach((b) => (b.onclick = () => act(async () => { await locSay(lid, LOC_SAY[+b.dataset.say]); toast('Wysłano', 1500); draw(); })));
      box.querySelector('#lSend').onclick = () => act(async () => { const t = box.querySelector('#lTxt').value.trim(); if (!t) return; await locSay(lid, t); draw(); });
      box.querySelector('#lStop').onclick = () => act(async () => { await locStop(lid); draw(); });
      if (box.querySelector('#lPoint')) box.querySelector('#lPoint').onclick = () => { close(); pointSheet(null, { lat: l.lat, lon: l.lon, kind: 7, name: ('Os. ' + l.name).slice(0, 12), note: `Lokalizator: ${l.name}${l.state ? ' · ' + (LOC_STATE[l.state] || l.state) : ''} · ±${Math.round(l.acc || 0)} m`, radius: Math.max(50, Math.min(500, Math.round((l.acc || 0) / 50) * 50)) }); };
      if (box.querySelector('#lLkp')) box.querySelector('#lLkp').onclick = () => { wyw.lkp = { lat: l.lat, lon: l.lon }; store.set('wywiad', wyw); close(); toast('Ustawiono ostatnie znane miejsce', 2000); render(true); };
    };
    draw();
    const off = guests.on('change', () => { if (document.body.contains(el)) draw(); else off(); });
  });
}
function guestsCard() {
  if (!GS.act) return `<div class="card" style="grid-column:1/3"><div class="row between" style="flex-wrap:wrap"><div class="sec">Goście (bez aplikacji)</div>
      <button class="btn small ${guestsAvailable() ? 'acc' : ''}" id="gOpen" ${guestsAvailable() ? '' : 'disabled'}>Otwórz dostęp gości · kod QR</button></div>
    <div class="t13 muted">Osoby z zewnątrz (inne OSP, PCK, policja, wolontariusze) dołączają telefonem przez przeglądarkę: skanują QR, podają imię, telefon i jednostkę, a Ty zatwierdzasz. Widzą tylko swój sektor, punkty i zadanie; mają SOS, meldunki i znaleziska ze zdjęciem. ${guestsAvailable() ? 'Dostęp wygasa przy zakończeniu (najpóźniej po 24 h), dane gości są wtedy kasowane.' : '<b>Wymaga internetu i zalogowania kontem dowódcy.</b>'}</div></div>`;
  const pend = GS.list.filter((g) => g.status === 'pending'), ok = GS.list.filter((g) => g.status === 'approved');
  const teams = teamList(), secs = [...A.sectors.values()];
  const tel = (p) => `<a href="tel:${esc((p || '').replace(/\s/g, ''))}">${esc(p)}</a>`;
  return `<div class="card" style="grid-column:1/3"><div class="row between" style="flex-wrap:wrap"><div class="sec">Goście · kod ${esc(GS.act.code)}${pend.length ? ` · <span class="bad">${pend.length} czeka</span>` : ''} · zatwierdzonych ${ok.length}</div>
      <div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn small acc" id="gQr">Pokaż QR</button><button class="btn small" id="gPrint">Drukuj</button><button class="btn small" id="gShare">Wyślij link</button><button class="btn small" id="gSayAll">Komunikat do wszystkich</button><button class="btn small" id="gClose">Zakończ dostęp gości</button></div></div>
    ${GS.err ? `<div class="t13 warn">${esc(GS.err)}</div>` : ''}
    ${pend.length ? '<div class="t12 muted">Czekający: wybierz zespół (i sektor) przy osobie i kliknij „Zatwierdź”. Zespół i sektor zmienisz potem przyciskiem „Zmień” w tabeli.</div>' : ''}
    ${pend.length >= 2 ? `<div class="row" style="flex-wrap:wrap;gap:8px;align-items:center;border-top:1px solid var(--bord);padding-top:8px">
        <span class="t13 grow"><b>Wszyscy czekający (${pend.length})</b> — do jednego zespołu</span>
        <select id="gAllTm" style="max-width:170px"><option value="">— zespół —</option>${teams.map((t) => `<option>${esc(t.name)}</option>`).join('')}<option value="__">+ wpisz nazwę</option></select>
        <select id="gAllSec" style="max-width:150px"><option value="">— sektor —</option>${secs.map((x) => `<option value="${x.no}">${secName(x.no)}</option>`).join('')}</select>
        <button class="btn acc small" id="gAllOk">Zatwierdź wszystkich</button></div>` : ''}
    ${pend.map((g) => `<div class="row" style="flex-wrap:wrap;gap:8px;align-items:center;border-top:1px solid var(--bord);padding-top:8px">
        <span class="t13 grow"><b>${esc(g.name)}</b> · ${esc(g.unit || '—')} · ${tel(g.phone)}</span>
        <select data-gtm="${g.gid}" style="max-width:170px"><option value="">— zespół —</option>${teams.map((t) => `<option>${esc(t.name)}</option>`).join('')}<option value="__">+ wpisz nazwę</option></select>
        <select data-gsec="${g.gid}" style="max-width:150px"><option value="">— sektor —</option>${secs.map((x) => `<option value="${x.no}">${secName(x.no)}</option>`).join('')}</select>
        <button class="btn acc small" data-gok="${g.gid}">Zatwierdź</button><button class="btn small" data-gno="${g.gid}">Odrzuć</button></div>`).join('')}
    ${ok.length ? `<div style="overflow-x:auto"><table class="tbl"><tr><th>Gość</th><th>Jednostka</th><th>Tel.</th><th>Zespół</th><th>Sektor</th><th>Pozycja</th><th></th></tr>${ok.map((g) => `<tr><td><b>${esc(g.name)}</b>${g.sos ? ' <span class="bad">SOS</span>' : ''}</td><td>${esc(g.unit || '')}</td><td>${tel(g.phone)}</td><td>${esc(g.team || '—')}</td><td>${g.sector ? esc(g.sector.name) : '—'}</td><td class="t12">${g.posAt ? shortAgo(Date.now() - g.posAt) : 'brak'}</td><td style="white-space:nowrap">${g.sos ? (g.sosAck ? `<span class="t12 ok">SOS potwierdzony ${hhmm(g.sosAck)}</span> ` : `<button class="btn small acc" data-gsosack="${g.gid}">Potwierdź SOS</button>`) : ''}<button class="btn small" data-gsay="${g.gid}">Napisz</button><button class="btn small" data-gedit="${g.gid}">Zmień</button><button class="btn small" data-grev="${g.gid}">Odbierz dostęp</button></td></tr>`).join('')}</table></div>` : ''}
    ${(() => { const ev = GS.events.filter((e) => e.kind === 'znalezisko' || e.kind === 'meldunek').slice(-6).reverse(); return ev.length ? `<div class="sec" style="margin-top:6px">Ostatnie od gości</div>${ev.map((e) => `<div class="t13">${hhmm(e.ts)} · <b>${esc(guestName(e.gid))}</b>: ${e.kind === 'znalezisko' ? '<span class="warn">znalezisko</span> ' : ''}${esc(e.text || '')}${e.hasPhoto ? ` <button class="btn small" style="min-height:28px" data-gph="${e.id}">Zdjęcie</button>` : ''}</div>`).join('')}` : ''; })()}
  </div>`;
}
/* ---------- ekrany sztabowe (telewizory w wozie, laptopy, link dla innych służb) ---------- */
const SCR_STATE = { on: ['połączony', 'ok'], connecting: ['łączę', 'warn'], off: ['rozłączony', 'warn'], 'brak serwera': ['brak serwera', 'bad'] };
/* Ekrany (22.12.2026): telewizory w bazie (obraz z serwera bazy, bez internetu), stałe linki przez internet i drugie okno. Każdemu ustawia się, co pokazuje. */
const UST_BASE = [['mapa', 'Mapa'], ['orto', 'Lotnicza'], ['topo', 'Topograficzna']];
function ekrUst(id, u0) {   // id: „tv:tv1” albo „ln:<id linku>”
  const u = { ...UST_DEF, ...u0 }, ch = (k, l, v) => `<div class="row ekch" role="group">${l.map(([w, n]) => `<button class="chipsel ${v === w ? 'on' : ''}" aria-pressed="${v === w}" data-ekust="${esc(id)}|${k}|${w}">${n}</button>`).join('')}</div>`;
  const mapa = u.widok === 'mapa' || u.widok === 'podzial' || (u.widok === 'auto' && u.auto.some((w) => w === 'mapa' || w === 'podzial')), ts = teamList();
  return `${ch('widok', SCR_WID, u.widok)}
    ${u.widok === 'auto' ? `<div class="ekw"><span class="t13 muted">Zmieniaj</span><div class="row ekch">${SCR_WID.slice(0, -1).map(([w, n]) => `<label class="vischk ekcb"><input type="checkbox" data-ekauto="${esc(id)}|${w}" ${u.auto.includes(w) ? 'checked' : ''}> ${n}</label>`).join('')}</div><span class="t13 muted">Co ile</span>${ch('co', [[15, '15 s'], [30, '30 s'], [60, '1 min'], [120, '2 min']], u.co)}</div>` : ''}
    ${mapa ? `<div class="ekw"><span class="t13 muted">Podkład</span>${ch('base', UST_BASE, u.base)}<span class="t13 muted">Pokazuj</span><div class="row ekch"><button class="chipsel ${u.sledz === 'akcja' ? 'on' : ''}" data-ekust="${esc(id)}|sledz|akcja">Całą akcję</button>
      <select data-ekzesp="${esc(id)}" class="${u.sledz === 'zespol' ? 'on' : ''}" aria-label="Pokazuj jeden zespół"><option value="">Jeden zespół…</option>${ts.map((t) => { const n = t.name || teamName(t.no); return `<option ${u.sledz === 'zespol' && u.zesp === n ? 'selected' : ''}>${esc(n)}</option>`; }).join('')}${u.sledz === 'zespol' && !ts.some((t) => (t.name || teamName(t.no)) === u.zesp) ? `<option selected>${esc(u.zesp)}</option>` : ''}</select>
      <button class="chipsel ${u.sledz === 'miejsce' ? 'on' : ''}" data-ekm="${esc(id)}" title="Ekran pokaże ten sam fragment mapy, który ostatnio był na Twojej mapie">Mój widok mapy</button></div>
      <span class="t13 muted">Widok</span>${ch('d3', [[false, 'Z góry'], [true, '3D']], u.d3)}</div>` : ''}
    <label class="vischk ekcb"><input type="checkbox" data-eksos="${esc(id)}" ${u.sos !== false ? 'checked' : ''}> Przy SOS od razu pokaż miejsce na mapie</label>`;
}
/* małe ekrany 3,5" w bazie (24.12.2026): podgląd tego, co ekran ma pokazywać; prawdziwą mapę rysuje serwer bazy (mapa_ekran.py), tu tylko rysunek poglądowy */
const malyMini = (w) => `<svg class="ekmini" viewBox="0 0 480 320" aria-hidden="true"><rect width="480" height="320" fill="${w === 'qr' ? '#FFD400' : w === 'off' ? '#000' : '#101215'}"/>${w === 'radar'
  ? '<rect width="330" height="320" fill="#ADD19E"/><path d="M190 0C150 90 200 150 160 200s-40 80-20 120" fill="none" stroke="#fff" stroke-width="9"/><g stroke-width="6" stroke-linejoin="round"><path d="M56 56l98-8 6 116-24 32-74-8z" fill="#00A85440" stroke="#00A854"/><path d="M160 48l100 8 10 96-62 10-32-22z" fill="#F0960040" stroke="#F09600"/><path d="M182 172l92-10 12 116-120 16z" fill="#282C3218" stroke="#282C32"/></g><g fill="#FFD400" stroke="#000" stroke-width="6"><circle cx="104" cy="110" r="21"/><circle cx="216" cy="98" r="21"/><circle cx="228" cy="222" r="21"/></g><path d="M178 132l24 20v24h-48v-24z" fill="#fff" stroke="#000" stroke-width="6"/><rect x="342" y="22" width="126" height="22" rx="5" fill="#FFD400"/><g fill="#fff"><rect x="342" y="62" width="126" height="36" rx="6"/><rect x="342" y="126" width="104" height="16" rx="4"/><rect x="342" y="154" width="84" height="16" rx="4"/><rect x="372" y="238" width="86" height="12" rx="4"/><rect x="372" y="266" width="70" height="12" rx="4"/><rect x="372" y="294" width="78" height="12" rx="4"/></g><g fill="#5FD08A"><circle cx="352" cy="244" r="10"/><circle cx="352" cy="272" r="10"/><circle cx="352" cy="300" r="10"/></g>'
  : w === 'qr' ? '<rect x="12" y="12" width="296" height="296" rx="12" fill="#fff"/><path d="M40 40h84v84h-84zM196 40h84v84h-84zM40 196h84v84h-84z" fill="none" stroke="#000" stroke-width="16"/><path d="M66 66h32v32h-32zM222 66h32v32h-32zM66 222h32v32h-32zM150 44h22v40h-22zM150 110h44v22h-44zM204 150h70v22h-70zM150 160h30v60h-30zM204 200h24v78h-24zM250 210h30v30h-30zM44 150h60v22h-60z" fill="#000"/><g fill="#000"><rect x="326" y="26" width="130" height="24" rx="5"/><rect x="326" y="80" width="110" height="18" rx="4"/><rect x="326" y="150" width="120" height="14" rx="4"/><rect x="326" y="200" width="120" height="14" rx="4"/><rect x="326" y="250" width="120" height="14" rx="4"/></g>' : ''}</svg>`;
function maleKarta(B, native) {
  const m = B ? B.ekrany.filter((e) => e.typ === 'maly') : [], nazwa = (w) => ((MALY_WID.find((x) => x[0] === w) || [])[1] || '').toLowerCase().replace('kod qr', 'kod QR');
  return `<div class="card ekkol"><div class="sec">Małe ekrany w bazie</div>${!B ? `<div class="t13 muted">${native ? 'Małe ekrany ustawisz w przeglądarce, pod adresem app.mesar.pl albo local.mesar.pl.' : 'Nie widzę teraz serwera bazy. Gdy odpowie, pojawią się tu ekrany.'}</div>`
    : !m.length ? '<div class="t13 muted">Nie ma jeszcze małego ekranu. Dodaj go w panelu serwera bazy, w elemencie „Ekrany”. Panel poda kod do wpisania na ekranie.</div>'
      : `<div class="t13 muted">Każdy ekran ustawiasz osobno. Zmiana jest widoczna po chwili, także bez internetu. Alarmy dochodzą, gdy ta aplikacja jest otwarta na którymś urządzeniu dowódcy.</div>` + m.map((e) => { const ok = e.temu != null && e.temu < 20, id = 'tv:' + e.nazwa, u = e.ust; return `<div class="ekr"><div class="row" style="gap:10px;flex-wrap:wrap"><b class="t17">${esc(e.nazwa.toUpperCase())}</b><span class="t13 ${ok ? 'ok' : 'muted'}">${ok ? `● podłączony, teraz: ${nazwa(e.teraz)}` : e.temu != null ? `○ niepodłączony od ${shortAgo(e.temu * 1000)}` : '○ jeszcze się nie połączył'}</span></div>
      <div class="ekm">${malyMini(u.widok)}<div class="ekmu"><div class="row ekch" role="group">${MALY_WID.map(([w, n]) => `<button class="chipsel ${u.widok === w ? 'on' : ''}" aria-pressed="${u.widok === w}" data-ekmaly="${esc(id)}|${w}">${n}</button>`).join('')}</div>
        <label class="vischk ekcb"><input type="checkbox" data-ekal="${esc(id)}" ${u.al ? 'checked' : ''}> Alarmy: SOS, Wsparcie, Odnaleziony</label>
        <label class="vischk ekcb"><input type="checkbox" data-ekdz="${esc(id)}" ${u.dz ? 'checked' : ''} ${u.al ? '' : 'disabled'}> Dźwięk alarmu</label></div></div></div>`; }).join('')}</div>`;
}
function screensCard() {
  const native = !!window.Capacitor?.isNativePlatform?.(), canNet = !!netUrl(), B0 = SCR.baza, B = B0 && { ...B0, ekrany: B0.ekrany.filter((e) => e.typ !== 'maly') }, st = SCR.links.filter((l) => l.st), cz = SCR.links.filter((l) => !l.st);
  const nazwaW = (w) => (SCR_WID.find((x) => x[0] === w) || [])[1];
  const tv = !B ? `<div class="t13 muted">${native ? 'Telewizory w bazie ustawisz w przeglądarce, pod adresem app.mesar.pl albo local.mesar.pl.' : 'Nie widzę teraz serwera bazy. Gdy odpowie, pojawią się tu telewizory.'}</div>`
    : !B.ekrany.length ? '<div class="t13 muted">Nie ma jeszcze żadnego telewizora. Dodaj go w panelu serwera bazy, w elemencie „Ekrany”. Panel poda adres do wpisania na Raspberry Pi.</div>'
      : B.ekrany.map((e) => { const ok = e.temu != null && e.temu < 20; return `<div class="ekr"><div class="row" style="gap:10px;flex-wrap:wrap"><b class="t17">${esc(e.nazwa.toUpperCase())}</b><span class="t13 ${ok ? 'ok' : 'muted'}">${ok ? '● ' : '○ '}${ok ? `działa${e.teraz ? ', teraz: ' + esc(String(nazwaW(e.teraz) || '').toLowerCase()) : ', czeka na akcję'}` : e.temu != null ? `wyłączony od ${shortAgo(e.temu * 1000)}` : 'jeszcze się nie połączył'}</span></div>${ekrUst('tv:' + e.nazwa, e.ust)}</div>`; }).join('');
  const lin = (l) => { const c = SCR.conn[l.id] || {}, s = SCR_STATE[c.state] || [c.state || '—', 'warn'], url = screenUrl(l); return `<div class="ekr"><div class="row" style="gap:10px;flex-wrap:wrap"><b class="t17">${esc(l.name)}</b><span class="t13 grow"><span class="${c.err ? 'bad' : s[1]}">${c.err ? esc(c.err) : s[0]}</span>${c.state === 'on' ? ` · ogląda ${c.n || 0}` : ''} · ${l.st ? 'działa na stałe' : 'do końca akcji'}</span></div>
      <div class="row" style="gap:8px;flex-wrap:wrap"><input class="grow ekurl" readonly value="${esc(url)}" aria-label="Adres ekranu ${esc(l.name)}" style="min-width:220px"><button class="btn small acc" data-scrcopy="${l.id}">Kopiuj</button><button class="btn small" data-scrqr="${l.id}">QR</button><button class="btn small redline" data-scrdel="${l.id}">Zamknij</button></div>${l.st ? ekrUst('ln:' + l.id, l.ust) : ''}</div>`; };
  return `${maleKarta(B0, native)}<div class="card ekkol"><div class="sec">Telewizory w bazie</div><div class="t13 muted">Obraz idzie z serwera bazy, także bez internetu. Zmiana jest widoczna od razu.</div>${tv}</div>
    <div class="card ekkol"><div class="row between" style="flex-wrap:wrap;gap:8px"><div class="sec">Ekrany przez internet, bez logowania</div><div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn small acc" id="scrNew" ${canNet ? '' : 'disabled'}>+ Nowy link</button><button class="btn small" id="scrPair" ${apiReady() && canNet ? '' : 'disabled'}>Sparuj ekran kodem</button></div></div>
      <div class="t13 muted">Otwierasz adres na dowolnym komputerze, telewizorze albo telefonie. Kto ma adres, widzi akcję i nic nie może zmienić.</div>
      ${st.map(lin).join('')}${cz.map(lin).join('')}${SCR.links.length ? '' : '<div class="t13 muted">Nie ma jeszcze żadnego linku.</div>'}</div>
    ${native ? '' : `<div class="card ekkol"><div class="sec">Drugie okno na tym komputerze</div><div class="t13 muted">Działa bez internetu. Przeciągnij okno na telewizor podłączony do tego komputera.</div><div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn small" data-scrwin="mapa">Otwórz mapę</button><button class="btn small" data-scrwin="tablica">Otwórz tablicę zespołów</button></div></div>`}
    <div class="t13 muted">Na ekranach nie ma danych z wywiadu ani imion ratowników, jest tylko numer radia i nazwa zespołu. Nazwa akcji jest widoczna, więc nie wpisuj w niej nazwiska.</div>`;
}
const scrEkrany = () => `${ZC() ? zHead('Ekrany') : dHeader()}<div class="scroll"><div class="pad ekpad">${screensCard()}</div></div>`;
const ekrZmien = (id, z) => act(async () => { const [r, n] = [id.slice(0, 2), id.slice(3)]; if (r === 'tv') await ustawEkran(n, z); else await ustawLink(n, z); });
const ekrUstOf = (id) => ({ ...UST_DEF, ...(id.startsWith('tv:') ? (SCR.baza?.ekrany.find((e) => e.nazwa === id.slice(3)) || {}).ust : (SCR.links.find((l) => l.id === id.slice(3)) || {}).ust) });
function bindEkrany() {
  app.querySelectorAll('[data-ekust]').forEach((b) => (b.onclick = () => { const [id, k, v] = b.dataset.ekust.split('|'); ekrZmien(id, { [k]: k === 'co' ? +v : k === 'd3' ? v === 'true' : v }); }));
  app.querySelectorAll('[data-ekauto]').forEach((b) => (b.onchange = () => { const [id, w] = b.dataset.ekauto.split('|'), a = ekrUstOf(id).auto.filter((x) => x !== w); if (b.checked) a.push(w); if (!a.length) { b.checked = true; toast('Zostaw co najmniej jeden widok', 2500); return; } ekrZmien(id, { auto: SCR_WID.map((x) => x[0]).filter((x) => a.includes(x)) }); }));
  app.querySelectorAll('[data-ekmaly]').forEach((b) => (b.onclick = () => { const [id, w] = b.dataset.ekmaly.split('|'), byl = (SCR.baza?.ekrany.find((e) => 'tv:' + e.nazwa === id) || {}).ust?.widok, al = w !== 'qr'; ekrZmien(id, { widok: w, ...((w === 'qr') !== (byl === 'qr') ? { al, dz: al } : {}) }); }));   // kod QR stoi przy obcych: alarmy domyślnie wyłączone
  app.querySelectorAll('[data-ekal]').forEach((b) => (b.onchange = () => ekrZmien(b.dataset.ekal, { al: b.checked })));
  app.querySelectorAll('[data-ekdz]').forEach((b) => (b.onchange = () => ekrZmien(b.dataset.ekdz, { dz: b.checked })));
  app.querySelectorAll('[data-eksos]').forEach((b) => (b.onchange = () => ekrZmien(b.dataset.eksos, { sos: b.checked })));
  app.querySelectorAll('[data-ekzesp]').forEach((b) => (b.onchange = () => ekrZmien(b.dataset.ekzesp, b.value ? { sledz: 'zespol', zesp: b.value } : { sledz: 'akcja' })));
  app.querySelectorAll('[data-ekm]').forEach((b) => (b.onclick = () => { const v = lastMapView; if (!v) { toast('Najpierw otwórz mapę i ustaw na niej widok', 3000); return; } ekrZmien(b.dataset.ekm, { sledz: 'miejsce', m: [+v.c.lat.toFixed(5), +v.c.lng.toFixed(5), Math.round(v.z * 10) / 10] }); }));
  app.querySelectorAll('.ekurl').forEach((i) => (i.onclick = () => i.select()));
}
/* pogoda, słońce i drony do obrazu na ekranach (bez pozycji pilota i numerów operatora) */
let ekrPogAt = 0;
function ekrExtra() {
  const c = wxPoint(), chce = (u) => u && (u.widok === 'pogoda' || (u.widok === 'auto' && u.auto.includes('pogoda')));
  if (c && !demo.on && navigator.onLine !== false && Date.now() - ekrPogAt > 600e3 && Date.now() - (lastMeteo()?.at || 0) > 1800e3 && [...(SCR.baza?.ekrany || []), ...SCR.links].some((e) => chce(e.ust))) { ekrPogAt = Date.now(); Promise.all([loadConditions(c.lat, c.lon), loadMeteo(c.lat, c.lon)]).catch(() => {}); }   // ekran pokazuje pogodę: dane odświeżają się same co pół godziny
  const stn = (lastConditions() || {}).station, r = nowRow(lastMeteo()), b = r ? bsp(r) : null; let pog = null;
  if (c) {
    const noon = new Date(); noon.setHours(12, 0, 0, 0); const s = sunInfo(c.lat, c.lon, noon), s2 = sunInfo(c.lat, c.lon, new Date(+noon + 864e5)), g = meteoNext(lastMeteo(), 8);
    pog = { rise: s.rise, set: s.set, dusk: s.dusk, dawn: s.dawn, dawn2: s2.dawn, t: stn?.temp ?? r?.temperature_2m ?? null, odcz: r?.apparent_temperature ?? null, w: stn?.wind ?? r?.wind_speed_10m ?? null, kier: dirName(stn?.dir ?? r?.wind_direction_10m) === '—' ? '' : 'wiatr z ' + dirName(stn?.dir ?? r?.wind_direction_10m), por: r?.wind_gusts_10m ?? null,
      bsp: b ? [['Dobre warunki', 'Z ograniczeniami', 'Nie latać'][b.lvl], b.lvl, ((b.why || [])[0] || '').replace(/(\d)\.(\d)/g, '$1,$2')] : null, godz: g.map((x) => ({ t: x.t, te: x.temperature_2m, w: x.wind_speed_10m, op: x.precipitation || 0 })), zr: [stn && stn.name ? 'IMGW ' + stn.name : '', r ? 'prognoza Open-Meteo' : ''].filter(Boolean).join(', '), at: lastMeteo()?.at || null };
  }
  return { pog, dr: activeDrones(60e3).map((d) => ({ n: ((n) => (/^[0-9A-Z]{12,}$/.test(n) ? 'Dron …' + n.slice(-4) : n.slice(0, 24)))(String(droneName(d))), lat: Math.round(d.lat * 1e5) / 1e5, lon: Math.round(d.lon * 1e5) / 1e5, h: isFinite(d.h) ? Math.round(d.h) : null, v: isFinite(d.spd) ? d.spd : null, bat: isFinite(d.bat) ? Math.round(d.bat) : null, cz: d.czyj || (acForDrone(d) ? 'nasz' : '') })) };
}
function screenLinkSheet(l) {
  const url = screenUrl(l), el = openSheet('', () => {}), box = el.querySelector('.sheetbox');
  box.innerHTML = `<div class="row between"><div class="t17">Ekran: ${esc(l.name)}</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
    <div style="display:flex;justify-content:center;padding:8px;background:#fff;border-radius:12px">${qrSvg(url, Math.min(360, innerWidth - 80))}</div>
    <div class="t12" style="word-break:break-all">${esc(url)}</div>
    <div class="t13 muted">Kto ma ten link, widzi tablicę i mapę tej akcji (bez danych osobowych) i nic nie może zmienić. ${l.st ? 'Adres działa na stałe, także przy następnych akcjach, aż go zamkniesz.' : 'Adres działa do zakończenia akcji albo do zamknięcia.'}</div>
    <div class="row"><button class="btn acc grow" id="slCopy">Kopiuj link</button>${navigator.share ? '<button class="btn grow" id="slShare">Wyślij</button>' : ''}</div>`;
  box.querySelector('[data-x]').onclick = () => el.remove();
  box.querySelector('#slCopy').onclick = () => copyScreenLink(l);
  const sh = box.querySelector('#slShare'); if (sh) sh.onclick = () => navigator.share({ title: 'MeSAR — ekran akcji', text: `Podgląd akcji „${A.action?.name || ''}” (tylko do odczytu):`, url }).catch(() => {});
}
async function copyScreenLink(l) { try { await navigator.clipboard.writeText(screenUrl(l)); toast('Skopiowano link ekranu', 2500); } catch { await askPrompt('Skopiuj link ekranu:', screenUrl(l)); } }
function screenNewSheet() {
  const el = openSheet('', () => {}), box = el.querySelector('.sheetbox'); let st = true;
  const draw = () => {
    const n = $('slName')?.value || '';
    box.innerHTML = `<div class="row between"><div class="t17">Nowy link do ekranu</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
    <div class="field"><label for="slName">Nazwa (widzisz ją tylko Ty)</label><input id="slName" maxlength="40" placeholder="np. Sztab, Policja, Gmina" value="${esc(n)}"></div>
    <div class="sec">Jak długo ma działać</div><div class="row" style="gap:8px;flex-wrap:wrap"><button class="chipsel ${st ? 'on' : ''}" data-slst="1" aria-pressed="${st}">Na stałe</button><button class="chipsel ${st ? '' : 'on'}" data-slst="0" aria-pressed="${!st}">Do końca tej akcji</button></div>
    <div class="t13 muted">${st ? 'Dla Waszych ekranów. Ten sam adres pokaże każdą następną akcję, dopóki go nie zamkniesz. Nie dawaj go innym służbom.' : 'Dla innych służb. Po zakończeniu akcji adres przestaje działać.'}</div>
    <button class="btn acc" id="slMake">Utwórz link</button>`;
    box.querySelector('[data-x]').onclick = () => el.remove();
    box.querySelectorAll('[data-slst]').forEach((b) => (b.onclick = () => { st = b.dataset.slst === '1'; draw(); }));
    box.querySelector('#slMake').onclick = () => act(async () => { const l = addLink($('slName').value || (st ? 'Sztab' : 'Służba'), false, st); el.remove(); render(true); screenLinkSheet(l); });
  };
  draw(); setTimeout(() => $('slName')?.focus(), 50);
}
function screenPairSheet() {
  const el = openSheet('', () => {}), box = el.querySelector('.sheetbox');
  box.innerHTML = `<div class="row between"><div class="t17">Sparuj ekran</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
    <div class="t13 muted">Na laptopie przy telewizorze otwórz <b>${esc(screenUrl({ k: '' }).replace(/#k=$/, ''))}</b>, wybierz widok i wpisz tu 6 cyfr z ekranu. Potem ustawisz na liście, co mają pokazywać ekrany „${OUR_LINK}”.</div>
    <div class="field"><label for="spCode">Kod z ekranu</label><input id="spCode" inputmode="numeric" autocomplete="off" maxlength="7" placeholder="000 000" style="font-size:28px;letter-spacing:.15em;text-align:center"></div>
    <div class="t13 bad" id="spErr" role="alert"></div>
    <button class="btn acc" id="spGo">Sparuj</button>`;
  box.querySelector('[data-x]').onclick = () => el.remove();
  const go = async () => { $('spErr').textContent = ''; $('spGo').disabled = true; try { await pairScreen($('spCode').value); el.remove(); toast('Ekran sparowany — za chwilę pokaże akcję', 3500); render(true); } catch (e) { $('spErr').textContent = e.message; } finally { if ($('spGo')) $('spGo').disabled = false; } };
  box.querySelector('#spGo').onclick = go;
  box.querySelector('#spCode').onkeydown = (e) => { if (e.key === 'Enter') go(); };
  setTimeout(() => $('spCode')?.focus(), 50);
}
function qrSvg(text, px = 280) {
  const q = QR(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(), c = px / (n + 8); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${((x + 4) * c).toFixed(2)} ${((y + 4) * c).toFixed(2)}h${c.toFixed(2)}v${c.toFixed(2)}h-${c.toFixed(2)}z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${px} ${px}"><rect width="${px}" height="${px}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
function guestQrSheet() {
  const el = openSheet('', () => {}); const box = el.querySelector('.sheetbox');
  box.innerHTML = `<div class="row between"><div class="t17">Dołącz do akcji — goście</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
    <div style="display:flex;justify-content:center;padding:8px;background:#fff;border-radius:12px">${qrSvg(GS.act.url, Math.min(420, innerWidth - 80))}</div>
    <div class="t13" style="text-align:center;word-break:break-all">${esc(GS.act.url)}</div>
    <div class="t13 muted" style="text-align:center">Zeskanuj aparatem telefonu · bez instalowania aplikacji · kod <b>${esc(GS.act.code)}</b></div>`;
  box.querySelector('[data-x]').onclick = () => el.remove();
}
function guestPrint() {
  const w = window.open('', '_blank'); if (!w) return toast('Przeglądarka zablokowała okno wydruku', 3000);
  w.document.write(`<!doctype html><html lang="pl"><head><meta charset="utf-8"><title>MeSAR — QR dla gości</title><style>body{font-family:system-ui,sans-serif;text-align:center;padding:30px}h1{font-size:30px;margin:0 0 6px}p{font-size:18px}</style></head><body>
    <h1>Dołącz do akcji poszukiwawczej</h1><p><b>${esc(GS.act.name || '')}</b></p>${qrSvg(GS.act.url, 480)}
    <p>Zeskanuj kod aparatem telefonu.<br>Podaj imię, numer telefonu i jednostkę — dowódca zatwierdzi zgłoszenie.</p><p style="font-size:14px">${esc(GS.act.url)}</p>
    <p style="font-size:13px;color:#555">Bez instalowania aplikacji. Dane widzi tylko dowódca i są usuwane po akcji. Nie wygaszaj ekranu w terenie.</p></body></html>`);
  w.document.close(); setTimeout(() => w.print(), 400);
}
async function guestShare() {
  const text = `Dołącz do akcji „${GS.act.name || ''}”: otwórz link, podaj imię, telefon i jednostkę.`;
  if (navigator.share) { try { await navigator.share({ title: 'MeSAR — dołącz do akcji', text, url: GS.act.url }); return; } catch { /* anulowano */ } }
  location.href = `sms:?&body=${encodeURIComponent(text + ' ' + GS.act.url)}`;
}
/* 19.12.2026: wiadomość do gościa albo komunikat do wszystkich gości (telefon gościa: zakładka Wiadomości, dźwięk, potwierdzenie odbioru) */
function guestSaySheet(gid) {
  const g = gid ? GS.list.find((x) => x.gid === gid) : null, n = GS.list.filter((x) => x.status === 'approved').length;
  const quick = gid ? ['Przyjąłem', 'Zostań na miejscu', 'Wracaj do sztabu', 'Podaj stan'] : ['Powrót do sztabu, osoba odnaleziona.', 'Przerwa — zbiórka przy sztabie.', 'Zmiana sektorów — sprawdź mapę.'];
  const mine = GS.sent.filter((m) => m.gid === gid).slice(-4), theirs = gid ? GS.events.filter((e) => e.gid === gid && (e.kind === 'meldunek' || e.kind === 'znalezisko')).slice(-4) : [];
  const el = openSheet('', () => {}); const box = el.querySelector('.sheetbox');
  box.innerHTML = `<div class="row between"><div class="t17">${g ? 'Do: ' + esc(g.name) : `Komunikat do wszystkich gości (${n})`}</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
    ${[...theirs.map((e) => ({ ts: e.ts, t: `${esc(g.name)}: ${esc(e.text || '')}` })), ...mine.map((m) => ({ ts: m.ts, t: `<b>Ty:</b> ${esc(m.text)}` }))].sort((a, b) => a.ts - b.ts).map((x) => `<div class="t13">${hhmm(x.ts)} · ${x.t}</div>`).join('')}
    <div class="row" style="flex-wrap:wrap;gap:6px">${quick.map((q) => `<button class="btn small" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    <div class="field"><label for="gsText">Treść</label><textarea id="gsText" maxlength="300" rows="3"></textarea></div>
    <div class="t12 muted">${g ? 'Gość dostanie wiadomość z dźwiękiem w ciągu kilkunastu sekund, jeśli ma stronę na ekranie.' : 'Każdy gość dostanie komunikat z dźwiękiem i przyciskiem „Potwierdzam odbiór”; potwierdzenia trafią do dziennika.'}</div>
    <button class="btn acc big" id="gsSend">Wyślij</button>`;
  box.querySelector('[data-x]').onclick = () => el.remove();
  box.querySelectorAll('[data-q]').forEach((b) => (b.onclick = () => { box.querySelector('#gsText').value = b.dataset.q; }));
  box.querySelector('#gsSend').onclick = () => act(async () => { const t = box.querySelector('#gsText').value.trim(); if (!t) return; await guestSay(gid, t); addLog({ id: 0, kind: 'gość', text: g ? `Do gościa ${g.name}: ${t}` : `Komunikat do wszystkich gości: ${t}` }); el.remove(); toast('Wysłano', 2000); });
}
function guestAssignSheet(gid) {
  const g = GS.list.find((x) => x.gid === gid); if (!g) return;
  const el = openSheet('', () => {}); const box = el.querySelector('.sheetbox');
  box.innerHTML = `<div class="row between"><div class="t17">${esc(g.name)} · ${esc(g.unit || '')}</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
    <div class="field"><label for="gaTeam">Zespół</label><input id="gaTeam" list="gaTeams" value="${esc(g.team || '')}"><datalist id="gaTeams">${teamList().map((t) => `<option value="${esc(t.name)}">`).join('')}</datalist></div>
    <div class="field"><label for="gaSec">Sektor</label><select id="gaSec"><option value="">— brak —</option>${[...A.sectors.values()].map((x) => `<option value="${x.no}" ${g.sector && g.sector.name === secName(x.no) ? 'selected' : ''}>${secName(x.no)}</option>`).join('')}</select></div>
    <div class="field"><label for="gaTask">Zadanie</label><input id="gaTask" maxlength="200" value="${esc(g.task || '')}" placeholder="np. przeszukaj brzeg potoku do mostu"></div>
    <button class="btn acc big" id="gaSave">Zapisz</button>`;
  /* 19.12.2026: zespół z sektorem — sektor gościa bierze się z zespołu (pole zablokowane, z wyjaśnieniem); ręcznie tylko bez sektora zespołu */
  const secSel = box.querySelector('#gaSec'), note = document.createElement('div'); note.className = 't12 muted'; secSel.parentElement.appendChild(note);
  const syncSec = () => { const x = teamSectorByName(box.querySelector('#gaTeam').value.trim()); secSel.disabled = !!x; if (x) secSel.value = String(x.no); note.textContent = x ? `Sektor zespołu: ${secName(x.no)} — gość dostaje go automatycznie i idzie za zmianami zespołu.` : 'Ten zespół nie ma sektora — możesz wybrać sektor tylko dla tego gościa.'; };
  box.querySelector('#gaTeam').addEventListener('input', syncSec); syncSec();
  box.querySelector('[data-x]').onclick = () => el.remove();
  box.querySelector('#gaSave').onclick = () => act(async () => { await guestDecide(gid, guestFields(box.querySelector('#gaTeam').value, box.querySelector('#gaSec').value, box.querySelector('#gaTask').value)); el.remove(); render(true); });
}
/* sektor zespołu o tej nazwie (19.12.2026): gość dodany do zespołu dostaje sektor zespołu, jeśli dowódca nie wybrał mu innego */
const teamSectorByName = (name) => { const t = name ? teamList().find((x) => x.name === name) : null; return t ? [...A.sectors.values()].find((x) => x.team === t.no && x.points && x.points.length > 2) || null : null; };
/* goście idą za zespołem: gdy zespół dostanie albo zmieni sektor, zatwierdzeni goście z tego zespołu dostają go na telefon */
let gSyncT = 0, gSyncBusy = false, gSecSig = ''; const gSyncSent = new Map();
function guestSectorSync() {
  if (!me.isCmd || !GS.act) return;
  clearTimeout(gSyncT); gSyncT = setTimeout(async () => {
    if (gSyncBusy) return; gSyncBusy = true;
    try {
      const sig0 = JSON.stringify(guestSecList()); if (sig0 !== gSecSig) { gSecSig = sig0; await guestPoints(JSON.parse(sig0)).catch(() => { gSecSig = ''; }); }   // zmiana sektorów — od razu na telefony gości
      for (const g of GS.list.filter((x) => x.status === 'approved' && x.team)) {
        const x = teamSectorByName(g.team); if (!x) continue;
        const want = { name: secName(x.no), points: x.points };
        if (g.sector && g.sector.name === want.name && JSON.stringify(g.sector.points) === JSON.stringify(want.points)) continue;
        const sig = g.team + '|' + want.name + '|' + JSON.stringify(want.points); if (gSyncSent.get(g.gid) === sig) continue;   // serwer może zaokrąglić punkty — to samo wysyłamy raz
        gSyncSent.set(g.gid, sig); await guestDecide(g.gid, { ok: true, team: g.team, sector: want }).catch(() => { gSyncSent.delete(g.gid); });
      }
    } finally { gSyncBusy = false; }
  }, 1500);
}
function guestFields(team, secNo, task) {
  const x = teamSectorByName(team) || (secNo ? A.sectors.get(+secNo) : null);   // zespół z sektorem: gość ma sektor zespołu; ręczny wybór tylko, gdy zespół sektora nie ma
  return { ok: true, team: team || '', sector: x ? { name: secName(x.no), points: x.points } : null, task: task ?? undefined };
}
/* zatwierdzenie nawigatora: nowy zespół (nawigator + osoby bez telefonu) z sektorem albo dopisanie do istniejącego */
async function approveNav(id) {
  const p = A.pending.get(id) || {}, n = p.nav || null, w = whoIs(id), cnt = AP.cnt.get(id) || (n && n.persons) || 1, sec = AP.sec.get(id) || 0, tsel = AP.team.get(id) || 0;
  await approve(id);
  let teamNo = tsel;
  const full = (n && n.full) || (w && w.name) || '', phone = (n && n.phone) || (w && w.phone) || '';
  if (tsel) { const t = A.teams.get(tsel); if (t) await saveTeam({ ...t, ids: [...new Set([...(t.ids || []), id])], extra: (t.extra || 0) + cnt - 1 }); }
  else { teamNo = nextTeamNo(); await saveTeam({ no: teamNo, name: `STP-${String(teamNo).padStart(2, '0')}`, kind: 0, ids: [id], nav: id, navName: full, phone, unit: (n && n.unit) || '', extra: cnt - 1 }); }
  if (sec && teamNo) { const x = A.sectors.get(sec); if (x) await sendSector({ ...x, team: teamNo }); }
  AP.sec.delete(id); AP.cnt.delete(id); AP.team.delete(id);
  toast(`Zatwierdzono ${full || label(id)} → ${teamName(teamNo)}${sec ? ' · ' + secName(sec) : ''}`, 2500);
}
async function approveTo(id, teamV, secV) {
  await approve(id);
  let teamNo = teamV ? +teamV : 0;
  if (teamV === 'new') { teamNo = nextTeamNo(); await saveTeam({ no: teamNo, name: `STP-${String(teamNo).padStart(2, '0')}`, kind: 0, ids: [id], nav: id }); }
  else if (teamNo) { const t = A.teams.get(teamNo); await saveTeam({ ...t, ids: [...new Set([...(t.ids || []), id])] }); }
  if (secV && teamNo) { const x = A.sectors.get(+secV); if (x) await sendSector({ ...x, team: teamNo }); }
  toast(`Zatwierdzono ${label(id)}${teamNo ? ' → ' + teamName(teamNo) : ''}`, 2500);
}
/* edycja zespołu (arkusz): nazwa, rodzaj, jednostka, telefon, ratownicy z radiem, nawigator, osoby bez radia, sektory, komentarz */
const printTeamCard = (no) => exportTeamCard({ team: A.teams.get(no), secName, area: areaHa, lkp: wyw.lkp || null, unit: unitBase().name || '' });
function teamSheet(no) {
  const isNew = no == null;
  const t = isNew ? { no: nextTeamNo(), name: '', kind: 0, unit: '', phone: '', comment: '', ids: [], nav: 0, extra: 0 } : { ...A.teams.get(no), ids: [...(A.teams.get(no).ids || [])] };
  if (isNew) t.name = `STP-${String(t.no).padStart(2, '0')}`;
  let secSel = new Set(isNew ? [] : teamSectors(t.no).map((x) => x.no));
  const known = membersList().filter((m) => m.id);
  const el = openSheet('', () => {});
  const draw = () => {
    const box = el.querySelector('.sheetbox');
    const cand = [...new Set([...known.map((m) => m.id), ...t.ids])].sort((a, b) => a - b);
    box.innerHTML = `<div class="row between"><div class="t17">${isNew ? 'Nowy zespół' : 'Zespół ' + esc(t.name)}</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
      <div class="row"><div class="field grow"><label for="tmName">Kryptonim (radio: do 11 znaków)</label><input id="tmName" maxlength="24" value="${esc(t.name)}"></div><div class="field" style="width:42%"><label for="tmUnit">Jednostka</label><input id="tmUnit" value="${esc(t.unit || '')}" placeholder="OSP, PSP, policja"></div></div>
      <div class="sec">Rodzaj</div><div class="row" style="flex-wrap:wrap;gap:6px">${TEAM_TYPE.map((n, i) => `<button class="chipsel ${t.kind === i ? 'on' : ''}" data-tk="${i}">${TEAM_IC[i]} ${n}</button>`).join('')}</div>
      <div class="sec">Ratownicy z radiem (MeSAR) · ★ nawigator</div>
      <div class="row" style="flex-wrap:wrap;gap:6px">${cand.map((i) => { const other = teamOf(i), inn = t.ids.includes(i); return `<button class="chipsel ${inn ? 'on' : ''}" data-tm="${i}">${i === t.nav ? '★ ' : ''}${esc(label(i))} · ${i}${other && other !== t.no && !inn ? ' <span class="t12 muted">(' + esc(teamName(other)) + ')</span>' : ''}</button>`; }).join('') || '<span class="t13 muted">Nikt jeszcze nie nadaje w tej akcji.</span>'}</div>
      ${t.ids.length > 1 ? `<div class="row" style="flex-wrap:wrap;gap:6px"><span class="t13 muted">Nawigator:</span>${t.ids.map((i) => `<button class="chipsel ${t.nav === i ? 'on' : ''}" data-tnav="${i}">${esc(label(i))}</button>`).join('')}</div>` : ''}
      ${t.ids.length > 8 ? '<div class="t12 warn">Przez radio idzie skład do 8 osób z radiem — pozostali nie dostaną informacji o zespole.</div>' : ''}
      <div class="row"><div class="field" style="width:42%"><label for="tmExtra">Osoby bez radia</label><input id="tmExtra" type="number" min="0" max="99" value="${t.extra || 0}"></div><div class="field grow"><label for="tmPhone">Telefon do zespołu</label><input id="tmPhone" value="${esc(t.phone || '')}" inputmode="tel"></div></div>
      <div class="sec">Sektory</div><div class="row" style="flex-wrap:wrap;gap:6px">${[...A.sectors.values()].map((x) => `<button class="chipsel ${secSel.has(x.no) ? 'on' : ''}" data-ts="${x.no}">${secName(x.no)}${x.team && x.team !== t.no ? ' <span class="t12 muted">(' + esc(teamName(x.team)) + ')</span>' : ''}</button>`).join('') || '<span class="t13 muted">Brak sektorów</span>'}</div>
      <div class="field"><label for="tmCom">Komentarz (skład, uwagi)</label><input id="tmCom" value="${esc(t.comment || '')}"></div>
      <div class="row">${isNew ? '' : '<button class="btn small" id="tmDel">Usuń zespół</button><button class="btn small" id="tmCard">Drukuj kartę zadania</button>'}<button class="btn acc grow" id="tmSave">${isNew ? 'Dodaj zespół' : 'Zapisz i wyślij'}</button></div>`;
    const keep = () => { t.name = box.querySelector('#tmName').value.trim() || t.name; t.unit = box.querySelector('#tmUnit').value.trim(); t.extra = Math.max(0, +box.querySelector('#tmExtra').value || 0); t.phone = box.querySelector('#tmPhone').value.trim(); t.comment = box.querySelector('#tmCom').value.trim(); };
    box.querySelector('[data-x]').onclick = () => el.remove();
    box.querySelectorAll('[data-tk]').forEach((b) => (b.onclick = () => { keep(); t.kind = +b.dataset.tk; draw(); }));
    box.querySelectorAll('[data-tm]').forEach((b) => (b.onclick = () => { keep(); const i = +b.dataset.tm; t.ids = t.ids.includes(i) ? t.ids.filter((x) => x !== i) : [...t.ids, i]; if (!t.ids.includes(t.nav)) t.nav = t.ids[0] || 0; draw(); }));
    box.querySelectorAll('[data-tnav]').forEach((b) => (b.onclick = () => { keep(); t.nav = +b.dataset.tnav; draw(); }));
    box.querySelectorAll('[data-ts]').forEach((b) => (b.onclick = () => { keep(); const n = +b.dataset.ts; secSel.has(n) ? secSel.delete(n) : secSel.add(n); draw(); }));
    if (box.querySelector('#tmCard')) box.querySelector('#tmCard').onclick = () => act(() => printTeamCard(t.no));
    if (box.querySelector('#tmDel')) box.querySelector('#tmDel').onclick = async () => { if (!await askConfirm(`Usunąć zespół ${t.name}? Jego sektory staną się nieprzypisane.`)) return; act(async () => { await removeTeam(t.no); el.remove(); render(true); }); };
    box.querySelector('#tmSave').onclick = () => act(async () => {
      keep();
      box.querySelector('#tmSave').disabled = true;
      await saveTeam(t);
      for (const x of A.sectors.values()) {
        const want = secSel.has(x.no);
        if (want && x.team !== t.no) await sendSector({ ...x, team: t.no });
        else if (!want && x.team === t.no) await sendSector({ ...x, team: 0 });
      }
      el.remove(); toast(`Zapisano ${t.name}`, 1800); render(true);
    });
  };
  draw();
}

/* ---------- dowódca: Sektory (rysowanie i edycja) ---------- */
let edit = null; // {status, team}
let shapeEd = 0;   // 21.12.2026: numer sektora, którego kształt edytujemy — narożniki do przeciągania dopiero po „Edytuj kształt”
let genZone = null, genN = 6;
/* Wzorzec rozmiaru sektora (standard szkoleń SAR, np. NASAR / Alpine Rescue / ASRC): sektor = obszar, który jeden zespół
 * przeszuka w 4–6 h, ok. 0,25 mi² = 0,4 km² = 40 ha. Powyżej 2× wzorca podpowiadamy podział. Kręgi odległości: ISRID (isrid.js). */
const SEG_HA = 40;
const segHint = (ha) => ha > SEG_HA * 2 ? `<div class="t12 bad" style="margin-top:4px">Duży sektor — wzorzec to ok. ${SEG_HA} ha (zespół w 4–6 h). Rozważ podział.</div>` : `<div class="t12 muted" style="margin-top:4px">Wzorzec: ok. ${SEG_HA} ha na zespół (4–6 h).</div>`;
function areaHa(pts) {
  if (!pts || pts.length < 3) return 0;
  const lat0 = pts[0].lat * Math.PI / 180, k = 111320;
  const xy = pts.map((p) => [p.lon * k * Math.cos(lat0), p.lat * k]);
  let a = 0; for (let i = 0; i < xy.length; i++) { const [x1, y1] = xy[i], [x2, y2] = xy[(i + 1) % xy.length]; a += x1 * y2 - x2 * y1; }
  return Math.abs(a) / 2 / 10000;
}
/* okienko po kliknięciu w sektor — to samo w każdym trybie mapy */
/* Makieta 3: szybkie menu po kliknięciu sektora na mapie — przydział zespołu i status od ręki, reszta skokiem do właściwej zakładki */
/* znaczniki ratowników są przebudowywane przy każdej ramce — zwykły „click” Leafleta ginie między naciśnięciem a puszczeniem,
 * dlatego okienko otwieramy już przy naciśnięciu (jeden nasłuch na całym dokumencie) */
/* 21.12.2026: znacznik przebudowuje się między naciśnięciem a puszczeniem, więc „click” trafia potem w pustą mapę — ta otwierała okienko
   „Sprawdzam, co tu jest…” (las / strefy) i zamykała je, a razem z nim okienko zespołu. Klik mapy tuż po otwarciu okienka jest pomijany. */
let memDownAt = 0;
document.addEventListener('pointerdown', (e) => {
  const t = me.isCmd && e.button === 0 && e.target.closest && e.target.closest('#map [data-mid]'); if (!t) return;
  e.stopPropagation(); e.preventDefault(); memDownAt = Date.now(); const ll = t.dataset.mll.split(',').map(Number);
  if (t.dataset.tno && A.teams.has(+t.dataset.tno)) teamPopup(+t.dataset.tno, ll); else memPopup(+t.dataset.mid, ll);
}, true);
/* 21.12.2026: alarm o ratowniku (bateria, poza sektorem, bezruch, teren) — „Pokaż” otwiera mapę na nim i jego okienko; „Karta” (zadanie) tylko przy alarmach sektora */
document.addEventListener('click', (e) => {
  const bt = e.target.closest && e.target.closest('[data-alshow]'); if (!bt || !me.isCmd) return;
  const m = A.members.get(+bt.dataset.alshow); if (!m) return;
  const open = () => { if (!map || m.lat == null) return toast('Brak pozycji tego ratownika', 2500); map.setView([m.lat, m.lon], Math.max(map.getZoom(), 16)); memDownAt = Date.now(); memPopup(m.id, [m.lat, m.lon]); };
  if (!MAPTABS.includes(dtab)) { go('mapa'); setTimeout(open, 600); } else open();
});
/* wiersz listy zespołów (panel mapy, kafelek pulpitu): mapa przesuwa się na zespół i otwiera jego kartę; lista bywa przebudowywana — jeden nasłuch */
const tmCardGo = (no) => { if (!me.isCmd) return; if (!MAPTABS.includes(dtab)) { go('mapa'); setTimeout(() => teamPopup(no), 600); } else teamPopup(no); };
document.addEventListener('click', (e) => { const c = e.target.closest && e.target.closest('[data-tmcard]'); if (c && !e.target.closest('button,a,input')) tmCardGo(+c.dataset.tmcard); });
document.addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.key !== ' ') return; const c = e.target.closest && e.target.closest('[data-tmcard]'); if (c && c === e.target) { e.preventDefault(); tmCardGo(+c.dataset.tmcard); } });
/* karta zespołu po kliknięciu znacznika zespołu albo wiersza listy (21.12.2026, makieta „Zespoły na mapie”) */
function teamPopup(no, ll) {
  const t = A.teams.get(no); if (!t || !map) return;
  const ti = teamInfo(t), nav = ti.ms.find((m) => m.id === t.nav) || ti.ms[0], lk = teamLink(ti.ms), sec = ti.secs[0];
  if (!ll) { const p = (nav && nav.lat != null ? nav : ti.ms.find((m) => m.lat != null)); if (!p) return; ll = [p.lat, p.lon]; map.setView(ll, Math.max(map.getZoom(), 16)); }
  const row = (k, v, cls = '') => `<span>${k}</span><b class="${cls}">${v}</b>`;
  const sklad = ti.ms.map((m) => `${esc(label(m.id))}${m.id === t.nav ? ' ★' : ''} <span class="${batMin(m) < rules().lowBat ? 'bad' : 'muted'}">${batMin(m) <= 100 ? batMin(m) + '%' : '—'}</span>`).join(' · ') + (t.extra ? ` · +${t.extra} bez radia` : '');
  const html = `<div class="secpop-in"><div class="row" style="gap:10px;align-items:center">${teamMini(t, ti.persons, ti.level === 2)}<div class="col grow" style="gap:0"><b style="font-size:18px">${esc(t.name || teamName(no))}</b><span class="t12 muted">${esc([TEAM_TYPE[t.kind || 0], t.unit].filter(Boolean).join(' · '))}</span></div>${ti.level ? `<span class="tmchip ${ti.level === 2 ? 'bad' : 'warn'}">${esc(ti.why)}</span>` : ''}</div>
    <div class="spgrid">${row('Sektor', sec ? `${esc(ti.secs.map((x) => secName(x.no)).join(', '))} · ${Math.round(sec.pct || 0)}% · ${areaHa(sec.points).toLocaleString('pl-PL', { maximumFractionDigits: 1 })} ha` : 'nie przydzielony')}
      ${row('Skład', sklad || '—')}
      ${row('Łączność', `radio ${agoOr(lk.r)} · internet ${agoOr(lk.n)}`, lk.rc === 'ok' || lk.nc === 'ok' ? 'ok' : lk.rc === 'bad' && lk.nc !== 'ok' ? 'bad' : '')}
      ${ti.task ? row('Zadanie', `${esc((TASK_KIND[ti.task.kind] || 'Zadanie') + ' · ' + secName(ti.task.no))}${ti.task.due ? ' · do ' + hhmm(ti.task.due) : ''}`, ti.late ? 'bad' : '') : ''}</div>
    <div class="grid2" style="gap:6px;grid-template-columns:1fr 1fr 1fr"><button class="btn small" data-tpcall>Wywołaj</button><button class="btn small" data-tpmsg>Wiadomość</button><button class="btn small" data-tpsec ${sec ? '' : 'disabled'}>Sektor</button><button class="btn small acc" data-tpgo style="grid-column:span 3">Zespoły — pełny obraz</button></div></div>`;
  const pop = L.popup({ className: 'secpop', maxWidth: 380, minWidth: 300, autoPanPadding: [20, 70], offset: [0, -14], closeOnClick: false }).setLatLng(ll).setContent(html); map.openPopup(pop);
  const el = pop.getElement(); if (!el) return;
  L.DomEvent.disableClickPropagation(el);
  const nm = t.name || teamName(no);
  el.querySelector('[data-tpcall]').onclick = () => act(async () => { await broadcast(cutText(`${nm} odezwij`)); toast(`Wywołano ${nm}`, 2000); map.closePopup(); });
  el.querySelector('[data-tpmsg]').onclick = () => { map.closePopup(); const i = $('bcText'); if (i) { i.value = cutText(nm + ' '); i.focus(); } };
  el.querySelector('[data-tpsec]').onclick = () => { if (!sec) return; map.closePopup(); selSector = sec.no; edit = null; go('sektory'); };
  el.querySelector('[data-tpgo]').onclick = () => { map.closePopup(); zesSel = no; go('zespoly'); };
}
/* okienko ratownika po kliknięciu na mapie dowódcy: zespół, sektor, bateria, zasięg, ostatni kontakt radiem i internetem */
const agoTxt = (t) => (t ? shortAgo(Date.now() - t) + ' temu' : 'nigdy');
function memPopup(id, ll) {
  const m = A.members.get(id); if (!m || !map) return;
  const tno = teamOf(id), t = tno ? A.teams.get(tno) : null, secs = tno ? [...A.sectors.values()].filter((x) => x.team === tno).map((x) => secName(x.no)) : [];
  const lost = A.alarms.some((a) => a.kind === 'kontakt' && a.id === id), low = batMin(m) < rules().lowBat;
  const row = (k, v, cls = '') => `<span>${k}</span><b class="${cls}">${v}</b>`;
  const html = `<div class="secpop-in"><div class="row between"><b style="font-size:17px">${esc(label(id))}</b>${m.sos ? '<span class="chip" style="border-color:var(--sos);color:var(--sos)">SOS</span>' : lost ? '<span class="chip" style="border-color:var(--warn);color:var(--warn)">brak kontaktu</span>' : ''}</div>
    <div class="spgrid">${row('Zespół', t ? esc(t.name) : 'bez zespołu')}${row('Sektor', secs.length ? secs.join(', ') : m.sector ? secName(m.sector) + ' (z radia)' : 'nie przydzielony')}
      ${row('Bateria', bat2(m) || '—', low ? 'bad' : '')}${m.sig ? row('Zasięg tel.', sigTxt(m)) : ''}
      ${row('Kontakt radio', m.rxRadio ? agoTxt(m.rxRadio) + (m.hops != null ? ' · ' + hopTxt(m.hops) : '') + (m.snr != null ? ` · SNR ${m.snr}` : '') : 'brak', m.rxRadio && Date.now() - m.rxRadio < 10 * 60e3 ? 'ok' : '')}
      ${row('Kontakt internet', m.rxNet ? agoTxt(m.rxNet) : 'brak', netFresh(m) ? 'ok' : '')}
      ${row('Pozycja', `${agoTxt(m.heard)}${m.gpsSrc ? ' · ' + (m.gpsSrc === 'radio' ? 'GPS radia' : 'GPS tel.') : ''}${m.acc ? ' · ±' + Math.round(m.acc) + ' m' : ''}`)}</div>
    <div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn small" data-mpcall="${id}">Wywołaj</button>${secs.length || tno ? `<button class="btn small" data-mpteam="${tno || 0}">Zespół</button>` : ''}<button class="btn small" data-mpdel style="color:var(--red)">Usuń z akcji</button></div></div>`;
  const pop = L.popup({ className: 'secpop', maxWidth: 340, minWidth: 270, autoPanPadding: [20, 70], offset: [0, -14], closeOnClick: false }).setLatLng(ll).setContent(html); map.openPopup(pop);
  const el = pop.getElement(); if (!el) return;
  L.DomEvent.disableClickPropagation(el);
  el.querySelector('[data-mpcall]').onclick = () => act(async () => { const n = label(id); await broadcast(cutText(`${n} odezwij`)); ackAlarm('kontakt', id); toast(`Wywołano ${n}`, 2000); map.closePopup(); });
  const tb = el.querySelector('[data-mpteam]'); if (tb) tb.onclick = () => { map.closePopup(); go('zespoly'); };
  el.querySelector('[data-mpdel]').onclick = () => act(async () => {
    if (!await askConfirm(`Usunąć ${label(id)} z akcji?`, { sub: 'Zniknie z mapy, obsady i zespołu, a jego telefon dostanie informację o odebraniu dostępu. Gdy zgłosi się ponownie — trafi do oczekujących na zatwierdzenie.', ok: 'Usuń z akcji', danger: true })) return;
    map.closePopup(); await removeMember(id); toast(`Usunięto z akcji: ${label(id)}`, 2500); render(true);
  });
}
function secPopup(no, ll, mode = '') {
  const s = A.sectors.get(no); if (!s || !map) return;
  const pct = Math.round(coverage(s)), t = A.tasks.get(no), [tst] = taskState(t);
  const jump = (tab, then) => { map.closePopup(); selSector = no; edit = null; if (tab === 'zadania') { taskSel = no; taskDraft = null; } if (dtab !== tab) go(tab); selSector = no; if (tab === 'sektory' || tab === 'zadania') render(true); if (then) setTimeout(then, 60); };
  const sub = mode === 'team' ? `<div class="row" style="flex-wrap:wrap;gap:6px">${[...teamList().map((x) => [x.no, x.name]), [0, 'Nikt']].map(([n, nm]) => `<button class="chipsel ${(s.team || 0) === n ? 'on' : ''}" data-spt="${n}">${esc(nm)}</button>`).join('')}</div>`
    : mode === 'cls' ? `<div class="row" style="flex-wrap:wrap;gap:6px">${SEC_KIND.map((c, i) => (i ? `<button class="chipsel ${s.cls === i ? 'on' : ''}" data-spc="${i}" title="${esc(SEC_CLS_TXT[i])}">${c} · ${esc(SEC_CLS_TXT[i].split(' (')[0])}</button>` : '')).join('')}</div>`
    : mode === 'st' ? `<div class="row" style="flex-wrap:wrap;gap:6px">${SECTOR_STATUS.map((n, i) => `<button class="chipsel ${s.status === i ? 'on' : ''}" data-sps="${i}"><span class="sq" style="background:${secCol(i)};display:inline-block;margin-right:4px"></span>${n}</button>`).join('')}</div>` : '';
  const html = `<div class="secpop-in"><div class="row between"><b style="font-size:17px">${esc(secName(no))}</b><span class="chip" style="border-color:${secCol(s.status)}">${esc((SECTOR_STATUS[s.status] || '').toLowerCase())}</span></div>
    <div class="spgrid"><span>Powierzchnia</span><b>${areaHa(s.points).toFixed(2)} ha${areaHa(s.points) > SEG_HA * 2 ? ' <span class="bad" title="Wzorzec ok. 40 ha na zespół (4–6 h)">· duży</span>' : ''}</b><span>Zespół</span><b>${s.team ? esc(teamName(s.team)) : 'nie przydzielony'}</b><span>Pokrycie śladem</span><b>${pct}%${s.pct ? ` · raport ${s.pct}%` : ''}</b><span>Zadanie</span><b>${t ? esc((TASK_KIND[t.kind] || '') + ' · ' + tst) : 'brak'}</b>${t && t.due ? `<span>Powrót</span><b>${hhmm(t.due)}</b>` : ''}</div>
    <div class="grid2" style="gap:6px"><button class="btn small ${mode === 'team' ? 'on' : 'acc'}" data-sp="team">Przydziel zespół</button><button class="btn small" data-sp="task">Zadanie</button><button class="btn small ${mode === 'st' ? 'on' : ''}" data-sp="st">Status ▾</button><button class="btn small" data-sp="edit">Edytuj kształt</button><button class="btn small" data-sp="ns">Podziel</button><button class="btn small" data-sp="merge">Połącz</button><button class="btn small" data-sp="pok">Pokaż pokrycie</button><button class="btn small ${mode === 'cls' ? 'on' : ''}" data-sp="cls">Rodzaj ▾</button><button class="btn small" data-sp="more">Więcej…</button></div>
    ${sub}</div>`;
  const pop = L.popup({ className: 'secpop', maxWidth: 340, minWidth: 280, autoPanPadding: [20, 70] }).setLatLng(ll).setContent(html); map.openPopup(pop);
  const el = pop.getElement(); if (!el) return;
  L.DomEvent.disableClickPropagation(el);
  if (!mode) { secInfoLine(el, ll); const tg = terrTags(secTerrain(s)); if (tg) { const g = el.querySelector('.spgrid'); if (g) g.insertAdjacentHTML('afterend', tg); } }
  const side = (sel) => () => $('side')?.querySelector(sel)?.click();
  const acts = { cls: () => secPopup(no, ll, mode === 'cls' ? '' : 'cls'), team: () => secPopup(no, ll, mode === 'team' ? '' : 'team'), st: () => secPopup(no, ll, mode === 'st' ? '' : 'st'), task: () => jump('zadania'), edit: () => { shapeEd = no; jump('sektory'); }, merge: () => jump('sektory', () => $('side')?.querySelector('[data-merge]')?.scrollIntoView({ block: 'center' })),
    ns: () => jump('sektory', side('[data-split="ns"]')), pok: () => jump('pokrycie'), more: () => jump('sektory') };
  el.querySelectorAll('[data-sp]').forEach((b) => (b.onclick = () => acts[b.dataset.sp]()));
  el.querySelectorAll('[data-spt]').forEach((b) => (b.onclick = () => act(async () => { const team = +b.dataset.spt; if (team !== (s.team || 0)) await sendSector({ ...s, team }); toast(team ? `${secName(no)} → ${teamName(team)}${A.action ? ' (wysłano)' : ''}` : `${secName(no)} bez zespołu`, 2000); map.closePopup(); render(true); })));
  el.querySelectorAll('[data-spc]').forEach((b) => (b.onclick = () => act(async () => { const c = +b.dataset.spc; if (c !== s.cls) { const was = secName(no); await sendSector({ ...s, cls: c, cn: 0 }); dlog('sektor', { no, cls: SEC_KIND[c] }); toast(`${was} → ${secName(no)}`, 2000); } map.closePopup(); render(true); })));
  el.querySelectorAll('[data-sps]').forEach((b) => (b.onclick = () => act(async () => { const st = +b.dataset.sps; if (st !== s.status) await sectorStatus(no, st, s.pct || 0); map.closePopup(); render(true); })));
}
/* ---------- „co tu jest”: wydzielenie leśne (BDL) i strefy PANSA — klik w pustą mapę albo linia w karcie sektora (8.12.2026, makieta docs/makiety/wydzielenia-pansa) ----------
 * Kolejność kliknięć: znacznik → nasz kształt (sektor) → dopiero pusta mapa otwiera tę kartę. Wydzielenie z kafelka mapy (forest.js, działa offline),
 * strefy z serwera PANSA (GetFeatureInfo, tylko z internetem). Bez POD — tylko opis terenu. */
const PANSA_OV = ['pansa', 'pansaDss', 'pansaTwr'];
const pansaActive = () => PANSA_OV.filter((k) => (mapCfg().over || []).includes(k) && OVERLAYS[k] && OVERLAYS[k].url);
const forestOn = () => styleOpts().wydzielenia !== false;
async function pansaAt(ll) {
  const keys = pansaActive(); if (!keys.length) return null;
  const d = 0.0008, bbox = `${ll.lng - d},${ll.lat - d},${ll.lng + d},${ll.lat + d}`;
  const nat = window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins?.CapacitorHttp;
  const get = async (url) => {
    if (nat) { const r = await nat.get({ url, responseType: 'json' }); return typeof r.data === 'string' ? JSON.parse(r.data) : r.data; }
    const r = await fetch(url, { mode: 'cors', credentials: 'omit' }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json();
  };
  const all = (await Promise.all(keys.map((k) => { const o = OVERLAYS[k], ly = encodeURIComponent(o.opts.layers);
    return get(`${o.url}?service=WMS&request=GetFeatureInfo&version=1.1.1&layers=${ly}&query_layers=${ly}&styles=&srs=EPSG:4326&bbox=${bbox}&width=101&height=101&x=50&y=50&info_format=application/json&feature_count=30`).then((j) => (j && j.features) || []); }))).flat();
  const act = new Set(all.filter((f) => f.properties && f.properties.layer === 'active-airspace').map((f) => f.properties.id));
  const seen = new Map();
  for (const f of all) {
    const q = f.properties || {}; if (!q.id || seen.has(q.id)) continue;
    if (/^(FIR|FIS|UIR)$/.test(q.type) || (q.surface_area || 0) > 5e10) continue;   // informacje dla całego kraju — szum
    seen.set(q.id, { ...q, active: act.has(q.id) });
  }
  return [...seen.values()].sort((a, b) => b.active - a.active || (a.surface_area || 0) - (b.surface_area || 0));
}
const PZONE = { 'DRA-P': 'zakaz lotów dronów', 'DRA-R': 'loty dronów z ograniczeniami — zgoda albo uzgodnienie', 'DRA-I': 'strefa informacyjna — zachowaj ostrożność', 'DRA-U': 'loty dronów na warunkach strefy' };
const pAlt = (m) => m == null ? '?' : m <= 0 ? 'GND' : m > 1e6 ? 'bez limitu' : `${Math.round(m).toLocaleString('pl-PL')} m (${(Math.round(m / 0.3048 / 10) * 10).toLocaleString('pl-PL')} ft)`;
const pDate = (x) => { const d = new Date(x); return isNaN(d) || d.getFullYear() < 1900 || d.getFullYear() > 3000 ? null : d.toLocaleDateString('pl-PL'); };
function pansaHtml(z) {
  const a = pDate(z.start_time), b = pDate(z.end_time);
  const valid = a && b ? `${a} – ${b}` : a ? `od ${a}, bez daty końca` : b ? `do ${b}` : 'stała';
  return `<div class="ipz ${z.active ? 'on' : ''}"><div class="row between"><b>${esc(z.designator || z.type || 'strefa')}</b><span class="chip ${z.active ? 'bad' : ''}">${z.active ? 'aktywna teraz' : 'teraz nieaktywna'}</span></div>
    <div class="spgrid"><span>Rodzaj</span><b>${esc(z.type || '—')}${z.geozone ? ' · ' + esc(z.geozone) : ''}</b><span>Wysokość</span><b>${pAlt(z.lower_limit)} – ${pAlt(z.upper_limit)}</b><span>Ważność</span><b>${valid}${z.is_h24 ? ' · całą dobę' : ''}</b>${PZONE[z.geozone] ? `<span>Drony</span><b>${PZONE[z.geozone]}</b>` : ''}${z.parent ? `<span>Część strefy</span><b>${esc(z.parent)}</b>` : ''}</div></div>`;
}
const cap1 = (t) => (t ? t[0].toUpperCase() + t.slice(1) : '');
function forestHtml(f) {
  return `<div class="ipf"><div class="ipk">WYDZIELENIE LEŚNE</div><div class="row between"><b style="font-size:20px">${esc(f.nr)}</b>${f.young ? '<span class="chip warn">młodnik</span>' : ''}</div>
    <div class="t13 muted">${f.nadl ? 'Nadleśnictwo ' + esc(f.nadl) : 'Lasy Państwowe'}${f.les ? ' · leśnictwo nr ' + esc(f.les) : ''}</div>
    <div class="spgrid"><span>Rodzaj</span><b>${f.young ? 'Młodnik — gęsty, trudny do przeszukania' : esc(cap1(f.rodzaj))}</b>${f.gat ? `<span>Gatunek, wiek</span><b>${esc(f.gat)}${f.wiek ? ', ' + esc(f.wiek) : ''}</b>` : ''}${f.pow != null ? `<span>Powierzchnia</span><b>${f.pow.toLocaleString('pl-PL')} ha</b>` : ''}${f.adr ? `<span>Adres BDL</span><b class="mono" style="font-size:12px">${esc(f.adr)}</b>` : ''}</div></div>`;
}
let infoSeq = 0, infoHl = null;
const infoHlOff = () => { if (infoHl && map) { try { map.removeLayer(infoHl); } catch { /* */ } } infoHl = null; };
async function mapInfo(ll, force = false) {
  if (!map) return;
  const wantF = forestOn() && (force || map.getZoom() >= 13), keys = pansaActive();
  if (!wantF && !keys.length) return;
  const seq = ++infoSeq; infoHlOff();
  const pop = L.popup({ className: 'secpop', maxWidth: 360, minWidth: 280, autoPanPadding: [20, 70] }).setLatLng(ll).setContent('<div class="secpop-in t13 muted">Sprawdzam, co tu jest…</div>');
  map.openPopup(pop);
  const [f, z] = await Promise.all([wantF ? forestAt(ll.lat, ll.lng).catch(() => null) : null, keys.length ? pansaAt(ll).catch(() => ({ err: true })) : null]);
  if (seq !== infoSeq) return;
  const zl = z && !z.err ? z : [];
  if (!f && !zl.length && !(z && z.err)) { if (!force) { map.closePopup(); return; } }
  const parts = [];
  if (f) parts.push(forestHtml(f) + (me.isCmd ? '<div class="grid2" style="gap:6px;margin-top:8px"><button class="btn small" data-ii="pt">Wyślij jako punkt</button><button class="btn small" data-ii="sec">Nowy sektor z wydzielenia</button></div>' : ''));
  else if (wantF && force) parts.push('<div class="t13 muted">Poza lasem państwowym (albo mapa tego miejsca nie jest pobrana).</div>');
  if (keys.length) parts.push(`<div class="ipk a" style="margin-top:${f ? 12 : 0}px">STREFY LOTNICZE · PANSA</div>${z && z.err ? '<div class="t13 muted">Brak połączenia z PANSA — strefy sprawdź w DroneMap.</div>' : zl.length ? zl.slice(0, 6).map(pansaHtml).join('') : '<div class="t13 muted">W tym punkcie nie ma stref dla dronów.</div>'}
    <div class="row" style="gap:6px;margin-top:6px"><a class="btn small" href="https://dronemap.pansa.pl/" target="_blank" rel="noopener">DroneMap PAŻP ↗</a></div>`);
  pop.setContent(`<div class="secpop-in ipop">${parts.join('')}</div>`);
  if (f && f.rings && f.rings[0]) { try { infoHl = L.polygon(f.rings, { color: '#ffd400', weight: 3, fill: false, interactive: false }).addTo(map); setTimeout(() => { if (seq === infoSeq) infoHlOff(); }, 15000); } catch { /* */ } }
  const el = pop.getElement(); if (!el) return;
  L.DomEvent.disableClickPropagation(el);
  el.querySelectorAll('[data-ii]').forEach((b) => (b.onclick = () => {
    map.closePopup(); infoHlOff();
    if (b.dataset.ii === 'pt') return pointSheet(null, { lat: ll.lat, lon: ll.lng, name: f.nr });
    const ring = f.rings[0], pts = simplifyRing({ coordinates: [ring.map(([la, lo]) => [lo, la])] }, SEC_MAX);
    if (pts.length < 3) return toast('Za mały kształt na sektor', 2000);
    drawPts = pts; linePts = null; areaPts = null; newSecSheet();
  }));
}
/* linia „W tym miejscu …” w karcie sektora — sektor zasłania las, więc dostęp do karty wydzielenia i stref jest stąd */
function secInfoLine(el, ll) {
  const wantF = forestOn(), keys = pansaActive(); if (!wantF && !keys.length) return;
  const host = el.querySelector('.secpop-in'), grid = host && host.querySelector('.grid2'); if (!host) return;
  const box = document.createElement('div'); box.className = 'secinfo t13 muted'; box.textContent = 'Sprawdzam, co tu jest…'; host.insertBefore(box, grid || null);
  Promise.all([wantF ? forestAt(ll.lat, ll.lng).catch(() => null) : null, keys.length ? pansaAt(ll).catch(() => ({ err: true })) : null]).then(([f, z]) => {
    const zl = z && !z.err ? z : [], rows = [];
    if (f) rows.push(`<button class="lnk" data-si>W tym miejscu: <b>${esc(f.nr)}</b> · ${esc(f.short)} ›</button>`);
    if (keys.length) rows.push(z && z.err ? '<span>Strefy PANSA: brak połączenia</span>' : zl.length ? `<button class="lnk" data-si>Strefa PANSA: <b>${esc(zl[0].designator || zl[0].type)}</b>${zl[0].active ? ' (aktywna)' : ''}${zl.length > 1 ? ` +${zl.length - 1}` : ''} ›</button>` : '<span>Strefy PANSA: brak w tym punkcie</span>');
    if (!rows.length) { box.remove(); return; }
    box.innerHTML = rows.join('<br>');
    box.querySelectorAll('[data-si]').forEach((b) => (b.onclick = () => { map.closePopup(); mapInfo(ll, true); }));
  });
}
/* teren w sektorze (lista sektorów i karta): młodniki, poza lasem, gatunki, wiek, numery wydzieleń — liczone w telefonie z mapy */
const terrCache = new Map();   // klucz kształtu → wynik albo 'busy'
const terrKey = (s) => s.points.map((p) => p.lat.toFixed(5) + ',' + p.lon.toFixed(5)).join(';');
function secTerrain(s, onReady) {
  if (!forestOn() || !s || !s.points || s.points.length < 3) return null;
  const k = terrKey(s), v = terrCache.get(k);
  if (v === undefined) {
    terrCache.set(k, 'busy'); if (terrCache.size > 80) terrCache.delete(terrCache.keys().next().value);
    sectorForest(s.points, areaHa(s.points)).then((r) => { terrCache.set(k, r || null); if (onReady) onReady(); }).catch(() => terrCache.set(k, null));
    return null;
  }
  return v === 'busy' ? null : v;
}
function terrTags(t) {
  if (!t || t.unknown) return '';
  const out = [];
  if (t.out >= 95) return '<div class="ftags"><span class="ftag g">poza lasem</span></div>';
  if (t.youngPct) out.push(`<span class="ftag ${t.youngPct >= 15 ? 'hi' : ''}">młodniki ${t.youngHa.toLocaleString('pl-PL')} ha (${t.youngPct}%)</span>`);
  if (t.gat.length) out.push(`<span class="ftag">${esc(t.gat.join(', '))}${t.age ? ` · ${t.age[0] === t.age[1] ? t.age[0] : t.age[0] + '–' + t.age[1]} lat` : ''}</span>`);
  if (t.out >= 10) out.push(`<span class="ftag g">poza lasem ${t.out}%</span>`);
  if (t.nrs.length) out.push(`<span class="ftag g">${esc(nrsShort(t.nrs))}</span>`);
  return out.length ? `<div class="ftags">${out.join('')}</div>` : '';
}
/* wyszukiwanie „197d” — wydzielenia w okolicy bazy (albo środka mapy), najbliższe najpierw */
async function forestSearch(q, res) {
  const c = A.action ? { lat: A.action.baseLat, lon: A.action.baseLon } : (() => { const m = map.getCenter(); return { lat: m.lat, lon: m.lng }; })();
  if (res) res.textContent = 'Szukam wydzielenia…';
  const list = await forestFind(q, c).catch(() => []);
  if (!list.length) return false;
  if (res) {
    res.innerHTML = '<div class="sec" style="margin:6px 0 4px">Adres leśny</div>' + list.map((x, i) => `<button class="lkpitem" data-fsi="${i}"><b>${esc(x.label)}</b><br><span class="muted">${esc(x.short)}${x.pow != null ? ' · ' + x.pow.toLocaleString('pl-PL') + ' ha' : ''} · ${x.km.toLocaleString('pl-PL', { maximumFractionDigits: 1 })} km${A.action ? ' od bazy' : ''}</span></button>`).join('') + '<div>Dane: Bank Danych o Lasach</div>';
    res.querySelectorAll('[data-fsi]').forEach((b) => (b.onclick = () => { const x = list[+b.dataset.fsi]; map.fitBounds(L.latLngBounds(x.bounds), { padding: 60, maxZoom: 17 }); setTimeout(() => mapInfo(L.latLng(x.lat, x.lon), true), 500); }));
  }
  return true;
}
/* Makieta 2: okno po narysowaniu sektora — zespół, rodzaj przeszukania, priorytet, powrót i cel zadania w jednym miejscu.
 * „Zapisz i wyślij” = ramka SEKTOR z przydziałem + ramka ZADANIE; „Tylko zapisz” = sektor i karta zadania jako szkic. */
function newSecSheet() {
  if (!drawPts || drawPts.length < 3) return;
  const pts = drawPts.slice(0, SEC_MAX), no = Math.max(0, ...A.sectors.keys()) + 1;
  const f = { team: 0, kind: 1, prio: 2, due: null, goal: '', cls: 1, clsSet: false };
  openSheet('', (el, close) => {
    const box = el.querySelector('.sheetbox'); box.style.maxWidth = '560px';
    const keep = () => { const g = box.querySelector('#nsGoal'); if (g) f.goal = g.value; const d = box.querySelector('#nsDue'); if (d && d.value) { const [h, m] = d.value.split(':').map(Number), x = new Date(); x.setHours(h, m, 0, 0); if (x.getTime() < Date.now() - 3600000) x.setDate(x.getDate() + 1); f.due = x.getTime(); } else if (d) f.due = null; };
    const draw = () => {
      const tn = f.team ? teamName(f.team) : '', e = sectorEst(pts, teamSize(f.team));
      box.innerHTML = `<div class="row between"><div class="t17">Nowy sektor · ${esc(secLabel({ no, cls: f.cls, cn: nextClsNo(f.cls) }))}</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
        <div class="t13 muted">${areaHa(pts).toLocaleString('pl-PL', { maximumFractionDigits: 1 })} ha · ${pts.length} narożników${e ? ' · ' + estTxt(e) : ''}</div>
        <div class="sec">Zespół</div><div class="row" style="flex-wrap:wrap;gap:6px">${teamList().map((t) => `<button class="chipsel ${f.team === t.no ? 'on' : ''}" data-nst="${t.no}">${esc(t.name)}</button>`).join('')}<button class="chipsel ${f.team ? '' : 'on'}" data-nst="0">Później</button></div>
        <div class="sec">Rodzaj przeszukania</div><div class="grid2" style="gap:8px">${TASK_KIND.map((n, i) => `<button class="stbtn ${f.kind === i ? 'on' : ''}" style="font-size:13px" data-nsk="${i}">${n}</button>`).join('')}</div>
        <div class="sec">Rodzaj sektora (w nazwie)</div><div class="row" style="flex-wrap:wrap;gap:6px">${SEC_KIND.map((c, i) => (i ? `<button class="chipsel ${f.cls === i ? 'on' : ''}" data-nsc="${i}" title="${esc(SEC_CLS_TXT[i])}">${c} · ${esc(SEC_CLS_TXT[i].split(' (')[0])}</button>` : '')).join('')}</div>
        <div class="row" style="align-items:flex-end;flex-wrap:wrap;gap:10px">
          <div class="field"><label>Priorytet</label><div class="row" style="gap:6px">${[1, 2, 3].map((p) => `<button class="chipsel ${f.prio === p ? 'on' : ''}" data-nsp="${p}">${PRIO[p]}</button>`).join('')}</div></div>
          <div class="field"><label for="nsDue">Powrót do</label><input id="nsDue" type="time" value="${timeVal(f.due)}" style="width:120px"></div>
          <div class="row" style="gap:6px">${[60, 120, 180].map((m) => `<button class="chipsel" data-nsd="${m}">+${m / 60} h</button>`).join('')}</div></div>
        <div class="field"><label for="nsGoal">Zadanie — idzie przez radio (<span id="nsGoalN">${bytes(f.goal)}</span>/18 bajtów)</label><input id="nsGoal" maxlength="40" value="${esc(f.goal)}" placeholder="np. potok i ambony, wołać"></div>
        <div class="row" style="gap:8px"><button class="btn" id="nsSave">Tylko zapisz</button><button class="btn acc grow" id="nsSend" ${f.team && A.action ? '' : 'disabled'}>${f.team ? 'Zapisz i wyślij do ' + esc(tn) : 'Zapisz i wyślij — wybierz zespół'}</button></div>
        ${!A.action ? '<div class="t12 muted">Akcja jeszcze nie trwa — sektor i karta zadania zostają jako plan; pójdą radiem po rozpoczęciu akcji.</div>' : ''}`;
      box.querySelector('[data-x]').onclick = close;
      box.querySelectorAll('[data-nst]').forEach((b) => (b.onclick = () => { keep(); f.team = +b.dataset.nst; draw(); }));
      box.querySelectorAll('[data-nsk]').forEach((b) => (b.onclick = () => { keep(); f.kind = +b.dataset.nsk; if (!f.clsSet) f.cls = f.kind === 0 || f.kind === 2 ? 2 : 1; draw(); }));   // szybkie / wzdłuż linii → Q
      box.querySelectorAll('[data-nsc]').forEach((b) => (b.onclick = () => { keep(); f.cls = +b.dataset.nsc; f.clsSet = true; draw(); }));
      box.querySelectorAll('[data-nsp]').forEach((b) => (b.onclick = () => { keep(); f.prio = +b.dataset.nsp; draw(); }));
      box.querySelectorAll('[data-nsd]').forEach((b) => (b.onclick = () => { keep(); f.due = Date.now() + +b.dataset.nsd * 60000; draw(); }));
      const g = box.querySelector('#nsGoal'); g.oninput = () => { const n = bytes(g.value); box.querySelector('#nsGoalN').textContent = n; box.querySelector('#nsGoalN').className = n > 18 ? 'bad' : ''; };
      const save = (send) => act(async () => {
        keep(); drawPts = null;
        await sendSector({ no, team: f.team, points: pts, cls: f.cls });
        const t = { no, kind: f.kind, prio: f.prio, due: f.due, goal: f.goal.trim(), notes: '' };
        if (send && A.action && f.team) await sendTask(t); else saveTaskDraft(t);
        close(); selSector = null; edit = null;
        toast(send && f.team ? `Wysłano ${secName(no)} i zadanie do ${teamName(f.team)}` : `Zapisano ${secName(no)}${f.team ? ' · ' + teamName(f.team) : ''}`, 3000); render(true);
      });
      box.querySelector('#nsSave').onclick = () => save(false);
      box.querySelector('#nsSend').onclick = () => save(true);
    };
    draw();
  });
}
function scrSektory() {
  return `${dHeader()}<div class="${onemapCls()}">${rail()}
    <div class="dmap"><div id="map" class="map"></div>${mapTools()}
      <div style="position:absolute;right:12px;top:12px;z-index:601"><button class="ibtn" data-layers aria-label="Warstwy mapy">${svg(IC.layers)}</button></div>
      <div class="chips"><button class="btn small ${drawPts ? 'on' : ''}" id="drawBtn" style="background:${drawPts ? '' : 'var(--surf)'}">${drawPts ? `Rysuję… ${drawPts.length}/${SEC_MAX}` : 'Rysuj wielokąt'}</button>${drawPts && drawPts.length ? '<button class="btn small" id="undoBtn">Cofnij punkt</button>' : ''}${drawPts ? '' : `<button class="btn small ${linePts ? 'on' : ''}" id="lineBtn" style="background:${linePts ? '' : 'var(--surf)'}">${linePts ? 'Rysuję linię…' : 'Pas wzdłuż linii'}</button>`}${linePts && linePts.length ? '<button class="btn small" id="lineUndo">Cofnij punkt</button>' : ''}</div>
    </div>
    <div class="dcol r pl" style="width:330px"><div class="row between"><div class="sec">Sektory · ${A.sectors.size}</div>${visChk('sektory')}</div><div id="side" class="sidein"></div></div></div>`;
}
/* ---------- Cele i trasy: dokąd osoba mogła iść i którędy — cele z planu SARIA (z ich kolejnością), miejsca z mapy OSM (bez kolejności),
 * trasy po drogach i ścieżkach OSM od miejsca ostatniego widzenia. MeSAR liczy tylko geometrię tras; wagi celów i punkty blokad są z SARIA. ---------- */
let celFit = false;
let celSel = null, celRoute = null, celBusy = false, celErr = '', celAdd = false, celTeam = 0, celSeq = 0;
const celStart = () => { const p = sariaCfg().actionId && SP.plan ? planPls() : null; return p ? { lat: p.lat, lon: p.lon, src: 'SARIA' } : wyw.lkp ? { ...wyw.lkp, src: 'wywiad' } : A.action && A.action.baseLat != null ? { lat: A.action.baseLat, lon: A.action.baseLon, src: 'akcja' } : null; };
const celR = () => Math.max(1500, Math.min(4000, (myRings()[2] || 2000) * 1.3));   // zasięg miejsc z mapy: trochę ponad krąg 75%, 1,5–4 km
function celOsm() {   // miejsca z mapy pod profil: tylko te w zasięgu celR(), posortowane wg odległości — to nie jest ranking
  const st = celStart(); if (!st) return [];
  const R = celR();
  return OS.list.map((o) => ({ o, d: distM(st, o) })).filter((x) => x.d <= R).sort((a, b) => a.d - b.d).slice(0, 40);
}
function pickCel(c) {
  celSel = c; celRoute = null; celErr = ''; const st = celStart(), seq = ++celSeq;
  if (st && c && c.type !== 'post') {
    celBusy = true;
    routeBetween(st, c, { localJson, getText }).then((r) => { if (seq !== celSeq) return; celRoute = r; celErr = r ? '' : 'Nie znalazłem połączenia po drogach i ścieżkach z mapy OSM (cel albo start leży dalej niż 400 m od najbliższej drogi).'; })
      .catch((e) => { if (seq === celSeq) celErr = navigator.onLine === false ? 'Brak zapisanej sieci dróg dla tego miejsca — potrzebny internet.' : (e.message || 'Nie udało się pobrać sieci dróg.'); })
      .finally(() => { if (seq !== celSeq) return; celBusy = false; updateMap(); renderSide(); });
  }
  updateMap(); renderSide();
}
/* cel z panelu Cele ↔ punkt akcji wysłany zespołom („Cel do sprawdzenia”): id celu → numer punktu (13.12.2026) */
const celPts = () => store.get('celePts', {});
function celeOwn() { const v = store.get('celeOwn', []); return Array.isArray(v) ? v : []; }   // lista własnych celów; odporna na „{}” zapisane przez starszą synchronizację
const celPtOf = (id) => { const n = celPts()[id]; return n != null && A.points.has(n) ? n : null; };
const celLink = (id, no) => store.set('celePts', { ...celPts(), [id]: no });
function celUnlinkPt(no) { const m = celPts(), k = Object.keys(m).filter((id) => m[id] !== no); if (k.length !== Object.keys(m).length) store.set('celePts', Object.fromEntries(k.map((id) => [id, m[id]]))); }
const celAddUi = () => { setTimeout(refreshTools, 0); const b = $('celAddBtn'); if (b) { b.classList.toggle('on', celAdd); b.style.background = celAdd ? '' : 'var(--surf)'; b.textContent = celAdd ? 'Dotknij mapy…' : '+ Cel z mapy'; } };
function drawCele() {
  const st = celStart(), acc = cssv('--acc');
  if (!celFit && map && st && dtab === 'cele') {   // pierwszy raz na tej zakładce: pokaż start, cele i blokady naraz
    const pts = [st, ...planCele(), ...planPosts()].map((p) => [p.lat, p.lon]);
    celFit = true; if (pts.length > 1) map.fitBounds(L.latLngBounds(pts).pad(0.25), { animate: false, maxZoom: 16 }); else map.setView(pts[0], 15, { animate: false });
  }
  if (celRoute) {
    L.polyline(celRoute.pts.map((p) => [p.lat, p.lon]), { color: '#000', weight: 8, opacity: 0.35, interactive: false }).addTo(layers);
    L.polyline(celRoute.pts.map((p) => [p.lat, p.lon]), { color: '#5aa9ff', weight: 4, interactive: false }).addTo(layers);
  }
  for (const c of planCele()) {
    const m = L.marker([c.lat, c.lon], { icon: L.divIcon({ className: '', html: `<div class="celmk ${celSel && celSel.id === c.id ? 'sel' : ''}">${c.priority ?? '•'}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] }), zIndexOffset: 500 }).addTo(layers);
    m.bindTooltip(`SARIA · ${esc(c.task_id)}: ${esc(c.label || 'cel')}`, { className: 'mlbox' }); m.on('click', () => pickCel({ type: 'saria', id: c.id, name: c.label || c.task_id, lat: c.lat, lon: c.lon, taskId: c.task_id }));
  }
  for (const { o } of celOsm()) {
    const cat = catOf(o.cat) || [], sel = celSel && celSel.id === 'osm' + o.id;
    const m = L.circleMarker([o.lat, o.lon], { radius: sel ? 9 : 6, color: sel ? acc : '#fff', weight: 2, fillColor: cat[4] || '#9aa0a6', fillOpacity: 1 }).addTo(layers);
    m.bindTooltip(esc(osmTitle(o)), { className: 'mlbox' }); m.on('click', () => pickCel({ type: 'osm', id: 'osm' + o.id, name: osmTitle(o), lat: o.lat, lon: o.lon, osm: o }));
  }
  for (const c of celeOwn()) {
    const sel = celSel && celSel.id === c.id;
    const m = L.circleMarker([c.lat, c.lon], { radius: sel ? 10 : 7, color: '#fff', weight: 3, fillColor: '#c06bff', fillOpacity: 1 }).addTo(layers);
    m.bindTooltip(esc(c.name), { className: 'mlbox' }); m.on('click', () => pickCel({ type: 'own', ...c }));
  }
  if (st && !(sariaCfg().actionId && SP.plan)) L.circleMarker([st.lat, st.lon], { radius: 8, color: '#fff', weight: 3, fillColor: cssv('--red'), fillOpacity: 1, interactive: false }).addTo(layers);
}

/* ---------- Teren: zagrożenia, czas dojścia, widoczność, łączność radiowa (model w teren.js) ---------- */
const fmtMin = (m) => (m == null ? '—' : m < 60 ? `${Math.max(1, Math.round(m))} min` : `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')}`);
const TR = { haz: store.get('terHaz', false), hazOv: null, hazKey: '', iso: null, vs: null, cov: null, pick: '', eye: store.get('terEye', 1.7), rpt: store.get('terRpt', 3), busy: '', err: '', src: '' };
const EYES = [[1.7, 'człowiek 1,7 m'], [8, 'maszt 8 m'], [120, 'dron 120 m']];
/* obszar akcji do liczenia: sektory, baza, ludzie, LKP + zapas */
function actionBox(padM = 1500) {
  const pts = [];
  for (const x of A.sectors.values()) (x.points || []).forEach((q) => pts.push(q));
  for (const m of A.members.values()) if (m.lat != null) pts.push({ lat: m.lat, lon: m.lon });
  if (A.action) pts.push({ lat: A.action.baseLat, lon: A.action.baseLon });
  if (wyw.lkp) pts.push(wyw.lkp);
  if (!pts.length && map) { const c = map.getCenter(); pts.push({ lat: c.lat, lon: c.lng }); }
  if (!pts.length) return null;
  const la = pts.map((q) => q.lat), lo = pts.map((q) => q.lon), lat = (Math.min(...la) + Math.max(...la)) / 2, dLat = padM / 111320, dLon = padM / (111320 * Math.cos(lat * Math.PI / 180));
  return { w: Math.min(...lo) - dLon, e: Math.max(...lo) + dLon, s: Math.min(...la) - dLat, n: Math.max(...la) + dLat };
}
function terDraw() {
  if (!terLayer) return;
  terLayer.clearLayers();
  const add = (ov, op = 1) => ov && L.imageOverlay(ov.url, ov.bounds, { opacity: op, interactive: false, className: 'terov' }).addTo(terLayer);
  if (TR.haz && TR.hazOv) add(TR.hazOv);
  if (TR.iso) { add(TR.iso.ov); L.circleMarker([TR.iso.lat, TR.iso.lon], { radius: 6, color: '#fff', weight: 3, fillColor: MK.cy, fillOpacity: 1, interactive: false }).addTo(terLayer); }
  if (TR.vs) { add(TR.vs.ov); L.circleMarker([TR.vs.lat, TR.vs.lon], { radius: 7, color: '#fff', weight: 3, fillColor: MK.gr, fillOpacity: 1, interactive: false }).addTo(terLayer); }
  if (TR.cov) { add(TR.cov.ov); L.circleMarker([TR.cov.lat, TR.cov.lon], { radius: 7, color: '#fff', weight: 3, fillColor: cssv('--acc'), fillOpacity: 1, interactive: false }).addTo(terLayer).bindTooltip(`RPT ${String(TR.cov.h).replace('.', ',')} m`, { permanent: true, direction: 'top', className: 'ml' }); }
}
async function terHazLoad(force) {
  const b = actionBox(1500); if (!b) return;
  const key = [b.w, b.s, b.e, b.n].map((v) => v.toFixed(2)).join() + ':' + rules().hazSlope;
  if (!force && key === TR.hazKey && TR.hazOv) return;
  TR.busy = 'Liczę zagrożenia terenu…'; terUi();
  try {
    const g = await TER.grid(b); if (!g) throw new Error('Brak modelu terenu dla tego miejsca (bez internetu i bez zapisanej paczki).');
    const hz = TER.hazards(g, rules().hazSlope);
    TR.hazOv = TER.overlay(g, (k) => (hz[k] === 1 ? [255, 23, 68, 150] : hz[k] === 2 ? [64, 196, 255, 150] : hz[k] === 3 ? [0, 200, 170, 150] : null));
    TR.hazKey = key; TR.src = g.src; TR.err = '';
  } catch (e) { TR.err = e.message; }
  TR.busy = ''; terDraw(); terUi();
}
async function terPick(ll) {
  const p = { lat: ll.lat, lon: ll.lng }, what = TR.pick;
  TR.pick = ''; TR.busy = 'Liczę…'; terUi();
  try {
    if (what === 'iso') {
      const g = await TER.grid(TER.boxAround(p.lat, p.lon, 4500)); if (!g) throw new Error('Brak modelu terenu w tym miejscu.');
      const T = TER.travelTime(g, p.lat, p.lon, 60); if (!T) throw new Error('Punkt poza modelem terenu.');
      const band = (k) => (T[k] <= 15 ? 1 : T[k] <= 30 ? 2 : T[k] <= 60 ? 3 : 0), ISO = [null, [0, 229, 255, 120], [0, 229, 255, 60], [0, 229, 255, 22]];
      const edge = (k) => { const b = band(k), i = k % g.W; return b && ((i + 1 < g.W && band(k + 1) !== b) || (i > 0 && band(k - 1) !== b) || band(k + g.W) !== b || band(k - g.W) !== b); };
      const km2 = [0, 0, 0, 0]; for (let k = 0; k < T.length; k++) km2[band(k)] += (g.m * g.m) / 1e6;
      TR.iso = { ...p, ov: TER.overlay(g, (k) => (edge(k) ? [0, 229, 255, 235] : ISO[band(k)])), src: g.src, cover: g.hasCover, km2: [km2[1], km2[1] + km2[2], km2[1] + km2[2] + km2[3]] };
    } else if (what === 'vs') {
      const g = await TER.grid(TER.boxAround(p.lat, p.lon, 3200)); if (!g) throw new Error('Brak modelu terenu w tym miejscu.');
      const v = TER.viewshed(g, p.lat, p.lon, TR.eye, 1.7, 3000); if (!v) throw new Error('Punkt poza modelem terenu.');
      TR.vs = { ...p, pct: v.pct, eye: TR.eye, ov: TER.overlay(g, (k) => (v.mask[k] === 1 ? [0, 230, 118, 85] : v.mask[k] === 2 ? [0, 0, 0, 75] : null)), src: g.src };
    } else if (what === 'cov') {
      TR.busy = 'Liczę zasięg RPT (10 km)…'; terUi();
      const g = await TER.copGrid(p.lat, p.lon, 10000); if (!g) throw new Error('Brak wysokości terenu w tym miejscu (bez internetu i bez zapisanych kafelków).');
      const c = TER.coverage(g, p.lat, p.lon, { hTx: TR.rpt, hRx: 1.5, rM: 10000 }); if (!c) throw new Error('Punkt poza modelem wysokości.');
      TR.cov = { ...p, h: TR.rpt, pct: c.pct, eTx: c.eTx, cop: g.cop, ov: TER.coverageOverlay(c) };
    }
    TR.err = '';
  } catch (e) { TR.err = e.message; }
  TR.busy = ''; terDraw(); terUi();
}
function terSideHtml() {
  const busy = TR.busy ? 'disabled' : '', R = rules();
  const pickBtn = (k, txt) => `<button class="btn small ${TR.pick === k ? 'acc' : ''}" data-terpick="${k}" ${busy}>${TR.pick === k ? 'Dotknij mapy…' : txt}</button>`;
  const cv = TR.cov, car = carRptPos && carRptPos();
  return `<div class="sec">Teren</div>
    ${TR.busy ? `<div class="t13 muted">${esc(TR.busy)}</div>` : ''}${TR.err ? `<div class="t13 bad">${esc(TR.err)}</div>` : ''}
    <div class="card" style="padding:10px 12px"><div class="row between"><b>Zagrożenia terenu</b><label class="vischk"><input type="checkbox" id="terHaz" ${TR.haz ? 'checked' : ''}> na mapie</label></div>
      <div class="t12 muted">Stoki od ${R.hazSlope}° (próg w Regułach akcji), woda i bagna — dla obszaru akcji. <span style="color:${MK.rd}">■</span> stromo · <span style="color:${MK.bl}">■</span> woda · <span style="color:#00c8aa">■</span> bagno</div>
      ${R.hazOn ? `<div class="t12 muted">Wpis w dzienniku, gdy ratownik jest bliżej niż ${R.hazM} m.</div>` : ''}</div>
    <div class="card" style="padding:10px 12px"><b>Czas dojścia ratowników</b>
      <div class="t12 muted">Pieszo z wybranego punktu: 15 / 30 / 60 min. Prędkość z nachylenia (funkcja Toblera) i rodzaju terenu. To czas ratownika, nie model zaginionego.</div>
      <div class="row" style="gap:6px;flex-wrap:wrap">${pickBtn('iso', 'Wskaż punkt startu')}${A.action ? `<button class="btn small" data-teriso="base" ${busy}>Od bazy</button>` : ''}${TR.iso ? '<button class="btn small" data-terclr="iso">Ukryj</button>' : ''}</div>
      ${TR.iso ? `<div class="t12 row" style="gap:10px;flex-wrap:wrap;align-items:center">${[['15', 0.47], ['30', 0.24], ['60', 0.09]].map(([m, a], i) => `<span class="row" style="gap:5px;align-items:center"><span style="width:14px;height:14px;border-radius:3px;border:1.5px solid rgb(0,229,255);background:rgba(0,229,255,${a})"></span>do ${m} min${TR.iso.km2 ? ` · ${TR.iso.km2[i].toFixed(1).replace('.', ',')} km²` : ''}</span>`).join('')}</div>
      <div class="t12 muted">Najjaśniej — dokąd ratownik dojdzie pieszo w 15 min od punktu; ciemniej — w 30 i 60 min. Jasna linia to granica pasma. Ciemne plamy wewnątrz = woda, strome stoki lub gęsty teren (wolniej).</div>` : ''}
      ${TR.iso && !TR.iso.cover ? '<div class="t12 warn">Bez pokrycia terenu (poza obszarem paczki MeSAR) — czas liczony tylko ze stoków.</div>' : ''}</div>
    <div class="card" style="padding:10px 12px"><b>Widoczność z punktu</b>
      <div class="row" style="gap:6px;flex-wrap:wrap">${EYES.map(([v, n]) => `<button class="chipsel ${TR.eye === v ? 'on' : ''}" data-tereye="${v}">${n}</button>`).join('')}</div>
      <div class="t12 muted">Zielone = widać z tego miejsca człowieka (promień 3 km). Pilot drona: skąd widzi BSP; obserwator: co widać z punktu.</div>
      <div class="row" style="gap:6px;flex-wrap:wrap">${pickBtn('vs', 'Wskaż punkt')}${TR.vs ? '<button class="btn small" data-terclr="vs">Ukryj</button>' : ''}</div>
      ${TR.vs ? `<div class="t13">Widać <b>${TR.vs.pct}%</b> terenu w promieniu 3 km (wysokość ${String(TR.vs.eye).replace('.', ',')} m).</div>` : ''}</div>
    <div class="card" style="padding:10px 12px"><b>Zasięg RPT 869 MHz</b>
      <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center"><span class="t12 muted">antena RPT</span>${[3, 8, 15].map((v) => `<button class="chipsel ${TR.rpt === v ? 'on' : ''}" data-terrpt="${v}">${v} m</button>`).join('')}</div>
      <div class="row" style="gap:6px;flex-wrap:wrap">${pickBtn('cov', 'Wskaż miejsce RPT')}${car ? `<button class="btn small" data-tercar ${busy}>RPT bazy</button>` : ''}${cv ? '<button class="btn small" data-terclr="cov">Ukryj</button>' : ''}</div>
      <div class="t12 muted"><span style="color:#00c496">■</span> jest (zapas ≥ 10 dB) · <span style="color:#ffc400">■</span> słabo (0–10 dB) · <span style="color:#ff5828">■</span> na granicy · bez koloru — brak. Promień 10 km, radio ratownika na 1,5 m.</div>
      ${cv ? `<div class="t13">Jest <b>${cv.pct.jest}%</b> · słabo <b>${cv.pct.slabo}%</b> · na granicy <b>${cv.pct.granica}%</b> · brak <b>${cv.pct.brak}%</b> · RPT ${Math.round(cv.eTx)} m n.p.m. + ${String(cv.h).replace('.', ',')} m</div>${cv.cop < 0.99 ? `<div class="t12 warn">${cv.cop > 0 ? 'Część obszaru' : 'Cały obszar'} bez modelu Copernicus — tam wysokość gruntu bez drzew i budynków, zasięg wyjdzie zbyt optymistyczny.</div>` : ''}` : ''}
      <div class="t12 muted">Model jak na mapie live.meshcoresouth.pl (SF6, 62,5 kHz): 22 dBm, antena RPT 5 dBi, radio 2,15 dBi, straty terenu 33 dB z pomiarów Mappera SF6, zapas 6 dB. Wysokość: Copernicus GLO-30 (z drzewami i budynkami).</div></div>
    <div class="t12 muted">Źródło: ${esc(TR.src || 'paczka „Teren” MeSAR (NMT GUGiK 12 m + BDOT10k) albo EU-DEM 30 m poza obszarem')}. To szacunki dla dowódcy.</div>`;
}
function terUi() { const el = $('tside'); if (!el) return; el.innerHTML = terSideHtml(); bindTer(el); }
function bindTer(el) {
  el.querySelectorAll('[data-terpick]').forEach((b) => (b.onclick = () => { const k = b.dataset.terpick; TR.pick = TR.pick === k ? '' : k; terUi(); }));
  el.querySelectorAll('[data-terclr]').forEach((b) => (b.onclick = () => { TR[b.dataset.terclr] = null; terDraw(); terUi(); }));
  el.querySelectorAll('[data-tereye]').forEach((b) => (b.onclick = () => { TR.eye = +b.dataset.tereye; store.set('terEye', TR.eye); if (TR.vs) { TR.pick = 'vs'; terPick({ lat: TR.vs.lat, lng: TR.vs.lon }); } else terUi(); }));
  el.querySelectorAll('[data-terrpt]').forEach((b) => (b.onclick = () => { TR.rpt = +b.dataset.terrpt; store.set('terRpt', TR.rpt); if (TR.cov) { TR.pick = 'cov'; terPick({ lat: TR.cov.lat, lng: TR.cov.lon }); } else terUi(); }));
  el.querySelectorAll('[data-tercar]').forEach((b) => (b.onclick = () => { const c = carRptPos(); if (!c) return; TR.pick = 'cov'; terPick({ lat: c.lat, lng: c.lon }); }));
  el.querySelectorAll('[data-teriso]').forEach((b) => (b.onclick = () => { TR.pick = 'iso'; terPick({ lat: A.action.baseLat, lng: A.action.baseLon }); }));
  const hz = el.querySelector('#terHaz'); if (hz) hz.onchange = () => { TR.haz = hz.checked; store.set('terHaz', TR.haz); if (TR.haz) terHazLoad(); else terDraw(); terUi(); };
}
/* ---------- pogoda na mapie (wxmap.js; makieta docs/makiety/pogoda, 11.12.2026) ---------- */
const wxCenter = () => (A.action ? [A.action.baseLat, A.action.baseLon] : map ? [map.getCenter().lat, map.getCenter().lng] : [unitBase().lat, unitBase().lon]);
function wxSideHtml() {
  const g = WX.g, [la, lo] = wxCenter(), h = g ? wxHour(g) : 0;
  const cell = (d) => { if (!g) return '<div><b>—</b></div>'; const H = h + d, t = wxSample(g, 'tmp', la, lo, H), w = wxSample(g, 'spd', la, lo, H), gu = wxSample(g, 'gust', la, lo, H), pr = wxSample(g, 'pr', la, lo, H);
    return t == null ? '<div><b>—</b></div>' : `<div><b>${d ? '+' + d + ' h' : 'Teraz'}</b><div class="v">${Math.round(t)}°</div><div class="s">${Math.round(w)} m/s<br>porywy ${Math.round(gu)}<br>${pr > 0.1 ? pr.toFixed(1).replace('.', ',') + ' mm' : 'bez opadów'}</div></div>`; };
  const al = wxAlerts(g, la, lo), sun = sunInfo(la, lo);
  return `<div class="sec">Pogoda ${A.action ? 'w miejscu akcji' : 'w środku mapy'}</div>
    <div class="card"><div class="wxnow4">${[0, 3, 6, 12].map(cell).join('')}</div></div>
    <div class="sec">Ostrzeżenia ${A.action ? "dla akcji" : ""} · 24 h</div>
    <div class="card wxal">${al.length ? al.map((a) => `<div class="al"><i style="background:${a.c}"></i><div><b>${esc(a.b)}.</b> ${esc(a.t)}</div></div>`).join('') : `<div class="muted">${g ? 'Bez groźnych zjawisk w najbliższych 24 h.' : WX.loading ? 'Pobieram prognozę…' : esc(WX.err || 'Brak prognozy.')}</div>`}
      ${sun && sun.set ? `<div class="al"><i style="background:var(--acc)"></i><div><b>Zachód ${hhmm(sun.set)}</b>${sun.dusk ? ' · koniec zmierzchu ' + hhmm(sun.dusk) : ''}</div></div>` : ''}</div>
    <div class="sec">Model</div>
    <div class="card"><div class="row wrap" style="gap:6px">${Object.entries(WX_MODELS).map(([k, n]) => `<button class="btn small ${WX.model === k ? 'acc' : ''}" data-wxm="${k}" title="${n}">${n.split(' · ')[0]}</button>`).join('')}<button class="btn small" id="wxRef">Odśwież</button></div>
      <div class="muted" style="font-size:12px;margin-top:8px;line-height:1.45">ICON (DWD): 2,2 km (ICON-D2) na zachód od ok. 18,5°E, dalej 7 km (ICON-EU) — Beskidy są już poza ICON-D2. ECMWF 9 km, GFS 13 km. Prognoza godzinowa Open-Meteo dla obszaru ok. 80×65 km wokół ${A.action ? 'akcji' : 'mapy'} (punkt co ok. 10 km); po oddaleniu mapy dochodzi rzadsza siatka na cały widok. Odświeżana co 3 h. Ostatnia pobrana zostaje w urządzeniu na czas bez internetu. Kliknij mapę — meteogram w tym miejscu.${g ? '<br>Pobrano ' + new Date(g.at).toLocaleString('pl-PL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) + '.' : ''}</div></div>`;
}
function wxUi() {
  const el = $('wside'); if (!el) return; el.innerHTML = wxSideHtml();
  el.querySelectorAll('[data-wxm]').forEach((b) => (b.onclick = () => { wxSetModel(b.dataset.wxm); wxUi(); }));
  const r = $('wxRef'); if (r) r.onclick = () => wxEnsure(true);
}
function wxSync() {
  if (me.isCmd && dtab === 'pogoda' && map && map.getContainer && map.getContainer().isConnected) {
    wxAttach(map, map.getContainer().parentElement, { center: wxCenter, onData: () => wxUi(),
      radar: () => { const c = mapCfg(), on = (c.over || []).includes('radar'); c.over = on ? c.over.filter((k) => k !== 'radar') : [...(c.over || []), 'radar']; setMapCfg(c); applyMapLayers(); },
      radarOn: () => (mapCfg().over || []).includes('radar') });
  } else if (wxActive()) wxDetach();
}
setInterval(wxSync, 700);
/* BSP: dane z IndexedDB, zapis lotów z telemetrii, odświeżanie panelu */
initBsp();
setSectorOf((d) => { const s = droneSector(d); return s ? secName(s.no) : null; });
let plugBeep = 0;
plug.on('change', () => {
  if (!me.isCmd || !map) return;
  if (dtab === 'bsp') bspUi();
  if (adsbAlerts().some((a) => !adsbAcked.has(a.k + ':' + (a.lvl ?? 'd'))) && Date.now() - plugBeep > 60e3) { plugBeep = Date.now(); beep(2); toast('Samolot blisko drona — zobacz „Wymaga uwagi”', 6000); }
  updateMap();
});
bspEv.on('change', () => { if (me.isCmd && dtab === 'bsp') { bspUi(); updateMap(); } });
setInterval(() => { if (me.isCmd && dtab === 'bsp' && BU.tab === 'mapa') bspUi(); }, 3000);
/* prognoza w tle dla „Wymaga uwagi” — dowódca w akcji, co 10 min sprawdza (pobiera, gdy starsza niż 3 h albo akcja w innym miejscu) */
/* pogoda odświeżana automatycznie (13.12.2026): dowódca, co 5 min sprawdzenie, nowe dane, gdy prognoza starsza niż 30 min
 * albo środek się przesunął — także przy otwartym panelu Pogoda (panel sam się przerysuje). Środek: ostatnie znane miejsce → baza akcji → środek mapy. */
function wxBg() {
  if (!me.isCmd || navigator.onLine === false) return;
  const c = wyw.lkp ? [wyw.lkp.lat, wyw.lkp.lon] : A.action ? [A.action.baseLat, A.action.baseLon] : map ? [map.getCenter().lat, map.getCenter().lng] : null;
  if (c && !(wxActive() && WX.g)) wxEnsure(false, c).catch(() => {});
  else if (wxActive()) wxEnsure(false).catch(() => {});   // panel Pogoda: środek z widoku mapy
}
setInterval(wxBg, 5 * 60e3); setTimeout(wxBg, 15e3);
/* ---------- BSP (drony grupy) — panel boczny mapy dowódcy: Na mapie · Misja · Loty · Flota (bsp.js, 12.12.2026) ---------- */
const BU = { tab: store.get('bspTab', 'mapa'), sel: null, selAc: null, filt: 'all', pick: null, line: [], center: null, plan: null, edit: null, busy: '' };
const bspOpt = () => ({ pattern: 'pasy', cam: 'ir', agl: 60, overlap: 20, speed: 6, radius: 300, drones: [], sec: 0, ...store.get('bspPlan', {}) });
const setBspOpt = (o) => { store.set('bspPlan', { ...bspOpt(), ...o }); BU.plan = null; };
const BSP_COL = ['#ffd400', '#38bdf8', '#f472b6', '#a3e635'];
const bspWide = () => BU.tab === 'loty' || BU.tab === 'flota';
const kmS = (m) => ((m || 0) / 1000).toFixed(1).replace('.', ',') + ' km';
const dmy = (t) => new Date(t).toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit' });
const dlBlob = (name, blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.bspRemove(); }, 1500); };
function scrBsp() {
  return `${dHeader()}<div class="${onemapCls()}">${rail()}
    <div class="dcol r pl bspcol ${bspWide() ? 'wide' : ''}" id="bside">${bspHtml()}</div>
    <div class="dmap"><div id="map" class="map"></div>${mapTools()}${layersBtn()}<div id="bspCard" class="bspcard hidden"></div></div></div>`;
}
const bspTabs = () => `<div class="row bsptabs">${[['mapa', 'Na mapie'], ['misja', 'Misja'], ['loty', 'Loty'], ['flota', 'Flota']].map(([k, n]) => `<button class="chipsel ${BU.tab === k ? 'on' : ''}" data-btab="${k}">${n}</button>`).join('')}<span class="grow"></span><span class="t12 muted" title="${esc(BD.sync.err || '')}">${BD.sync.err ? '⚠ serwer: ' + esc(BD.sync.err).slice(0, 40) : BD.sync.at ? 'zsynchronizowano ' + hhmm(BD.sync.at) : apiReady() ? 'synchronizacja…' : 'zapis w tym komputerze'}</span></div>`;
function bspHtml() {
  if (!BD.ready) return bspTabs() + '<div class="t13 muted">Wczytuję…</div>';
  return bspTabs() + ({ mapa: bspMapa, misja: bspMisja, loty: bspLoty, flota: bspFlota }[BU.tab] || bspMapa)();
}

/* --- Na mapie: drony w powietrzu, nagrywanie lotów, pilot, gotowość --- */
function bspMapa() {
  const l = activeDrones(60e3), pil = pilotsInAction();
  const rdy = readiness();
  return `<div class="sec">W powietrzu · ${l.length}</div>${l.length ? `<div class="list">${l.map((d) => {
    const ac = acForDrone(d), L = BD.live.get(d.mac), pid = ac && (BD.pilotFor || {})[ac.id];
    return droneItem(d) + (L ? `<div class="t12" style="margin:-4px 0 4px 6px;color:var(--acc)">● zapis lotu · ${fmtMin((Date.now() - L.start) / 60e3)} · ${esc(ac ? ac.name : 'dron spoza floty')}${L.sectors.length ? ' · ' + L.sectors.join(', ') : ''}</div>` : '')
      + (ac && !ac.dock && A.action ? `<div class="row" style="gap:6px;margin:0 0 8px 6px"><span class="t12 muted">Pilot</span><select data-bpil="${ac.id}" style="flex:1">${pilotOpts(pil, pid)}</select></div>` : '');
  }).join('')}</div>` : `<div class="t13 muted">Nic nie leci. ${DR.state === 'on' ? 'Odbiornik Remote ID działa.' : 'Odbiornik Remote ID rozłączony.'}</div>`}
    ${DR.via === 'serwer' ? '' : DR.state === 'on' ? '<button class="btn small" id="bDrOff">Rozłącz odbiornik Remote ID</button>' : `<div class="row">${droneUsbOk() ? '<button class="btn small grow" id="bDrUsb">Odbiornik Remote ID przez USB</button>' : ''}${droneBleOk() ? '<button class="btn small grow" id="bDrBle">… przez Bluetooth</button>' : ''}</div>`}
    <div class="t12 muted">Lot zapisuje się sam: drony DJI z wtyczki Pilot 2 albo serwera bazy (pełna telemetria) i drony z floty widoczne w Remote ID (numer seryjny w karcie BSP). Obraz z kamery: okno nad mapą — prawdziwe wideo po uruchomieniu serwera bazy.</div>
    ${bspPlugHtml()}
    <div class="sec">Przed następną akcją</div>${rdy.length ? `<div class="list">${rdy.map((t) => `<div class="ditem"><span class="t13">${esc(t)}</span></div>`).join('')}</div>` : `<div class="t13 muted">${BD.ac.size ? 'Wszystko gotowe.' : 'Brak dronów we flocie — dodaj je w karcie Flota.'}</div>`}`;
}
/* aparatury DJI z wtyczką MeSAR do Pilot 2: kod parowania, stan, dalmierz */
function bspPlugHtml() {
  const devs = plugDevs(), net = netOn();
  return `<div class="sec">Aparatury DJI · wtyczka Pilot 2</div>
    ${devs.length ? `<div class="list">${devs.map((d) => { const s = plugState(d.t), l = PL.laser.get(d.t);
      return `<div class="ditem" style="flex-wrap:wrap;gap:6px"><span class="col" style="flex:1 1 100%"><b>${esc(d.n)}</b><span class="s">kod <code style="font-size:13px;letter-spacing:.5px">${fmtCode(d.t)}</code></span>
        <span class="s ${s.st === 'on' ? 'ok' : s.st === 'old' ? 'warn' : 'muted'}">${esc(s.txt)}${s.tel && s.tel.rcbat != null ? ' · aparatura ' + Math.round(s.tel.rcbat) + '%' : ''}${s.tel && s.tel.v ? ' · wtyczka ' + esc(s.tel.v) : ''}</span>
        ${l ? `<span class="s">dalmierz: ${l.lat.toFixed(5)}, ${l.lon.toFixed(5)}${l.dist != null ? ' · ' + Math.round(l.dist) + ' m' : ''} · ${shortAgo(Date.now() - l.at)}</span>` : ''}</span>
        ${s.st === 'on' && s.tel && s.tel.lat != null ? `<button class="btn small" data-plgo="${d.t}">Pokaż</button>` : ''}${l ? `<button class="btn small" data-pllas="${d.t}">Cel → punkt</button>` : ''}<button class="btn small" data-pldel="${d.t}">Usuń</button></div>`; }).join('')}</div>` : ''}
    <div class="row" style="gap:6px"><input id="plN" maxlength="30" placeholder="np. RC Plus 2 · BSP-1" aria-label="Nazwa aparatury" style="flex:1"><button class="btn small acc" id="plAdd" ${net ? '' : 'disabled'}>Sparuj aparaturę</button></div>
    <div class="t12 muted">${net ? '' : '<b class="warn">Potrzebny internet.</b> '}Pilot otwiera wtyczkę MeSAR w DJI Pilot 2 i wpisuje kod. Wtyczka wysyła przez LTE aparatury pozycję drona, punkt z dalmierza i samoloty z ADS-B. Klucz kanału grupy nie trafia do aparatury; dane leżą na serwerze jawnie 48 h, bez nazw.</div>`;
}
const pilotOpts = (pil, sel, extra = []) => `<option value="">— wybierz pilota —</option>${[...extra, ...pil].filter((p, i, a) => a.findIndex((x) => x.name === p.name) === i).map((p) => `<option value="${esc(JSON.stringify({ id: p.id, name: p.name }))}" ${sel && sel.name === p.name ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}`;

/* --- Misja: z sektora albo od punktu / wzdłuż linii --- */
function bspMisja() {
  const o = bspOpt(), secs = [...A.sectors.values()], fleet = aircraft().filter((a) => !a.off), pil = pilotsInAction();
  const sec = A.sectors.get(o.sec) || A.sectors.get(selSector) || secs[0];
  const needSec = o.pattern === 'pasy' || o.pattern === 'obwod';
  const plan = BU.plan, wx = A.action ? wxSoon(A.action.baseLat, A.action.baseLon, 2 * 3600e3).filter((a) => a.k === 'gust' || a.k === 'dron' || a.k === 'cape') : [];
  const sel = o.drones.filter((d) => BD.ac.has(d.acId));
  return `<div class="sec">Wzór przeszukania</div>
    <div class="row" style="flex-wrap:wrap;gap:6px">${[['pasy', 'Pasy równoległe'], ['kwadrat', 'Kwadrat od punktu'], ['linia', 'Wzdłuż linii'], ['obwod', 'Obwód sektora']].map(([k, n]) => `<button class="chipsel ${o.pattern === k ? 'on' : ''}" data-bpat="${k}">${n}</button>`).join('')}</div>
    ${needSec ? (secs.length ? `<div class="row" style="gap:6px"><span class="t13 muted">Sektor</span><select id="bSec" style="flex:1">${secs.map((s) => `<option value="${s.no}" ${sec && s.no === sec.no ? 'selected' : ''}>${esc(secName(s.no))} · ${fmtArea(areaHa(s.points))}</option>`).join('')}</select></div>` : '<div class="t13 muted">Brak sektorów — narysuj sektor na mapie.</div>')
      : o.pattern === 'kwadrat' ? `<div class="row" style="gap:6px;align-items:center"><button class="btn small ${BU.pick === 'center' ? 'on' : ''}" id="bPickC">${BU.pick === 'center' ? 'Dotknij mapy…' : BU.center ? 'Punkt wybrany — zmień' : 'Wskaż punkt na mapie'}</button>${wyw.lkp ? '<button class="btn small" id="bLkp">Od LKP</button>' : ''}<span class="t12 muted">promień</span><input id="bRad" type="number" min="50" max="2000" step="50" value="${o.radius}" style="width:80px"> m</div>`
      : `<div class="row" style="gap:6px"><button class="btn small ${BU.pick === 'line' ? 'on' : ''}" id="bPickL">${BU.pick === 'line' ? `Dotykaj mapy… ${BU.line.length} pkt — gotowe` : BU.line.length ? `Linia: ${BU.line.length} pkt — rysuj od nowa` : 'Narysuj linię (potok, droga)'}</button></div>`}
    <div class="sec">BSP ${o.pattern === 'kwadrat' ? '(jeden)' : '(1–' + Math.min(4, fleet.length || 1) + ')'}</div>
    ${fleet.length ? `<div class="list">${fleet.map((a) => { const on = sel.find((d) => d.acId === a.id), s = acState(a); return `<div class="ditem" style="flex-wrap:wrap;gap:6px"><label class="row" style="gap:8px;flex:1;cursor:pointer"><input type="checkbox" data-bdr="${a.id}" ${on ? 'checked' : ''}><span class="col"><b>${esc(a.name)} · ${esc(modelOf(a).name)}</b><span class="s ${s.st !== 'ok' ? 'warn' : ''}">${esc(s.txt)}</span></span></label>${on && !a.dock ? `<select data-bmpil="${a.id}" style="width:100%">${pilotOpts(pil, on.pilot)}</select>` : ''}</div>`; }).join('')}</div>` : '<div class="t13 muted">Flota jest pusta — dodaj drony w karcie Flota.</div>'}
    ${pil.length || !A.action ? '' : '<div class="t12 muted">Pilota wybierasz z osób w akcji, które mają MeSAR — nikt jeszcze nie dołączył.</div>'}
    <div class="sec">Kamera i lot <span class="t12 muted" style="margin-left:auto">wysokość nad terenem z NMT</span></div>
    <div class="row" style="gap:6px">${[['ir', 'Termowizja'], ['wide', 'Szeroki']].map(([k, n]) => `<button class="chipsel ${o.cam === k ? 'on' : ''}" data-bcam="${k}">${n}</button>`).join('')}</div>
    <div class="row bspnum"><label>Nad terenem<input id="bAgl" type="number" min="20" max="120" value="${o.agl}"> m</label><label>Zakładka<input id="bOv" type="number" min="0" max="60" value="${o.overlap}"> %</label><label>Prędkość<input id="bSpd" type="number" min="2" max="15" value="${o.speed}"> m/s</label></div>
    <button class="btn acc small" id="bPlan" ${sel.length && (needSec ? sec : o.pattern === 'kwadrat' ? BU.center : BU.line.length > 1) ? '' : 'disabled'}>Wyznacz trasy</button>
    ${plan ? `<div class="sec">Wynik · kadr ${Math.round(plan.w)} m, odstęp pasów ${Math.round(plan.sp)} m</div><div class="list">${plan.parts.map((p, i) => { const a = BD.ac.get(p.acId) || {}; return `<div class="ditem" style="flex-wrap:wrap"><span class="sq" style="background:${BSP_COL[i % 4]}"></span><span class="col" style="flex:1"><b>${esc(a.name || 'BSP')}</b><span class="s">${kmS(p.len)} · ${fmtMin(p.min)} · ${p.batPct > 95 ? `<b class="warn">bateria ${p.batPct}% — podziel albo skróć</b>` : 'bateria ok. ' + p.batPct + '%'}</span></span><button class="btn small" data-bkmz="${i}">${BU.busy === 'kmz' + i ? 'Liczę…' : 'KMZ dla Pilot 2'}</button></div>`; }).join('')}</div>
      ${wx.length ? wx.map((a) => `<div class="t13 warn">⚠ ${esc(a.b)} ${esc(a.t)}</div>`).join('') : '<div class="t12 muted">Pogoda na 2 h bez ostrzeżeń dla drona.</div>'}
      <div class="row" style="gap:6px"><button class="btn small grow" disabled title="Potrzebny serwer bazy (DJI Cloud API)">Wyślij do Docka 3</button><button class="btn small grow" disabled title="Potrzebny serwer bazy (DJI Cloud API)">Wyślij do Pilot 2</button></div>
      <div class="t12 muted">Wysyłanie prosto do Docka 3 i Pilot 2 ruszy z serwerem bazy. Dziś: plik KMZ → pendrive → Pilot 2 (Trasa → Importuj). Wysokości liczone od punktu startu ${A.action ? '(baza akcji)' : ''} — startuj z miejsca, które wybrałeś; pierwszy lot obserwuj. Kadr i czas są przybliżone.</div>` : ''}`;
}

/* --- Loty: książka lotów --- */
function bspFlFilter(f) {
  if (BU.filt === 'all') return true;
  if (BU.filt === 'this') return f.action && A.action && f.action.id === A.action.id;
  if (BU.filt === 'todo') return !f.action || (!f.pilot && !f.dock);
  return f.action && f.action.k === BU.filt;
}
function bspLoty() {
  const all = flights(), y0 = new Date(new Date().getFullYear(), 0, 1).getTime(), yr = all.filter((f) => f.start >= y0), ak = yr.filter((f) => f.action && f.action.k === 'ak');
  const todo = all.filter((f) => !f.action || (!f.pilot && !f.dock)).length, l = all.filter(bspFlFilter).slice(0, 300);
  return `<div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn small" id="bImp">${BU.busy === 'imp' ? 'Wczytuję logi…' : 'Wgraj logi z aparatury'}</button><input type="file" id="bImpF" accept=".txt" multiple hidden><button class="btn small" id="bAddFl">Dodaj lot ręcznie</button><button class="btn small acc" id="bCsv" ${all.length ? '' : 'disabled'}>Eksport CSV</button></div>
    <div class="row bspstats"><div>Loty w ${new Date().getFullYear()}<b>${yr.length}</b></div><div>Nalot<b>${fmtH(yr.reduce((s, f) => s + (f.dur || 0) / 60, 0))}</b></div><div>W akcjach<b>${ak.length} · ${fmtH(ak.reduce((s, f) => s + (f.dur || 0) / 60, 0))}</b></div><div>Do uzupełnienia<b class="${todo ? 'warn' : ''}">${todo}</b></div></div>
    <div class="row" style="gap:6px;flex-wrap:wrap">${[['all', 'Wszystkie'], ['this', 'Ta akcja'], ['ak', 'Akcje'], ['cw', 'Ćwiczenia'], ['sz', 'Szkolenia'], ['todo', 'Do uzupełnienia']].map(([k, n]) => `<button class="chipsel ${BU.filt === k ? 'on' : ''}" data-bfilt="${k}">${n}</button>`).join('')}</div>
    ${l.length ? `<div style="overflow:auto"><table class="tbl bsptbl"><tr><th>Data</th><th>Start – lądow.</th><th>BSP</th><th>Pilot</th><th>Akcja · cel</th><th>Czas</th><th>Maks. AGL</th><th>Trasa</th><th>Baterie</th><th>Źródło</th></tr>
      ${l.map((f) => `<tr class="${BU.sel === f.id ? 'sel' : ''}" data-bfl="${f.id}"><td>${dmy(f.start)}</td><td>${hhmm(f.start)}${f.end ? ' – ' + hhmm(f.end) : ''}</td><td>${esc(f.acName || '?')}</td><td>${f.pilot ? esc(f.pilot.name) : f.dock ? '— (Dock 3)' : '<span class="warn">wybierz</span>'}</td><td>${f.action ? `<span class="btag ${f.action.k}">${KIND_TXT[f.action.k]}</span> ${esc(f.action.name)}${(f.sectors || []).length ? ' · ' + esc(f.sectors.join(', ')) : ''}` : '<span class="warn">przypisz do akcji</span>'}</td><td>${fmtMin((f.dur || 0) / 60)}</td><td>${f.maxAgl ? f.maxAgl + ' m' : '—'}</td><td>${f.dist ? kmS(f.dist) : '—'}</td><td>${(f.bats || []).map((b) => `${esc(b.id ? (BD.bat.get(b.id) || {}).name || '?' : '?')} ${b.from != null ? b.from + '→' + (b.to ?? '?') + '%' : ''}`).join(', ') || '—'}</td><td class="t12 muted">${esc(SRC_TXT[f.src] || f.src)}</td></tr>`).join('')}</table></div>`
      : `<div class="t13 muted">${all.length ? 'Brak lotów w tym widoku.' : 'Książka lotów jest pusta. Loty zapiszą się same, gdy dron z floty poleci (telemetria z serwera bazy albo Remote ID), albo wgraj logi FlightRecord z Pilot 2.'}</div>`}
    <div class="t12 muted">Logi: na aparaturze DJI (RC Plus / Smart Controller) folder DJI Pilot 2 → FlightRecord, pliki *.txt. Logi od wersji 13 są szyfrowane — trasę odczytamy z kluczem DJI na serwerze; bez niego lot wejdzie z samego nagłówka (czas, dystans, wysokość, numery seryjne).</div>`;
}
/* karta lotu nad mapą */
function bspCardHtml() {
  const f = BU.sel && BD.fl.get(BU.sel); if (!f) return '';
  const inAct = A.action && f.action && f.action.id === A.action.id, pil = inAct ? pilotsInAction() : [];
  const roster = Object.values(store.get('acctRoster', {}) || {}).filter((r) => r && r.name).map((r) => ({ id: r.netno, name: r.name }));
  const acts = [...new Map(flights().filter((x) => x.action).map((x) => [x.action.id, x.action])).values()].slice(0, 20);
  if (A.action && !acts.find((a) => a.id === A.action.id)) acts.unshift({ id: A.action.id, name: A.action.name || 'Akcja', at: A.action.startedAt, k: actionKind(A.action.name) });
  return `<div class="row"><b>${esc(f.acName || 'Lot')} · ${dmy(f.start)} ${hhmm(f.start)}</b><span class="grow"></span><button class="ibtn sm" id="bCardX" aria-label="Zamknij">✕</button></div>
    <div class="t12 muted">${esc(SRC_TXT[f.src] || f.src)}${f.sn ? ' · SN ' + esc(f.sn) : ''}${f.note ? ' · ' + esc(f.note) : ''}</div>
    <table class="kv2"><tr><td>Czas · trasa</td><td>${fmtMin((f.dur || 0) / 60)} · ${kmS(f.dist)}</td></tr><tr><td>Maks. nad terenem</td><td>${f.maxAgl || '—'} m</td></tr><tr><td>Sektory</td><td>${esc((f.sectors || []).join(', ') || '—')}</td></tr></table>
    <label class="t12 muted">Akcja</label><select id="bfAct">${['<option value="">— bez akcji —</option>', ...acts.map((a) => `<option value="${esc(a.id)}" ${f.action && f.action.id === a.id ? 'selected' : ''}>${esc(KIND_TXT[a.k] + ' · ' + a.name)}</option>`)].join('')}</select>
    ${f.dock ? '' : `<label class="t12 muted">Pilot ${inAct ? '(osoby w akcji)' : '(konta grupy)'}</label><select id="bfPil">${pilotOpts(inAct ? pil : roster, f.pilot, f.pilot ? [f.pilot] : [])}</select>`}
    <label class="t12 muted">Baterie</label>${(f.bats && f.bats.length ? f.bats : [{}]).map((b, i) => `<div class="row" style="gap:6px"><select data-bfbat="${i}" style="flex:1"><option value="">—</option>${batteries().filter((x) => !f.model || !x.model || x.model === f.model || (f.model === 'M4TD' && x.model === 'M4T')).map((x) => `<option value="${x.id}" ${b.id === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select><span class="t12 muted">${b.from != null ? b.from + '→' + (b.to ?? '?') + '%' : ''}</span></div>`).join('')}
    <label class="t12 muted">Uwagi</label><input id="bfNote" maxlength="200" value="${esc(f.userNote || '')}">
    <div class="row" style="gap:6px"><button class="btn small acc grow" id="bfSave">Zapisz</button><button class="btn small" id="bfDel">Usuń lot</button></div>`;
}

/* --- Flota: drony, baterie, rejestr --- */
function bspFlota() {
  const acs = aircraft(), sel = BD.ac.get(BU.selAc) || acs[0], e = BU.edit;
  const acCard = (a) => { const s = acState(a), ns = nextService(a).find((x) => x.k === 'basic'); return `<button class="bspac ${sel && sel.id === a.id ? 'sel' : ''} ${s.st}" data-bac="${a.id}"><span class="row"><b>${esc(a.name)} · ${esc(modelOf(a).name)}</b><span class="grow"></span><span class="btag ${s.st}">${s.st === 'ok' ? 'GOTOWY' : s.st === 'soon' ? 'PRZEGLĄD WKRÓTCE' : s.st === 'due' ? 'PRZEGLĄD' : 'WYŁĄCZONY'}</span></span>
      <span class="row bspg"><span>Nalot<b>${fmtH(acMinutes(a))}</b></span><span>Lotów<b>${acCount(a)}</b></span><span>Przegląd do<b>${new Date(ns.due).toLocaleDateString('pl-PL')}</b></span></span>
      <span class="t12 muted">${esc(s.txt)}${a.sn ? ' · SN ' + esc(a.sn) : ''}</span></button>`; };
  const svcRows = sel ? nextService(sel).map((x) => `<tr><td>${esc(x.n)}</td><td>co ${x.h} h lub ${x.mo} mies.</td><td>${new Date(x.last).toLocaleDateString('pl-PL')}</td><td class="${x.leftH <= 0 || x.leftD <= 0 ? 'warn' : ''}">${x.leftH <= 0 || x.leftD <= 0 ? 'teraz' : fmtH(x.leftH * 60) + ' lub ' + Math.round(x.leftD) + ' dni'}</td><td><button class="btn small" data-bsvc="${x.k}">Wykonany</button></td></tr>`).join('') : '';
  return `<div class="bspflota"><div class="bspl">
      <div class="row"><div class="sec">Statki powietrzne · ${acs.length}</div><span class="grow"></span><button class="btn small" id="bAddAc">Dodaj BSP</button></div>
      ${e && e.kind === 'ac' ? bspAcForm(e) : ''}
      ${acs.map(acCard).join('') || '<div class="t13 muted">Dodaj drony grupy: nazwa (np. BSP-1), model i numer seryjny — ten sam numer wysyła dron w Remote ID i w logach, po nim loty łączą się z dronem.</div>'}
    </div><div class="bspr">
      ${sel ? `<div class="row"><div class="sec">Przeglądy · ${esc(sel.name)} <span class="t12 muted">wg programu serwisowego DJI</span></div><span class="grow"></span><button class="btn small" data-bacedit="${sel.id}">Edytuj BSP</button></div>
        <table class="tbl bsptbl"><tr><th>Przegląd</th><th>Norma</th><th>Ostatni</th><th>Zostało</th><th></th></tr>${svcRows}</table>` : ''}
      <div class="row"><div class="sec">Baterie · ${BD.bat.size} <span class="t12 muted">cykle z lotów</span></div><span class="grow"></span><button class="btn small" id="bAddBat">Dodaj baterię</button></div>
      ${e && e.kind === 'bat' ? bspBatForm(e) : ''}
      ${BD.bat.size ? `<table class="tbl bsptbl"><tr><th>Bateria</th><th>Do</th><th>Cykle</th><th>Kondycja</th><th>Ostatni lot</th><th>Stan</th><th></th></tr>${batteries().map((b) => { const st = batState(b), lt = batLast(b); return `<tr><td><b>${esc(b.name)}</b>${b.pair ? ' <span class="t12 muted">para ' + esc(b.pair) + '</span>' : ''}</td><td>${esc((MODELS[b.model] || {}).name || '—')}</td><td>${batCycles(b)}</td><td>${b.health ? b.health + '%' : '—'}</td><td>${lt ? dmy(lt) : '—'}</td><td><span class="btag ${st}">${BAT_ST[st]}</span></td><td><button class="btn small" data-batedit="${b.id}">Edytuj</button></td></tr>`; }).join('')}</table>` : '<div class="t13 muted">Brak baterii. Kondycję (%) odczytasz w aparaturze albo stacji ładowania DJI; poniżej 75% podpowiadamy „tylko szkolenia”, poniżej 60% — wycofać.</div>'}
      ${sel ? `<div class="row"><div class="sec">Rejestr zdarzeń i serwisu · ${esc(sel.name)}</div><span class="grow"></span><button class="btn small" id="bAddEv">Dodaj wpis</button></div>
        ${e && e.kind === 'ev' ? `<div class="card"><div class="row" style="gap:6px">${[['serwis', 'Serwis'], ['zdarzenie', 'Zdarzenie w locie'], ['czesci', 'Wymiana części']].map(([k, n]) => `<button class="chipsel ${e.type === k ? 'on' : ''}" data-evt="${k}">${n}</button>`).join('')}</div><input id="bEvTxt" maxlength="300" placeholder="Opis, np. powrót awaryjny po utracie łącza, twarde lądowanie, wymiana śmigieł" value="${esc(e.text || '')}"><div class="row" style="gap:6px"><button class="btn small acc" id="bEvSave">Zapisz</button><button class="btn small" id="bEdX">Anuluj</button></div></div>` : ''}
        <div class="list">${events(sel.id).map((v) => `<div class="ditem"><span class="col"><b>${esc({ serwis: 'Serwis', zdarzenie: 'Zdarzenie', czesci: 'Wymiana części' }[v.type] || v.type)}</b> <span class="t13">${esc(v.text)}</span><span class="s">${new Date(v.at).toLocaleDateString('pl-PL')}${v.by ? ' · ' + esc(v.by) : ''}</span></span></div>`).join('') || '<div class="t13 muted">Brak wpisów.</div>'}</div>` : ''}
    </div></div>`;
}
function bspAcForm(e) {
  const a = e.id ? BD.ac.get(e.id) || {} : {}, sv = a.svc || {};
  return `<div class="card"><div class="sec">${e.id ? 'Edycja BSP' : 'Nowy BSP'}</div>
    <div class="row bspnum"><label>Nazwa<input id="baName" maxlength="20" value="${esc(a.name || 'BSP-' + (BD.ac.size + 1))}"></label><label>Model<select id="baModel">${Object.entries(MODELS).map(([k, m]) => `<option value="${k}" ${a.model === k ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label></div>
    <div class="row bspnum"><label>Nr seryjny<input id="baSn" maxlength="30" value="${esc(a.sn || '')}" placeholder="z aparatury / Remote ID"></label></div>
    <div class="row bspnum"><label>Nalot przed MeSAR<input id="baMin" type="number" min="0" value="${Math.round((a.minutes0 || 0) / 60)}"> h</label><label>Lotów przed<input id="baFl" type="number" min="0" value="${a.flights0 || 0}"></label></div>
    <div class="t12 muted">Progi przeglądów (domyślnie wg DJI): podstawowy ${SVC[0].h} h / ${SVC[0].mo} mies., śmigła ${modelOf(a.model ? a : { model: 'M4T' }).props.h} h / 12 mies. Zmienisz je poniżej.</div>
    <div class="row bspnum"><label>Podstawowy co<input id="baBH" type="number" min="10" value="${sv.basicH ?? SVC[0].h}"> h</label><label>lub<input id="baBM" type="number" min="1" value="${sv.basicMo ?? SVC[0].mo}"> mies.</label></div>
    <div class="row bspnum"><label>Śmigła co<input id="baPH" type="number" min="10" value="${sv.propsH ?? modelOf(a.model ? a : { model: 'M4T' }).props.h}"> h</label><label>lub<input id="baPM" type="number" min="1" value="${sv.propsMo ?? 12}"> mies.</label></div>
    <label class="row" style="gap:8px"><input type="checkbox" id="baOff" ${a.off ? 'checked' : ''}> wyłączony z użytku</label>
    <div class="row" style="gap:6px"><button class="btn small acc" id="baSave">Zapisz</button><button class="btn small" id="bEdX">Anuluj</button>${e.id ? '<button class="btn small" id="baDel">Usuń</button>' : ''}</div></div>`;
}
function bspBatForm(e) {
  const b = e.id ? BD.bat.get(e.id) || {} : {};
  return `<div class="card"><div class="sec">${e.id ? 'Edycja baterii' : 'Nowa bateria'}</div>
    <div class="row bspnum"><label>Nazwa<input id="bbName" maxlength="20" value="${esc(b.name || '')}" placeholder="np. TB60 #1"></label><label>Do<select id="bbModel">${Object.entries(MODELS).map(([k, m]) => `<option value="${k}" ${b.model === k ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label></div>
    <div class="row bspnum"><label>Nr seryjny<input id="bbSn" maxlength="30" value="${esc(b.sn || '')}"></label><label>Para (M300)<input id="bbPair" maxlength="20" value="${esc(b.pair || '')}"></label></div>
    <div class="row bspnum"><label>Cykle przed MeSAR<input id="bbCyc" type="number" min="0" value="${b.cycles0 || 0}"></label><label>Kondycja<input id="bbHp" type="number" min="0" max="100" value="${b.health || ''}"> %</label></div>
    <div class="row" style="gap:6px">${[['', 'Stan z kondycji'], ['ok', 'OK'], ['train', 'Tylko szkolenia'], ['off', 'Wycofana']].map(([k, n]) => `<button class="chipsel ${(b.state || '') === k ? 'on' : ''}" data-bbst="${k}">${n}</button>`).join('')}</div>
    <div class="row" style="gap:6px"><button class="btn small acc" id="bbSave">Zapisz</button><button class="btn small" id="bEdX">Anuluj</button>${e.id ? '<button class="btn small" id="bbDel">Usuń</button>' : ''}</div></div>`;
}

function bspUi(force) {
  const el = $('bside'); if (!el) return;
  const wide = el.classList.contains('wide'); if (wide !== bspWide()) { render(true); return; }
  const foc = document.activeElement && el.contains(document.activeElement) && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName);
  if (foc && !force) return;   // odświeżenie w tle nie przerywa pisania
  el.innerHTML = bspHtml();
  const card = $('bspCard'); if (card) { const h = BU.tab === 'loty' ? bspCardHtml() : ''; card.innerHTML = h; card.classList.toggle('hidden', !h); }
  bindBsp(el); bindBspCard();
}
function bindBsp(el) {
  const q = (s) => el.querySelectorAll(s), on = (id, f) => { const b = $(id); if (b) b.onclick = f; };
  q('[data-btab]').forEach((b) => (b.onclick = () => { BU.tab = b.dataset.btab; store.set('bspTab', BU.tab); BU.pick = null; BU.edit = null; render(true); }));
  on('bDrUsb', () => act(async () => { await droneUsb(); bspUi(true); })); on('bDrBle', () => act(async () => { await droneBle(); bspUi(true); })); on('bDrOff', () => act(async () => { await disconnectDrones(); bspUi(true); }));
  on('plAdd', () => act(async () => { const t = await plugAdd(($('plN') || {}).value || ''); toast('Kod dla wtyczki: ' + fmtCode(t), 8000); bspUi(true); }));
  q('[data-pldel]').forEach((b) => (b.onclick = () => act(async () => { if (await askConfirm('Usunąć aparaturę? Wtyczka przestanie wysyłać dane.')) { await plugDel(b.dataset.pldel); bspUi(true); updateMap(); } })));
  q('[data-plgo]').forEach((b) => (b.onclick = () => { const d = DR.list.get(plugMac(b.dataset.plgo)); if (d && map) map.setView([d.lat, d.lon], Math.max(map.getZoom(), 15)); }));
  q('[data-pllas]').forEach((b) => (b.onclick = () => { const l = PL.laser.get(b.dataset.pllas); if (l && map) { map.setView([l.lat, l.lon], Math.max(map.getZoom(), 16)); pointSheet(null, { lat: l.lat, lon: l.lon }); } }));
  q('[data-bpil]').forEach((s) => (s.onchange = () => { setPilotFor(s.dataset.bpil, s.value ? JSON.parse(s.value) : null); }));
  // misja
  q('[data-bpat]').forEach((b) => (b.onclick = () => { setBspOpt({ pattern: b.dataset.bpat }); BU.pick = null; updateMap(); bspUi(true); }));
  q('[data-bcam]').forEach((b) => (b.onclick = () => { setBspOpt({ cam: b.dataset.bcam }); updateMap(); bspUi(true); }));
  if ($('bSec')) $('bSec').onchange = (e) => { setBspOpt({ sec: +e.target.value }); updateMap(); bspUi(true); };
  for (const [id, k] of [['bAgl', 'agl'], ['bOv', 'overlap'], ['bSpd', 'speed'], ['bRad', 'radius']]) if ($(id)) $(id).onchange = (e) => { setBspOpt({ [k]: Math.max(+e.target.min || 0, Math.min(+e.target.max || 1e5, +e.target.value || 0)) }); updateMap(); $(id).blur(); bspUi(true); };
  q('[data-bdr]').forEach((c) => (c.onchange = () => { const o = bspOpt(), a = BD.ac.get(c.dataset.bdr); let d = o.drones.filter((x) => BD.ac.has(x.acId) && x.acId !== a.id); if (c.checked) d = (o.pattern === 'kwadrat' ? [] : d).concat([{ acId: a.id, model: a.model }]).slice(0, 4); setBspOpt({ drones: d }); updateMap(); bspUi(true); }));
  q('[data-bmpil]').forEach((s) => (s.onchange = () => { const o = bspOpt(), p = s.value ? JSON.parse(s.value) : null; setBspOpt({ drones: o.drones.map((d) => (d.acId === s.dataset.bmpil ? { ...d, pilot: p } : d)) }); setPilotFor(s.dataset.bmpil, p); }));
  on('bPickC', () => { BU.pick = BU.pick === 'center' ? null : 'center'; bspUi(true); });
  on('bLkp', () => { BU.center = { lat: wyw.lkp.lat, lon: wyw.lkp.lon }; BU.plan = null; updateMap(); bspUi(true); });
  on('bPickL', () => { if (BU.pick === 'line') BU.pick = null; else { BU.pick = 'line'; BU.line = []; } BU.plan = null; updateMap(); bspUi(true); });
  on('bPlan', () => {
    const o = bspOpt(), sec = A.sectors.get(o.sec) || A.sectors.get(selSector) || [...A.sectors.values()][0];
    BU.plan = planMission({ ...o, poly: sec ? sec.points : null, center: BU.center, line: BU.line, drones: o.drones.filter((d) => BD.ac.has(d.acId)) });
    if (BU.plan && map && BU.plan.parts.length) { const ll = BU.plan.parts.flatMap((p) => p.path.map((x) => [x.lat, x.lon])); if (ll.length) map.fitBounds(L.latLngBounds(ll).pad(0.2), { animate: false, maxZoom: 17 }); }
    updateMap(); bspUi(true);
  });
  q('[data-bkmz]').forEach((b) => (b.onclick = () => act(async () => {
    const i = +b.dataset.bkmz, p = BU.plan && BU.plan.parts[i], o = bspOpt(); if (!p) return;
    BU.busy = 'kmz' + i; bspUi(true);
    try {
      const a = BD.ac.get(p.acId) || {}, start = A.action ? { lat: A.action.baseLat, lon: A.action.baseLon } : p.path[0];
      const wps = await waypoints(p.path, o.agl, (la, lo) => elevAt(la, lo), start);
      const name = `MeSAR_${(a.name || 'BSP').replace(/[^A-Za-z0-9-]/g, '')}_${(A.action && A.action.name ? A.action.name : 'misja').replace(/[^A-Za-z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ-]/g, '_').slice(0, 24)}_${new Date().toISOString().slice(11, 16).replace(':', '')}.kmz`;
      dlBlob(name, kmz({ name, model: a.model || p.model, wps, speed: o.speed, cam: o.cam }));
      bspSave('ms', { ac: p.acId, acName: a.name, action: A.action ? { id: A.action.id, name: A.action.name } : null, pattern: o.pattern, cam: o.cam, agl: o.agl, speed: o.speed, len: Math.round(p.len), min: Math.round(p.min), wps: wps.length, at: Date.now(), pilot: (o.drones.find((d) => d.acId === p.acId) || {}).pilot || null });
      toast(`Zapisano ${name} — ${wps.length} punktów. Wgraj w DJI Pilot 2: Trasa → Importuj.`, 7000);
    } finally { BU.busy = ''; bspUi(true); }
  })));
  // loty
  q('[data-bfilt]').forEach((b) => (b.onclick = () => { BU.filt = b.dataset.bfilt; bspUi(true); }));
  q('[data-bfl]').forEach((r) => (r.onclick = () => { BU.sel = BU.sel === r.dataset.bfl ? null : r.dataset.bfl; const f = BD.fl.get(BU.sel); if (f && f.track && f.track.length > 1 && map) map.fitBounds(L.latLngBounds(f.track.map((x) => [x[0], x[1]])).pad(0.25), { animate: false, maxZoom: 17 }); updateMap(); bspUi(true); }));
  on('bImp', () => $('bImpF').click());
  if ($('bImpF')) $('bImpF').onchange = (e) => act(async () => {
    const files = [...e.target.files]; if (!files.length) return; BU.busy = 'imp'; bspUi(true);
    let ok = 0, dup = 0, noTr = 0; const errs = [];
    try { for (const f of files) { try { const r = await importLog(f); if (r.dup) dup++; else { ok++; if (r.note) noTr++; BU.sel = r.f.id; } } catch (er) { errs.push(f.name + ': ' + (er.message || er)); } } }
    finally { BU.busy = ''; BU.filt = 'all'; bspUi(true); updateMap(); }
    toast(`Wczytano ${ok} ${ok === 1 ? 'lot' : 'lotów'}${dup ? `, ${dup} już było` : ''}${noTr ? `, ${noTr} bez trasy (brak klucza DJI albo internetu)` : ''}${errs.length ? ' · błędy: ' + errs.slice(0, 2).join('; ') : ''}`, 8000);
  });
  on('bAddFl', () => { const ac = aircraft()[0], now = Date.now(); const f = bspSave('fl', { ac: ac ? ac.id : null, acName: ac ? ac.name : 'Dron', model: ac ? ac.model : '', start: now - 20 * 60e3, end: now, dur: 1200, maxAgl: 0, dist: 0, bats: [], action: A.action ? { id: A.action.id, name: A.action.name || 'Akcja', at: A.action.startedAt, k: actionKind(A.action.name) } : null, sectors: [], src: 'manual', track: [], pilot: null }); BU.sel = f.id; bspUi(true); toast('Dodano lot — uzupełnij godziny i dane w karcie po prawej'); });
  on('bCsv', () => act(() => saveFile(`ksiazka-lotow-${new Date().toISOString().slice(0, 10)}.csv`, flightsCsv(flights().filter(bspFlFilter)), 'text/csv')));
  // flota
  q('[data-bac]').forEach((b) => (b.onclick = () => { BU.selAc = b.dataset.bac; bspUi(true); }));
  on('bAddAc', () => { BU.edit = { kind: 'ac' }; bspUi(true); });
  q('[data-bacedit]').forEach((b) => (b.onclick = () => { BU.edit = { kind: 'ac', id: b.dataset.bacedit }; bspUi(true); }));
  on('bAddBat', () => { BU.edit = { kind: 'bat', state: '' }; bspUi(true); });
  q('[data-batedit]').forEach((b) => (b.onclick = () => { BU.edit = { kind: 'bat', id: b.dataset.batedit, state: (BD.bat.get(b.dataset.batedit) || {}).state || '' }; bspUi(true); }));
  q('[data-bbst]').forEach((b) => (b.onclick = () => { BU.edit.state = b.dataset.bbst; q('[data-bbst]').forEach((x) => x.classList.toggle('on', x === b)); }));
  on('bAddEv', () => { BU.edit = { kind: 'ev', type: 'serwis' }; bspUi(true); });
  q('[data-evt]').forEach((b) => (b.onclick = () => { BU.edit.type = b.dataset.evt; BU.edit.text = $('bEvTxt').value; bspUi(true); }));
  on('bEdX', () => { BU.edit = null; bspUi(true); });
  const v = (id) => ($(id) ? $(id).value.trim() : '');
  on('baSave', () => { const e = BU.edit, a = e.id ? BD.ac.get(e.id) : null, name = v('baName'); if (!name) return toast('Podaj nazwę');
    const md = v('baModel'), pd = (MODELS[md] || MODELS.inny).props, nz = (x, d) => (+x && +x !== d ? +x : undefined);   // tylko progi inne niż norma DJI
    const r = bspSave('ac', { ...(a || { since: Date.now(), last: {} }), id: e.id, name, model: md, dock: !!(MODELS[md] || {}).dock, sn: v('baSn').toUpperCase(), minutes0: (+v('baMin') || 0) * 60, flights0: +v('baFl') || 0, off: $('baOff').checked, svc: { basicH: nz(v('baBH'), SVC[0].h), basicMo: nz(v('baBM'), SVC[0].mo), propsH: nz(v('baPH'), pd.h), propsMo: nz(v('baPM'), pd.mo) } });
    BU.selAc = r.id; BU.edit = null; bspUi(true); });
  if ($('baModel')) $('baModel').onchange = () => { const pd = (MODELS[$('baModel').value] || MODELS.inny).props; $('baPH').value = pd.h; $('baPM').value = pd.mo; };
  on('baDel', () => act(async () => { if (await askConfirm('Usunąć ten BSP z floty? Loty zostaną w książce.')) { bspRemove(BU.edit.id); BU.edit = null; BU.selAc = null; bspUi(true); } }));
  on('bbSave', () => { const e = BU.edit, b = e.id ? BD.bat.get(e.id) : null, name = v('bbName'); if (!name) return toast('Podaj nazwę baterii');
    bspSave('bat', { ...(b || {}), id: e.id, name, model: v('bbModel'), sn: v('bbSn').toUpperCase(), pair: v('bbPair'), cycles0: +v('bbCyc') || 0, health: +v('bbHp') || null, state: e.state || '' }); BU.edit = null; bspUi(true); });
  on('bbDel', () => act(async () => { if (await askConfirm('Usunąć baterię z listy?')) { bspRemove(BU.edit.id); BU.edit = null; bspUi(true); } }));
  on('bEvSave', () => { const t = v('bEvTxt'); if (!t) return toast('Wpisz opis'); const acId = BU.selAc || (aircraft()[0] || {}).id; bspSave('ev', { ac: acId, type: BU.edit.type, text: t, at: Date.now(), by: me.isCmd ? 'dowódca' : '' }); BU.edit = null; bspUi(true); });
  q('[data-bsvc]').forEach((b) => (b.onclick = () => act(async () => {
    const a = BD.ac.get(BU.selAc) || aircraft()[0], k = b.dataset.bsvc, n = k === 'props' ? 'wymiana śmigieł' : 'przegląd ' + SVC.find((x) => x.k === k).n;
    if (!(await askConfirm(`${a.name}: zapisać ${n} z dzisiejszą datą?`))) return;
    const last = { ...(a.last || {}), [k]: Date.now() }; if (k === 'prem') { last.std = last.basic = Date.now(); } if (k === 'std') last.basic = Date.now();
    bspSave('ac', { ...a, last }); bspSave('ev', { ac: a.id, type: k === 'props' ? 'czesci' : 'serwis', text: n[0].toUpperCase() + n.slice(1), at: Date.now(), by: 'dowódca' }); bspUi(true);
  })));
}
function bindBspCard() {
  const f = BU.sel && BD.fl.get(BU.sel); if (!f) return;
  const on = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  on('bCardX', () => { BU.sel = null; updateMap(); bspUi(true); });
  on('bfSave', () => {
    const aid = $('bfAct').value, acts = flights().filter((x) => x.action).map((x) => x.action);
    const action = !aid ? null : A.action && A.action.id === aid ? { id: A.action.id, name: A.action.name || 'Akcja', at: A.action.startedAt, k: actionKind(A.action.name) } : acts.find((a) => a.id === aid) || f.action;
    const pil = $('bfPil') && $('bfPil').value ? JSON.parse($('bfPil').value) : f.dock ? null : f.pilot;
    const bats = (f.bats && f.bats.length ? f.bats : [{}]).map((b, i) => { const s = document.querySelector(`[data-bfbat="${i}"]`); return { ...b, id: s && s.value ? s.value : null }; });
    bspSave('fl', { ...f, action, pilot: pil, bats, userNote: $('bfNote').value.trim() }); toast('Zapisano lot'); bspUi(true);
  });
  on('bfDel', () => act(async () => { if (await askConfirm('Usunąć ten lot z książki?')) { bspRemove(f.id); BU.sel = null; updateMap(); bspUi(true); } }));
}
function bspPick(ll) {
  if (BU.pick === 'center') { BU.center = { lat: ll.lat, lon: ll.lng }; BU.pick = null; }
  else if (BU.pick === 'line') { BU.line.push({ lat: ll.lat, lon: ll.lng }); if (BU.line.length >= 30) BU.pick = null; }
  BU.plan = null; updateMap(); bspUi(true);
}
function drawBsp() {
  const f = BU.tab === 'loty' && BU.sel && BD.fl.get(BU.sel);
  if (f && f.track && f.track.length > 1) {
    const ll = f.track.map((x) => [x[0], x[1]]);
    L.polyline(ll, { color: MK.halo, weight: 6, opacity: 0.9, interactive: false }).addTo(layers);
    L.polyline(ll, { color: '#ffd400', weight: 3, interactive: false }).addTo(layers);
    L.circleMarker(ll[0], { radius: 7, color: '#000', weight: 2, fillColor: '#ffd400', fillOpacity: 1, interactive: false }).addTo(layers);
  }
  if (BU.tab === 'misja') {
    if (BU.center) L.circleMarker([BU.center.lat, BU.center.lon], { radius: 8, color: '#000', weight: 2, fillColor: '#ffd400', fillOpacity: 1, interactive: false }).addTo(layers);
    if (BU.line.length) { L.polyline(BU.line.map((p) => [p.lat, p.lon]), { color: '#fff', weight: 2, dashArray: '6 5', interactive: false }).addTo(layers); BU.line.forEach((p) => L.circleMarker([p.lat, p.lon], { radius: 5, color: '#000', weight: 2, fillColor: '#fff', fillOpacity: 1, interactive: false }).addTo(layers)); }
    if (BU.plan) BU.plan.parts.forEach((p, i) => {
      const ll = p.path.map((x) => [x.lat, x.lon]), c = BSP_COL[i % 4];
      L.polyline(ll, { color: c, weight: Math.max(3, 0), opacity: 0.18, interactive: false }).addTo(layers);
      L.polyline(ll, { color: MK.halo, weight: 5, opacity: 0.9, interactive: false }).addTo(layers);
      L.polyline(ll, { color: c, weight: 3, interactive: false }).addTo(layers);
      if (ll.length) L.circleMarker(ll[0], { radius: 7, color: '#000', weight: 2, fillColor: c, fillOpacity: 1, interactive: false }).addTo(layers).bindTooltip(`${esc((BD.ac.get(p.acId) || {}).name || 'BSP')} · start trasy`, { direction: 'right', className: 'ml' });
    });
  }
}

/* ---------- panel Plan (etap P1): źródło planu, profil i pilność, obszar (pierścienie) ---------- */
/* ---------- planowanie P2: obszar teoretyczny, wyznaczniki terenu, propozycja sektorów ---------- */
const SEC_TYPE_COL = { rdzen: 'var(--acc)', woda: '#5aa9ff', droga: '#dcdcdc', teren: '#46c37b', cel: '#c06bff' };
const PT = { theo: null, busy: '', err: '', marks: null, base: store.get('planBase', 'teo') };
const planTheoOn = () => store.get('planTheoOn', true);
async function planTheoCalc() {
  const q = wyw.lkp, t = lkpTime();
  if (!q) throw new Error('Najpierw ustaw ostatnie znane miejsce (Wywiad).');
  if (!t) throw new Error('Wpisz w wywiadzie godzinę ostatniego widzenia (np. „dziś 13:30”).');
  const tm = theoMove((Date.now() - t) / 60e3, wyw.profile); if (!tm) throw new Error('Godzina ostatniego widzenia jest w przyszłości.');
  const R = myRings(), rMax = Math.min(8000, Math.max(600, Math.min(tm.maxKm * 1000, (R[3] || 3000) * 1.2)));
  PT.busy = 'pobieram model terenu…'; planUi();
  const g = await TER.grid(TER.boxAround(q.lat, q.lon, rMax + 400), 36); if (!g) throw new Error('Brak modelu terenu dla tego miejsca (potrzebny internet albo zapisana paczka „Teren”).');
  PT.busy = 'liczę zasięg marszu…'; planUi(); await new Promise((r) => setTimeout(r, 30));
  const gc = TER.coarsen(g, rMax > 3000 ? 4 : 2), T = TER.travelTime(gc, q.lat, q.lon, tm.moveMin, tm.k); if (!T) throw new Error('Ostatnie znane miejsce poza modelem terenu.');
  const ring = TER.reachRing(gc, T, q.lat, q.lon, tm.moveMin, rMax, 24);
  let n = 0; for (let k = 0; k < T.length; k++) if (T[k] <= tm.moveMin) n++;
  const ov = TER.overlay(gc, (k) => (T[k] <= tm.moveMin ? [255, 212, 0, 46] : null));
  PT.theo = { ov, ring, tm, rMax, reachKm: Math.max(...ring.map((p) => p.d)) / 1000, ha: (n * gc.m * gc.m) / 1e4, src: g.src, known: g.hasCover, lkp: { ...q }, at: Date.now(), cat: wyw.profile };
  PT.busy = ''; PT.err = '';
  if (A.action) addLog({ id: 0, kind: 'plan', text: `Obszar teoretyczny: zasięg marszu ${PT.theo.reachKm.toFixed(1).replace('.', ',')} km (${fmtMin(tm.moveMin)} w ruchu, tempo ×${String(tm.k).replace(".", ",")})` });
}
/* obrazy planu (obszar teoretyczny, mapa cieplna) trzymane na mapie stale — nie zdejmowane i dodawane przy każdym odświeżeniu:
 * MapLibre wczytuje obraz asynchronicznie i zdjęcie źródła w trakcie wczytywania kończy się błędem, a obraz nie pojawia się wcale */
const OVK = { theo: null, wed: null }; let ovMap = null;
function keepOverlay(k, layer) {
  if (ovMap !== map) { OVK.theo = OVK.wed = OVK.btsag = null; ovMap = map; }
  if (OVK[k] === layer) { OVK[k + '_on'] = true; return; }
  if (OVK[k] && map) try { map.removeLayer(OVK[k]); } catch { /* już zdjęty */ }
  OVK[k] = layer || null; OVK[k + '_on'] = !!layer;
  if (layer && map) layer.addTo(map);
}
function drawPlanTheo() {
  if (!planLayer) return; planLayer.clearLayers(); OVK.theo_on = OVK.wed_on = OVK.btsag_on = false;
  drawPlanTheo2();
  drawBts();
  if (!OVK.theo_on) keepOverlay('theo', null);
  if (!OVK.wed_on) keepOverlay('wed', null);
  if (!OVK.btsag_on) keepOverlay('btsag', null);
}
function drawPlanTheo2() {
  if (!me.isCmd || planEff().src !== 'mesar' || !PT.theo || !planTheoOn() || !wyw.lkp || Math.abs(PT.theo.lkp.lat - wyw.lkp.lat) > 1e-6) return drawWed();
  keepOverlay('theo', (PT.theo.layer ||= L.imageOverlay(PT.theo.ov.url, PT.theo.ov.bounds, { opacity: 1, interactive: false, className: 'terov' })));
  L.polygon(PT.theo.ring.map((p) => [p.lat, p.lon]), { color: cssv('--acc'), weight: 2, dashArray: '2 6', fill: false, interactive: false }).addTo(planLayer);
  if (PT.marks && PT.marks.show) for (const l of PT.marks.lines) L.polyline(l.map((p) => [p.lat, p.lon]), { color: l.kind === 'ciek' ? '#5aa9ff' : '#ff9f5a', weight: l.kind === 'ciek' ? 4 : 3, opacity: 0.85, interactive: false }).addTo(planLayer);
  drawWed();
}
/* ---------- model wędrówki na „wirtualnych osobach” (wedrowka.js; makieta docs/makiety/wedrowka/, 14.12.2026) ---------- */
const PW = { res: null, busy: '', err: '' };
const wedOk = () => PW.res && wyw.lkp && Math.abs(PW.res.lkp.lat - wyw.lkp.lat) < 1e-6 && Math.abs(PW.res.lkp.lon - wyw.lkp.lon) < 1e-6;
const wedShow = (k) => store.get('wed_' + k, k !== 'rings');
const wedMixOwn = () => (store.get('wedMix', {})[wyw.profile] || null);
const HEAT = [[0, [255, 236, 120]], [0.35, [255, 170, 0]], [0.7, [240, 70, 20]], [1, [170, 0, 40]]];
const heatCol = (t) => { for (let i = 1; i < HEAT.length; i++) if (t <= HEAT[i][0]) { const [a, ca] = HEAT[i - 1], [b, cb] = HEAT[i], f = (t - a) / (b - a); return ca.map((v, k) => Math.round(v + (cb[k] - v) * f)); } return HEAT[3][1]; };
async function wedCalc() {
  const q = wyw.lkp, t = lkpTime();
  if (!q) throw new Error('Najpierw ustaw ostatnie znane miejsce (Wywiad).');
  if (!t) throw new Error('Wpisz w wywiadzie godzinę ostatniego widzenia (np. „dziś 13:30”).');
  const tm = theoMove((Date.now() - t) / 60e3, wyw.profile); if (!tm) throw new Error('Godzina ostatniego widzenia jest w przyszłości.');
  const tr = wyw.transport || 'nie wiadomo', veh = tr === 'samochód' || tr === 'komunikacja', odj = veh ? 0.7 : ['depresja', 'kryzys'].includes(wyw.profile) && tr === 'nie wiadomo' ? 0.25 : 0;   // tryb odjazdu (14.12.2026)
  const R = myRings(), rMax = odj ? 9000 : Math.min(9000, Math.max(1500, Math.min(tm.maxKm * 1000, (R[3] || 3000) * 1.1))), t0 = performance.now();
  PW.busy = 'pobieram model terenu…'; planUi();
  const box = TER.boxAround(q.lat, q.lon, rMax + 300), g = await TER.grid(box, 36); if (!g) throw new Error('Brak modelu terenu dla tego miejsca (potrzebny internet albo zapisana paczka „Teren”).');
  let lines = PT.marks && PT.marks.lines; if (!lines) { try { lines = (await barriersFor(box)).lines; } catch { lines = []; } }
  const gc = TER.coarsen(g, rMax > 4000 ? 4 : 2), targets = placeTargets(wyw.miejsca), mix = WED.mixFor(wyw.profile, { targets: targets.length, own: wedMixOwn() });
  let nodes = [];
  if (odj) { PW.busy = 'szukam przystanków i parkingów…'; planUi(); nodes = await osmPoints(box, tr === 'samochód' ? ['parking'] : tr === 'komunikacja' ? ['przystanek'] : ['parking', 'przystanek']).catch(() => []); }
  const cx = WED.prepare(gc, { lat: q.lat, lon: q.lon, moveMin: tm.moveMin, spd: tm.k, R, mix, targets, lines, dot: wyw.dot, nodes, odj }), N = WED.agentsFor(cx);
  for (let a = 0; a < N; a += 500) { PW.busy = `liczę wędrówkę: ${a} / ${N} osób…`; planUi(); await new Promise((r) => setTimeout(r, 0)); WED.simulate(cx, a, Math.min(N, a + 500)); }
  const W8 = WED.weights(cx), D = WED.density(cx, W8), hs = WED.hotspots(cx, W8, D);
  const nz = []; for (let k = 0; k < D.d.length; k++) if (D.d[k] > D.mx * 0.002) nz.push(D.d[k]); nz.sort((a, b) => a - b); const ref = nz.length ? nz[Math.floor(nz.length * 0.97)] : D.mx;   // skala do 97. percentyla — szczyt przy PLS nie gasi reszty
  const ov = TER.overlay(gc, (k) => { const a = D.d[k] / ref; if (a < 0.06) return null; const tt = Math.min(1, Math.pow(a, 0.7)), c = heatCol(tt); return [c[0], c[1], c[2], Math.round(255 * Math.min(0.72, 0.12 + tt * 0.7))]; });
  PW.res = { ov, hs, pts: W8.pts, w: W8.w, raw: W8.raw, empty: W8.empty, R, n: N, mix, lkp: { ...q }, at: Date.now(), ms: Math.round(performance.now() - t0), tm, cat: wyw.profile, plec: wyw.plec || '', transport: wyw.transport || 'nie wiadomo', lines: lines.length, targets: targets.length, src: g.src, miss: g.miss || 0, n: N, dot: wyw.dot ?? '', odj: cx.odj, nodes: cx.nd.length, nodeKind: tr === 'samochód' ? 'parkingów' : tr === 'komunikacja' ? 'przystanków' : 'przystanków i parkingów',
    trails: cx.trails.map((tr) => tr.map((k) => WED.cellLL(cx, k))) };
  PW.busy = ''; PW.err = ''; PT.base = 'wed'; store.set('planBase', 'wed');   // propozycja sektorów od razu z obszaru wędrówki
  if (A.action) addLog({ id: 0, kind: 'plan', text: `Model wędrówki: ${N} osób, ${fmtMin(tm.moveMin)} w ruchu · ${hs.map((h) => h.short + ' ' + pct(h.mass)).join(', ')}` });
}
const wedPoa = () => (PW.res && planSecs().length ? WED.sectorPoa({ pts: PW.res.pts, w: PW.res.w }, planSecs(), inPolyLL) : null);
function drawWed() {
  const box = map && map.getContainer && map.getContainer().parentElement; let lg = box && box.querySelector('#wedLeg');
  if (!me.isCmd || planEff().src !== 'mesar' || !wedOk() || dtab !== 'plan') { if (lg) lg.remove(); return; }
  const r = PW.res;
  if (wedShow('heat')) keepOverlay('wed', (r.layer ||= L.imageOverlay(r.ov.url, r.ov.bounds, { opacity: 1, interactive: false, className: 'terov wedheat', smooth: true })));
  if (wedShow('trails')) for (const tr of r.trails) L.polyline(tr.map((p) => [p.lat, p.lon]), { color: curTheme() === 'dzien' ? '#5a288c' : '#dcbeff', weight: 1.2, opacity: 0.6, dashArray: '4 3', interactive: false }).addTo(planLayer);
  if (PT.base === 'wed') { const wa = wedArea(); if (wa) L.polygon(wa.poly.map((p) => [p.lat, p.lon]), { color: cssv('--acc'), weight: 2.5, dashArray: '8 6', fill: false, interactive: false }).addTo(planLayer); }
  r.hs.forEach((h, i) => L.marker([h.lat, h.lon], { interactive: false, icon: L.divIcon({ className: 'wedlab', html: `<span>${i + 1} · ${esc(h.short)} · ${pct(h.mass)}</span>`, iconSize: null }) }).addTo(planLayer));
  if (!box) return;
  if (!lg) { lg = document.createElement('div'); lg.id = 'wedLeg'; lg.className = 'wedleg'; box.appendChild(lg); }
  lg.innerHTML = `<div class="row between"><b>Model wędrówki</b><span class="muted">${r.n} osób · ${fmtMin(r.tm.moveMin)} w ruchu</span></div><div class="wedbar"></div><div class="row between muted"><span>mało osób</span><span>dużo osób</span></div>
    <div class="row" style="gap:6px;flex-wrap:wrap">${[['heat', 'Mapa cieplna'], ['trails', 'Przykładowe trasy'], ['rings', 'Pierścienie']].map(([k, n]) => `<button class="chipsel ${(k === 'rings' ? store.get('ringsOn', true) : wedShow(k)) ? 'on' : ''}" data-wedl="${k}">${n}</button>`).join('')}</div>`;
  lg.querySelectorAll('[data-wedl]').forEach((b) => (b.onclick = () => { const k = b.dataset.wedl; if (k === 'rings') store.set('ringsOn', !store.get('ringsOn', true)); else store.set('wed_' + k, !wedShow(k)); updateMap(); }));
}
function wedCardHtml() {
  const r = wedOk() ? PW.res : null, own = wedMixOwn();
  const sx = { M: 'mężczyzna', K: 'kobieta' }[wyw.plec] || 'płeć nieznana';
  if (!r) return `<div class="card pl1" id="wedCard"><div class="row between"><b class="t12 caps">Model wędrówki</b><span class="t12 muted">offline</span></div>
    <div class="t13 muted">5000 wirtualnych osób rusza z ostatniego znanego miejsca i idzie po prawdziwym terenie (nachylenie, las, drogi, ścieżki, cieki) według zachowań typowych dla kategorii. Odległości dopasowane do pierścieni. Wynik: mapa cieplna, miejsca, gdzie kończy najwięcej osób, i POA sektorów.</div>
    ${PW.busy ? `<div class="t13 warn">${esc(PW.busy)}</div>` : ''}${PW.err ? `<div class="t13 bad">${esc(PW.err)}</div>` : ''}
    <div class="row" style="gap:6px"><button class="btn small acc" id="wedGo" ${PW.busy ? 'disabled' : ''}>Policz model wędrówki</button><button class="lnk" id="wedMix">Udziały zachowań${own ? ' (zmienione)' : ''}</button></div></div>`;
  const fit = r.R.length === 4 ? r.raw.map((d, i) => `${RING_PCT[i]}% ${kmTxt(d)}${Math.abs(d - r.R[i]) / r.R[i] > 0.15 ? ` (stat. ${kmTxt(r.R[i])})` : ''}`).join(' · ') : '';
  const P = wedPoa();
  return `<div class="card pl1" id="wedCard" style="border-color:var(--acc)"><div class="row between"><b class="t12 caps" style="color:var(--acc)">Model wędrówki</b><span class="t12 muted">policzono ${hhmm(r.at)} · ${(r.ms / 1000).toFixed(1).replace('.', ',')} s · offline</span></div>
    <div class="t13">${r.n} wirtualnych osób · <b>${esc(catLabel(r.cat))} · ${esc(sx)} · ${esc(r.transport)}</b> · ${fmtMin(r.tm.moveMin)} w ruchu</div>
    <div class="t12 muted">Teren MeSAR (${esc(r.src || 'model terenu')})${r.lines ? `, ${r.lines} linii dróg i cieków` : ', bez linii dróg i cieków'}${r.targets ? `, ${r.targets} miejsc z wywiadu` : ''}${r.dot !== '' && r.dot != null ? `, kierunek odejścia ${esc((DOT_DIRS.find((x) => String(x[0]) === String(r.dot)) || [0, r.dot + '°'])[1])}` : ''}. Odległości dopasowane do pierścieni (${esc(myRingInfo().src)}).</div>
    ${r.miss ? `<div class="t12 warn">Brak ${r.miss} ${r.miss === 1 ? 'paczki' : 'paczek'} terenu (sieć) — w tych miejscach osoby nie chodzą. Policz jeszcze raz.</div>` : ''}
    ${r.odj ? `<div class="t12 warn">Tryb odjazdu: ${Math.round(r.odj * 100)}% wirtualnych osób zaczyna od jednego z ${r.nodes} ${r.nodeKind} w obszarze (${esc(r.transport)}) i dalej idzie pieszo.</div>` : (['samochód', 'komunikacja'].includes(r.transport) || (['depresja', 'kryzys'].includes(r.cat) && r.transport === 'nie wiadomo')) ? '<div class="t12 warn">Tryb odjazdu: brak przystanków i parkingów w danych dla tego obszaru — liczone pieszo.</div>' : ''}
    ${PW.busy ? `<div class="t13 warn">${esc(PW.busy)}</div>` : ''}${PW.err ? `<div class="t13 bad">${esc(PW.err)}</div>` : ''}
    <div class="sec" style="margin:4px 0 0">Zachowania${own ? ' (zmienione przez dowódcę)' : ' (z kategorii)'}</div>
    ${Object.entries(r.mix).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="wedmix t13"><span>${esc(WED.STRAT[k])}</span><span class="wedb"><span style="width:${Math.round(v * 100 / Math.max(...Object.values(r.mix)))}%"></span></span><b>${Math.round(v * 100)}%</b></div>`).join('')}
    <div class="row between"><span class="t12 muted">Udziały to założenia — zmień po wywiadzie.</span><button class="lnk" id="wedMix">Zmień udziały</button></div>
    <div class="sec" style="margin:4px 0 0">Gdzie najwięcej osób</div>
    <div class="wedhs t13">${r.hs.map((h, i) => `<b>${i + 1}</b><span>${esc(h.txt)}</span><b>${pct(h.mass)}</b>`).join('')}</div>
    <div class="t12 ${r.empty.length ? 'warn' : 'muted'}">Teren i czas bez dopasowania: ${fit}.${r.empty.length ? ` Żadna wirtualna osoba nie doszła do pierścienia ${r.empty.map((i) => RING_PCT[i] + '%').join(', ')} — teren albo czas na to nie pozwala; ta część POA przeszła na bliższe pierścienie.` : ''}</div>
    ${P ? `<div class="t12">POA z wędrówki: ${planSecs().map((s) => `${secName(s.no)} ${pct(P.poa[s.no])}`).join(' · ')} · ROW ${pct(P.row)}</div>` : '<div class="t12 muted">Brak sektorów — po ich narysowaniu albo zaproponowaniu model da POA sektorów.</div>'}
    <div class="row" style="gap:6px"><button class="btn small" id="wedGo" ${PW.busy ? 'disabled' : ''}>Przelicz</button>${P ? '<button class="btn small acc" data-wedok="w">Użyj jako POA</button><button class="btn small" data-wedok="s">Średnia z modelem</button>' : ''}</div>
    <div class="t12 muted">To hipoteza, nie wynik: teren decyduje, którędy ludzie idą, statystyka — jak daleko. Zawsze łącz z wywiadem i ustaleniami Policji.</div></div>`;
}
/* ---------- dane z terenu: pomiar Rd, poszlaki, namiar BTS (14.12.2026) ---------- */
const VIS_TXT = { wysoka: 'wysoka (jaskrawy strój)', srednia: 'średnia (zwykły strój)', niska: 'niska (maskujący, osoba leży)' };
function fieldDataHtml() {
  const x = psGet(), rd = x.rd, clues = x.clues || [], bts = x.bts || [];
  const wTxt = rd && rd.rd ? `W = ${String(RD_K[rd.vis] || 1.6).replace('.', ',')} × ${rd.rd} m = <b>${Math.round(wFromRd(rd.rd, rd.vis))} m</b> w dzień (w nocy połowa) — dla wszystkich zespołów pieszych tej akcji` : `z tabeli wg terenu: otwarty ${SWEEP_W['otwarty teren']} m, las ${SWEEP_W.las} m, młodnik ${SWEEP_W['młodnik / krzewy']} m; noc ×0,5`;
  return `<div class="card pl1" id="fdCard"><div class="row between"><b class="t12 caps">Dane z terenu</b><span class="t12 muted">zmieniają POA i POD</span></div>
    <div class="sec" style="margin:2px 0 0">Szerokość przeszukania</div>
    <div class="t12 muted">${wTxt}. Pomiar na odprawie: manekin w typowym miejscu, ratownicy odchodzą w 8 kierunkach, aż przestaną go widzieć; Rd — średnia tych odległości (Koester i in. 2014).</div>
    <div class="field"><label for="rdVis">Widoczność osoby</label><select id="rdVis">${Object.entries(VIS_TXT).map(([k, n]) => `<option value="${k}" ${(rd ? rd.vis : 'srednia') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    <div class="row" style="gap:6px;align-items:flex-end"><div class="field grow"><label for="rdIn">Rd [m]</label><input id="rdIn" type="number" min="1" max="300" value="${rd && rd.rd ? rd.rd : ''}" placeholder="np. 25"></div>
      <button class="btn small" id="rdOk">Zapisz</button>${rd && rd.rd ? '<button class="btn small" id="rdDel">Tabela</button>' : ''}</div>
    <div class="sec" style="margin:4px 0 0">Poszlaki</div>
    ${clues.map((c) => `<div class="t13">• ${hhmm(c.at)} · <b>${esc(secName(c.no))}</b> · ${esc(c.conf)}${c.txt ? ' — ' + esc(c.txt) : ''} · POA ${pct(c.before)} → <b>${pct(c.after)}</b></div>`).join('') || '<div class="t12 muted">Ślad, przedmiot, relacja świadka w sektorze — podnosi POA tego sektora (reguła Bayesa), pozostałe maleją.</div>'}
    <div class="row" style="gap:6px"><button class="btn small" id="clueAdd" ${x.final ? '' : 'disabled title="Najpierw zatwierdź POA"'}>Dodaj poszlakę</button></div>
    <div class="sec" style="margin:4px 0 0">Namiar BTS</div>
    ${bts.map((b, i) => `<div class="ditem" style="gap:8px"><span class="sq" style="background:#ff5ad2"></span><span style="flex:1;min-width:0"><b>${esc(BTS.TECH.find((t) => t[0] === b.tech)?.[1] || b.tech)}${b.ta !== '' && b.ta != null ? ` · TA ${esc(b.ta)}` : ''}${b.az !== '' && b.az != null ? ` · azymut ${esc(b.az)}°` : ' · dookólna'}</b><span class="t12 muted" style="display:block">${b.log ? 'logowanie ' + esc(b.log) : 'wpisany ' + hhmm(b.at)}${b.op ? ' · ' + esc((BTS.OPS.find((o) => o[0] === b.op) || ['', b.op])[1]) : ''}${b.cidTxt ? ' · ' + esc(b.cidTxt) : ''}${b.src ? ' · ' + esc(b.src) : ''}${b.applied ? ` · POA zmienione (ROW ${pct(b.applied.row0)} → ${pct(b.applied.row1)})` : ' · tylko na mapie'}</span></span><button class="ibtn" data-btsdel="${i}" aria-label="Usuń namiar z mapy">✕</button></div>`).join('') || '<div class="t12 muted">Stacja bazowa, która obsługiwała telefon (dane od Policji lub operatora): kierunek anteny, technologia, Timing Advance. Zostaje tylko w tym laptopie.</div>'}
    ${bts.length >= 2 ? `<div class="t12 muted">Na mapie jasny obszar: <b>gdzie namiary się zgadzają</b> (iloczyn wiarygodności ${bts.length} namiarów). Logowania w kolejności: ${bts.slice().sort((a, b) => String(a.log || hhmm(a.at)).localeCompare(String(b.log || hhmm(b.at)))).map((b) => esc(b.log || hhmm(b.at))).join(' → ')}.</div>` : ''}
    <div class="row" style="gap:6px"><button class="btn small" id="btsAdd">Dodaj namiar BTS</button></div></div>`;
}
function bindFieldData(el) {
  const ok = el.querySelector('#rdOk'); if (ok) ok.onclick = () => { const v = +el.querySelector('#rdIn').value; if (!(v > 0 && v <= 300)) return toast('Wpisz Rd w metrach (1–300)', 2500); const x = psGet(); x.rd = { rd: Math.round(v), vis: el.querySelector('#rdVis').value, at: Date.now() }; psSet(x); if (A.action) addLog({ id: 0, kind: 'plan', text: `Szerokość przeszukania z pomiaru: Rd ${x.rd.rd} m, widoczność ${VIS_TXT[x.rd.vis]} → W ${Math.round(wFromRd(x.rd.rd, x.rd.vis))} m` }); planUi(); };
  const dl = el.querySelector('#rdDel'); if (dl) dl.onclick = () => { const x = psGet(); delete x.rd; psSet(x); if (A.action) addLog({ id: 0, kind: 'plan', text: 'Szerokość przeszukania: z tabeli wg terenu' }); planUi(); };
  const ca = el.querySelector('#clueAdd'); if (ca) ca.onclick = poaClueSheet;
  const ba = el.querySelector('#btsAdd'); if (ba) ba.onclick = btsSheet;
  el.querySelectorAll('[data-btsdel]').forEach((b) => (b.onclick = () => act(async () => { if (!await askConfirm('Usunąć namiar BTS z mapy?', { sub: 'Zmiana POA, która już nastąpiła, zostaje w historii planu — aby ją cofnąć, zatwierdź POA ponownie.', ok: 'Usuń z mapy' })) return; const x = psGet(); x.bts = (x.bts || []).filter((_, i) => i !== +b.dataset.btsdel); psSet(x); updateMap(); planUi(); })));
}
function poaClueSheet() {
  const secs = planSecs(); if (!secs.length) return toast('Brak sektorów', 2500);
  openSheet('', (sh, close) => {
    const el = sh.querySelector('.sheetbox');
    el.innerHTML = `<div class="row between"><div class="t17">Poszlaka w sektorze</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
      <div class="field"><label for="clS">Sektor</label><select id="clS">${secs.map((s) => `<option value="${s.no}">${esc(secName(s.no))}</option>`).join('')}</select></div>
      <div class="field"><label for="clC">Pewność</label><select id="clC">${Object.keys(CLUE).map((k) => `<option value="${k}" ${k === 'prawdopodobna' ? 'selected' : ''}>${k}${k === 'potwierdzona' ? ' (np. przedmiot rozpoznany przez rodzinę)' : k === 'niepewna' ? ' (np. relacja przypadkowego świadka)' : ''}</option>`).join('')}</select></div>
      <div class="field"><label for="clT">Co znaleziono</label><input id="clT" placeholder="np. czapka przy ścieżce"></div>
      <div class="t12 muted">POA sektora rośnie według reguły Bayesa: P(poszlaka | osoba w sektorze) = ${Object.entries(CLUE).map(([k, v]) => `${k} ${v[0]}`).join(', ')}; P(poszlaka | osoba gdzie indziej) = ${Object.entries(CLUE).map(([k, v]) => `${k} ${v[1]}`).join(', ')}.</div>
      <div class="row" style="gap:8px"><button class="btn grow" data-x>Anuluj</button><button class="btn acc grow" id="clOk">Zastosuj</button></div>`;
    el.querySelectorAll('[data-x]').forEach((b) => (b.onclick = close));
    el.querySelector('#clOk').onclick = () => {
      const x = psGet(); if (!x.final) return toast('Najpierw zatwierdź POA', 2500);
      const no = +el.querySelector('#clS').value, conf = el.querySelector('#clC').value, txt = el.querySelector('#clT').value.trim().slice(0, 80), before = x.final.poa[no] || 0;
      x.final = clueUpdate(x.final, no, conf); x.clues = [...(x.clues || []), { at: Date.now(), no, conf, txt, before, after: x.final.poa[no] }];
      x.hist = [...(x.hist || []).slice(-49), { at: Date.now(), by: me.name || 'dowódca', why: `poszlaka (${conf}) w ${secName(no)}${txt ? ': ' + txt : ''}`, poa: x.final.poa, row: x.final.row }]; psSet(x);
      if (A.action) addLog({ id: 0, kind: 'plan', text: `Poszlaka (${conf}) w ${secName(no)}${txt ? ': ' + txt : ''} → POA ${pct(before)} → ${pct(x.final.poa[no])}` });
      close(); updateMap(); planUi();
    };
  });
}
async function btsElev(b) {   // wysokość z modelu terenu dla obszaru masztu i sektorów
  try {
    const q = wyw.lkp || b, d = distKm(q, b) * 1000, R = Math.min(12000, Math.max(d, (myRings()[3] || 3000)) + 500);
    const g = await TER.grid(TER.boxAround(q.lat, q.lon, R), 36); if (!g) return null;
    const gc = TER.coarsen(g, 4);
    return (lat, lon) => { const k = TER.idxOf(gc, lat, lon); const v = k < 0 ? null : gc.elev[k]; return v == null || Number.isNaN(v) ? null : v; };
  } catch { return null; }
}
function btsSheet() {
  const c = map ? map.getCenter() : null, f = { tech: 'LTE' };
  openSheet('', (sh, close) => {
    const el = sh.querySelector('.sheetbox');
    const range = { GSM: 10000, UMTS: 6000, LTE: 6000, NR30: 3000, NR15: 4000 };
    el.innerHTML = `<div class="row between"><div class="t17">Namiar BTS</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
      <div class="t12 muted">Dane od Policji lub operatora. Zostają tylko w tym laptopie — nie idą do ratowników ani na ekrany.</div>
      <div class="row" style="gap:6px;align-items:flex-end"><div class="field grow"><label for="btLL">Maszt — współrzędne</label><input id="btLL" placeholder="np. 49.8123 19.0345"></div><button class="btn small" id="btMid" ${c ? '' : 'disabled'}>Środek mapy</button></div>
      <div class="row" style="gap:6px"><div class="field grow"><label for="btOp">Operator</label><select id="btOp">${BTS.OPS.map(([k, n]) => `<option value="${k}">${n}${k ? ' (' + k + ')' : ''}</option>`).join('')}</select></div><div class="field" style="width:34%"><label for="btLog">Godzina logowania</label><input id="btLog" type="time"></div></div>
      <div class="row" style="gap:6px"><div class="field grow"><label for="btT">Technologia</label><select id="btT">${BTS.TECH.map(([k, n]) => `<option value="${k}" ${k === 'LTE' ? 'selected' : ''}>${n}</option>`).join('')}</select></div><div class="field" style="width:28%"><label for="btTA">Timing Advance</label><input id="btTA" type="number" min="0" placeholder="brak"></div></div>
      <div class="row" style="gap:6px"><div class="field grow"><label for="btAz">Azymut anteny [°]</label><input id="btAz" type="number" min="0" max="359" placeholder="puste = dookólna"></div><div class="field" style="width:28%"><label for="btHp">Szer. wiązki [°]</label><input id="btHp" type="number" min="10" max="360" value="65"></div></div>
      <div class="row" style="gap:6px"><div class="field grow"><label for="btR">Zasięg komórki [m]</label><input id="btR" type="number" min="300" max="35000" value="${range.LTE}"></div><div class="field" style="width:28%"><label for="btH">Wys. masztu [m]</label><input id="btH" type="number" min="2" max="300" value="30"></div></div>
      <div class="row" style="gap:6px;align-items:flex-end"><div class="field grow"><label for="btCid">ID komórki (ECI / NCI / CI) — opcjonalnie</label><input id="btCid" placeholder="z danych operatora"></div><div class="field hidden" id="btGnbW" style="width:24%"><label for="btGnb">gNB [bit]</label><input id="btGnb" type="number" min="22" max="32" value="24"></div></div>
      <div class="t12 muted" id="btCidOut"></div>
      <div class="field"><label for="btSrc">Źródło</label><input id="btSrc" placeholder="np. KPP Bielsko, pismo operatora"></div>
      <label class="row" style="gap:8px"><input type="checkbox" id="btApply" style="width:22px;height:22px;min-height:0;flex:none" ${psGet().final ? 'checked' : 'disabled'}> Zmień POA sektorów (Bayes)${psGet().final ? '' : ' — najpierw zatwierdź POA'}</label>
      <div class="row" style="gap:8px"><button class="btn grow" data-x>Anuluj</button><button class="btn acc grow" id="btOk">Zastosuj</button></div>`;
    el.querySelectorAll('[data-x]').forEach((b) => (b.onclick = close));
    const cidShow = () => { const t = el.querySelector('#btT').value, d = BTS.decodeCell(el.querySelector('#btCid').value, t, +el.querySelector('#btGnb').value || 24), o = el.querySelector('#btCidOut'); el.querySelector('#btGnbW').classList.toggle('hidden', !/^NR/.test(t)); o.innerHTML = !d ? '' : d.err ? `<span class="warn">${esc(d.err)}</span>` : `Komórka: <b>${esc(d.txt)}</b> — sektory jednej stacji mają ten sam numer stacji, a różne numery komórek.`; el.querySelector('#btTA').disabled = t === 'UMTS'; };
    el.querySelector('#btT').onchange = (e) => { el.querySelector('#btR').value = range[e.target.value] || 6000; cidShow(); };
    el.querySelector('#btCid').oninput = cidShow; el.querySelector('#btGnb').oninput = cidShow;
    const mid = el.querySelector('#btMid'); if (mid) mid.onclick = () => { el.querySelector('#btLL').value = `${c.lat.toFixed(5)} ${c.lng.toFixed(5)}`; };
    el.querySelector('#btOk').onclick = () => act(async () => {
      const ll = parseCoords(el.querySelector('#btLL').value || ''); if (!ll) return toast('Wpisz współrzędne masztu', 2500);
      const v = (id) => el.querySelector(id).value.trim();
      const cd = BTS.decodeCell(v('#btCid'), v('#btT'), +v('#btGnb') || 24); if (cd && cd.err) return toast(cd.err, 3000);
      const b = { lat: ll.lat, lon: ll.lon, tech: v('#btT'), ta: v('#btT') === 'UMTS' ? '' : v('#btTA'), az: v('#btAz'), op: v('#btOp'), log: v('#btLog'), cid: cd ? cd.id : null, cidTxt: cd ? cd.txt : '', hpbw: +v('#btHp') || 65, maxR: +v('#btR') || 6000, mast: +v('#btH') || 30, src: v('#btSrc').slice(0, 60), at: Date.now() };
      const x = psGet();
      if (el.querySelector('#btApply').checked && x.final) {
        toast('Liczę namiar z modelem terenu…', 1500);
        const elevAt = await btsElev(b), row0 = x.final.row, r = BTS.applyBts(x.final, planSecs(), b, { elevAt, inPoly: inPolyLL, lkp: wyw.lkp, rOut: myRings()[3] || 5000 });
        x.final = r.P; b.applied = { row0, row1: r.P.row, terrain: !!elevAt };
        x.hist = [...(x.hist || []).slice(-49), { at: Date.now(), by: me.name || 'dowódca', why: `namiar BTS (${b.tech}${b.ta !== '' ? ', TA ' + b.ta : ''})`, poa: x.final.poa, row: x.final.row }];
        if (A.action) addLog({ id: 0, kind: 'plan', text: `Namiar BTS (${b.tech}${b.ta !== '' ? ', TA ' + b.ta : ''}${b.az !== '' ? ', azymut ' + b.az + '°' : ''}) → POA: ${planSecs().map((s) => `${secName(s.no)} ${pct(x.final.poa[s.no])}`).join(', ')}, ROW ${pct(x.final.row)}${elevAt ? '' : ' (bez modelu terenu)'}` });
      } else if (A.action) addLog({ id: 0, kind: 'plan', text: `Namiar BTS (${b.tech}) — tylko na mapie` });
      x.bts = [...(x.bts || []), b]; psSet(x); close(); updateMap(); planUi();
    });
  });
}
let BTSAG = null;   // zgodność kilku namiarów — obraz liczony raz na zmianę listy
function btsAgreeLayer(list) {
  const key = JSON.stringify(list.map((b) => [b.lat, b.lon, b.az, b.hpbw, b.tech, b.ta, b.maxR]));
  if (BTSAG && BTSAG.key === key) return BTSAG.layer;
  const g = BTS.btsAgreement(list); if (!g || !(g.mx > 0)) { BTSAG = { key, layer: null }; return null; }
  const c = document.createElement('canvas'); c.width = c.height = g.N; const x = c.getContext('2d'), im = x.createImageData(g.N, g.N), base = Math.pow(BTS.BTS_MISS, list.length);
  for (let k = 0; k < g.v.length; k++) { const f = Math.max(0, (g.v[k] - base) / (g.mx - base)); const a = f < 0.08 ? 0 : Math.round(40 + 170 * Math.pow(f, 0.7)); im.data[k * 4] = 255; im.data[k * 4 + 1] = 70 + Math.round(120 * f); im.data[k * 4 + 2] = 210; im.data[k * 4 + 3] = a; }
  x.putImageData(im, 0, 0);
  BTSAG = { key, layer: L.imageOverlay(c.toDataURL(), [[g.s, g.w], [g.n, g.e]], { opacity: 0.85, interactive: false, className: 'terov', smooth: true }) };
  return BTSAG.layer;
}
function drawBts() {
  if (!me.isCmd || planEff().src !== 'mesar' || dtab !== 'plan') return;
  const all = psGet().bts || [];
  if (all.length >= 2) keepOverlay('btsag', btsAgreeLayer(all));
  for (const b of all) {
    const sh = BTS.btsShapes(b);
    L.polygon(sh.beam.map((p) => [p.lat, p.lon]), { color: '#ff5ad2', weight: 2, dashArray: '6 4', fillColor: '#ff5ad2', fillOpacity: 0.06, interactive: false }).addTo(planLayer);
    if (sh.band) L.polygon(sh.band.map((p) => [p.lat, p.lon]), { color: '#ff5ad2', weight: 1.5, fillColor: '#ff5ad2', fillOpacity: 0.18, interactive: false }).addTo(planLayer);
    L.marker([b.lat, b.lon], { interactive: false, icon: L.divIcon({ className: 'wedlab', html: `<span style="color:#ff9ce8">BTS ${esc(b.tech)}${b.ta !== '' && b.ta != null ? ' · TA ' + esc(b.ta) : ''}${b.log ? ' · ' + esc(b.log) : ''}</span>`, iconSize: null }) }).addTo(planLayer);
  }
}
function wedMixSheet() {
  const cur = WED.mixFor(wyw.profile, { targets: placeTargets(wyw.miejsca).length || 1, own: wedMixOwn() });
  openSheet('', (sh, close) => {
    const el = sh.querySelector('.sheetbox');
    el.innerHTML = `<div class="row between"><div class="t17">Udziały zachowań · ${esc(catLabel(wyw.profile))}</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
      <div class="t13 muted">Jaka część wirtualnych osób zachowuje się w dany sposób (w trakcie marszu osoba może zmienić zachowanie). Liczby nie muszą sumować się do 100 — MeSAR je przeskaluje. „Idzie do miejsca ważnego” działa tylko, gdy w wywiadzie są miejsca.</div>
      ${Object.keys(WED.STRAT).map((k) => `<div class="field row" style="gap:8px;align-items:center"><label for="wm_${k}" style="flex:1">${esc(WED.STRAT[k])}</label><input id="wm_${k}" data-wm="${k}" type="number" min="0" max="100" style="width:90px" value="${Math.round((cur[k] || 0) * 100)}"></div>`).join('')}
      <div class="row" style="gap:8px"><button class="btn grow" id="wmDef">Domyślne dla kategorii</button><button class="btn acc grow" id="wmOk">Zapisz i przelicz</button></div>`;
    el.querySelector('[data-x]').onclick = close;
    el.querySelector('#wmDef').onclick = () => { const m = store.get('wedMix', {}); delete m[wyw.profile]; store.set('wedMix', m); close(); wedRun(); };
    el.querySelector('#wmOk').onclick = () => { const o = {}; el.querySelectorAll('[data-wm]').forEach((i) => { const v = Math.max(0, +i.value || 0); if (v) o[i.dataset.wm] = v; }); if (!Object.keys(o).length) return toast('Wpisz co najmniej jeden udział', 2500); store.set('wedMix', { ...store.get('wedMix', {}), [wyw.profile]: o }); if (A.action) addLog({ id: 0, kind: 'plan', text: `Model wędrówki: udziały zachowań zmienione (${Object.entries(o).map(([k, v]) => WED.STRAT[k] + ' ' + v).join(', ')})` }); close(); wedRun(); };
  });
}
const wedRun = () => act(async () => { try { await wedCalc(); } catch (e) { PW.busy = ''; PW.err = e.message; } finally { updateMap(); planUi(); } });
function bindWed(el) {
  const g = el.querySelector('#wedGo'); if (g) g.onclick = () => { PU.step = 3; wedRun(); };
  const m = el.querySelector('#wedMix'); if (m) m.onclick = wedMixSheet;
  el.querySelectorAll('[data-wedok]').forEach((b) => (b.onclick = () => act(async () => {
    const W = wedPoa(); if (!W) return toast('Brak sektorów', 2500);
    PU.step = 5; if (b.dataset.wedok === 'w') poaApprove(W, 'model wędrówki');
    else { let M = psGet().model; if (!M) M = poaCalcModel(); poaApprove(blend(M, W), 'średnia modelu i wędrówki'); }
    updateMap(); planUi();
  })));
}
/* obszar do segmentacji: zasięg teoretyczny przycięty do pierścienia, albo sam pierścień 50/75% (wielokąt 16–24 narożników) */
/* obszar z modelu wędrówki (15.12.2026): gwiazda z 20 promieni wokół PLS — w każdym kierunku odległość, w której jest 80% wirtualnych osób
   z tego kierunku; kierunki prawie puste dostają mały promień. Bez okręgu: kształt wynika z terenu, dróg i barier. */
function wedArea(N = 20) {
  const r = wedOk() ? PW.res : null; if (!r) return null;
  const q = r.lkp, km = Math.cos((q.lat * Math.PI) / 180), bins = [...Array(N)].map(() => []);
  r.pts.forEach((p, i) => { const e = (p.lon - q.lon) * 111320 * km, n = (p.lat - q.lat) * 111320, d = Math.hypot(e, n), b = Math.floor((((Math.atan2(e, n) * 180) / Math.PI + 360) % 360) / (360 / N)) % N; bins[b].push([d, r.w[i]]); });
  const all = bins.flat().sort((a, b) => a[0] - b[0]), med = all.length ? all[Math.floor(all.length / 2)][0] : 300;
  let rad = bins.map((bn) => { const W = bn.reduce((a, x) => a + x[1], 0); if (W < 0.01) return Math.max(150, med * 0.35); bn.sort((a, b) => a[0] - b[0]); let c = 0; for (const [d, w] of bn) { c += w; if (c >= W * 0.8) return Math.max(150, d); } return Math.max(150, bn[bn.length - 1][0]); });
  rad = rad.map((x, i) => Math.max(x, 0.6 * (rad[(i + N - 1) % N] + rad[(i + 1) % N]) / 2));   // bez wąskich szpilek
  const poly = rad.map((d, i) => { const a = ((i + 0.5) * 2 * Math.PI) / N; return { lat: q.lat + (d * Math.cos(a)) / 111320, lon: q.lon + (d * Math.sin(a)) / (111320 * km) }; });
  const inside = r.pts.reduce((a, p, i) => a + (inPolyLL(p, poly) ? r.w[i] : 0), 0);
  return { poly, mass: inside };
}
/* 19.12.2026: obszar z wędrówki po granicach w terenie — każdy narożnik (promień od PLS) przesunięty na najbliższy ciek, grzbiet albo drogę
 * w przedziale 75–130% jego odległości; gdzie nic nie ma, zostaje jak był */
async function snapNatural(poly, q) {
  const la = poly.map((p) => p.lat), lo = poly.map((p) => p.lon), dl = (Math.max(...la) - Math.min(...la)) * 0.2, dn = (Math.max(...lo) - Math.min(...lo)) * 0.2;
  const b = { w: Math.min(...lo) - dn, e: Math.max(...lo) + dn, s: Math.min(...la) - dl, n: Math.max(...la) + dl };
  const bar = await barriersFor(b).catch(() => ({ lines: [] }));
  let rl = [], g = null; try { g = await TER.grid(b, 30); if (g) rl = TER.ridges(g, b); } catch { /* bez grzbietów */ }
  const wet = (p) => { if (!g) return false; const k = TER.idxOf(g, p.lat, p.lon); return k >= 0 && (g.cover[k] === 3 || g.cover[k] === 4); };   // woda albo bagno
  const km = Math.cos((q.lat * Math.PI) / 180), X = (p) => [(p.lon - q.lon) * 111320 * km, (p.lat - q.lat) * 111320], BACK = ([x, y]) => ({ lat: q.lat + y / 111320, lon: q.lon + x / (111320 * km) });
  const segs = []; for (const l of [...bar.lines, ...rl]) { const xy = l.map(X); for (let i = 0; i + 1 < xy.length; i++) segs.push([xy[i], xy[i + 1], l.kind]); }
  const PREF = { ciek: 0.1, grzbiet: 0.1, droga: 0.05 };
  return poly.map((p) => {
    const v = X(p), d = Math.hypot(v[0], v[1]); if (d < 50) return p;
    const ux = v[0] / d, uy = v[1] / d; let best = null;
    for (const [a, c, kind] of segs) {
      const ex = c[0] - a[0], ey = c[1] - a[1], den = ux * ey - uy * ex; if (Math.abs(den) < 1e-9) continue;
      const t = (a[0] * ey - a[1] * ex) / den, u = (a[0] * uy - a[1] * ux) / den;   // promień: t·u_dir; odcinek: a + u·(c − a)
      if (u < 0 || u > 1 || t < d * 0.75 || t > d * 1.3) continue;
      const sc = Math.abs(t - d) / d - (PREF[kind] || 0);
      if (!best || sc < best.sc) best = { sc, t };
    }
    let out = best ? BACK([ux * best.t, uy * best.t]) : p;
    /* narożnik na wodzie (zalew, staw): cofamy go po promieniu do brzegu — sektory nie wchodzą na wodę */
    if (wet(out)) { const t0 = best ? best.t : d; for (let t = t0 - 15; t > 30; t -= 15) { const q2 = BACK([ux * t, uy * t]); if (!wet(q2)) { out = q2; break; } } }
    return out;
  });
}
function planArea(base) {
  const q = wyw.lkp, R = myRings(); if (!q) return null;
  if (base === 'wed') { const w = wedArea(); return w ? w.poly : null; }
  const circ = (r, n = 16) => [...Array(n)].map((_, i) => { const b = (i * 2 * Math.PI) / n; return { lat: q.lat + (r * Math.cos(b)) / 111320, lon: q.lon + (r * Math.sin(b)) / (111320 * Math.cos(q.lat * Math.PI / 180)) }; });
  if (base === 'teo' && PT.theo) { const cap = R[1] || PT.theo.rMax; /* zasięg teoretyczny przycięty do pierścienia 50% — pierwszy rzut sektorów */ return PT.theo.ring.filter((_, i) => i % 2 === 0).map((p) => { if (p.d <= cap) return { lat: p.lat, lon: p.lon }; const k = cap / p.d; return { lat: q.lat + (p.lat - q.lat) * k, lon: q.lon + (p.lon - q.lon) * k }; }); }
  return circ(base === '75' ? R[2] : R[1]);
}
async function planMarks() {
  const poly = planArea(PT.base === 'teo' && PT.theo ? 'teo' : PT.base === 'wed' && wedOk() ? 'wed' : '75'); if (!poly) throw new Error('Najpierw ustaw ostatnie znane miejsce.');
  PT.busy = 'szukam wyznaczników terenu…'; planUi();
  const la = poly.map((p) => p.lat), lo = poly.map((p) => p.lon), b = { w: Math.min(...lo), e: Math.max(...lo), s: Math.min(...la), n: Math.max(...la) };
  const bar = await barriersFor(b), lines = bar.lines.filter((l) => l.some((p) => inPolyLL(p, poly)));
  setOsmCats(OSM_PRESETS[presetFor(wyw.profile)]); setOsmOn(true);
  try { await loadOsm(b); } catch { /* obiekty OSM tylko z internetem albo z paczki */ }
  const objs = (OS.list || []).filter((o) => inPolyLL(o, poly));
  PT.marks = { show: true, lines, src: bar.src, droga: lenIn(poly, bar.lines, 'droga') / 1000, ciek: lenIn(poly, bar.lines, 'ciek') / 1000, osm: objs.length, preset: presetFor(wyw.profile) };
  PT.busy = '';
}
const inPolyLL = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], q = poly[j]; if ((a.lat > p.lat) !== (q.lat > p.lat) && p.lon < ((q.lon - a.lon) * (p.lat - a.lat)) / (q.lat - a.lat) + a.lon) c = !c; } return c; };
async function planPropose() {
  if (PT.base === 'wed' && !wedOk()) throw new Error('Najpierw policz model wędrówki (karta wyżej).');
  let poly = planArea(PT.base); if (!poly) throw new Error('Najpierw ustaw ostatnie znane miejsce (Wywiad).');
  if (PT.base === 'wed') { PT.busy = 'dopasowuję obszar do granic w terenie…'; planUi(); try { poly = await snapNatural(poly, wyw.lkp); } catch (e) { dlog('granice', { err: String(e && e.message || e) }); } PT.busy = ''; }
  go('sektory');   // go() czyści tryby rysowania — obszar ustawiamy dopiero po przejściu
  drawPts = null; linePts = null; selSector = null; areaPts = poly.slice(0, 20); splitPrev = null; render(true);
  await splitGo();
  if (map) try { map.fitBounds(L.latLngBounds(poly.map((p) => [p.lat, p.lon])), { padding: [40, 40] }); } catch { /* widok bez zmian */ }   // podgląd od razu w całości
  toast(`Propozycja: ${splitPrev.length} sektorów — sprawdź i kliknij „Utwórz”`, 4000);
}
function planBaseTxt(th) {
  if (PT.base === 'wed') { const w = wedArea(); return w ? `Obszar z modelu wędrówki: w każdym kierunku tak daleko, jak doszło 80% wirtualnych osób — razem ${pct(w.mass)} osób. Brzeg i podział idą po granicach w terenie: ciekach, grzbietach, drogach i ścieżkach.` : 'Najpierw policz model wędrówki (karta wyżej) — obszar weźmie się z miejsc, do których doszły wirtualne osoby.'; }
  if (PT.base === 'teo') return th ? 'Zasięg marszu z modelu terenu, przycięty okręgiem 50% ze statystyki.' : 'Najpierw policz obszar teoretyczny (karta wyżej).';
  return `Okrąg ${PT.base}% ze statystyki ISRID wokół ostatniego znanego miejsca — nie patrzy na teren.`;
}
function planP2Html(sar) {
  if (sar) return '';
  const th = PT.theo && wyw.lkp && Math.abs(PT.theo.lkp.lat - wyw.lkp.lat) < 1e-6 ? PT.theo : null, t = lkpTime(), tm = t ? theoMove((Date.now() - t) / 60e3, wyw.profile) : null, mk = PT.marks;
  const baseBtn = (k, n, dis) => `<button class="chipsel ${PT.base === k ? 'on' : ''}" data-plbase="${k}" ${dis ? 'disabled' : ''}>${n}</button>`;
  return `<div class="card pl1" id="plCardTheo"><b class="t12 caps">Obszar teoretyczny</b>
      ${th ? `<div class="rings" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div><span>Zasięg marszu</span><b>${th.reachKm.toFixed(1).replace('.', ',')} km</b></div><div><span>Osiągalne</span><b>${fmtArea(th.ha)}</b></div></div>
        <div class="t12 muted">Model terenu (${esc(th.src)}${th.known ? '' : ', bez pokrycia terenu'}): tempo z nachylenia i rodzaju terenu, woda i bagna jako bariery. Założenia: ${Math.round(MOVE_FRAC * 100)}% czasu od zaginięcia w ruchu (max ${MOVE_MAX_H} h) = ${fmtMin(th.tm.moveMin)}, tempo ×${String(th.tm.k).replace(".", ",")} (${esc(catLabel(th.cat))}). Policzono ${hhmm(th.at)}.</div>`
        : `<div class="t13 muted">${t && !tm ? '<span class="warn">Godzina ostatniego widzenia jest w przyszłości — popraw ją w wywiadzie.</span>' : t ? `Od zaginięcia ${agoHM(Date.now() - t)} → ok. ${fmtMin(tm.moveMin)} w ruchu, tempo ×${String(tm.k).replace(".", ",")} dla kategorii.` : 'Potrzebna godzina ostatniego widzenia (Wywiad).'} Policzę, dokąd osoba mogła dojść z uwzględnieniem stoków i barier.</div>`}
      ${PT.busy ? `<div class="t13 warn">${esc(PT.busy)}</div>` : PT.err ? `<div class="t13 bad">${esc(PT.err)}</div>` : ''}
      <div class="row" style="gap:6px"><button class="btn small ${th ? '' : 'acc'}" id="plTheo" ${PT.busy || !wyw.lkp || !t ? 'disabled' : ''}>${th ? 'Przelicz' : 'Policz obszar teoretyczny'}</button>${th ? `<button class="btn small ${planTheoOn() ? 'on' : ''}" id="plTheoOn">Na mapie: ${planTheoOn() ? 'tak' : 'nie'}</button>` : ''}</div></div>
    <div class="card pl1" id="plCardMarks"><b class="t12 caps">Wyznaczniki terenu</b>
      ${mk ? `<div class="rings" style="grid-template-columns:repeat(3,minmax(0,1fr))"><div><span>Drogi, ścieżki</span><b>${mk.droga.toFixed(1).replace('.', ',')} km</b></div><div><span>Cieki</span><b>${mk.ciek.toFixed(1).replace('.', ',')} km</b></div><div><span>Obiekty OSM</span><b>${mk.osm}</b></div></div>
        <div class="t12 muted">W obszarze ${th && PT.base === 'teo' ? 'teoretycznym' : '75%'} · linie: ${esc(mk.src)} · obiekty: zestaw „${esc(mk.preset)}” dla kategorii. Zaginieni często idą wzdłuż ścieżek i cieków i zatrzymują się przy obiektach.</div>` : '<div class="t13 muted">Drogi, ścieżki i cieki w obszarze (BDOT10k) oraz obiekty z OSM dobrane do kategorii (wiaty, ambony, ruiny, punkty widokowe…).</div>'}
      <div class="row" style="gap:6px"><button class="btn small" id="plMarks" ${PT.busy || !wyw.lkp ? 'disabled' : ''}>${mk ? 'Odśwież' : 'Pokaż wyznaczniki'}</button>${mk ? `<button class="btn small ${mk.show ? 'on' : ''}" id="plMarksOn">Linie na mapie: ${mk.show ? 'tak' : 'nie'}</button>` : ''}</div></div>
    <div class="card pl1" id="plCardProp"><b class="t12 caps">Propozycja sektorów</b>
      <div class="t13 muted">MeSAR dzieli obszar wzdłuż dróg, ścieżek i cieków z BDOT10k, tak żeby jeden zespół przeszukał sektor w jednym zadaniu (${splitOpt.people} os., odstęp ${splitOpt.spacing} m, cel ${fmtMin(splitOpt.target)}). Każdy sektor dostaje powód: rdzeń, przy wodzie, wzdłuż dróg, kierunek do celu, teren. Najwyżej ${SEC_MAX} narożników.</div>
      <div class="row" style="gap:6px;flex-wrap:wrap">${baseBtn('wed', 'Z wędrówki', !wedOk())}${baseBtn('teo', 'Zasięg ∩ 50%', !th)}${baseBtn('50', 'Pierścień 50%')}${baseBtn('75', 'Pierścień 75%')}</div>
      <div class="t12 muted" id="plBaseTxt">${planBaseTxt(th)}</div>
      <button class="btn acc" id="plPropose" ${PT.busy || !wyw.lkp || (PT.base === 'teo' && !th) || (PT.base === 'wed' && !wedOk()) ? 'disabled' : ''}>Zaproponuj sektory</button>
      <div class="t12 muted">Podgląd otworzy się w zakładce Sektory — tam zmienisz parametry, a dopiero „Utwórz” tworzy sektory. Potem pełna edycja: narożniki, dzielenie, łączenie.</div></div>`;
}
/* ================= planowanie P3–P5: POA, POD, ranking, rekomendacje, przejęcie i eksport ================= */
const secPoaTxt = (no) => { if (!me.isCmd || planEff().src !== 'mesar') return ''; const F = psGet().final; return F && F.poa[no] != null ? ' · POA ' + pct(F.poa[no]) : ''; };
const PS_KEY = () => 'planPoa:' + (A.action ? A.action.startedAt : 'plan');
const psGet = () => store.get(PS_KEY(), { final: null, src: '', model: null, raters: [], passes: {}, hist: [] });
const psSet = (x) => store.set(PS_KEY(), x);
const pct = (v, d = 0) => (v == null ? '—' : (v * 100).toFixed(d).replace('.', ',') + '%');
const planSecs = () => [...A.sectors.values()].filter((x) => x.points && x.points.length >= 3).sort((a, b) => a.no - b.no);
const secCen = (x) => ({ lat: x.points.reduce((a, q) => a + q.lat, 0) / x.points.length, lon: x.points.reduce((a, q) => a + q.lon, 0) / x.points.length });
const distKm = (a, b) => Math.hypot((a.lat - b.lat) * 111.32, (a.lon - b.lon) * 111.32 * Math.cos(a.lat * Math.PI / 180));
const PU = { tab: store.get('poaTab', 'model'), rater: '', alt: 0 };
/* linie (drogi, ścieżki, cieki) — szybkie „blisko linii” przez siatkę 50 m */
function nearLineFn(lines) {
  if (!lines || !lines.length) return null;
  const H = new Set(), c = (lat, lon) => Math.round(lat * 2226) + ':' + Math.round(lon * 1435);   // ~50 m
  for (const l of lines) for (let i = 0; i + 1 < l.length; i++) { const a = l[i], b = l[i + 1], n = Math.max(1, Math.ceil(distKm(a, b) * 40)); for (let k = 0; k <= n; k++) H.add(c(a.lat + (b.lat - a.lat) * k / n, a.lon + (b.lon - a.lon) * k / n)); }
  return (p) => H.has(c(p.lat, p.lon));
}
function poaCalcModel() {
  const secs = planSecs(); if (!wyw.lkp) throw new Error('Najpierw ustaw ostatnie znane miejsce (Wywiad).'); if (!secs.length) throw new Error('Brak sektorów — zaproponuj albo narysuj sektory.');
  const th = PT.theo && Math.abs(PT.theo.lkp.lat - wyw.lkp.lat) < 1e-6 ? PT.theo : null;
  const m = poaModel({ lkp: wyw.lkp, R: myRings(), sectors: secs, reach: th ? (p) => inPolyLL(p, th.ring) : null, nearLine: nearLineFn(PT.marks && PT.marks.lines), targets: placeTargets(wyw.miejsca), share: PLACE_SHARE });
  const x = psGet(); x.model = { ...m, at: Date.now(), withTheo: !!th, withMarks: !!PT.marks }; psSet(x); return x.model;
}
function poaApprove(P, src, why = '') {
  const x = psGet(), by = me.name || 'dowódca';
  x.final = { poa: P.poa, row: P.row }; x.src = src;
  x.hist = [...(x.hist || []).slice(-49), { at: Date.now(), by, why: why || src, poa: P.poa, row: P.row }]; psSet(x);
  if (A.action) addLog({ id: 0, kind: 'plan', text: `POA zatwierdzone (${src}${why && why !== src ? ': ' + why : ''}) · ${Object.keys(P.poa).map((k) => secName(+k) + ' ' + pct(P.poa[k])).join(', ')} · ROW ${pct(P.row)} · ${by}` });
}
/* przeszukanie bez wyniku → POD (domyślnie ze śladu GPS) → aktualizacja POA (Bayes) */
function passFromDebrief(d) {
  const x = A.sectors.get(d.no), t = A.tasks.get(d.no); if (!x) return null;
  const team = x.team ? A.teams.get(x.team) : null, from = (t && t.sentAt) || Date.now() - 3 * 3600e3, to = d.ts || Date.now();
  const ids = team ? team.ids || [] : [d.id], inWin = (tr) => tr.filter((q) => q[2] >= from && q[2] <= to + 60e3);
  const e = sectorEst(x.points, teamSize(x.team)), c = secCen(x), noon = new Date(); noon.setHours(12, 0, 0, 0);
  const sun = sunInfo(c.lat, c.lon, noon), night = sun && sun.set && sun.rise ? to > sun.set || to < sun.rise : false;
  const dog = team && [1, 9, 10].includes(team.kind), drone = team && team.kind === 2, rd = psGet().rd;
  if (dog) { const r = podCalc('przewodnik', { pct: d.pct }); return { at: to, pod: r.pod, c: null, method: 'przewodnik', team: x.team || 0, by: d.id, pct: d.pct }; }
  /* POD z siatki (podraster.js): ślady w oknie zadania, ważone gęstością POA w sektorze */
  const th = PT.theo && wyw.lkp && Math.abs(PT.theo.lkp.lat - wyw.lkp.lat) < 1e-6 ? PT.theo : null;
  const weightAt = poaDensity({ lkp: wyw.lkp, R: myRings(), reach: th ? (p) => inPolyLL(p, th.ring) : null, nearLine: nearLineFn(PT.marks && PT.marks.lines) });
  let tracks, W, eta = 1, why = '';
  if (drone) {
    tracks = [...DR.list.values()].map((q) => inWin(q.track || [])).filter((tr) => tr.length > 1);
    const ds = droneSensor(e && e.main, night); W = ds.W; eta = ds.eta; why = `dron, W ${Math.round(W)} m, skuteczność ${Math.round(eta * 100)}%${night ? ' (noc — termowizja)' : ''}`;
  } else {
    tracks = ids.map((id) => A.members.get(id)).filter((m) => m && m.track).map((m) => inWin(m.track)).filter((tr) => tr.length > 1);
    const kmh = Math.max(0, ...tracks.map((tr) => cleanTrack(tr).kmh));
    W = rd && rd.rd ? wFromRd(rd.rd, rd.vis) : (SWEEP_W[(e && e.main) || ''] ?? 18);
    if (night) W *= 0.5; if (!(rd && rd.rd) && NOREACT.has(wyw.profile)) W *= 0.7; W *= speedFactor(kmh);
    why = `W ${Math.round(W)} m${rd && rd.rd ? ' (z pomiaru Rd)' : ''}${night ? ', noc' : ''}${kmh > 3 ? `, tempo ${String(Math.round(kmh * 10) / 10).replace('.', ',')} km/h` : ''}`;
  }
  const r = tracks.length ? rasterPod(x.points, tracks, { W, eta, weightAt }) : null;
  if (r && r.km * 1000 > 50) return { at: to, pod: r.pod, c: null, method: drone ? 'dron' : 'gps', W: Math.round(W), L: Math.round(r.km * 1000), cov: r.covered, why, team: x.team || 0, by: d.id, pct: d.pct };
  const r2 = podCalc('zespol', { pct: d.pct, condEff: COND_EFF[d.cond] ?? 0.6 });
  return { at: to, pod: r2.pod, c: null, method: 'zespol', team: x.team || 0, by: d.id, pct: d.pct };
}
const POD_M = { gps: 'ślad GPS na siatce', dron: 'ślad drona na siatce', zespol: 'ocena zespołu', odstep: 'szerokość i odstęp', przewodnik: 'przewodnik psa', saria: 'z SARIA', recznie: 'ręcznie' };
function addPass(no, ps, why) {
  const x = psGet(); x.passes = { ...(x.passes || {}) }; x.passes[no] = [...(x.passes[no] || []), ps];
  if (x.final && planEff().src === 'mesar' && ps.method !== 'saria') { const nf = bayes(x.final, no, ps.pod); x.final = nf; x.hist = [...(x.hist || []).slice(-49), { at: Date.now(), by: me.name || 'dowódca', why: `przeszukanie ${secName(no)} bez wyniku, POD ${pct(ps.pod)}`, poa: nf.poa, row: nf.row }]; }
  psSet(x);
  if (A.action) addLog({ id: 0, kind: 'plan', text: `${secName(no)}: POD ${pct(ps.pod)} (${POD_M[ps.method] || ps.method}${ps.method === 'gps' || ps.method === 'dron' ? `, ślad ${ps.L} m, ${ps.why || 'W ' + ps.W + ' m'}, pokryte ${pct(ps.cov || 0)} sektora` : ''})${why ? ' · ' + why : ''}${x.final ? ` → POA ${pct(x.final.poa[no])}, ROW ${pct(x.final.row)}` : ''}` });
}
sar.on('debrief', (d) => { if (!me.isCmd || planEff().src !== 'mesar') return; const ps = passFromDebrief(d); if (ps) { addPass(d.no, ps); if (dtab === 'plan') planUi(); } });
/* ranking i rekomendacje */
function planRank(fromPos) {
  const x = psGet(); if (!x.final) return [];
  const busy = new Set([...A.tasks.values()].filter((t) => t.sentAt && !t.debrief).map((t) => t.no)), base = A.action ? { lat: A.action.baseLat, lon: A.action.baseLon } : wyw.lkp;
  const early = A.action && Date.now() - A.action.startedAt < EARLY_H * 3600e3, ty = store.get('secTypes', {});
  const secs = planSecs().filter((s) => !busy.has(s.no) && s.status !== 4);
  return rank(x.final, secs, { hoursOf: (s) => { const e = sectorEst(s.points, teamSize(s.team)); return e && e.min ? e.min / 60 : 1.5; }, travelH: (s) => { const f = fromPos || base; if (!f) return 0; const t = ttAt(f, secCen(s)); return t != null ? t / 60 : distKm(f, secCen(s)) / 4; }, boost: (s) => earlyBoost(ty[s.no], early) });
}
/* czas dojścia do sektora: Dijkstra po terenie (Tobler × pokrycie), liczony w tle dla pozycji zespołu, w pamięci 10 min; do czasu policzenia — odległość / 4 km/h */
const TT = new Map();
const ttKey = (f) => Math.round(f.lat * 900) + ':' + Math.round(f.lon * 600);   // ~120 m
function ttAt(f, p) {
  const k = ttKey(f), e = TT.get(k);
  if (!e || Date.now() - e.at > 600e3) { if (!e || !e.busy) ttLoad(f, k); return e && e.T ? ttRead(e, p) : null; }
  return e.T ? ttRead(e, p) : null;
}
function ttRead(e, p) { const i = TER.idxOf(e.g, p.lat, p.lon); const v = i < 0 ? Infinity : e.T[i]; return isFinite(v) ? v : null; }
function ttLoad(f, k) {
  const old = TT.get(k); TT.set(k, { ...(old || {}), busy: true, at: old ? old.at : 0 });
  const R = Math.max(3000, ...planSecs().map((s) => distKm(f, secCen(s)) * 1000 + 300)), box = TER.boxAround(f.lat, f.lon, Math.min(R, 9000));
  TER.grid(box, 30).then((g) => {
    if (!g) throw new Error('brak terenu');
    const gc = TER.coarsen(g, R > 4000 ? 4 : 2), T = TER.travelTime(gc, f.lat, f.lon, 240, 1);
    TT.set(k, { g: gc, T, at: Date.now(), busy: false }); if (TT.size > 12) TT.delete(TT.keys().next().value);
    if (dtab === 'plan') planUi();
  }).catch(() => TT.set(k, { T: null, at: Date.now(), busy: false }));
}
function teamPos(t) { const ps = (t.ids || []).map((i) => A.members.get(i)).filter((m) => m && m.lat != null); return ps.length ? { lat: ps.reduce((a, m) => a + m.lat, 0) / ps.length, lon: ps.reduce((a, m) => a + m.lon, 0) / ps.length } : null; }
function freeTeams() {
  const busy = new Set([...A.tasks.values()].filter((t) => t.sentAt && !t.debrief).map((t) => (A.sectors.get(t.no) || {}).team).filter(Boolean));
  return teamList().filter((t) => ((t.ids || []).length || t.extra) && !busy.has(t.no) && t.status !== REPORT.ST_BREAK && t.status !== REPORT.ST_DONE);
}
function planRecs() {
  return freeTeams().map((t) => { const r = planRank(teamPos(t)).slice(0, 3); return { t, r }; }).filter((x) => x.r.length);
}
/* eksport planu MeSAR do pliku (kształt planu SARIA + POA/POD) i przejęcie z SARIA */
function planExport() {
  const x = psGet(), p = curPlan(), feats = [...(p.features || [])];
  for (const s of planSecs()) feats.push({ type: 'Feature', id: 'sector-' + s.no, geometry: { type: 'Polygon', coordinates: [[...s.points, s.points[0]].map((q) => [q.lon, q.lat])] },
    properties: { kind: 'sector', no: s.no, name: secName(s.no), reason: store.get('secTypes', {})[s.no] || null, poa: x.final ? x.final.poa[s.no] ?? null : null, pod_cum: cumPod((x.passes || {})[s.no]), passes: (x.passes || {})[s.no] || [], team: s.team || null } });
  const out = { ...p, features: feats, mesar: { ...(p.mesar || {}), row: x.final ? x.final.row : null, poa_source: x.src || null, history: x.hist || [] }, exported_at: new Date().toISOString() };
  return saveFile(`plan-mesar-${new Date().toISOString().slice(0, 16).replace(':', '')}.json`, JSON.stringify(out, null, 1), 'application/json');
}
function planTakeFromSaria() {   // przejęcie: wykonane zadania z SARIA (POD) jako przeszukania sektorów z nimi powiązanych
  const tasks = (SP.plan && planTasks()) || [], x = psGet(); let n = 0;
  for (const s of planSecs()) { const t = s.sariaTask && tasks.find((q) => q.id === s.sariaTask); if (t && t.pod_pct && !((x.passes || {})[s.no] || []).some((p) => p.method === 'saria')) { x.passes = { ...(x.passes || {}), [s.no]: [...((x.passes || {})[s.no] || []), { at: Date.now(), pod: t.pod_pct / 100, method: 'saria', by: 0 }] }; n++; } }
  psSet(x); return n;
}
function planP3Html(sar) {
  const x = psGet(), secs = planSecs(), F = x.final, ty = store.get('secTypes', {}), ranks = F ? planRank() : [], rk = new Map(ranks.map((r, i) => [r.no, i + 1]));
  const missing = F ? secs.filter((s) => F.poa[s.no] == null).length : 0;
  const tab = (k, n) => `<button class="${PU.tab === k ? 'on' : ''}" data-poatab="${k}">${n}</button>`;
  const M = x.model, C = mattson(x.raters || [], secs.map((s) => s.no));
  const recs = F && !sar ? planRecs() : [], rec = recs.length ? recs[0] : null, alt = rec ? rec.r[PU.alt % rec.r.length] : null;
  return `${rec && alt ? `<div class="card pl1" style="border-color:var(--acc);background:var(--acc-t)"><b class="t12 caps" style="color:var(--acc)">Następny ruch</b>
      <div style="font-size:15px;font-weight:700">${esc(rec.t.name || teamName(rec.t.no))} → ${secName(alt.no)}${ty[alt.no] ? ' · ' + SEC_TYPE[ty[alt.no]] : ''}</div>
      <div class="t13">Najwyższa szansa na godzinę pracy (${pct(alt.rate, 1)}/h). ${secName(alt.no)}: POA ${pct(alt.poa)}, POD skum. ${pct(cumPod((x.passes || {})[alt.no]))}, praca z dojściem ≈ ${fmtMin(Math.round(alt.h * 60))}.${A.action && Date.now() - A.action.startedAt < EARLY_H * 3600e3 ? ' Faza początkowa: pierwszeństwo dla szybkich zadań.' : ''}</div>
      ${recs.length > 1 ? `<div class="t12 muted">Wolne zespoły: ${recs.map((q) => esc(q.t.name || teamName(q.t.no)) + ' → ' + q.r.map((r) => secName(r.no)).join(', ')).join(' · ')}</div>` : ''}
      <div class="row" style="gap:6px"><button class="btn acc grow" data-recgo="${rec.t.no}:${alt.no}">Przydziel i przygotuj zadanie</button><button class="btn grow" id="recAlt" ${rec.r.length > 1 ? '' : 'disabled'}>Inna propozycja</button></div>
      <div class="t12 muted">Decyzja zawsze należy do dowódcy. Karta zadania otworzy się w Zadaniach — wysyłasz ją sam.</div></div>` : ''}
    <div class="card pl1"><div class="row between"><b class="t12 caps">Sektory · POA</b>${F ? `<span class="t12 muted">POS łącznie ${pct(secs.reduce((a, s) => a + (F.poa[s.no] || 0) * cumPod((x.passes || {})[s.no]), 0))}</span>` : ''}</div>
      ${sar ? '<div class="t13 muted">Plan liczy SARIA — POA i POD w MeSAR są wyłączone (sektory możesz rysować i wysyłać zespołom).</div>' : !secs.length ? '<div class="t13 muted">Brak sektorów. Zaproponuj je wyżej albo narysuj w zakładce Sektory.</div>' : `
      ${F ? `<div class="poat"><span>Sektor</span><span>Powód</span><span>POA</span><span>POD skum.</span><span>#</span>
        ${secs.map((s) => `<b>${secName(s.no)}</b><span style="color:${SEC_TYPE_COL[ty[s.no]] || 'var(--muted)'}">${ty[s.no] ? SEC_TYPE[ty[s.no]] : '—'}</span><b>${pct(F.poa[s.no])}</b><span class="muted">${pct(cumPod((x.passes || {})[s.no]))}${((x.passes || {})[s.no] || []).length ? ` <button class="lnk" data-pods="${s.no}">(${((x.passes || {})[s.no] || []).length})</button>` : ''}</span><b style="color:${rk.get(s.no) === 1 ? 'var(--acc)' : 'inherit'}">${rk.get(s.no) || '—'}</b>`).join('')}
        <b>ROW</b><span class="muted">poza sektorami</span><b class="${F.row > 0.4 ? 'warn' : ''}">${pct(F.row)}</b><span></span><span></span></div>
        ${F.row > 0.4 ? '<div class="t12 warn">ROW powyżej 40% — rozważ poszerzenie obszaru albo powrót do wywiadu.</div>' : ''}
        ${missing ? `<div class="t12 warn">${missing} nowych sektorów bez POA — przelicz i zatwierdź ponownie.</div>` : ''}
        <div class="t12 muted">Zatwierdzone: ${esc(x.src)} · ${x.hist && x.hist.length ? hhmm(x.hist[x.hist.length - 1].at) + ' · ' + esc(x.hist[x.hist.length - 1].by) : ''}. Po raporcie zespołu POD liczy się sam (domyślnie ze śladu GPS) i POA się przelicza.</div>` : '<div class="t13 muted">POA jeszcze nie zatwierdzone. Policz model albo zbierz oceny sztabu i zatwierdź.</div>'}
      <div class="segm" style="grid-template-columns:repeat(4,minmax(0,1fr))">${tab('model', 'Model')}${tab('wedrowka', 'Wędrówka')}${tab('konsensus', 'Konsensus')}${tab('recznie', 'Ręcznie')}</div>
      ${PU.tab === 'wedrowka' ? (() => { const Wp = wedOk() ? wedPoa() : null; return Wp ? `<div class="poat sm">${secs.map((s) => `<b>${secName(s.no)}</b><b>${pct(Wp.poa[s.no])}</b>`).join('')}<b>ROW</b><b>${pct(Wp.row)}</b></div><div class="t12 muted">Model wędrówki · ${PW.res.n} osób · ${hhmm(PW.res.at)}</div><div class="row" style="gap:6px"><button class="btn small acc" data-wedok="w">Zatwierdź wędrówkę</button><button class="btn small" data-wedok="s">Średnia z modelem</button></div>` : '<div class="t13 muted">Policz model wędrówki w karcie wyżej — da POA sektorów z miejsc, w których kończą wirtualne osoby.</div>'; })() : ''}
      ${PU.tab === 'model' ? `${M ? `<div class="poat sm">${secs.map((s) => `<b>${secName(s.no)}</b><b>${pct(M.poa[s.no])}</b>`).join('')}<b>ROW</b><b>${pct(M.row)}</b></div><div class="t12 muted">Pierścienie kategorii${M.withTheo ? ', poza zasięgiem teoretycznym ×0,3' : ''}${M.withMarks ? ', blisko dróg, ścieżek i cieków ×1,5' : ''} · ${hhmm(M.at)}</div>` : '<div class="t13 muted">Model: pierścienie kategorii (po 25% w pierścieniu), z wagą obszaru teoretycznego i wyznaczników terenu, jeśli są policzone.</div>'}
        <div class="row" style="gap:6px"><button class="btn small" id="poaModel">${M ? 'Przelicz model' : 'Policz model'}</button>${M ? '<button class="btn small acc" data-poaok="model">Zatwierdź model</button>' : ''}${M && C ? '<button class="btn small" data-poaok="srednia">Zatwierdź średnią z konsensusem</button>' : ''}</div>` : ''}
      ${PU.tab === 'konsensus' ? `<div class="t13 muted">Metoda Mattsona: każda osoba ze sztabu niezależnie rozdziela 100 punktów na sektory i ROW. MeSAR normalizuje i uśrednia, a rozrzut pokazuje sporne sektory. Oceny wpisuje się kolejno na tym laptopie.</div>
        ${(x.raters || []).length ? `<div class="t12">${x.raters.map((r, i) => `<span class="chip">${esc(r.name)} <button class="lnk" data-rdel="${i}" aria-label="Usuń ocenę ${esc(r.name)}">×</button></span>`).join(' ')}</div>` : ''}
        <div class="poat in">${secs.map((s) => `<label for="rt${s.no}"><b>${secName(s.no)}</b></label><input id="rt${s.no}" type="number" min="0" max="100" inputmode="numeric" data-rt="${s.no}">`).join('')}<label for="rtROW"><b>ROW</b></label><input id="rtROW" type="number" min="0" max="100" inputmode="numeric" data-rt="ROW"></div>
        <div class="row" style="gap:6px"><input id="rtName" placeholder="Kto ocenia (np. Z-ca dowódcy)" style="flex:1"><button class="btn small" id="rtAdd">Dodaj ocenę</button></div>
        ${C ? `<div class="poat sm">${secs.map((s) => `<b>${secName(s.no)}</b><b>${pct(C.poa[s.no])}${C.spread[s.no] > 0.15 ? ` <span class="warn" title="duży rozrzut ocen">±${Math.round(C.spread[s.no] * 50)}</span>` : ''}</b>`).join('')}<b>ROW</b><b>${pct(C.row)}</b></div>
          <div class="t12 muted">Średnia z ${C.n} ocen. Żółte ± = oceny różnią się o ponad 15 punktów — warto omówić.</div><button class="btn small acc" data-poaok="konsensus">Zatwierdź konsensus</button>` : ''}` : ''}
      ${PU.tab === 'recznie' ? `<div class="t13 muted">Wpisz POA sektora w %. Pozostałe sektory i ROW przeskalują się tak, żeby suma była 100%. Każda zmiana idzie do dziennika z powodem.</div>
        <div class="poat in">${secs.map((s) => `<label for="mp${s.no}"><b>${secName(s.no)}</b></label><input id="mp${s.no}" type="number" min="0" max="99" step="1" data-mp="${s.no}" value="${F && F.poa[s.no] != null ? Math.round(F.poa[s.no] * 100) : ''}" ${F ? '' : 'disabled'}>`).join('')}</div>
        ${F ? '' : '<div class="t12 muted">Najpierw zatwierdź model albo konsensus — ręcznie poprawia się zatwierdzony plan.</div>'}` : ''}`}
    </div>
    ${!sar ? `<div class="card pl1"><b class="t12 caps">Przejęcie i eksport</b>
      <div class="t13 muted">Plan MeSAR można zapisać do pliku (ten sam kształt co plan SARIA + POA, POD i historia) — do przekazania do SARIA albo archiwum. Przy przejęciu z SARIA MeSAR dopisuje POD z zadań SARIA do powiązanych sektorów.</div>
      <div class="row" style="gap:6px"><button class="btn small" id="planExp">Eksport planu (plik)</button>${SP.plan ? '<button class="btn small" id="planTake">Dopisz POD z zadań SARIA</button>' : ''}</div></div>` : ''}`;
}
function bindP3(el) {
  const run = (f) => act(async () => { try { await f(); PT.err = ''; } catch (e) { PT.err = e.message; toast(e.message, 4000); } finally { planUi(); } });
  el.querySelectorAll('[data-poatab]').forEach((b) => (b.onclick = () => { PU.tab = b.dataset.poatab; store.set('poaTab', PU.tab); planUi(); }));
  const pm = el.querySelector('#poaModel'); if (pm) pm.onclick = () => run(async () => { PT.busy = ''; poaCalcModel(); });
  el.querySelectorAll('[data-poaok]').forEach((b) => (b.onclick = () => run(async () => {
    const x = psGet(), secs = planSecs(), C = mattson(x.raters || [], secs.map((s) => s.no)), k = b.dataset.poaok;
    const P = k === 'model' ? x.model : k === 'konsensus' ? C : blend(x.model, C); if (!P) throw new Error('Brak danych do zatwierdzenia.');
    poaApprove(P, { model: 'model', konsensus: 'konsensus Mattsona', srednia: 'średnia modelu i konsensusu' }[k]); updateMap();
  })));
  const ra = el.querySelector('#rtAdd'); if (ra) ra.onclick = () => run(async () => {
    const sc = {}; el.querySelectorAll('[data-rt]').forEach((i) => { if (i.value !== '') sc[i.dataset.rt] = +i.value; });
    if (!Object.values(sc).some((v) => v > 0)) throw new Error('Wpisz punkty co najmniej dla jednego sektora.');
    const x = psGet(); x.raters = [...(x.raters || []), { name: (el.querySelector('#rtName').value || '').trim() || 'Oceniający ' + ((x.raters || []).length + 1), scores: sc, at: Date.now() }]; psSet(x);
  });
  el.querySelectorAll('[data-rdel]').forEach((b) => (b.onclick = () => { const x = psGet(); x.raters.splice(+b.dataset.rdel, 1); psSet(x); planUi(); }));
  el.querySelectorAll('[data-mp]').forEach((i) => (i.onchange = () => run(async () => {
    const x = psGet(); if (!x.final) return; const v = Math.max(0, Math.min(99, +i.value)) / 100, no = +i.dataset.mp;
    const why = await askPrompt(`Powód zmiany POA ${secName(no)} na ${Math.round(v * 100)}% (do dziennika)`, ''); if (why == null) return;
    poaApprove(setOne(x.final, no, v), 'ręcznie', `${secName(no)} → ${Math.round(v * 100)}%${why ? ', ' + why : ''}`);
  })));
  el.querySelectorAll('[data-pods]').forEach((b) => (b.onclick = () => { const no = +b.dataset.pods, ps = (psGet().passes || {})[no] || []; toast(ps.map((p) => `${hhmm(p.at)} POD ${pct(p.pod)} · ${POD_M[p.method] || p.method}${p.method === 'gps' ? ` (ślad ${p.L} m, W ${p.W} m)` : ''}`).join('\n'), 8000); }));
  el.querySelectorAll('[data-recgo]').forEach((b) => (b.onclick = () => act(async () => {
    const [tn, no] = b.dataset.recgo.split(':').map(Number), s = A.sectors.get(no); if (!s) return;
    if ((s.team || 0) !== tn) await sendSector({ ...s, team: tn });
    if (A.action) addLog({ id: 0, kind: 'plan', text: `Rekomendacja przyjęta: ${teamName(tn)} → ${secName(no)}` });
    taskSel = no; taskDraft = null; go('zadania');
  })));
  const alt = el.querySelector('#recAlt'); if (alt) alt.onclick = () => { PU.alt++; planUi(); };
  const ex = el.querySelector('#planExp'); if (ex) ex.onclick = () => run(planExport);
  const tk = el.querySelector('#planTake'); if (tk) tk.onclick = () => run(async () => { const n = planTakeFromSaria(); toast(n ? `Dopisano POD z SARIA do ${n} sektorów` : 'Brak nowych zadań SARIA z POD dla sektorów MeSAR', 3500); });
}
function planChip() {
  if (!me.isCmd) return '';
  const e = planEff(), last = store.get('planEffLast', null);
  const off = e.fallback && !(sariaOn() && sariaCfg().actionId);   // SARIA w ogóle nie podłączona — to nie awaria, tylko brak połączenia
  const txt = off ? 'Plan: MeSAR' : e.fallback ? `Plan: MeSAR · ${esc(e.why)}${last && last.src === 'mesar' ? ', przejęto o ' + hhmm(last.at) : ''}` : `Plan: ${PSRC[e.src]}${e.stale ? ' · ' + esc(e.why) : ''}`;
  return `<button class="chip ${(e.fallback && !off) || e.stale ? 'warn' : ''}" data-go="plan" title="Źródło planu: ${PSRC[planSrc()]} — kliknij, żeby otworzyć panel Plan">${txt}</button>`;
}
const planSrcHtml = () => `<div class="segm" role="group" aria-label="Źródło planu">${PLAN_SRC.map(([k, n]) => `<button class="${planSrc() === k ? 'on' : ''}" data-plansrc="${k}" aria-pressed="${planSrc() === k}">${n}</button>`).join('')}</div>`;
/* kroki planowania (wariant B): stan każdego kroku, rozwinięty jest wybrany albo pierwszy niezrobiony */
function planSteps() {
  const t = lkpTime(), th = PT.theo && wyw.lkp && Math.abs(PT.theo.lkp.lat - wyw.lkp.lat) < 1e-6, secs = planSecs(), F = psGet().final, w = wedOk() ? PW.res : null;
  const sx = { M: 'M', K: 'K' }[wyw.plec] || '';
  return [
    { t: 'Wywiad', done: !!(wyw.lkp && t), sub: wyw.lkp && t ? `${catLabel(wyw.profile)}${sx ? ' · ' + sx : ''}${wyw.wiek ? ' ' + esc(wyw.wiek) : ''} · PLS ${hhmm(t)}` : !wyw.lkp ? 'brak ostatniego znanego miejsca' : 'brak godziny ostatniego widzenia' },
    { t: 'Obszar', done: !!(wyw.lkp && t), sub: th ? `teoretyczny ${PT.theo.reachKm.toFixed(1).replace('.', ',')} km${PT.marks ? ' · wyznaczniki' : ''}` : 'kręgi ze statystyki · obszar teoretyczny' },
    { t: 'Model wędrówki', done: !!w, sub: w ? `${w.n} osób · ${w.hs.length} skupiska · policzono ${hhmm(w.at)}` : 'wirtualne osoby na prawdziwym terenie' },
    { t: 'Sektory', done: secs.length > 0, sub: secs.length ? `${secs.length} sektorów` : 'propozycja z wędrówki albo rysowanie' },
    { t: 'POA', done: !!F, sub: F ? `zatwierdzone: ${esc(psGet().src || '')}` : 'prawdopodobieństwo w sektorach' },
    { t: 'Zadania', done: secs.some((x) => x.team), sub: 'rekomendacje i przydział zespołów' },
  ];
}
const planOpenStep = () => { if (PU.step != null && PU.step !== 0) return PU.step; const st = planSteps(); const i = st.findIndex((x) => !x.done); return i < 0 ? 6 : i + 1; };
function planHtml() {
  const e = planEff(), sar = e.src === 'saria';
  const all = planSideHtml(), cut = (s, a, b) => { const i = s.indexOf(a); if (i < 0) return ''; const j = b ? s.indexOf(b, i + a.length) : -1; return j < 0 ? s.slice(i) : s.slice(i, j); };
  const src = cut(all, '<div class="card pl1" id="plCardSrc">', '<div class="card pl1" id="wedCard"') || cut(all, '<div class="card pl1" id="plCardSrc">', '<div class="card pl1" id="plCardProf">');
  const prof = cut(all, '<div class="card pl1" id="plCardProf">', '<div class="card pl1" id="plCardArea">'), area = cut(all, '<div class="card pl1" id="plCardArea">', '<div class="card pl1" id="plCardTheo">') || cut(all, '<div class="card pl1" id="plCardArea">', null);
  const p2 = planP2Html(sar), ip = p2.indexOf('<div class="card pl1" id="plCardProp">'), theo = ip < 0 ? p2 : p2.slice(0, ip), prop = ip < 0 ? '' : p2.slice(ip);
  const res = `${!sar ? planP3Html(sar) : planP3Html(sar)}${!sar ? fieldDataHtml() : ''}${!A.action && !sar ? '<button class="btn small" id="plDemo">Jak planować? Demo krok po kroku</button>' : ''}`;
  if (sar) return { steps: `<div class="sec">Plan poszukiwań</div>${src}${prof}${area}<div class="t13 muted">Plan liczy SARIA — kroki MeSAR (obszar teoretyczny, wędrówka, propozycja sektorów, POA) są wyłączone.</div>`, res };
  const st = planSteps(), open = planOpenStep(), nDone = st.filter((x) => x.done).length;
  const secs = planSecs(), P = wedOk() && secs.length ? wedPoa() : null;
  const body = {
    1: prof,
    2: `${area}${theo}`,
    3: wedCardHtml(),
    4: `${prop}<div class="row" style="gap:6px"><button class="btn small" data-go="sektory">Rysuj sektory ręcznie</button></div>`,
    5: `<div class="t13 muted">Wybierz źródło POA w tabeli po prawej (Wędrówka, Model, Konsensus, Ręcznie) i zatwierdź.</div>${P ? '<div class="row" style="gap:6px"><button class="btn small acc" data-wedok="w">Użyj wędrówki jako POA</button><button class="btn small" data-wedok="s">Średnia z modelem</button></div>' : secs.length ? '' : '<div class="t13 warn">Najpierw sektory (krok 4).</div>'}`,
    6: `<div class="t13 muted">„Następny ruch” po prawej podpowiada, który zespół do którego sektora. Zadania wysyłasz w zakładce Zadania.</div><button class="btn small" data-go="zadania">Zadania →</button>`,
  };
  const mk = (x, i) => x.done ? '<span class="plmk ok" aria-label="zrobione">✓</span>' : `<span class="plmk ${i + 1 === open ? 'now' : ''}">${i + 1}</span>`;
  const steps = `<div class="row between"><b class="t12 caps">Kroki planowania</b><span class="t12 muted">${nDone} z 6 gotowe</span></div>
    ${st.map((x, i) => `<div class="plstep ${i + 1 === open ? 'open' : ''} ${x.done ? 'done' : ''}"><button class="plsh" data-plstep="${i + 1}" aria-expanded="${i + 1 === open}">${mk(x, i)}<span class="col" style="gap:0;min-width:0;flex:1;text-align:left"><b>${x.t}</b><span class="t12 muted">${x.sub}</span></span><span class="t12 muted">${i + 1 === open ? 'zwiń' : x.done ? 'zmień' : 'otwórz'}</span></button>${i + 1 === open ? `<div class="plsb">${body[i + 1]}</div>` : ''}</div>`).join('')}
    <div class="plsrc">${src}</div>`;
  return { steps, res };
}
function planSideHtml() {
  const e = planEff(), sar = e.src === 'saria', u = planUrg(), sug = suggestCat(wyw), info = planInfo();
  const zones = zonesOf(curPlan()), t = lkpTime(), ago = t ? Date.now() - t : null;
  const sx = { M: 'M', K: 'K' }[wyw.plec] || '', who = [catLabel(wyw.profile), [sx, wyw.wiek ? wyw.wiek + ' lat' : ''].filter(Boolean).join(', '), wyw.transport || 'pieszo'].filter(Boolean).join(' · ');
  const lvlCls = { wysoka: 'bad', średnia: 'warn', niska: 'ok' }[u.level];
  return `<div class="sec">Plan poszukiwań</div>
    <div class="card pl1" id="plCardSrc"><div class="row between"><b class="t12 caps">Źródło planu</b>${A.action ? '<span class="t12 muted">zmiana z PIN-em</span>' : ''}</div>
      ${planSrcHtml()}
      <div class="t13 ${(e.fallback && sariaOn()) || e.stale ? 'warn' : 'muted'}">${e.fallback && !(sariaOn() && sariaCfg().actionId) ? 'SARIA nie jest połączona — plan liczy MeSAR. Po połączeniu z SARIA (Ustawienia) plan przyjdzie z SARIA.' : e.fallback ? `SARIA niedostępna (${esc(e.why)}) — planuje MeSAR od ostatniego stanu.` : e.stale ? `Plan z SARIA może być nieaktualny: ${esc(e.why)}.` : sar ? `Plan liczy SARIA${SP.version ? ' · wersja ' + SP.version : ''}${SP.at ? ' · ' + hhmm(SP.at) : ''}. Edycja obszaru w MeSAR wyłączona.` : planSrc() === 'zapas' ? 'Plan liczy MeSAR.' : 'Plan liczy MeSAR, także bez internetu.'}</div></div>
    ${!sar ? wedCardHtml() : ''}
    ${!sar ? fieldDataHtml() : ''}
    ${psGet().final && !sar ? planP3Html(sar) : ''}
    <div class="card pl1" id="plCardProf"><div class="row between"><b class="t12 caps">Profil zaginionego</b><span class="t12 caps ${lvlCls}" title="${esc(URG_TXT[u.level])}">Pilność ${u.level}</span></div>
      <div style="font-size:16px;font-weight:700">${esc(who)}${sar && info && info.profile_category ? ` <span class="t12 muted">· SARIA: ${esc(info.profile_category)}</span>` : ''}</div>
      <div class="t13 muted">${t ? `Ostatnio widziany ${hhmm(t)} (${agoHM(ago)} temu)` : 'Godzina ostatniego widzenia: uzupełnij w wywiadzie'}${wyw.lkp ? '' : ' · brak ostatniego znanego miejsca'}</div>
      ${sug && sug.cat !== wyw.profile ? `<div class="ditem" style="gap:8px;border-color:var(--acc-b)"><span class="t13" style="flex:1">Wywiad wskazuje kategorię <b>${esc(sug.label)}</b> (${esc(sug.why)})</span><button class="btn small" data-plcat="${sug.cat}">Przyjmij</button></div>` : ''}
      <details class="urgd" ${PU.urgOpen ? 'open' : ''}><summary class="t13">Czynniki pilności (suma ${u.score} z ${u.max})</summary><div class="urgf">${u.f.map((x) => `<div class="urgr"><span class="t13" style="flex:1"><b>${esc(x.label)}</b><span class="t12 muted" style="display:block">${esc(x.why)}</span></span><select data-urg="${x.k}" aria-label="${esc(x.label)}: ocena 1–3 (1 = najpilniej)">${[1, 2, 3].map((v) => `<option value="${v}" ${x.v === v ? 'selected' : ''}>${v}${v === x.auto && x.why === 'ustawione ręcznie' ? '' : ''}</option>`).join('')}<option value="0">auto</option></select></div>`).join('')}</div>
      <div class="t12 muted">Niżej = pilniej: do 11 wysoka, 12–15 średnia. ${esc(URG_TXT[u.level])}.</div></details>
      <button class="btn small" data-go="wywiad">Wywiad →</button></div>
    <div class="card pl1" id="plCardArea"><b class="t12 caps">Obszar</b>
      ${zones.length ? `<div class="rings">${zones.slice(0, 4).map((z) => `<div><span>${z.percentile}%</span><b>${kmTxt(z.radius_m)}</b></div>`).join('')}</div>` : '<div class="t13 muted">Brak ostatniego znanego miejsca — ustaw je w wywiadzie, wtedy pojawią się pierścienie.</div>'}
      <div class="t12 muted">${sar ? 'Źródło: strefy z planu SARIA' : parseOwn(wyw.own) ? 'Źródło: własne promienie jednostki' : `Źródło: ISRID (Koester), ${catLabel(wyw.profile)}, teren ${wyw.teren === 'plaski' ? 'płaski' : 'górzysty'} — wartości orientacyjne`}</div>
      <div class="row" style="gap:6px">${[['gory', 'Teren górzysty'], ['plaski', 'Teren płaski']].map(([k, n]) => `<button class="chipsel ${wyw.teren === k ? 'on' : ''}" data-plter="${k}" ${sar ? 'disabled' : ''}>${n}</button>`).join('')}</div>
      <div class="field"><label for="pl_own">Własne promienie, km (25/50/75/95%) — puste = z profilu</label><input id="pl_own" value="${esc(wyw.own || '')}" placeholder="np. 0,3 / 0,8 / 1,9 / 8,3" ${sar ? 'disabled' : ''}></div>
      <div class="row" style="gap:6px"><button class="btn small ${store.get('ringsOn', true) ? 'on' : ''}" id="plRings">Pierścienie na mapie: ${store.get('ringsOn', true) ? 'tak' : 'nie'}</button>${wyw.lkp ? '<button class="btn small" id="plFit">Pokaż obszar</button>' : ''}</div></div>
    ${planP2Html(sar)}
    ${!psGet().final || sar ? planP3Html(sar) : ''}
    <div class="t12 muted">Planowanie poszukiwań MeSAR (etapy P1–P5, docs/PLANOWANIE.md). Liczby to podpowiedzi — decyzja należy do dowódcy.</div>
    ${!A.action && !sar ? '<button class="btn small" id="plDemo">Jak planować? Demo krok po kroku</button>' : ''}`;
}
function planUi() {
  const el = $('plside'); if (!el) return;
  if (el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;   // nie przerywaj pisania
  const h = planHtml(), st = $('plsteps'), rs = $('plres'), y1 = st ? st.scrollTop : 0, y2 = rs ? rs.scrollTop : 0;
  if (st) { st.innerHTML = h.steps; st.scrollTop = y1; } if (rs) { rs.innerHTML = h.res; rs.scrollTop = y2; }
  el.querySelectorAll('[data-plstep]').forEach((b) => (b.onclick = () => { const n = +b.dataset.plstep; PU.step = planOpenStep() === n ? -1 : n; planUi(); }));
  el.querySelectorAll('[data-plansrc]').forEach((b) => (b.onclick = () => act(() => planSetSrc(b.dataset.plansrc))));
  el.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => go(b.dataset.go)));
  el.querySelectorAll('[data-plcat]').forEach((b) => (b.onclick = () => { wyw.profile = b.dataset.plcat; store.set('wywiad', wyw); if (A.action) addLog({ id: 0, kind: 'plan', text: `Kategoria zachowania: ${catLabel(wyw.profile)} (z wywiadu)` }); updateMap(); planUi(); }));
  el.querySelectorAll('[data-plter]').forEach((b) => (b.onclick = () => { wyw.teren = b.dataset.plter; store.set('wywiad', wyw); updateMap(); planUi(); }));
  el.querySelectorAll('[data-urg]').forEach((x) => (x.onchange = () => { const o = { ...(wyw.urgOv || {}) }; if (+x.value) o[x.dataset.urg] = +x.value; else delete o[x.dataset.urg]; wyw.urgOv = o; store.set('wywiad', wyw); planUi(); }));
  const own = el.querySelector('#pl_own'); if (own) own.onchange = () => { wyw.own = own.value; store.set('wywiad', wyw); updateMap(); own.blur(); planUi(); };
  const r = el.querySelector('#plRings'); if (r) r.onclick = () => { store.set('ringsOn', !store.get('ringsOn', true)); updateMap(); planUi(); const b = document.querySelector('[data-mt="mapa:ringsBtn"], #ringsBtn'); if (b) b.classList.toggle('on', store.get('ringsOn', true)); };
  const f = el.querySelector('#plFit'); if (f) f.onclick = () => { const z = zonesOf(curPlan()); if (map && wyw.lkp) map.fitBounds(L.latLng(wyw.lkp.lat, wyw.lkp.lon).toBounds(((z[2] || z[z.length - 1] || {}).radius_m || 1000) * 2), { padding: [20, 20] }); };
  const run = (f) => act(async () => { try { await f(); } catch (e) { PT.busy = ''; PT.err = e.message; } finally { updateMap(); planUi(); } });
  const th = el.querySelector('#plTheo'); if (th) th.onclick = () => { PU.step = 2; run(planTheoCalc); };
  const to = el.querySelector('#plTheoOn'); if (to) to.onclick = () => { store.set('planTheoOn', !planTheoOn()); updateMap(); planUi(); };
  const mk = el.querySelector('#plMarks'); if (mk) mk.onclick = () => { PU.step = 2; run(planMarks); };
  const mo = el.querySelector('#plMarksOn'); if (mo) mo.onclick = () => { PT.marks.show = !PT.marks.show; updateMap(); planUi(); };
  el.querySelectorAll('[data-plbase]').forEach((b) => (b.onclick = () => { PT.base = b.dataset.plbase; store.set('planBase', PT.base); planUi(); updateMap(); }));
  const pdm = el.querySelector('#plDemo'); if (pdm) pdm.onclick = () => act(startPlanDemoUI);
  bindP3(el); bindWed(el); bindFieldData(el);
  const ud = el.querySelector('.urgd'); if (ud) ud.ontoggle = () => { PU.urgOpen = ud.open; };
  const pp = el.querySelector('#plPropose'); if (pp) pp.onclick = () => act(async () => { PU.step = 4; try { PT.err = ''; await planPropose(); } catch (e) { PT.err = e.message; planUi(); } });
  if ($('hdrChips')) $('hdrChips').innerHTML = hdrChips();
}
function scrPlan() {   // 15.12.2026, makieta „układ planowania” wariant B: kroki z lewej, mapa w środku, wyniki z prawej
  const h = planHtml();
  return `${dHeader()}<div class="dbody plan3" id="plside"><div class="dcol plst" id="plsteps">${h.steps}</div>
    <div class="dmap"><div id="map" class="map"></div>${mapTools()}${layersBtn()}</div>
    <div class="dcol plres" id="plres">${h.res}</div></div>`;
}
saria.on('change', () => { if (me.isCmd && dtab === 'plan') planUi(); });
function scrPogoda() {
  return `${dHeader()}<div class="${onemapCls()}">${rail()}
    <div class="dcol r pl" style="width:340px" id="wside">${wxSideHtml()}</div>
    <div class="dmap"><div id="map" class="map"></div>${mapTools()}${layersBtn()}</div></div>`;
}
function scrTeren() {
  return `${dHeader()}<div class="${onemapCls()}">${rail()}
    <div class="dcol r pl" style="width:340px" id="tside">${terSideHtml()}</div>
    <div class="dmap"><div id="map" class="map"></div>${mapTools()}${layersBtn()}</div></div>`;
}

/* ---------- czas pracy sektorów: szacunek z modelu terenu (ludzie × odstęp × tempo) ---------- */
const secEst = new Map();   // klucz → { min, ... } | 'liczę'
const teamSize = (no) => { const t = no ? A.teams.get(no) : null; return t ? Math.max(1, (t.ids || []).length + (t.extra || 0)) : splitOpt.people; };
const estKey = (pts, people) => people + ':' + splitOpt.spacing + ':' + pts.map((q) => q.lat.toFixed(5) + ',' + q.lon.toFixed(5)).join(';');
function sectorEst(pts, people) {
  if (!pts || pts.length < 3) return null;
  const k = estKey(pts, people), v = secEst.get(k);
  if (v) return v === 'liczę' ? null : v;
  secEst.set(k, 'liczę'); if (secEst.size > 300) secEst.delete(secEst.keys().next().value);
  const la = pts.map((q) => q.lat), lo = pts.map((q) => q.lon);
  TER.grid({ w: Math.min(...lo) - 0.002, e: Math.max(...lo) + 0.002, s: Math.min(...la) - 0.0015, n: Math.max(...la) + 0.0015 }, 12)
    .then((g) => { secEst.set(k, (g && TER.sweepTime(g, pts, people, splitOpt.spacing)) || { min: null }); if (MAPTABS.includes(dtab)) renderSide(); })
    .catch(() => secEst.set(k, { min: null }));
  return null;
}
const estTxt = (e) => (!e ? 'liczę…' : e.min == null ? '—' : `≈ ${fmtMin(e.min)}`);

/* ---------- podział obszaru (etap 4) ---------- */
async function barriersFor(b) {
  const lines = [];
  const [x0, y0] = TER.llToPx(b.n, b.w).map((v) => Math.floor(v / TER.N)), [x1, y1] = TER.llToPx(b.s, b.e).map((v) => Math.floor(v / TER.N));
  let found = false;
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
    try { const j = await localJson(`bariery_${x}_${y}`); found = true; for (const k of ['d', 'c']) for (const cs of j[k] || []) { const l = []; for (let i = 0; i + 1 < cs.length; i += 2) l.push({ lon: cs[i], lat: cs[i + 1] }); l.kind = k === 'c' ? 'ciek' : 'droga'; lines.push(l); } } catch { /* brak paczki */ }
  }
  if (!found) { try { const rd = await loadRoads(b, { localJson, getText }); for (const w of rd.ways) { const g = w[2], l = []; for (let i = 0; i + 1 < g.length; i += 2) l.push({ lon: g[i] / 1e6, lat: g[i + 1] / 1e6 }); l.kind = 'droga'; lines.push(l); } } catch { /* bez barier: cięcia proste */ } }
  return { lines, src: found ? 'BDOT10k' : 'OpenStreetMap' };
}
/* 20.12.2026 — ręczna poprawka proponowanych sektorów przed „Utwórz”: narożniki na zewnętrznym brzegu można przeciągać myszką,
 * a mały uchwyt na środku boku dzieli bok na pół (nowy narożnik). Narożnik wspólny dla kilku sektorów przesuwa się we wszystkich naraz,
 * więc sektory dalej przylegają. Po puszczeniu: przyciąganie do granic w terenie (jeśli włączone) i nowy czas pracy sektora. */
function splitHandles() {
  const parts = splitPrev, k0 = Math.cos(parts[0].points[0].lat * Math.PI / 180);
  const dM = (a, b) => Math.hypot((a.lat - b.lat) * 111320, (a.lon - b.lon) * 111320 * k0);
  const inAny = (p) => parts.some((q) => inPolyLL(p, q.points));
  const outerEdge = (a, b) => { const m = { lat: (a.lat + b.lat) / 2, lon: (a.lon + b.lon) / 2 }, dx = (b.lon - a.lon) * k0, dy = b.lat - a.lat, n = Math.hypot(dx, dy) || 1, off = 4 / 111320, nx = (-dy / n) * off / k0, ny = (dx / n) * off; return !(inAny({ lat: m.lat + ny, lon: m.lon + nx }) && inAny({ lat: m.lat - ny, lon: m.lon - nx })); };
  const segD = (p, a, b) => { const ax = (a.lon - p.lon) * k0, ay = a.lat - p.lat, bx = (b.lon - p.lon) * k0, by = b.lat - p.lat, vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, -(ax * vx + ay * vy) / (vx * vx + vy * vy || 1))); return Math.hypot(ax + vx * t, ay + vy * t) * 111320; };
  const redraw = (qs) => { for (const q of qs) if (q._pg) q._pg.setLatLngs(q.points.map((x) => [x.lat, x.lon])); };
  const finish = (refs, ll) => {
    let to = { lat: ll.lat, lon: ll.lng };
    if (snapOn()) { const sn = snapLL(ll); if (sn && sn.lat != null) to = { lat: sn.lat, lon: sn.lon }; }
    const qs = new Set();
    for (const [q, i] of refs) { q.points[i] = { ...to }; qs.add(q); }
    for (const q of qs) { try { if (parts.g) q.est = TER.sweepTime(parts.g, q.points, splitOpt.people, splitOpt.spacing); } catch { /* czas zostaje poprzedni */ } }
    parts.edited = true; updateMap(); renderSide();
  };
  /* wszystkie sektory, które mają narożnik w tym miejscu; sektor, którego bok tędy tylko przechodzi, dostaje tu narożnik */
  const grab = (p) => {
    const refs = [];
    for (const q of parts) {
      const i = q.points.findIndex((x) => dM(x, p) < 2);
      if (i >= 0) { refs.push([q, i]); continue; }
      if (q.points.length >= SEC_MAX) continue;
      for (let e = 0; e < q.points.length; e++) { const a = q.points[e], b = q.points[(e + 1) % q.points.length]; if (segD(p, a, b) < 2) { q.points.splice(e + 1, 0, { ...p }); refs.push([q, e + 1]); break; } }
    }
    return refs;
  };
  const icon = (sz, op) => L.divIcon({ className: '', iconSize: [sz + 4, sz + 4], iconAnchor: [sz / 2 + 2, sz / 2 + 2], html: `<div style="width:${sz}px;height:${sz}px;margin:2px;border-radius:50%;background:#fff;border:3px solid ${cssv('--red')};box-sizing:border-box;cursor:move;opacity:${op}"></div>` });
  const seen = new Set(), key = (p) => p.lat.toFixed(5) + ',' + p.lon.toFixed(5);
  for (const q of parts) {
    const n = q.points.length;
    for (let i = 0; i < n; i++) {
      const a = q.points[i], b = q.points[(i + 1) % n];
      if (!outerEdge(a, b)) continue;
      for (const v of [a, b]) {
        if (seen.has(key(v))) continue; seen.add(key(v));
        const mk = L.marker([v.lat, v.lon], { draggable: true, zIndexOffset: 1200, title: 'Przeciągnij narożnik', icon: icon(20, 1) }).addTo(layers); mk._splitCorner = true;
        let refs = null;
        mk.on('dragstart', () => { refs = grab({ lat: v.lat, lon: v.lon }); });
        mk.on('drag', () => { const ll = mk.getLatLng(); for (const [qq, j] of refs || []) qq.points[j] = { lat: ll.lat, lon: ll.lng }; redraw((refs || []).map((r) => r[0])); });
        mk.on('dragend', () => finish(refs || [], mk.getLatLng()));
        mk.on('click', (e) => L.DomEvent.stop(e));
      }
      if (n >= SEC_MAX || dM(a, b) < 40) continue;   // bok za krótki albo sektor ma już komplet narożników (ramka radiowa)
      const mid = { lat: (a.lat + b.lat) / 2, lon: (a.lon + b.lon) / 2 };
      const mm = L.marker([mid.lat, mid.lon], { draggable: true, zIndexOffset: 1100, title: 'Przeciągnij, żeby podzielić bok na pół', icon: icon(13, 0.75) }).addTo(layers); mm._splitMid = true;
      let at = -1;
      const add = () => { if (at < 0) { at = q.points.indexOf(a) + 1; q.points.splice(at, 0, { ...mid }); } };
      mm.on('dragstart', add);
      mm.on('drag', () => { const ll = mm.getLatLng(); q.points[at] = { lat: ll.lat, lon: ll.lng }; redraw([q]); });
      mm.on('dragend', () => finish([[q, at]], mm.getLatLng()));
      mm.on('click', (e) => { L.DomEvent.stop(e); add(); parts.edited = true; updateMap(); renderSide(); });   // samo kliknięcie: nowy narożnik w połowie boku
    }
  }
}
async function splitGo() {
  if (!areaPts || areaPts.length < 3) return;
  const la = areaPts.map((q) => q.lat), lo = areaPts.map((q) => q.lon), b = { w: Math.min(...lo) - 0.002, e: Math.max(...lo) + 0.002, s: Math.min(...la) - 0.0015, n: Math.max(...la) + 0.0015 };
  const g = await TER.grid(b, 16); if (!g) throw new Error('Brak modelu terenu dla tego obszaru.');
  const bar = await barriersFor(b);
  let rl = []; try { rl = TER.ridges(g, b); } catch (e) { dlog('grzbiety', { err: String(e && e.message || e) }); }   // grzbiety z modelu terenu (19.12.2026)
  splitPrev = TER.splitArea(g, areaPts, [...bar.lines, ...rl], splitOpt); splitPrev.src = g.src + ' · bariery: ' + bar.src + (rl.length ? ` · grzbiety: ${rl.length}` : ''); splitPrev.known = g.hasCover; splitPrev.ridges = rl; splitPrev.g = g;
  const cele = [...celeOwn(), ...((SP.plan && planCele()) || [])].filter((c) => c && c.lat != null);
  for (const q of splitPrev) q.type = secType(q.points, { lkp: wyw.lkp, lines: bar.lines, cele, ha: q.est && q.est.ha });   // planowanie P2: powód sektora
  updateMap(); renderSide();
}
function splitSide(el) {
  const n = splitPrev ? splitPrev.length : 0, tot = splitPrev ? splitPrev.reduce((a, q) => a + (q.est ? q.est.min : 0), 0) : 0;
  const num = (k, lab, unit, min, max, step) => `<label class="rule"><span>${lab}</span><span class="row" style="gap:6px"><input type="number" data-splitopt="${k}" value="${splitOpt[k]}" min="${min}" max="${max}" step="${step}" inputmode="numeric"><i>${unit}</i></span></label>`;
  el.innerHTML = `<div class="sec">Podziel obszar na sektory</div>
    <div class="t13 muted">Dotknij mapy 3–20 razy, żeby obrysować obszar. Podział idzie po granicach w terenie: cieki, grzbiety (brązowa kropkowana linia), drogi i ścieżki; sektory mają podobny czas pracy.</div>
    <div class="row"><div class="kpi grow"><span>Punkty</span><b>${areaPts.length} / 20</b></div><div class="kpi grow"><span>Powierzchnia</span><b>${areaPts.length >= 3 ? fmtArea(areaHa(areaPts)) : '—'}</b></div></div>
    <div class="rulegrid">${num('people', 'Ludzi w zespole', 'os.', 1, 40, 1)}${num('spacing', 'Odstęp w tyralierze', 'm', 3, 100, 1)}${num('target', 'Cel na sektor', 'min', 15, 240, 5)}</div>
    ${splitPrev ? `<div class="list">${splitPrev.map((q, i) => `<div class="item"><span class="col"><b>${i + 1} · ${q.est ? fmtArea(q.est.ha) : ''}${q.type ? ` · <span style="color:${SEC_TYPE_COL[q.type]}">${SEC_TYPE[q.type]}</span>` : ''}</b><span class="s">${q.est ? esc(q.est.main) + ' · stok ' + Math.round(q.est.slope) + '°' + (q.est.water > 0.05 ? ' · woda ' + fmtArea(q.est.water) : '') : ''}${(q.by || []).length ? ' · granice: ' + q.by.map((k) => ({ ciek: 'ciek', grzbiet: 'grzbiet', droga: 'droga', prosta: 'prosta' }[k] || k)).join(', ') : ''}</span></span><b style="color:${q.est && q.est.min > splitOpt.target * 1.5 ? 'var(--sos)' : q.est && q.est.min > splitOpt.target * 1.15 ? 'var(--warn)' : 'var(--ok)'}">${q.est ? fmtMin(q.est.min) : '?'}</b></div>`).join('')}</div>
      <div class="t12 muted">${splitPrev.full ? '<b class="warn">Limit 20 sektorów — obszar za duży na ten cel: zwiększ cel albo liczbę ludzi.</b> ' : ''}${n} sektorów · razem ${fmtMin(tot)} pracy jednego zespołu. Każdy sektor ma najwyżej ${SEC_MAX} narożników (ramka radiowa). ${splitPrev.known ? '' : '<span class="warn">Brak pokrycia terenu — czas tylko ze stoków.</span>'} Źródło: ${esc(splitPrev.src || '')}.</div>` : ''}
    <div class="row"><button class="btn small" id="splitCancel">Anuluj</button>${areaPts.length ? '<button class="btn small" id="splitUndo">Cofnij punkt</button>' : ''}<button class="btn small ${splitPrev ? '' : 'acc'} grow" id="splitCalc" ${areaPts.length >= 3 ? '' : 'disabled'}>${splitPrev ? 'Przelicz' : 'Podziel'}</button></div>
    ${splitPrev ? `<div class="t12 muted" id="splitEditHint"><b>Poprawki ręczne:</b> przeciągnij myszką białe kółko na brzegu, żeby przesunąć narożnik; małe kółko na środku boku dzieli bok na pół. ${splitPrev.edited ? '<span class="warn">Są ręczne poprawki — „Przelicz” policzy podział od nowa i je skasuje.</span>' : ''}</div><button class="btn acc" id="splitMake">Utwórz ${n} sektorów${A.action ? '' : ' (plan)'}</button>` : ''}`;
  el.querySelector('#splitCancel').onclick = () => { areaPts = null; splitPrev = null; render(true); };
  if (el.querySelector('#splitUndo')) el.querySelector('#splitUndo').onclick = () => { areaPts.pop(); splitPrev = null; updateMap(); renderSide(); };
  el.querySelector('#splitCalc').onclick = () => act(async () => { el.querySelector('#splitCalc').textContent = 'Liczę…'; await splitGo(); });
  el.querySelectorAll('[data-splitopt]').forEach((i) => (i.onchange = () => { const k = i.dataset.splitopt, v = +i.value; if (!Number.isFinite(v) || v <= 0) return; splitOpt[k] = v; store.set({ people: 'splitPeople', spacing: 'sweepSpacing', target: 'splitTarget' }[k], v); secEst.clear(); if (splitPrev) act(splitGo); }));
  if (el.querySelector('#splitMake')) el.querySelector('#splitMake').onclick = () => act(async () => {
    if (!await askConfirm(A.action ? `Utworzyć ${n} sektorów i wysłać je radiem?` : `Utworzyć ${n} sektorów? Akcja jeszcze nie trwa — pójdą radiem po jej rozpoczęciu.`)) return;
    let no = Math.max(0, ...A.sectors.keys());
    const ty = { ...store.get('secTypes', {}) };
    const list = splitPrev.map((q) => ({ no: ++no, q }));
    for (const { no: k, q } of list) if (q.type) ty[k] = q.type;
    store.set('secTypes', ty);   // powody sektorów (planowanie P2) zapisane przed wysyłką radiem, która trwa
    for (const { no: k, q } of list) await sendSector({ no: k, team: 0, points: q.points, cls: TYPE_CLS[q.type] || 1 });
    toast(`Utworzono ${n} sektorów`, 2500); areaPts = null; splitPrev = null; render(true);
  });
}

/* powód sektora (planowanie P2) → rodzaj w nazwie: drogi i cel = szybki (Q), woda = W, rdzeń i teren = obszarowy (A) */
const TYPE_CLS = { rdzen: 1, teren: 1, droga: 2, cel: 2, woda: 5 };
/* ---------- alarmy z modelu terenu: zbliżanie do zagrożenia, przekroczony czas pracy (co 20 s) ---------- */
let terTickBusy = false;
const terNear = new Set();   // ratownicy, przy których już jest wpis o zagrożeniu terenu
async function terTick() {
  if (!me.isCmd || !A.action || terTickBusy) return;
  terTickBusy = true;
  try {
    const R = rules(), t = Date.now();
    if (R.hazOn) {
      const b = actionBox(800), g = b ? await TER.grid(b).catch(() => null) : null;
      if (g) {
        const hz = TER.hazards(g, R.hazSlope);
        for (const m of A.members.values()) {
          clearAlarm('teren', m.id);   // dawne alarmy terenu (przed 17.12.2026) — bez dymków
          if (!m.id || m.lat == null || !m.heard || t - m.heard > watchMin() * 60e3 || m.status === REPORT.ST_DONE) { terNear.delete(m.id); continue; }
          const h = TER.nearestHazard(g, hz, m.lat, m.lon, R.hazM * 1.5);
          /* tylko wpis w dzienniku (bez dymka, dźwięku i „Wymaga uwagi”), raz na zbliżenie; znowu po oddaleniu */
          if (h && h.d <= R.hazM) { if (!terNear.has(m.id)) { terNear.add(m.id); addLog({ id: 0, kind: 'sys', text: `Teren: ${label(m.id)} ${Math.round(h.d)} m od: ${TER.hazName(h)} (model terenu)` }); } }
          else if (!h) terNear.delete(m.id);
        }
      }
    }
    if (R.workOn) for (const s of A.sectors.values()) {
      const task = A.tasks.get(s.no), start = (task && task.sentAt) || s.startAt;
      if (!s.team || !start || s.status === 2 || (task && task.debrief)) { clearAlarm('praca', s.no); continue; }
      const e = sectorEst(s.points, teamSize(s.team)); if (!e || !e.min) continue;
      const el = (t - start) / 60e3, lim = e.min * (1 + R.workPct / 100);
      if (el > lim) raiseAlarm('praca', s.no, `${secName(s.no)}: czas pracy przekroczony (szacunek ${fmtMin(e.min)}, trwa ${fmtMin(el)})`, { what: `Szacunek ${fmtMin(e.min)} dla ${teamSize(s.team)} os., trwa ${fmtMin(el)}. Pokrycie śladem ${Math.round(coverage(s))}%.` });
    }
  } finally { terTickBusy = false; }
}
setInterval(() => { terTick().catch(() => {}); }, 20000);

function scrCele() {
  return `${dHeader()}<div class="${onemapCls()}">${rail()}
    <div class="dcol r pl" style="width:360px" id="side"></div>
    <div class="dmap"><div id="map" class="map"></div>${mapTools()}${layersBtn()}
      <div class="chips"><button class="btn small ${celAdd ? 'on' : ''}" id="celAddBtn">${celAdd ? 'Dotknij mapy…' : '+ Cel z mapy'}</button></div>
    </div></div>`;
}
function celeSide(el) {
  const st = celStart(), cele = planCele(), posts = planPosts(), osmL = celOsm(), own = celeOwn(), c = celSel, hasSaria = !!(sariaCfg().actionId && SP.plan);
  const teams = [...A.teams.values()], tname = () => (celTeam && A.teams.get(celTeam) ? A.teams.get(celTeam).name || 'Zespół ' + celTeam : '');
  const stTxt = (x) => String(x || 'nowe').replace('_', ' ');
  let detail = '';
  if (c) {
    const line = st ? distM(st, c) : null, p = c.post;
    detail = `<div class="card" style="margin:0;border-color:var(--acc)"><div class="row between"><b>${esc(c.name)}</b><button class="ibtn" id="celX" aria-label="Zamknij cel">✕</button></div>
      <div class="t12 muted">${ll(c.lat, c.lon)}${line != null ? ' · w linii prostej ' + fmtDist(line) : ''}</div>
      ${p ? `<div class="t13">${esc(p.line_class || '')}${p.name ? ' — ' + esc(p.name) : ''}${p.choke ? ' · <b>gardło</b>' : ''}${p.corridor ? ' · korytarz' : ''}${p.in_wedge ? ' · w klinie kierunku' : ''}</div>${p.action ? `<div class="t13">Zalecenie SARIA: ${esc(p.action)}</div>` : ''}<div class="t12 muted">Pierścień zasięgu ${kmTxt(p.ring_radius_m || 0)} wyliczony ${p.computed_at ? hhmm(Date.parse(p.computed_at)) : '—'} — rośnie z czasem, SARIA przelicza go przy zapisie planu.</div>`
        : celBusy ? '<div class="t13 muted">Szukam trasy po drogach i ścieżkach…</div>'
        : celRoute ? `<div class="rings" style="grid-template-columns:repeat(2,1fr)"><div><span>Trasa po drogach</span><b>${fmtDist(celRoute.len)}</b></div><div><span>Pieszo ok.</span><b>${Math.max(1, Math.round(celRoute.len / 1000 / 4 * 60))} min</b></div></div><div class="t12 muted">Najkrótsza droga po sieci OSM (${celRoute.src === 'MeSAR' ? 'dane z serwera MeSAR' : 'Overpass'}); czas przy 4 km/h. To geometria, nie prawdopodobieństwo.${celRoute.offEnd > 60 ? ' Cel leży ' + fmtDist(celRoute.offEnd) + ' od najbliższej drogi.' : ''}</div>`
        : `<div class="t13 warn">${esc(celErr || (st ? '' : 'Brak miejsca ostatniego widzenia — ustaw je w Wywiadzie.'))}</div>`}
      <div class="col" style="gap:6px">
        ${celPtOf(c.id) != null ? `<div class="t13 ok">✓ Wysłany zespołom jako punkt „${esc((A.points.get(celPtOf(c.id)) || {}).name || '')}”</div><button class="btn small" id="celPtEdit">Punkt u zespołów — zmień / usuń</button>` : `<button class="btn small" id="celPoint">${p ? 'Wyślij zespołom jako punkt (radio)' : 'Zadanie: sprawdź cel — punkt dla zespołów (radio)'}</button>`}
        ${celRoute ? '<button class="btn small" id="celStrip">Zadanie: przejdź trasę od celu — pas wzdłuż trasy → sektory</button>' : ''}
        ${c.type === 'own' ? '<button class="btn small" id="celDel">Usuń ten cel</button>' : ''}
      </div>
      ${hasSaria && (c.taskId || p) ? `<div class="sec">Meldunek do SARIA</div>
        ${teams.length ? `<div class="row" style="gap:6px;flex-wrap:wrap"><span class="t12 muted">Zespół:</span>${teams.map((t) => `<button class="chipsel ${celTeam === t.no ? 'on' : ''}" data-celteam="${t.no}">${esc(t.name || 'Zespół ' + t.no)}</button>`).join('')}</div>` : ''}
        <div class="row" style="gap:6px;flex-wrap:wrap">${p ? '<button class="btn small" data-celrep="post">Blokada obsadzona</button>'
          : '<button class="btn small" data-celrep="w_toku">W toku</button><button class="btn small" data-celrep="zakonczone">Cel sprawdzony</button>' + (celRoute ? '<button class="btn small" data-celrep="trasa">Trasa cel→PLS przebyta</button>' : '')}</div>
        <div class="t12 muted">Trafia do skrzynki SARIA „do zatwierdzenia”. Trasa nie przenosi POD na strefy.</div>` : ''}
    </div>`;
  }
  el.innerHTML = `<div class="sec">Cele i trasy</div>
    <div class="t13 muted">${st ? `Start: miejsce ostatniego widzenia (${st.src}) · ${ll(st.lat, st.lon)}` : '<span class="warn">Brak miejsca ostatniego widzenia — ustaw je w Wywiadzie albo pobierz plan z SARIA.</span>'}</div>
    ${detail}
    ${cele.length ? `<div class="sec">Cele SARIA · w kolejności SARIA</div>${cele.map((x) => `<button class="ditem ${c && c.id === x.id ? 'on' : ''}" data-celsaria="${esc(x.id)}" style="text-align:left;width:100%"><span class="celbadge">${x.priority ?? '•'}</span><span style="flex:1;min-width:0"><b>${esc(x.label || x.task_id)}</b><span class="t12 muted" style="display:block">${esc(x.task_id)} · ${stTxt(x.status)}${x.poa != null ? ' · waga ' + Math.round(x.poa * 100) + '%' : ''}${st ? ' · ' + fmtDist(distM(st, x)) : ''}</span></span></button>`).join('')}
      <div class="t12 warn">Waga i kolejność celów to założenie projektowe SARIA, niezwalidowane na polskich danych.</div>` : hasSaria ? '<div class="t13 muted">Plan SARIA nie zawiera celów.</div>' : ''}
    ${posts.length ? `<div class="sec">Punkty blokad SARIA · wg kolejności obsadzania</div>${posts.map((x) => `<button class="ditem ${c && c.id === x.id ? 'on' : ''}" data-celpost="${esc(x.id)}" style="text-align:left;width:100%"><span class="celbadge post ${x.choke ? 'choke' : ''}">${x.rank}</span><span style="flex:1;min-width:0"><b>${esc(x.post_id)} · ${esc(x.line_class || '')}</b><span class="t12 muted" style="display:block">${[x.name, x.choke && 'gardło', x.corridor && 'korytarz — obserwacja', x.in_wedge && 'w klinie'].filter(Boolean).map(esc).join(' · ') || '—'}</span></span></button>`).join('')}
      <div class="t12 muted">Listę i kolejność blokad wyznacza SARIA („Rozstaw teraz”). MeSAR ich nie liczy.</div>` : ''}
    <div class="sec">Miejsca z mapy (OSM) · bez kolejności</div>
    ${osmL.length ? osmL.map(({ o, d }) => `<button class="ditem ${c && c.id === 'osm' + o.id ? 'on' : ''}" data-celosm="${o.id}" style="text-align:left;width:100%"><span class="sq" style="background:${(catOf(o.cat) || [])[4] || '#9aa0a6'}"></span><span style="flex:1;min-width:0"><b>${esc(osmTitle(o))}</b><span class="t12 muted" style="display:block">${esc((catOf(o.cat) || [])[1] || '')} · ${fmtDist(d)} od startu</span></span></button>`).join('') : `<div class="t13 muted">${OS.busy ? 'Pobieram obiekty…' : 'Brak pobranych obiektów w zasięgu.'}</div>`}
    <button class="btn small" id="celOsmGet" ${OS.busy || !st ? 'disabled' : ''}>Pobierz miejsca pod profil osoby</button>
    <div class="t12 muted">Lista jest ułożona wg odległości od startu — to nie jest ranking. Miejsca z OSM nie mają wagi SARIA.</div>
    ${own.length ? `${own.some((x) => x.wyw) ? '<div class="sec">Z wywiadu i własne</div>' : '<div class="sec">Własne cele</div>'}${own.map((x) => `<button class="ditem ${c && c.id === x.id ? 'on' : ''}" data-celown="${x.id}" style="text-align:left;width:100%"><span class="sq" style="background:#c06bff"></span><b style="flex:1">${esc(x.name)}</b>${x.wyw ? '<span class="t12 muted">wywiad</span>' : ''}${celPtOf(x.id) != null ? '<span class="t12 ok" title="Wysłany zespołom jako punkt">u zespołów</span>' : ''}${st ? `<span class="t12 muted">${fmtDist(distM(st, x))}</span>` : ''}</button>`).join('')}` : ''}`;
  const q = (s2) => el.querySelector(s2), all = (s2, f) => el.querySelectorAll(s2).forEach(f);
  all('[data-celsaria]', (b) => (b.onclick = () => { const x = cele.find((y) => y.id === b.dataset.celsaria); pickCel({ type: 'saria', id: x.id, name: x.label || x.task_id, lat: x.lat, lon: x.lon, taskId: x.task_id }); if (map) map.panTo([x.lat, x.lon]); }));
  all('[data-celpost]', (b) => (b.onclick = () => { const x = posts.find((y) => y.id === b.dataset.celpost); pickCel({ type: 'post', id: x.id, name: `Blokada ${x.post_id}`, lat: x.lat, lon: x.lon, post: x }); if (map) map.panTo([x.lat, x.lon]); }));
  all('[data-celosm]', (b) => (b.onclick = () => { const x = osmL.find((y) => String(y.o.id) === b.dataset.celosm).o; pickCel({ type: 'osm', id: 'osm' + x.id, name: osmTitle(x), lat: x.lat, lon: x.lon, osm: x }); if (map) map.panTo([x.lat, x.lon]); }));
  all('[data-celown]', (b) => (b.onclick = () => { const x = own.find((y) => y.id === b.dataset.celown); pickCel({ type: 'own', ...x }); if (map) map.panTo([x.lat, x.lon]); }));
  all('[data-celteam]', (b) => (b.onclick = () => { celTeam = celTeam === +b.dataset.celteam ? 0 : +b.dataset.celteam; renderSide(); }));
  q('#celOsmGet').onclick = () => act(async () => {
    setOsmCats(OSM_PRESETS[presetFor(wyw.profile)] || OSM_PRESETS.zagrozenia);
    const R = celR(), dLat = R / 111320, dLon = dLat / Math.cos(st.lat * Math.PI / 180);
    try { await loadOsm({ s: st.lat - dLat, n: st.lat + dLat, w: st.lon - dLon, e: st.lon + dLon }); } finally { updateMap(); renderSide(); }
    if (!celOsm().length) toast('W tym zasięgu mapa OSM nie ma miejsc z kategorii dla tego profilu', 3500);
  });
  if (!c) return;
  q('#celX').onclick = () => { celSel = null; celRoute = null; celSeq++; updateMap(); renderSide(); };
  if (q('#celPtEdit')) q('#celPtEdit').onclick = () => pointSheet(celPtOf(c.id));
  if (q('#celPoint')) q('#celPoint').onclick = () => pointSheet(null, { onSaved: (no) => { celLink(c.id, no); renderSide(); }, lat: c.lat, lon: c.lon, kind: c.post ? 5 : 8, name: c.name.slice(0, 12), note: c.post ? `Blokada SARIA ${c.post.post_id}: ${c.post.action || ''}` : `Cel do sprawdzenia: ${c.name}`, radius: c.post ? 0 : 100 });
  if (q('#celStrip')) q('#celStrip').onclick = () => { linePts = simplifyLine([...celRoute.pts].reverse(), 25).slice(0, 40); lineFit = true; lineW = 50; lineSeg = 300; dtab = 'sektory'; store.set('dtab', dtab); selSector = null; edit = null; render(true); toast('Pas wzdłuż trasy od celu w stronę startu — ustaw szerokość i utwórz sektory', 4500); };
  if (q('#celDel')) q('#celDel').onclick = () => act(async () => {
    const no = celPtOf(c.id);
    if (no != null && await askConfirm(`Usunąć też punkt „${(A.points.get(no) || {}).name || ''}” u zespołów?`, { sub: 'Ten cel został wysłany zespołom jako punkt. „Zostaw punkt” usuwa tylko cel z panelu — punkt zostaje na mapach zespołów.', ok: 'Usuń też punkt', cancel: 'Zostaw punkt', danger: true })) { await removePoint(no); }
    celUnlinkPt(no); store.set('celeOwn', own.filter((y) => y.id !== c.id));
    if (String(c.id).startsWith('wyw:')) { wyw.miejsca = (wyw.miejsca || []).filter((p) => 'wyw:' + p.id !== c.id); store.set('wywiad', wyw); }
    celSel = null; celRoute = null; updateMap(); renderSide();
  });
  all('[data-celrep]', (b) => (b.onclick = () => act(async () => {
    const k = b.dataset.celrep, stamp = Date.now().toString(36), team = tname() || 'MeSAR';
    const ok = k === 'post' ? await sendPostManned({ post_id: c.post.post_id, lat: c.lat, lon: c.lon, team })
      : await sendTaskStatus(c.taskId, { external_id: `mesar-${c.taskId}-${k}-${stamp}`, status: k === 'w_toku' ? 'w_toku' : 'zakonczone', team_name: team, note: k === 'trasa' ? `trasa cel→PLS przebyta (${fmtDist(celRoute.len)})` : k === 'zakonczone' ? 'cel sprawdzony' : '' });
    toast(ok ? 'Wysłano do skrzynki SARIA' : 'Nie udało się wysłać do SARIA' + (SP.err ? ': ' + SP.err : ''), 3500);
  })));
}
/* powierzchnia: poniżej 1 ha w m², potem ha */
const fmtArea = (ha) => (ha < 1 ? Math.round(ha * 10000).toLocaleString('pl-PL') + ' m²' : ha.toLocaleString('pl-PL', { maximumFractionDigits: ha < 10 ? 2 : 1 }) + ' ha');
/* Mapa dowódcy: pomiar linią — długość, azymut ostatniego odcinka, profil wysokości (model ok. 30 m, działa z zapisanych kafelków) */
function renderMeas() {
  const el = $('measBox'); if (!el) return;
  if (!measPts) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  const n = measPts.length, len = lineLen(measPts), last = n >= 2 ? bearing(measPts[n - 2], measPts[n - 1]) : null;
  const head = `<div class="row between"><b>Pomiar</b><span class="row" style="gap:6px"><button class="btn small" id="measUndo" ${n ? '' : 'disabled'}>Cofnij</button><button class="btn small" id="measClr" ${n ? '' : 'disabled'}>Wyczyść</button><button class="ibtn" id="measX" aria-label="Zamknij pomiar">✕</button></span></div>
    <div class="lyseg" role="group" aria-label="Rodzaj pomiaru"><button class="${measArea ? '' : 'on'}" data-meas="0" aria-pressed="${!measArea}">Linia</button><button class="${measArea ? 'on' : ''}" data-meas="1" aria-pressed="${measArea}">Powierzchnia</button></div>`;
  if (measArea) {
    const ha = n >= 3 ? areaHaM(measPts) : 0, per = n >= 3 ? len + distM(measPts[n - 1], measPts[0]) : 0;
    el.innerHTML = head + (n < 3 ? '<div class="t13 muted">Dotknij mapy co najmniej 3 razy — obrys zamyka się sam.</div>' : `<div class="rings" style="grid-template-columns:repeat(2,1fr)"><div><span>Powierzchnia</span><b id="measHa">${fmtArea(ha)}</b></div><div><span>Obwód</span><b>${fmtDist(per)}</b></div></div><div class="t12 muted">${n} punktów obrysu · ${(ha / 100).toLocaleString('pl-PL', { maximumFractionDigits: 2 })} km²</div>`);
  } else el.innerHTML = head + (n < 2 ? '<div class="t13 muted">Dotykaj mapy, żeby dodać punkty linii.</div>' : `<div class="rings" style="grid-template-columns:repeat(2,1fr)"><div><span>Długość</span><b>${fmtDist(len)}</b></div><div><span>Azymut ostatniego odcinka</span><b>${Math.round(last)}°</b></div></div><div id="measProf" class="t12 muted">Liczę profil wysokości…</div>`);
  el.querySelector('#measUndo').onclick = () => { measPts.pop(); updateMap(); renderMeas(); };
  el.querySelector('#measClr').onclick = () => { measPts = []; updateMap(); renderMeas(); };
  el.querySelector('#measX').onclick = () => { measPts = null; render(true); };
  el.querySelectorAll('[data-meas]').forEach((b) => (b.onclick = () => { measArea = b.dataset.meas === '1'; store.set('measArea', measArea); updateMap(); renderMeas(); }));
  if (n < 2 || measArea) return;
  const seq = ++measSeq, sm = sampleLine(measPts, 25, 200);
  Promise.all(sm.map((p) => elevAt(p.lat, p.lon))).then((ev) => {
    const box = $('measProf'); if (!box || seq !== measSeq) return;
    const st = profileStats(ev);
    if (!st) { box.textContent = 'Brak danych wysokości (potrzebny internet albo wcześniej obejrzana nakładka nachylenia w tym miejscu).'; return; }
    const W = 300, H = 70, span = Math.max(10, st.max - st.min), tot = sm[sm.length - 1].d;
    const pts = sm.map((p, i) => (ev[i] == null ? null : `${(p.d / tot * W).toFixed(1)},${(H - 4 - (ev[i] - st.min) / span * (H - 10)).toFixed(1)}`)).filter(Boolean).join(' ');
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:${H}px;display:block" role="img" aria-label="Profil wysokości"><polyline points="${pts}" fill="none" stroke="var(--acc)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>
      <div class="row between"><span>min ${Math.round(st.min)} m · maks ${Math.round(st.max)} m</span><span>↑ ${Math.round(st.up)} m · ↓ ${Math.round(st.down)} m</span></div>${st.partial ? '<div>Profil częściowy — na części linii brak danych.</div>' : ''}`;
  });
}
/* Sektory: pas wzdłuż linii (droga, potok, szlak) pocięty na odcinki dla zespołów */
function lineSide(el) {
  const polys = corridorSectors(linePts, lineW, lineSeg), ha = polys.reduce((a, q) => a + areaHaM(q), 0), len = lineLen(linePts);
  el.innerHTML = `<div class="sec">Pas wzdłuż linii</div>
    <div class="t13 muted">Dotykaj mapy wzdłuż drogi, potoku albo szlaku. Pas dzieli się na proste odcinki — każdy to osobny sektor dla zespołu.</div>
    <div class="sec">Szerokość pasa</div><div class="row" style="gap:6px;flex-wrap:wrap">${[20, 50, 100, 200, 400].map((v) => `<button class="chipsel ${lineW === v ? 'on' : ''}" data-lw="${v}">${v} m</button>`).join('')}</div>
    <div class="t12 muted">Łącznie, po połowie na każdą stronę linii.</div>
    <div class="sec">Długość odcinka do</div><div class="row" style="gap:6px;flex-wrap:wrap">${[150, 300, 500, 1000].map((v) => `<button class="chipsel ${lineSeg === v ? 'on' : ''}" data-ls="${v}">${v} m</button>`).join('')}</div>
    <div class="rings" style="grid-template-columns:repeat(3,1fr)"><div><span>Linia</span><b>${fmtDist(len)}</b></div><div><span>Sektorów</span><b>${polys.length}</b></div><div><span>Razem</span><b>${ha.toFixed(1)} ha</b></div></div>
    ${polys.length > 20 ? '<div class="t13 warn">Dużo sektorów — każdy idzie osobną ramką radiową. Rozważ dłuższe odcinki.</div>' : ''}
    <div class="row"><button class="btn grow" id="lineCancel">Anuluj</button><button class="btn acc grow" id="lineGo" ${polys.length ? '' : 'disabled'}>Utwórz ${polys.length || ''} sektorów</button></div>`;
  el.querySelectorAll('[data-lw]').forEach((b) => (b.onclick = () => { lineW = +b.dataset.lw; updateMap(); renderSide(); }));
  el.querySelectorAll('[data-ls]').forEach((b) => (b.onclick = () => { lineSeg = +b.dataset.ls; updateMap(); renderSide(); }));
  el.querySelector('#lineCancel').onclick = () => { linePts = null; render(true); };
  el.querySelector('#lineGo').onclick = () => act(async () => {
    if (!await askConfirm(A.action ? `Utworzyć ${polys.length} sektorów wzdłuż linii i wysłać je radiem?` : `Utworzyć ${polys.length} sektorów wzdłuż linii? Akcja jeszcze nie trwa — pójdą radiem po jej rozpoczęciu.`)) return;
    let no = Math.max(0, ...A.sectors.keys());
    for (const q of polys) { no++; await sendSector({ no, team: 0, points: q, cls: 2 }); }   // szybkie zadania wzdłuż linii → Q
    linePts = null; toast(A.action ? `Utworzono ${polys.length} sektorów` : `Utworzono ${polys.length} sektorów — pójdą radiem po rozpoczęciu akcji`, 3000); render(true);
  });
}
function renderSide() {
  if (dtab === 'plan') { planUi(); return; }
  if (dtab === 'teren') { terUi(); return; }
  if (dtab === 'pogoda') { wxUi(); return; }
  if (dtab === 'bsp') { bspUi(); return; }
  const el = $('side'); if (!el) return;
  if (dtab === 'cele') { celeSide(el); return; }
  if (shapeEd && (shapeEd !== selSector || dtab !== 'sektory')) shapeEd = 0;   // edycja kształtu kończy się po zmianie sektora albo widoku
  if (linePts) { lineSide(el); return; }
  if (areaPts) { splitSide(el); return; }
  const drawing = !!drawPts, s = selSector ? A.sectors.get(selSector) : null;
  if (drawPts) { const btn = $('drawBtn'); if (btn) btn.textContent = `Rysuję… ${drawPts.length}/${SEC_MAX}`; }
  if (!drawing && !s) {
    el.innerHTML = `<div class="sec">Sektory</div><div class="list">${[...A.sectors.values()].map((x) => `<button class="item" data-selsec="${x.no}"><span class="row" style="gap:10px"><span class="sq" style="background:${secCol(x.status)}"></span><b>${secName(x.no)}</b>${store.get('secTypes', {})[x.no] ? `<span class="t12" style="color:${SEC_TYPE_COL[store.get('secTypes', {})[x.no]]}">${SEC_TYPE[store.get('secTypes', {})[x.no]]}</span>` : ''}</span><span class="s">${fmtArea(areaHa(x.points))} · ${(SECTOR_STATUS[x.status] || '').toLowerCase()} · ${estTxt(sectorEst(x.points, teamSize(x.team)))}</span>${terrTags(secTerrain(x, () => renderSide()))}</button>`).join('') || '<div class="t13 muted">Brak sektorów.</div>'}</div>${A.sectors.size ? `<div class="t13 muted" id="secTotal">Razem ${A.sectors.size} sekt. · ${fmtArea([...A.sectors.values()].reduce((a, x) => a + areaHa(x.points), 0))} · przeszukane ${fmtArea([...A.sectors.values()].filter((x) => x.status === 2).reduce((a, x) => a + areaHa(x.points), 0))}</div>` : ''}${me.isCmd ? `<button class="btn small" id="splitStart">Podziel obszar na sektory…</button>` : ''}<div class="t12 muted">Czas pracy: ${splitOpt.spacing} m odstępu, ludzie z zespołu (bez zespołu ${splitOpt.people} os.), tempo z terenu i stoków.</div><div class="t13 muted">„Rysuj wielokąt” i dotknij mapy 3–5 razy. Istniejący sektor wybierzesz dotykając go na mapie.</div>
      ${planTasks().length && sariaCfg().actionId ? `<div class="sec">Zadania SARIA</div><div class="list">${planTasks().map((t) => { const n = [...A.sectors.values()].filter((x) => x.sariaTask === t.id).length; return `<div class="item" style="flex-wrap:wrap;gap:6px"><span class="col"><b>${esc(t.id)} · ${t.sensitive ? '<span class="warn">' + esc(t.name) + '</span>' : esc(t.name)}</b><span class="s">${esc(String(t.status || 'nowe').replace('_', ' '))}${t.pod_pct ? ' · POD ' + Math.round(t.pod_pct) + '%' : ''}${n ? ' · sektorów MeSAR: ' + n : ''}</span></span><span class="row" style="gap:4px">${t.kind === 'zone' && !n ? `<button class="btn small" data-srzone="${esc(t.zoneId)}">Podziel</button>` : ''}${t.kind === 'shape' && !n ? `<button class="btn small" data-srtask="${esc(t.id)}">→ sektor</button>` : ''}<select data-srst="${esc(t.id)}" style="max-width:130px"><option value="">meldunek…</option><option value="w_toku">w toku</option><option value="zakonczone">zakończone</option><option value="do_ponowienia">do ponowienia</option></select></span></div>`; }).join('')}</div>
        <div class="t12 muted">Strefę dzielisz na obszary dla zespołów („Podziel”). Raporty zespołów z tych obszarów idą do SARIA zbiorczo jako meldunek z zadania strefy (średnie pokrycie i POD) — do zatwierdzenia przez dowódcę w SARIA. Meldunek można też wysłać ręcznie z listy.</div>` : ''}
      ${planZones().length && sariaCfg().actionId ? `<div class="sec">Obszary dowódcy ze stref SARIA (bez POA)</div><div class="row" style="flex-wrap:wrap;gap:6px">${planZones().map((z) => `<button class="chipsel ${genZone === z.id ? 'on' : ''}" data-genz="${esc(z.id)}">${z.percentile}%</button>`).join('')}</div>
        <div class="row" style="gap:6px;align-items:center"><span class="t13 muted">Wycinków:</span>${[4, 6, 8, 12].map((n) => `<button class="chipsel ${genN === n ? 'on' : ''}" data-genn="${n}">${n}</button>`).join('')}</div>
        <button class="btn small acc" id="genGo" ${genZone ? '' : 'disabled'}>Utwórz sektory (podgląd na mapie)</button>
        <div class="t12 muted">Pierścień między poprzednią a wybraną strefą dzielony na wycinki od północy; każdy do ${SEC_MAX} narożników, jak w ramce SEKTOR. To obszary dowódcy: nie mają POA i nie wracają do SARIA jako zadania ani sektory — do SARIA idzie tylko zbiorczy meldunek z zadania strefy.</div>` : ''}`;
    // lista bywa odświeżana samym renderSide() (np. po ramce z radia) — wybór sektora podpinamy tutaj, inaczej klik przestaje działać
    el.querySelectorAll('[data-selsec]').forEach((b) => (b.onclick = () => { selSector = +b.dataset.selsec; edit = null; render(true); }));
    if ($('splitStart')) $('splitStart').onclick = () => { drawPts = null; linePts = null; selSector = null; areaPts = []; splitPrev = null; render(true); };
    el.querySelectorAll('[data-srzone]').forEach((b) => (b.onclick = () => { genZone = b.dataset.srzone; renderSide(); }));
    el.querySelectorAll('[data-srst]').forEach((b) => (b.onchange = () => act(async () => {
      const st = b.value; if (!st) return; const id = b.dataset.srst; b.value = '';
      const ok = await sendTaskStatus(id, { external_id: `mesar-${id}-m${Date.now().toString(36)}`, status: st, team_name: 'Dowódca MeSAR' });
      toast(ok ? `Meldunek „${st.replace('_', ' ')}” dla ${id} wysłany do SARIA (do zatwierdzenia)` : 'Nie udało się wysłać meldunku do SARIA', 3000);
    })));
    el.querySelectorAll('[data-srtask]').forEach((b) => (b.onclick = () => act(async () => {
      const t = planTasks().find((x) => x.id === b.dataset.srtask); if (!t) return;
      const pts = simplifyRing(t.geometry, SEC_MAX); if (pts.length < 3) throw new Error('Zadanie SARIA bez poprawnego kształtu');
      const no = Math.max(0, ...A.sectors.keys()) + 1;
      await sendSector({ no, team: 0, points: pts, sariaTask: t.id, sariaName: t.name });
      toast(`Sektor ${no} z zadania SARIA ${t.id}`, 2000); render(true);
    })));
    el.querySelectorAll('[data-genz]').forEach((b) => (b.onclick = () => { genZone = b.dataset.genz; renderSide(); }));
    el.querySelectorAll('[data-genn]').forEach((b) => (b.onclick = () => { genN = +b.dataset.genn; renderSide(); }));
    if (el.querySelector('#genGo')) el.querySelector('#genGo').onclick = () => act(async () => {
      const z = planZones().find((x) => x.id === genZone); if (!z) return;
      const { polys } = zoneSectors(z, genN);
      if (!await askConfirm(`Utworzyć ${polys.length} sektorów ze strefy SARIA ${z.percentile}% i wysłać je radiem?`)) return;
      let no = Math.max(0, ...A.sectors.keys());
      for (const p of polys) { no++; await sendSector({ no, team: 0, points: p, saria: z.id, sariaTask: z.task_id || undefined }); }
      genZone = null; toast(`Utworzono ${polys.length} sektorów`, 2000); render(true);
    });
    return;
  }
  const no = drawing ? Math.max(0, ...A.sectors.keys()) + 1 : s.no;
  const pts = drawing ? drawPts : (edit && edit.points) || s.points;   // 21.12.2026: liczba narożników i powierzchnia z kształtu w edycji
  if (!edit) edit = { status: drawing ? 0 : s.status, team: drawing ? 0 : s.team || 0 };
  el.innerHTML = `<div class="field"><label>Nazwa</label><input value="${secName(no)}" readonly></div>
    <div class="row"><div class="kpi grow"><span>Powierzchnia</span><b>${areaHa(pts).toLocaleString('pl-PL', { maximumFractionDigits: 1 })} ha</b></div><div class="kpi grow"><span>Punkty</span><b>${pts.length} / ${SEC_MAX}</b></div></div>${pts.length >= 3 ? segHint(areaHa(pts)) : ''}
    ${pts.length >= 3 ? (() => { const ppl = teamSize(edit.team), e = sectorEst(pts, ppl); return `<div class="kpi"><span>Szacunkowy czas przeszukania (${ppl} os. co ${splitOpt.spacing} m)</span><b>${estTxt(e)}</b>${e && e.min != null ? `<span class="t12 muted">${esc(e.main)} · śr. stok ${Math.round(e.slope)}°${e.water > 0.05 ? ' · woda/bagno ' + fmtArea(e.water) : ''}${e.known ? '' : ' · bez pokrycia terenu'}</span>` : ''}</div>`; })() : ''}
    <div class="sec">Status</div>
    <div class="grid2" style="gap:8px">${SECTOR_STATUS.map((n, i) => `<button class="statbtn ${edit.status === i ? 'on' : ''}" data-edst="${i}"><span class="sq" style="background:${secCol(i)}"></span>${n}</button>`).join('')}</div>
    <div class="sec">Przydziel</div>
    <div class="row" style="flex-wrap:wrap;gap:6px">${[...teamList().map((t) => [t.no, t.name]), [0, 'Nikt']].map(([n, nm]) => `<button class="chipsel ${edit.team === n ? 'on' : ''}" data-edteam="${n}">${esc(nm)}</button>`).join('')}</div>
    ${drawing ? '' : `<div class="sec">Kształt</div>
    ${shapeEd === no ? `<div class="t12 muted">Przeciągnij narożnik albo kropkę na środku boku (nowy narożnik). Prawy klik na narożniku — usuń. ${pts.length}/${SEC_MAX} narożników${pts.length >= SEC_MAX ? ' — limit radia, nowych nie dodasz' : ''}${edit.points ? ' · zmiana czeka na „Zapisz”' : ''}.</div><button class="btn small" id="shapeOff">Koniec edycji kształtu</button>`
      : `<button class="btn small acc" id="shapeOn">Edytuj kształt</button>${edit.points ? '<div class="t12 muted">Zmiana kształtu czeka na „Zapisz”.</div>' : ''}`}
    <div class="row" style="flex-wrap:wrap;gap:6px"><button class="btn small" data-split="ns">Podziel: zachód | wschód</button><button class="btn small" data-split="we">Podziel: północ | południe</button></div>
    ${A.sectors.size > 1 ? `<div class="t13 muted">Połącz z:</div><div class="row" style="flex-wrap:wrap;gap:6px">${[...A.sectors.values()].filter((x) => x.no !== no && x.points && x.points.length >= 3).sort((a, b) => a.no - b.no).map((x) => `<button class="chipsel" data-merge="${x.no}">${secName(x.no)}</button>`).join('')}</div>` : ''}
    <button class="btn small" id="secDel">Usuń sektor</button>`}
    <div style="flex:1"></div>
    <div class="t12 muted">Przez radio idzie maks. ${SEC_MAX} narożników.</div>
    ${drawing && pts.length >= 3 ? '<button class="btn acc" id="secFinish" style="width:100%">Zakończ rysowanie — zespół i zadanie…</button><div class="t12 muted">albo kliknij w pierwszy narożnik</div>' : ''}
    <div class="row"><button class="btn small" id="secCancel">Anuluj</button><button class="btn acc grow" id="secSend" ${pts.length < 3 ? 'disabled' : ''}>${edit.team && A.action ? 'Zapisz i wyślij do ' + esc(teamName(edit.team)) : 'Zapisz sektor'}</button></div>
    ${!A.action ? '<div class="t12 muted">Akcja jeszcze nie trwa — sektor zostaje w aplikacji (plan) i pójdzie radiem do wszystkich zaraz po rozpoczęciu akcji.</div>' : edit.team ? '' : '<div class="t12 muted">Bez zespołu: obrys pojawi się na mapach, ale nikt nie dostanie przydziału. Zespół wybierzesz później.</div>'}`;
  el.querySelectorAll('[data-edst]').forEach((b) => (b.onclick = () => { edit.status = +b.dataset.edst; renderSide(); }));
  el.querySelectorAll('[data-edteam]').forEach((b) => (b.onclick = () => { edit.team = +b.dataset.edteam; renderSide(); }));
  $('secCancel').onclick = () => { drawPts = null; selSector = null; edit = null; render(true); };
  if ($('secFinish')) $('secFinish').onclick = () => newSecSheet();
  if ($('shapeOn')) $('shapeOn').onclick = () => { shapeEd = selSector; updateMap(); renderSide(); };
  if ($('shapeOff')) $('shapeOff').onclick = () => { shapeEd = 0; updateMap(); renderSide(); };
  if ($('secDel')) $('secDel').onclick = () => act(async () => {
    if (!await askConfirm(`Usunąć ${secName(no)}? Zniknie też u zespołów.`)) return;
    await deleteSector(no); selSector = null; edit = null; toast(`Usunięto ${secName(no)}`, 2000); render(true);
  });
  el.querySelectorAll('[data-split]').forEach((b) => (b.onclick = () => act(async () => {
    const src = edit.points || s.points, parts = splitRing(src, b.dataset.split === 'ns');
    if (!parts) throw new Error('Nie da się podzielić tego kształtu');
    const no2 = Math.max(0, ...A.sectors.keys()) + 1;
    if (!await askConfirm(`Podzielić ${secName(no)} na dwa sektory? Druga część dostanie numer ${no2} (bez przydziału).`)) return;
    await sendSector({ ...s, points: parts[0] });
    await sendSector({ no: no2, team: 0, points: parts[1], status: s.status, pct: 0, saria: s.saria, sariaTask: s.sariaTask, sariaName: s.sariaName });
    edit = null; toast(`Podzielono: ${secName(no)} i ${secName(no2)}`, 2500); render(true);
  })));
  el.querySelectorAll('[data-merge]').forEach((b) => (b.onclick = () => act(async () => {
    const o = A.sectors.get(+b.dataset.merge); if (!o) return;
    if (s.sariaTask && o.sariaTask && s.sariaTask !== o.sariaTask) throw new Error('Sektory z różnych zadań SARIA — nie łączę');
    const pts = unionRings(edit.points || s.points, o.points);   // dokładny obrys obu — narożniki i kształt bez zmian (5.12.2026)
    if (!pts) throw new Error(`${secName(no)} i ${secName(o.no)} nie stykają się bokami — połączenie zmieniłoby ich kształt. Przesuń narożniki tak, żeby miały wspólny bok.`);
    if (pts.length > SEC_MAX) throw new Error(`Po połączeniu sektor miałby ${pts.length} narożników, a radio przenosi najwyżej ${SEC_MAX}. Nie łączę, żeby nie zmieniać kształtu.`);
        if (!await askConfirm(`Połączyć ${secName(no)} z ${secName(o.no)}? Powstanie jeden sektor ${secName(no)} — dokładnie obrys obu (${pts.length} narożników), a ${secName(o.no)} zniknie.`)) return;
    await sendSector({ ...s, points: pts, sariaTask: s.sariaTask || o.sariaTask, sariaName: s.sariaName || o.sariaName, saria: s.saria || o.saria });
    await deleteSector(o.no);
    edit = null; toast(`Połączono w ${secName(no)}`, 2500); render(true);
  })));
  $('secSend').onclick = () => act(async () => {
    const team = edit.team || 0, st = edit.status;
    if (drawing) { const p = drawPts.slice(0, SEC_MAX); drawPts = null; await sendSector({ no, team, points: p }); }
    else if (team !== (s.team || 0) || edit.points) await sendSector({ ...s, team, points: edit.points || s.points });
    if (st !== (drawing ? 0 : s.status)) await sectorStatus(no, st, A.sectors.get(no)?.pct || 0);
    else if (drawing && st) await sectorStatus(no, st);
    selSector = null; edit = null; toast(!A.action ? `Zapisano ${secName(no)} — pójdzie radiem po rozpoczęciu akcji` : team ? `Wysłano ${secName(no)} do ${teamName(team)}` : `Zapisano ${secName(no)} — bez zespołu`, 3000); render(true);
  });
}

/* ---------- edycja sektorów: podział linią przez środek, łączenie (obrys), ograniczenie do 5 narożników (ramka SEKTOR) ---------- */
function ringXY(pts) { const la0 = pts.reduce((a, p) => a + p.lat, 0) / pts.length, lo0 = pts.reduce((a, p) => a + p.lon, 0) / pts.length, k = Math.cos(la0 * Math.PI / 180); return { xy: pts.map((p) => [(p.lon - lo0) * 111320 * k, (p.lat - la0) * 111320]), back: ([x, y]) => ({ lat: la0 + y / 111320, lon: lo0 + x / (111320 * k) }) }; }
const ringArea = (q) => Math.abs(q.reduce((a, p, i) => { const n = q[(i + 1) % q.length]; return a + p[0] * n[1] - n[0] * p[1]; }, 0)) / 2;
/* usuwa narożniki o najmniejszym wpływie na kształt, aż zostanie max (domyślnie 5) */
function ringTo5(pts, max = SEC_MAX) {
  const out = pts.map((p) => ({ ...p }));
  while (out.length > max) {
    const { xy } = ringXY(out); let bi = 0, ba = Infinity;
    for (let i = 0; i < xy.length; i++) { const a = xy[(i + xy.length - 1) % xy.length], b = xy[i], c = xy[(i + 1) % xy.length]; const ar = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2; if (ar < ba) { ba = ar; bi = i; } }
    out.splice(bi, 1);
  }
  return out;
}
/* suma dwóch sąsiednich wielokątów bez zmiany narożników: wspólne boki znikają, reszta boków obu sektorów zostaje.
 * Narożnik jednego leżący na boku drugiego dzieli ten bok (sektory po „Podziel” mają wspólny bok z innymi punktami).
 * Usuwane są tylko punkty leżące dokładnie na prostej (nie zmieniają kształtu). null = sektory się nie stykają albo obrys się rozpada. */
function unionRings(a, b, tol = 1.0) {
  const all = [...a, ...b], la0 = all.reduce((x, p) => x + p.lat, 0) / all.length, lo0 = all.reduce((x, p) => x + p.lon, 0) / all.length, k = Math.cos(la0 * Math.PI / 180);
  const xy = (p) => [(p.lon - lo0) * 111320 * k, (p.lat - la0) * 111320];
  const A0 = a.map(xy), B0 = b.map(xy), same = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < tol;
  const onSeg = (p, s, e) => { const dx = e[0] - s[0], dy = e[1] - s[1], l = dx * dx + dy * dy; if (!l) return false; const t = ((p[0] - s[0]) * dx + (p[1] - s[1]) * dy) / l; if (t <= 0.001 || t >= 0.999) return false; return Math.hypot(s[0] + t * dx - p[0], s[1] + t * dy - p[1]) < tol; };
  const densify = (R, other) => { const out = []; for (let i = 0; i < R.length; i++) { const s0 = R[i], e0 = R[(i + 1) % R.length]; out.push(s0); const ins = other.filter((p) => onSeg(p, s0, e0)).sort((p, q) => Math.hypot(p[0] - s0[0], p[1] - s0[1]) - Math.hypot(q[0] - s0[0], q[1] - s0[1])); out.push(...ins); } return out; };
  const orient = (R) => (R.reduce((acc, p, i) => { const n = R[(i + 1) % R.length]; return acc + p[0] * n[1] - n[0] * p[1]; }, 0) < 0 ? R.slice().reverse() : R);
  const A = orient(densify(A0, B0)), B = orient(densify(B0, A0));
  const edges = (R) => R.map((p, i) => [p, R[(i + 1) % R.length]]);
  const shared = (e, E) => E.some(([s0, e0]) => same(e[0], e0) && same(e[1], s0));   // wspólny bok: w drugim wielokącie idzie w przeciwną stronę
  const keep = [...edges(A).filter((e) => !shared(e, edges(B))), ...edges(B).filter((e) => !shared(e, edges(A)))];
  if (keep.length === edges(A).length + edges(B).length) return null;   // brak wspólnego boku
  const ring = [keep[0][0]]; let cur = keep[0], used = new Set([0]);
  while (used.size < keep.length) {
    const j = keep.findIndex((e, i) => !used.has(i) && same(e[0], cur[1])); if (j < 0) return null;
    used.add(j); cur = keep[j]; if (same(cur[0], ring[0])) return null;   // obrys rozpada się na dwa (np. dziura) — nie łączę
    ring.push(cur[0]);
  }
  if (!same(cur[1], ring[0])) return null;
  const out = ring.filter((p, i) => { const pr = ring[(i + ring.length - 1) % ring.length], nx = ring[(i + 1) % ring.length]; return Math.abs((p[0] - pr[0]) * (nx[1] - pr[1]) - (nx[0] - pr[0]) * (p[1] - pr[1])) / (Math.hypot(nx[0] - pr[0], nx[1] - pr[1]) || 1) > tol * 0.5; });
  const orig = [...a, ...b];   // współrzędne oryginalnych narożników (bez zaokrągleń przeliczenia)
  return out.map((q) => { const p0 = { lat: la0 + q[1] / 111320, lon: lo0 + q[0] / (111320 * k) }; return orig.find((o) => Math.hypot((o.lat - p0.lat) * 111320, (o.lon - p0.lon) * 111320 * k) < tol) || p0; });
}
/* obrys wypukły zbioru punktów */
function hullRing(pts) {
  const { xy, back } = ringXY(pts), p = xy.map((q) => q.slice()).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return [...lo.slice(0, -1), ...up.slice(0, -1)].map(back);
}
/* podział linią przez środek ciężkości: vertical = linia północ–południe (części zachodnia i wschodnia), inaczej wschód–zachód (północna i południowa) */
function splitRing(pts, vertical) {
  const { xy, back } = ringXY(pts), ax = vertical ? 0 : 1;
  const c = xy.reduce((a, p) => a + p[ax], 0) / xy.length;
  const half = (sign) => { const out = []; for (let i = 0; i < xy.length; i++) { const a = xy[i], b = xy[(i + 1) % xy.length], da = (a[ax] - c) * sign, db = (b[ax] - c) * sign; if (da >= 0) out.push(a); if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return out; };
  const A1 = half(vertical ? -1 : 1), B1 = half(vertical ? 1 : -1);   // zachód | wschód albo północ | południe
  if (A1.length < 3 || B1.length < 3 || ringArea(A1) < 100 || ringArea(B1) < 100) return null;
  return [ringTo5(A1.map(back)), ringTo5(B1.map(back))];
}

/* ---------- dowódca: Zadania (karta zadania dla sektora + raport po powrocie) ---------- */
let taskSel = null, taskDraft = null;
const bytes = (t) => new TextEncoder().encode(t || '').length;
const timeVal = (ts) => (ts ? new Date(ts).toTimeString().slice(0, 5) : '');
function taskState(t) {
  if (!t || !t.sentAt) return ['szkic', ''];
  if (t.debrief) return [`raport ${hhmm(t.debrief.ts)} · ${t.debrief.pct}%`, 'ok'];
  if (t.due && Date.now() > t.due) return [`po czasie (${hhmm(t.due)})`, 'bad'];
  return [`w terenie${t.due ? ' · do ' + hhmm(t.due) : ''}`, 'acc'];
}
function scrZadania() {
  const secs = [...A.sectors.values()].sort((a, b) => a.no - b.no);
  if (taskSel == null || !A.sectors.has(taskSel)) taskSel = secs[0] ? secs[0].no : null;
  const s = taskSel != null ? A.sectors.get(taskSel) : null;
  const t = s ? A.tasks.get(s.no) : null;
  if (!taskDraft || taskDraft.no !== taskSel) taskDraft = s ? { no: s.no, kind: t?.kind ?? 1, prio: t?.prio ?? 2, goal: t?.goal || '', due: t?.due || null, notes: t?.notes || '' } : null;
  const d = taskDraft;
  const list = secs.map((x) => { const k = A.tasks.get(x.no), [st, cls] = taskState(k); return `<button class="item ${x.no === taskSel ? 'sel' : ''}" data-tsel="${x.no}"><span class="row" style="gap:10px;min-width:0"><span class="sq" style="background:${secCol(x.status)}"></span><span class="col"><b>${secName(x.no)}${teamsOfSec(x).length ? ' · ' + esc(teamsOfSec(x).join(', ')) : ''}</b><span class="s">${k && k.sentAt ? esc(TASK_KIND[k.kind] || '') + (k.goal ? ' · ' + esc(k.goal) : '') : 'brak karty'}</span></span></span><b class="t12 ${cls}">${st}</b></button>`; }).join('');
  let right = '<div class="t13 muted">Najpierw narysuj sektor w zakładce Sektory.</div>';
  if (s && d) {
    const assigned = s.team ? ((A.teams.get(s.team) || {}).ids || []) : [];
    const acks = t && t.sentAt ? assigned.map((i) => `<span class="${t.acks.includes(i) ? 'ok' : 'warn'}" style="font-weight:700">${esc(label(i))} ${t.acks.includes(i) ? '✓' : '…'}</span>`).join(' · ') : '';
    const db = t && t.debrief;
    const pod = db ? Math.round(db.pct * [0.8, 0.6, 0.4][db.cond || 0]) : null;
    right = `<div class="row between"><div class="t20">${secName(s.no)}</div><span class="t13 muted">${areaHa(s.points).toLocaleString('pl-PL', { maximumFractionDigits: 1 })} ha · ${esc(teamsOfSec(s).join(', ') || 'nieprzydzielony')}</span></div>
      <div class="sec">Rodzaj przeszukania</div>
      <div class="grid2" style="gap:8px">${TASK_KIND.map((n, i) => `<button class="stbtn ${d.kind === i ? 'on' : ''}" style="font-size:13px" data-tkind="${i}">${n}</button>`).join('')}</div>
      <div class="row" style="align-items:flex-end;flex-wrap:wrap">
        <div class="field"><label>Priorytet</label><div class="row" style="gap:6px">${[1, 2, 3].map((p) => `<button class="chipsel ${d.prio === p ? 'on' : ''}" data-tprio="${p}">${PRIO[p]}</button>`).join('')}</div></div>
        <div class="field"><label for="tDue">Powrót do</label><input id="tDue" type="time" value="${timeVal(d.due)}" style="width:130px"></div>
        <div class="row" style="gap:6px">${[60, 120, 180].map((m) => `<button class="chipsel" data-tdue="${m}">+${m / 60} h</button>`).join('')}</div>
      </div>
      <div class="field"><label for="tGoal">Cel zadania — idzie przez radio (<span id="tGoalN">${bytes(d.goal)}</span>/18 bajtów)</label><input id="tGoal" maxlength="40" value="${esc(d.goal)}" placeholder="np. potok i ambony, wołać"></div>
      <div class="field"><label for="tNotes">Uwagi na odprawę — tylko na wydruku karty</label><textarea id="tNotes" rows="3" placeholder="zagrożenia, punkty kontrolne, kanał, co robić po odnalezieniu">${esc(d.notes)}</textarea></div>
      ${t && t.sentAt ? `<div class="ditem" style="flex-direction:column;align-items:flex-start;gap:4px"><b>Wysłano ${hhmm(t.sentAt)}</b><span class="t13">${acks || '<span class="muted">sektor bez przydziału — nikt nie potwierdzi</span>'}</span></div>` : ''}
      ${db ? `<div class="ditem" style="flex-direction:column;align-items:stretch;gap:6px;border-color:var(--ok)"><div class="row between"><b>Raport po powrocie · ${esc(label(db.id))} ${hhmm(db.ts)}</b><b class="ok">POD ≈ ${pod}%</b></div>
        <div class="kv"><span>Przeszukane <b>${db.pct}%</b></span><span>Warunki <b>${esc((DEBRIEF_COND[db.cond] || '').toLowerCase())}</b></span><span>Znaleziska <b>${db.clues}</b></span><span>Uwagi <b>${esc(db.text || '—')}</b></span></div>
        <span class="t12 muted">POD = przeszukane % × skuteczność (dobre 0,8 · średnie 0,6 · słabe 0,4) — szacunek do decyzji o ponownym przeszukaniu.</span></div>` : ''}
      <div style="flex:1"></div>
      <div class="row"><button class="btn small" id="tPrint">Drukuj kartę</button><button class="btn small" id="tSave">Zapisz</button><button class="btn acc grow" id="tSend">${t && t.sentAt ? 'Wyślij ponownie' : 'Wyślij zadanie do zespołu'}</button></div>`;
  }
  return `${dHeader()}<div class="dgrid" style="grid-template-columns:minmax(0,1fr) minmax(0,1.4fr)">
    <div class="card"><div class="sec">Sektory i karty zadań</div><div class="list">${list || '<div class="t13 muted">Brak sektorów</div>'}</div>
      <div class="t12 muted">Karta idzie przez radio jedną ramką: rodzaj, priorytet, godzina powrotu i cel (do 18 bajtów). Zespół potwierdza odbiór, a po zakończeniu wysyła raport — status sektora ustawia się sam (≥ 90% i dobre warunki = przeszukany, inaczej do ponownego).</div></div>
    <div class="card" id="taskEd">${right}</div></div>`;
}

/* ---------- dowódca: Znaleziska (rejestr śladów i przedmiotów) ---------- */
const RATING = [['Do sprawdzenia', ''], ['Ważne', 'bad'], ['Odrzucone', 'muted']];
function fitClues() {   // tylko po wybraniu tropu — mapa nie skacze przy samym wejściu w Tropy
  if (fitClues.k === clueSel) return;
  fitClues.k = clueSel;
  const sel = clues().find((e) => clueKey(e) === clueSel);
  if (sel && sel.lat != null && map && !map.getBounds().pad(-0.15).contains([sel.lat, sel.lon])) map.setView([sel.lat, sel.lon], Math.max(map.getZoom(), 16));
}
/* Tablica tropów: jedna oś czasu dla znalezisk ratowników, zgłoszeń gości i tropów wpisanych przez dowódcę
 * (osoba widziana, świadek, nagranie z kamery, wskazanie psa). Każdy trop ma status i wiarygodność.
 * Trop dowódcy to wpis dziennika z kodem znaleziska — trafia więc do raportu, na mapę i (jeśli włączone) do skrzynki SARIA. */
const TROP_ST = [['Nowy', ''], ['Sprawdzany', 'warn'], ['Potwierdzony', 'bad'], ['Wykluczony', 'muted']];
const TROP_CRED = ['—', 'Pewna', 'Prawdopodobna', 'Niepewna'];
const TROP_KIND = { widziany: ['Osoba widziana', 0x33], swiadek: ['Świadek / informacja', 0x33], kamera: ['Nagranie z kamery', 0x36], pies: ['Wskazanie psa', 0x34], inne: ['Inny trop', 0x36] };
const DIRS = [['—', null], ['N', 0], ['NE', 45], ['E', 90], ['SE', 135], ['S', 180], ['SW', 225], ['W', 270], ['NW', 315]];
const tropSt = (m) => (m.st != null ? m.st : m.rating === 1 ? 2 : m.rating === 2 ? 3 : 0);
function tropSheet(at) {
  const f = { kind: 'widziany', dir: null, text: '', src: '', time: new Date().toTimeString().slice(0, 5) };
  openSheet('', (el, close) => {
    const box = el.querySelector('.sheetbox');
    const keep = () => { for (const k of ['text', 'src', 'time']) { const i = box.querySelector('#tr_' + k); if (i) f[k] = i.value; } };
    const draw = () => {
      box.innerHTML = `<div class="row between"><div class="t17">Nowy trop</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
        <div class="t13 muted">${ll(at.lat, at.lon)}</div>
        <div class="sec">Rodzaj</div><div class="row" style="flex-wrap:wrap;gap:6px">${Object.entries(TROP_KIND).map(([k, v]) => `<button class="chipsel ${f.kind === k ? 'on' : ''}" data-tk="${k}">${v[0]}</button>`).join('')}</div>
        <div class="row" style="gap:10px"><label class="col" style="width:130px"><span class="t12 muted">Godzina zdarzenia</span><input id="tr_time" type="time" value="${esc(f.time)}"></label>
          <label class="col grow"><span class="t12 muted">Kto zgłosił (bez nazwiska, np. „sąsiadka”, „patrol Policji”)</span><input id="tr_src" maxlength="40" value="${esc(f.src)}"></label></div>
        <label class="col"><span class="t12 muted">Opis</span><input id="tr_text" maxlength="120" value="${esc(f.text)}" placeholder="np. szedł w stronę lasu, szara kurtka"></label>
        ${f.kind === 'widziany' ? `<div class="sec">Kierunek ruchu</div><div class="row" style="flex-wrap:wrap;gap:6px">${DIRS.map(([n, d]) => `<button class="chipsel ${f.dir === d ? 'on' : ''}" data-td="${d}">${n}</button>`).join('')}</div>` : ''}
        <button class="btn acc" id="trSave">Zapisz trop</button>
        <div class="t12 muted">Godzina zdarzenia ustawia trop na osi czasu (nie godzina wpisania).${sariaOn() && sariaCfg().auto ? ' Trop trafi też do skrzynki SARIA „do zatwierdzenia”.' : ''}</div>`;
      box.querySelector('[data-x]').onclick = close;
      box.querySelectorAll('[data-tk]').forEach((b) => (b.onclick = () => { keep(); f.kind = b.dataset.tk; draw(); }));
      box.querySelectorAll('[data-td]').forEach((b) => (b.onclick = () => { keep(); f.dir = b.dataset.td === 'null' ? null : +b.dataset.td; draw(); }));
      box.querySelector('#trSave').onclick = () => {
        keep();
        const [hh, mm] = (f.time || '').split(':').map(Number); const d = new Date(); if (!isNaN(hh)) { d.setHours(hh, mm || 0, 0, 0); if (d.getTime() > Date.now() + 60000) d.setDate(d.getDate() - 1); }
        const K = TROP_KIND[f.kind], dirName = (DIRS.find((x) => x[1] === f.dir) || [])[0];
        const text = [K[0], f.text.trim(), f.kind === 'widziany' && f.dir != null ? 'kierunek ' + dirName : '', f.src.trim() ? 'zgł.: ' + f.src.trim() : ''].filter(Boolean).join(' · ');
        const seq = 60000 + Math.floor(Math.random() * 5000);
        addLog({ id: 0, seq, kind: 'trop', code: K[1], ts: d.getTime(), lat: at.lat, lon: at.lon, text, trop: { kind: f.kind, dir: f.dir, src: f.src.trim(), entered: Date.now() } });
        clueSel = '0:' + seq; close(); render(true);
      };
    };
    draw();
  });
}
function scrZnaleziska() {
  const numOf = new Map(clues().map((e, i) => [clueKey(e), i + 1]));   // numery jak na mapie (kolejność zgłoszenia)
  const list = clues().slice().sort((a, b) => b.ts - a.ts);              // oś czasu: najnowsze zdarzenie na górze
  warmPhotos(list.map(clueKey)).then(() => { if (dtab === 'znaleziska' && list.some((e) => hasPhoto(clueKey(e)) && !document.querySelector(`[data-ph="${clueKey(e)}"] img`))) render(true); });
  const items = list.map((e) => {
    const k = clueKey(e), meta = A.clueMeta[k] || {}, found = e.code === REPORT.FOUND, st = tropSt(meta), sel = k === clueSel;
    const dist = (wyw.lkp && e.lat != null ? fmtDist(distBearing(wyw.lkp, e).dist) + ' od LKP' : '') + (found && e.state ? ' · stan: ' + FOUND_STATE[e.state] : '');
    const ph = hasPhoto(k) ? `<span data-ph="${k}"><img class="thumb" src="${photoSync(k)}" alt="Zdjęcie znaleziska" data-big="${k}"></span>` : e.photo ? '<span class="t12 muted">zdjęcie w drodze…</span>' : '';
    const who = e.trop ? 'dowódca' + (e.trop.src ? ' (' + e.trop.src + ')' : '') : label(e.id);
    return `<div class="ditem ${found ? 'sos' : sel ? 'sel' : ''}" style="flex-direction:column;align-items:stretch;gap:6px${st === 3 ? ';opacity:.6' : ''}">
      <div class="row between" style="gap:10px"><button class="row" style="gap:10px;background:none;border:0;color:inherit;padding:0;text-align:left;min-width:0" data-csel="${k}"><span class="num ${st === 2 ? 'bad' : ''}">${found ? '!' : numOf.get(k)}</span><span class="col"><b>${esc(e.text)}</b><span class="s">${hhmm(e.ts)} · ${esc(who)}${e.sector ? ' · ' + secName(e.sector) : ''}${dist ? ' · ' + dist : ''}</span>
        ${found ? '' : `<span class="s"><b class="${TROP_ST[st][1]}">${TROP_ST[st][0]}</b>${meta.cred ? ' · wiarygodność: ' + TROP_CRED[meta.cred].toLowerCase() : ''}</span>`}</span></button>${ph}</div>
      ${found || !sel ? '' : `<div class="row" style="gap:6px;flex-wrap:wrap">${TROP_ST.map(([n], r) => `<button class="chipsel ${st === r ? 'on' : ''}" data-rate="${k}:${r}">${n}</button>`).join('')}</div>
        <div class="row" style="gap:6px;flex-wrap:wrap"><span class="t12 muted" style="align-self:center">Wiarygodność:</span>${TROP_CRED.slice(1).map((n, r) => `<button class="chipsel ${meta.cred === r + 1 ? 'on' : ''}" data-cred="${k}:${r + 1}">${n}</button>`).join('')}</div>
        ${e.lat != null ? `<div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn small" data-tlkp="${k}">Ustaw jako ostatnie znane miejsce</button><button class="btn small" data-tpt="${k}">Punkt dla zespołów</button></div>` : ''}`}
      ${sel ? `<div class="row" style="justify-content:flex-end"><button class="btn small" data-tdel="${k}" style="color:var(--red)">Usuń trop</button></div>` : ''}</div>`;
  }).join('');
  const cnt = (n) => list.filter((e) => e.code !== REPORT.FOUND && tropSt(A.clueMeta[clueKey(e)] || {}) === n).length;
  return `${dHeader()}<div class="${onemapCls()}">${rail()}
    <div class="dmap"><div id="map" class="map"></div>${mapTools()}
      <div class="rt" style="position:absolute;right:12px;top:12px;z-index:601;display:flex;flex-direction:column;gap:8px;align-items:flex-end"><button class="ibtn" data-layers aria-label="Warstwy mapy">${svg(IC.layers)}</button><button class="btn small ${tropMode ? 'on' : ''}" id="tropBtn" style="background:var(--surf)">${tropMode ? 'Dotknij mapy…' : '+ Trop'}</button></div></div>
    <div class="dcol r pl" style="width:380px"><div class="row between"><div class="sec">Tropy · ${list.length}</div>${visChk('tropy')}</div><div class="row between"><span class="t12 muted">nowe ${cnt(0)} · sprawdzane ${cnt(1)} · potwierdzone ${cnt(2)}</span></div>
      <div class="list">${items || '<div class="t13 muted">Brak tropów. Ratownicy zgłaszają znaleziska przyciskiem „Znalezisko” na mapie albo „Znalezisko…” w Meldunkach. Informacje od świadków, z kamer i od przewodnika psa dodajesz przyciskiem „+ Trop” na mapie.</div>'}</div>
      <div style="flex:1"></div>
      <div class="t12 muted">Oś czasu: najnowsze zdarzenie na górze, numery jak na mapie. Dotknij tropu, żeby ustawić status i wiarygodność. Różowa linia łączy miejsca, gdzie osobę widziano. Znaleziska ratowników idą radiem; zdjęcia tylko przez internet.</div>
      <div class="row"><button class="btn grow" data-report ${A.action ? '' : 'disabled'}>Raport + GPX</button></div></div></div>`;
}

/* ---------- dowódca: Pokrycie (szacunek ze śladów) ---------- */
let covR = store.get('covR', 15), covT = store.get('covT', 0);
function coverage(s) {
  if (!s.points || s.points.length < 3) return 0;
  const lat0 = s.points[0].lat * Math.PI / 180, k = 111320, kx = k * Math.cos(lat0);
  const P = s.points.map((p) => [p.lon * kx, p.lat * k]);
  const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const step = Math.max(covR / 1.5, Math.sqrt(((x1 - x0) * (y1 - y0)) / 2500));
  const since = covT ? Date.now() - covT * 3600e3 : 0;
  const segs = [];
  for (const m of A.members.values()) { if (!m.id) continue; const t = m.track.filter((x) => x[2] >= since); for (let i = 1; i < t.length; i++) segs.push([t[i - 1][1] * kx, t[i - 1][0] * k, t[i][1] * kx, t[i][0] * k]); }
  const inPoly = (x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  const near = (x, y) => segs.some(([ax, ay, bx, by]) => { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy; let t = l ? ((x - ax) * dx + (y - ay) * dy) / l : 0; t = Math.max(0, Math.min(1, t)); const ex = ax + t * dx - x, ey = ay + t * dy - y; return ex * ex + ey * ey <= covR * covR; });
  let n = 0, c = 0;
  for (let x = x0 + step / 2; x < x1; x += step) for (let y = y0 + step / 2; y < y1; y += step) if (inPoly(x, y)) { n++; if (near(x, y)) c++; }
  return n ? Math.round((c / n) * 100) : 0;
}
function drawCovTracks() {   // bufor pokrycia: pas o szerokości 2 × promień wykrywania, kolor zespołu 16% — luki między przejściami widać od razu
  const since = covT ? Date.now() - covT * 3600e3 : 0;
  const mpp = map ? 40075016 * Math.cos(map.getCenter().lat * Math.PI / 180) / 2 ** (map.getZoom() + 8) : 1;
  for (const m of A.members.values()) {
    if (!m.id) continue;
    const ll = m.track.filter((x) => x[2] >= since).map((x) => [x[0], x[1]]);
    if (ll.length < 2) continue;
    L.polyline(ll, { color: kindCol(kindOf(m.id)), weight: Math.max(4, (2 * covR) / mpp), opacity: me.isCmd && cssv('--bg') === '#000' ? 0.22 : 0.3, lineCap: 'round', lineJoin: 'round', interactive: false }).addTo(layers);
  }
}
function scrPokrycie() {
  const secs = [...A.sectors.values()].map((s) => ({ s, pct: coverage(s) }));
  return `${dHeader()}<div class="${onemapCls()}">${rail()}
    <div class="dmap"><div id="map" class="map"></div>${mapTools()}${layersBtn()}<div class="bl legend"><span class="row" style="gap:6px"><span class="sq" style="background:var(--ok)"></span>pokryte</span><span class="row" style="gap:6px"><span style="width:14px;height:2px;background:var(--acc)"></span>ślad</span></div></div>
    <div class="dcol r pl" style="width:330px">
      <div class="row between"><div class="sec">Pokrycie</div>${visChk('pokrycie')}</div>
      <div class="sec">Promień wykrywania</div>
      <div class="t13">${covR} m (las gęsty: mniej, łąka: więcej)</div>
      <input type="range" id="covR" min="5" max="50" step="5" value="${covR}">
      <div class="sec">Zakres czasu</div>
      <div class="row">${[[1, '1 h'], [3, '3 h'], [0, 'cała akcja']].map(([v, n]) => `<button class="btn small grow ${covT === v ? 'on' : ''}" data-covt="${v}">${n}</button>`).join('')}</div>
      <div class="sec">Sektory</div>
      <div class="list">${secs.map(({ s, pct }) => `<div class="ditem" style="flex-direction:column;align-items:stretch;gap:8px"><div class="row between"><b>${secName(s.no)}</b><b style="color:${pct >= rules().covDone ? 'var(--ok-t)' : pct >= 50 ? 'var(--acc)' : 'var(--warn)'}">${pct}%${pct >= rules().covDone ? ' · pokryty' : ''}</b></div><div class="bar"><div style="width:${pct}%;background:${pct >= rules().covDone ? 'var(--ok)' : pct >= 50 ? 'var(--acc)' : 'var(--warn)'}"></div></div><span class="s">${(SECTOR_STATUS[s.status] || '').toLowerCase()}</span></div>`).join('') || '<div class="t13 muted">Brak sektorów</div>'}</div>
      <div style="flex:1"></div>
      <div class="t12 muted">Szacunek z punktów pozycji, które doszły przez radio (co ${A.action ? A.action.interval : 60} s). Gęsty ślad z telefonów dojdzie po powrocie do bazy.</div>
      <div class="row"><button class="btn grow" data-report ${A.action ? '' : 'disabled'}>Raport + GPX</button><button class="btn grow" id="endBtn" ${A.action ? '' : 'disabled'}>Zakończ akcję</button></div>
    </div></div>`;
}
/* ---------- dowódca: Warunki (IMGW, słońce) ---------- */
function wxPoint() { return A.action ? { lat: A.action.baseLat, lon: A.action.baseLon } : wyw.lkp || (pos.lat != null ? { lat: pos.lat, lon: pos.lon } : null); }
const nf1 = (v, d = 1) => (v == null ? '—' : v.toLocaleString('pl-PL', { maximumFractionDigits: d }).replace('-', '−'));
/* więcej o podłączonym radiu (USB albo Bluetooth): urządzenie, firmware, napięcie, czas pracy, ostatni pakiet, liczniki — z ramek SELF_INFO, DEVICE_INFO i STATS */
function radioMore() {
  if (!S.connected) return '';
  const kv = (k, v, cls = '') => `<div><span>${k}</span><b class="${cls}">${v}</b></div>`;
  const d = S.dev || {}, sf = S.self || {}, co = C.core, ra = C.radio, pk = C.packets, nf = (x) => x.toLocaleString('pl-PL');
  const up = (s) => (s >= 86400 ? Math.floor(s / 86400) + ' d ' : '') + Math.floor((s % 86400) / 3600) + ' h ' + Math.floor((s % 3600) / 60) + ' min';
  const air = (s) => (s >= 3600 ? Math.floor(s / 3600) + ' h ' : '') + Math.floor((s % 3600) / 60) + ' min ' + (s % 60) + ' s';
  const usb = ble.device && ble.device.id === 'usb';
  return [
    kv('Rodzaj połączenia', ble.device && ble.device.zdalna ? 'radio bazy przez internet' : ble.device && ble.device.baza ? 'przez serwer bazy' : usb ? 'USB (kabel)' : 'Bluetooth'),
    kv('Urządzenie', d.model ? esc(d.model) : '—'),
    kv('Firmware', d.version ? esc(d.version) + (d.build ? ' · ' + esc(d.build) : '') : '—'),
    kv('Nazwa w sieci', sf.name ? esc(sf.name) : '—'),
    kv('Klucz publiczny', sf.pubKey ? sf.pubKey.slice(0, 12).toUpperCase() + '…' : '—'),
    kv('Napięcie baterii', S.battMv ? (S.battMv / 1000).toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' V' : '—'),
    kv('Czas pracy radia', co ? up(co.uptime) : '—'),
    kv('Kolejka nadawania', co ? String(co.queue) : '—', co && co.queue > 8 ? 'warn' : ''),
    kv('Błędy radia', co ? (co.errFlags ? 'flagi 0x' + co.errFlags.toString(16).toUpperCase() : 'brak') : '—', co && co.errFlags ? 'warn' : ''),
    kv('Ostatni pakiet', ra ? `RSSI ${String(ra.lastRssi).replace('-', '−')} dBm · SNR ${fmtDb(ra.lastSnr)} dB` : '—'),
    kv('Nadawanie łącznie', ra ? air(ra.txAir) : '—'),
    kv('Odbiór łącznie', ra ? air(ra.rxAir) : '—'),
    kv('Pakiety odebrane', pk ? nf(pk.recv) + (pk.recvErr ? ' · błędne ' + nf(pk.recvErr) : '') : '—', pk && pk.recvErr > pk.recv / 10 ? 'warn' : ''),
    kv('Pakiety wysłane', pk ? nf(pk.sent) + (pk.sentFlood != null ? ` (flood ${nf(pk.sentFlood)} · direct ${nf(pk.sentDirect)})` : '') : '—'),
    kv('Kontakty · kanały', d.maxContacts ? `do ${d.maxContacts} · do ${d.maxChannels}` : '—'),
    kv('Pozycja radia', sf.hasPos ? ll(sf.lat, sf.lon) : 'brak'),
  ].join('');
}
/* ---------- dowódca: Łączność (LoRa / MeshCore) — tylko dla dowódcy, nie idzie na ekrany sztabowe ---------- */
/* ping radia ratownika (5.12.2026): odpowiada samo radio (firmware 0.8.0) — wynik w tabeli Łączność */
/* 21.12.2026: co słyszy przekaźnik bazy (advert / ramka bezpośrednio) — ms od ostatniego usłyszenia radia o numerze nr; Infinity, gdy nie słyszał */
function rptHeardAgo(nr) {
  const p = BZ.stan && BZ.stan.rpt; if (!p || !p.slyszy) return Infinity;
  const h = p.slyszy.find((x) => x.nr === nr); if (!h) return Infinity;
  const lag = Math.max(0, Math.round((Date.now() - BZ.at + BZ.wiek) / 1000) + (BZ.stan.czas - (p.odczyt || BZ.stan.czas)));
  return (h.wiek + lag) * 1000;
}
/* radio żyje u przekaźnika, a jego ramki SAR nie dochodzą do aplikacji — wspólny opis dla pingu i tabeli */
const ALIVE_TIP = 'Przekaźnik bazy słyszy advert tego radia, ale ramki kanału akcji (PONG, pozycja, status) od niego nie dochodzą do bazy. Najczęściej radio nie ma kanału akcji albo akcji (np. po wgraniu firmware) — połącz je z telefonem i dołącz do akcji albo zresetuj.';
function pingCell(m) {
  const p = m.ping, btn = `<button class="btn small" data-ping="${m.id}" ${A.action && S.connected ? '' : 'disabled'}>Ping</button>`;
  if (!p) return btn;
  if (p.state === 'wait') return '<span class="muted">czekam…</span>';
  const ago = ' · ' + shortAgo(Date.now() - p.at) + ' temu';
  if (p.state === 'ok') return `${btn} <span class="ok" title="SNR: radio ratownika słyszało ping / dowódca słyszy odpowiedź">✓ ${(p.rtt / 1000).toLocaleString('pl-PL', { maximumFractionDigits: 1 })} s · ${p.snrUp != null ? fmtDb(p.snrUp) : '—'}/${p.snrDown != null ? fmtDb(p.snrDown) : '—'} dB${p.hops != null ? ' · ' + hopTxt(p.hops) : ''}${p.preset === 1 ? ' · SF9' : p.preset === 0 ? ' · SF6' : ''}${ago}</span>`;
  if (p.state === 'err') return `${btn} <span class="bad">${esc(p.err || 'błąd')}</span>`;
  const ra = rptHeardAgo(m.id);
  if (ra < Date.now() - p.at + 120e3) return `${btn} <span class="warn" title="${esc(ALIVE_TIP)}">brak PONG${ago} · radio nadaje (przekaźnik słyszy je ${shortAgo(ra)} temu), ramki akcji nie dochodzą</span>`;
  return `${btn} <span class="bad" title="Radio nie odpowiedziało — poza zasięgiem, wyłączone albo firmware starszy niż 0.8.0">brak odpowiedzi radiem${ago}</span>`;
}
/* ping radiów LoRa bez akcji (Łączność): kto w zasięgu odpowiada */
function pingRadiaBox() {
  const n = Date.now(), run = PINGR.until > n, rs = [...PINGR.res.entries()].sort((a, b) => a[0] - b[0]);
  const on = [...PINGR.on.entries()].sort((a, b) => b[1].at - a[1].at);
  const onTxt = on.length ? `<div class="t13" style="margin:6px 0"><b>Zgłosiły się po włączeniu:</b> ${on.map(([id, r]) => `<span style="white-space:nowrap;margin-right:14px"><b>${id}</b> ${esc(label(id))} · ${hhmm(r.at)} · <span class="${snrClass(r.snrDown)}">↓ ${fmtDb(r.snrDown)} dB</span>${r.hops ? ' · ' + r.hops + ' skok.' : ' · bezpośr.'}${r.bat != null ? ' · ' + batTxt(r.bat) : ''}</span>`).join('')}</div>` : '';
  if (!PINGR.nonce) return onTxt;
  return `${onTxt}<div class="t13" style="margin:6px 0"><b>Ping radiów${run ? ' — czekam na odpowiedzi (' + Math.ceil((PINGR.until - n) / 1000) + ' s)' : ' ' + hhmm(PINGR.at)}:</b> ${PINGR.err ? `<span class="bad">${esc(PINGR.err)}</span>` : rs.length ? rs.map(([id, r]) => `<span style="white-space:nowrap;margin-right:14px"><b>${id}</b> ${esc(label(id))} · <span class="${snrClass(r.snrDown)}">↓ ${fmtDb(r.snrDown)} dB</span> <span class="${snrClass(r.snrUp)}">↑ ${fmtDb(r.snrUp)} dB</span>${r.hops ? ' · ' + r.hops + ' skok.' : ' · bezpośr.'}${r.bat != null ? ' · ' + batTxt(r.bat) : ''}</span>`).join('') : run ? '<span class="muted">jeszcze nikt</span>' : (() => { const al = membersList().filter((m) => m.id && rptHeardAgo(m.id) < n - PINGR.at + 120e3); return al.length ? `<span class="warn" title="${esc(ALIVE_TIP)}">żadne radio nie odpowiedziało PONG — przekaźnik słyszy jednak: ${al.map((m) => `<b>${m.id}</b> ${esc(label(m.id))} (${shortAgo(rptHeardAgo(m.id))} temu)`).join(', ')}; ich ramki akcji nie dochodzą</span>` : '<span class="warn">żadne radio nie odpowiedziało</span>'; })()}</div>`;
}
const pingRadiaBtn = () => `<button class="btn small acc" id="pingRadia" ${S.connected && !(PINGR.until > Date.now()) ? '' : 'disabled'} title="Odpowiada samo radio — bez akcji i bez potwierdzania przez ratownika">Ping radiów LoRa</button>`;
function scrLacznosc() {
  const sf = S.self || {}, n = Date.now(), air = myAirPct(), cfg = channelCfg();
  const ms = membersList().filter((m) => m.id), heard = (m) => (m.heard ? n - m.heard : Infinity);
  const ok = ms.filter((m) => heard(m) < 3 * 60e3).length, mid = ms.filter((m) => heard(m) >= 3 * 60e3 && heard(m) < 10 * 60e3).length, bad = ms.length - ok - mid;
  const mhz = sf.freqKhz ? sf.freqKhz / 1000 : null, tenPct = mhz && mhz >= 869.4 && mhz <= 869.65;
  const rows = [...ms].sort((a, b) => heard(b) - heard(a)).map((m) => {
    const h = heard(m), cls = m.sos ? 'bad' : h > 10 * 60e3 ? 'bad' : h > 3 * 60e3 ? 'warn' : 'ok', t = teamOf(m.id);
    return `<tr><td><b>${m.id}</b></td><td>${esc(label(m.id))}</td><td>${t ? esc(teamName(t)) : '<span class="muted">—</span>'}</td><td class="${cls}" style="font-weight:700">${m.sos ? 'SOS · ' : ''}${m.heard ? shortAgo(h) + ' temu' : 'nie słyszany'}${(() => { const ra = rptHeardAgo(m.id); return ra < h - 60e3 && ra < 10 * 60e3 ? `<div class="t12 warn" style="font-weight:400" title="${esc(ALIVE_TIP)}">przekaźnik słyszy radio ${shortAgo(ra)} temu — ramki akcji nie dochodzą</div>` : ''; })()}</td><td>${m.hops == null ? '—' : m.hops === 0 ? 'bezpośr.' : m.hops}</td><td class="${snrClass(m.snr)}">${m.snr == null ? '—' : fmtDb(m.snr) + ' dB'}</td><td>${batTxt(m.bat)}</td><td>${m.sector ? secName(m.sector) : '—'}</td><td style="white-space:nowrap">${pingCell(m)}</td></tr>`;
  }).join('');
  const kv = (k, v, cls = '') => `<div><span>${k}</span><b class="${cls}">${v}</b></div>`;
  if (BZ.stan && me.isCmd) {   // 20.12.2026: companion i przekaźnik wpięte w serwer bazy — u dowódcy same informacje, zarządzanie w panelu serwera bazy
    const c = BZ.stan.companion, p = BZ.stan.rpt, t = p.stat || {}, g = p.gps, lag = Math.max(0, Math.round((n - BZ.at + BZ.wiek) / 1000) + (BZ.stan.czas - (p.odczyt || BZ.stan.czas)));
    const wiek = (w) => shortAgo((w + lag) * 1000) + ' temu';
    const hrows = (p.slyszy || []).slice().sort((a, b) => a.wiek - b.wiek).map((h) => `<tr><td><b>${esc(h.nr === 0 ? 'Baza (companion)' : h.nr != null && h.nr !== 255 ? label(h.nr) : h.nazwa)}${h.nr != null && h.nr !== 255 && !/^nr \d+$/.test(h.nazwa) ? ' <span class="muted">' + esc(h.nazwa) + '</span>' : ''}${h.klucz ? ' <span class="muted t12">' + esc(h.klucz) + '</span>' : ''}</b></td><td>${h.nr == null ? '—' : h.nr === 0 ? '0 · dowódca' : h.nr}</td><td class="${snrClass(h.snr)}" style="font-weight:700">${fmtDb(h.snr)} dB</td><td>${String(h.rssi).replace('-', '−')} dBm</td><td class="${h.wiek + lag > 600 ? 'bad' : h.wiek + lag > 180 ? 'warn' : 'ok'}">${wiek(h.wiek)}</td></tr>`).join('');
    const ns = (p.sasiedzi || '').split('\n').map((l) => l.trim().split(':')).filter((a) => a.length >= 3);
    return `${dHeader()}<div class="dgrid c3" style="grid-template-rows:auto minmax(0,1fr)">
    <div class="card"><div class="sec">Companion bazy · na serwerze</div>
      <div class="rings" style="grid-template-columns:repeat(2,1fr)">${BZ.zdalny ? kv('Połączenie', !c.jest ? 'brak radia w serwerze' : ble.device && ble.device.zdalna && S.connected ? 'przez internet · ' + esc(radioName()) : S.connected ? 'własne radio · ' + esc(radioName()) : 'łączę przez internet…', c.jest && S.connected ? 'ok' : c.jest ? 'warn' : 'bad') : kv('Połączenie', !c.jest ? (c.wstrzymany ? 'wgrywanie firmware' : 'brak radia w serwerze') : S.connected ? 'przez serwer · ' + esc(radioName()) : 'łączę…', c.jest && S.connected ? 'ok' : c.jest ? 'warn' : 'bad')}${kv('Urządzeń dowódcy na radiu', String(c.klienci || 0))}
        ${kv('Częstotliwość', mhz ? mhz.toLocaleString('pl-PL', { maximumFractionDigits: 3 }) + ' MHz' : c.freq ? esc(c.freq) + ' MHz' : '—')}${kv('SF · pasmo · CR', sf.sf ? `SF${sf.sf} · ${(sf.bwHz / 1000).toLocaleString('pl-PL')} kHz · 4/${sf.cr}` : c.sf ? `SF${esc(c.sf)} · ${esc(c.bw)} kHz` : '—')}
        ${kv('Moc nadawania', sf.txPower != null ? sf.txPower + ' dBm' : c.moc ? esc(c.moc) : '—')}${kv('Firmware', c.fw_mesar ? 'MeSAR ' + esc(c.fw_mesar) : c.wersja ? esc(c.wersja) : '—')}
        ${kv('Kanał akcji', cfg.name ? esc(cfg.name) + (S.channelOk ? '' : ' · nieustawiony w radiu') : 'brak', cfg.name && S.channelOk ? 'ok' : 'warn')}${sigOn() ? kv('Podpis dowództwa', hasCmdKey() ? 'jest — AKCJA i zatwierdzenia podpisane' : 'brak klucza — zaloguj się z internetem', hasCmdKey() ? 'ok' : 'bad') : ''}
        ${kv('Ostatnia ramka', S.lastRx ? shortAgo(n - S.lastRx) + ' temu' : '—')}${kv('Szum', C.noise != null ? String(C.noise).replace('-', '−') + ' dBm' : '—')}</div>
      ${c.jest ? '' : `<div class="t13 warn">${esc(c.blad || 'Serwer nie widzi companiona na USB.')} Sprawdź w panelu serwera bazy.</div>`}
      ${BZ.zdalny ? `<div class="t12 ${BZ.wiek > 120e3 ? 'warn' : 'muted'}">Podgląd przez internet: stan z serwera bazy sprzed ${shortAgo(BZ.wiek + (n - BZ.at))}.${ble.device && ble.device.zdalna && S.connected ? ' To urządzenie nadaje i odbiera radiem bazy przez internet (opóźnienie ok. 1–2 s).' : S.connected ? ' To urządzenie ma własne radio.' : ''}</div>` : ''}</div>
    <div class="card"><div class="sec">Przekaźnik bazy · na serwerze</div>
      ${p.jest ? `<div class="rings" style="grid-template-columns:repeat(2,1fr)">${kv('Nazwa', esc(p.nazwa || '—'))}${kv('Firmware', p.fw_mesar ? 'MeSAR ' + esc(p.fw_mesar) : esc(p.wersja || '—'))}
        ${kv('Radio', p.freq ? `${esc(p.freq)} MHz · SF${esc(p.sf)}` : '—', p.sf && String(p.sf) !== '6' ? 'warn' : '')}${kv('Moc', esc(p.moc || '—'))}
        ${kv('GPS bazy', g ? (g.fix ? `${g.lat.toFixed(5)}, ${g.lon.toFixed(5)} · ${g.sat} sat.` : `szuka satelitów (${g.sat || 0})`) : 'brak modułu', g && g.fix ? 'ok' : g ? 'warn' : '')}${kv('Zegar radia', esc(p.zegar || '—'))}
        ${kv('Szum tła', t.noise_floor != null ? String(t.noise_floor).replace('-', '−') + ' dBm' : '—')}${kv('Ostatni pakiet', t.last_rssi != null ? `RSSI ${String(t.last_rssi).replace('-', '−')} dBm · SNR ${fmtDb(t.last_snr)} dB` : '—')}
        ${kv('Odebrane / wysłane', t.recv != null ? `${t.recv} / ${t.sent}` : '—')}${kv('Słyszy bezpośrednio', `${(p.slyszy || []).length} radi${(p.slyszy || []).length === 1 ? 'o' : 'a'} · ${ns.length} przekaźn.`)}</div>
        ${p.sar ? `<div class="t12 muted">MeSAR: ${esc(p.sar)}</div>` : ''}${p.blad ? `<div class="t13 warn">${esc(p.blad)}</div>` : ''}` : `<div class="t13 warn">${esc(p.blad || 'Serwer nie widzi przekaźnika na USB.')}</div>`}
      <div class="t12 muted">Nazwa, advert, discovery, restart, zegar i firmware obu radiów: panel serwera bazy.</div></div>
    <div class="card"><div class="sec">Eter, internet i puls</div>
      <div class="rings" style="grid-template-columns:repeat(3,1fr)">${kv('do 3 min', String(ok), 'ok')}${kv('3–10 min', String(mid), mid ? 'warn' : '')}${kv('ponad 10 min', String(bad), bad ? 'bad' : '')}</div>
      <div><div class="row between t13"><span>Nadawanie dowódcy · ostatnia godzina</span><b class="${air > 8 ? 'bad' : air > 5 ? 'warn' : ''}">${air.toLocaleString('pl-PL', { maximumFractionDigits: 1 })}%</b></div><div class="bar"><div style="width:${Math.min(100, air * 10)}%;background:${air > 8 ? 'var(--red)' : air > 5 ? 'var(--warn)' : 'var(--ok)'}"></div></div></div>
      <div class="rings" style="grid-template-columns:repeat(2,1fr)">${kv('Internet akcji', { on: 'połączony', connecting: 'łączę', off: 'wyłączony', offline: 'brak sieci' }[NS.state] || NS.state, NS.state === 'on' ? 'ok' : 'warn')}${kv('Urządzeń w pokoju', NS.state === 'on' ? String(NS.peers) : '—')}</div>
      <div class="row between t13" style="align-items:center"><span>Puls bazy przez radio co</span><span class="row" style="gap:6px">${BEAT_OPTS.map((v) => `<button class="btn small ${beatMin() === v ? 'acc' : ''}" data-beat="${v}">${v} min</button>`).join('')}</span></div>
      ${sigOn() ? `<label class="row between t13" style="align-items:center"><span>Zgodność z radiami przed 0.15.0 <span class="muted">(AKCJA także bez podpisu)</span></span><input type="checkbox" id="sigCompat" ${sigCompat() ? 'checked' : ''}></label>` : ''}</div>
    <div class="card" style="min-height:0;display:flex;flex-direction:column"><div class="sec">Przekaźnik słyszy bezpośrednio · ${(p.slyszy || []).length}</div>
      <div style="overflow:auto;min-height:0;flex:1"><table class="tbl"><tr><th>Radio</th><th>Nr</th><th>SNR</th><th>RSSI</th><th>Ostatnio</th></tr>${hrows || `<tr><td colspan="5" class="muted">${p.jest ? 'Przekaźnik nie słyszał jeszcze bezpośrednio żadnego radia z kanału akcji.' : 'Brak danych z przekaźnika.'}</td></tr>`}
      ${ns.map((a) => `<tr><td><b>${esc(a[0])}</b> <span class="muted">przekaźnik</span></td><td>—</td><td class="${snrClass(+a[2] / 4)}" style="font-weight:700">${fmtDb(+a[2] / 4)} dB</td><td>—</td><td>${wiek(+a[1] || 0)}</td></tr>`).join('')}</table></div>
      <div class="t12 muted">Sygnał radia ratownika zmierzony przez przekaźnik bazy (pakiet bez pośredników). Odczyt co 30 s.</div></div>
    <div class="card" style="grid-column:span 2;min-height:0;display:flex;flex-direction:column"><div class="row between"><div class="sec">Ratownicy w sieci · ${ms.length}</div><span class="row" style="gap:10px;align-items:center"><span class="t12 muted">najdłużej niesłyszani na górze · SNR i skoki z ostatniej ramki u dowódcy</span>${pingRadiaBtn()}<button class="btn small" id="pingAll" ${A.action && S.connected ? '' : 'disabled'} title="Każde radio odpowiada samo (firmware 0.8.0) — wynik po ok. 25 s">Ping wszystkich</button></span></div>${pingRadiaBox()}
      <div style="overflow:auto;min-height:0;flex:1"><table class="tbl"><tr><th>Nr</th><th>Kto</th><th>Zespół</th><th>Ostatnio słyszany</th><th>Skoki</th><th>SNR</th><th>Bateria</th><th>Sektor</th><th>Ping radia</th></tr>${rows || '<tr><td colspan="9" class="muted">Nikt jeszcze nie odezwał się w sieci akcji.</td></tr>'}</table></div></div>
  </div>`;
  }
  return `${dHeader()}<div class="dgrid c3" style="grid-template-rows:auto minmax(0,1fr)">
    <div class="card"><div class="sec">Radio dowódcy (MeshCore)</div>
      <div class="rings" style="grid-template-columns:repeat(2,1fr)">${kv('Połączenie', S.connected ? esc(radioName()) : demo.on ? 'demo' : 'brak', S.connected ? 'ok' : demo.on ? 'warn' : 'bad')}${kv('Bateria radia', batTxt(battPct()))}
        ${kv('Częstotliwość', mhz ? mhz.toLocaleString('pl-PL', { maximumFractionDigits: 3 }) + ' MHz' : '—')}${kv('SF · pasmo · CR', sf.sf ? `SF${sf.sf} · ${(sf.bwHz / 1000).toLocaleString('pl-PL')} kHz · 4/${sf.cr}` : '—')}
        ${kv('Moc nadawania', sf.txPower != null ? sf.txPower + ' dBm' : '—')}${kv('Szum', C.noise != null ? String(C.noise).replace('-', '−') + ' dBm' : '—')}
        ${kv('Kanał akcji', cfg.name ? esc(cfg.name) + (S.channelOk ? '' : ' · nieustawiony w radiu') : 'brak', cfg.name && S.channelOk ? 'ok' : 'warn')}${sigOn() ? kv('Podpis dowództwa', hasCmdKey() ? 'jest — AKCJA i zatwierdzenia podpisane' : 'brak klucza — zaloguj się z internetem', hasCmdKey() ? 'ok' : 'bad') : ''}${kv('Ostatnia ramka', S.lastRx ? shortAgo(n - S.lastRx) + ' temu' : '—')}
        ${radioMore()}</div>
      ${S.connected ? '' : '<button class="btn small acc" data-go="ustawienia">Połącz radio (Ustawienia)</button>'}</div>
    <div class="card"><div class="sec">Przekaźnik bazy i internet</div>${carLinkLine()}
      <div class="rings" style="grid-template-columns:repeat(2,1fr)">${kv('Internet akcji', { on: 'połączony', connecting: 'łączę', off: 'wyłączony', offline: 'brak sieci' }[NS.state] || NS.state, NS.state === 'on' ? 'ok' : 'warn')}${kv('Urządzeń w pokoju', NS.state === 'on' ? String(NS.peers) : '—')}</div>
      <div class="row between t13" style="align-items:center"><span>Puls bazy przez radio co</span><span class="row" style="gap:6px">${BEAT_OPTS.map((v) => `<button class="btn small ${beatMin() === v ? 'acc' : ''}" data-beat="${v}">${v} min</button>`).join('')}</span></div>
      ${sigOn() ? `<label class="row between t13" style="align-items:center"><span>Zgodność z radiami przed 0.15.0 <span class="muted">(AKCJA także bez podpisu)</span></span><input type="checkbox" id="sigCompat" ${sigCompat() ? 'checked' : ''}></label>` : ''}
      <div class="t12 muted">Ramki SAR idą radiem i (gdy jest sieć) internetem — duplikaty odrzuca aplikacja po numerze ramki. Puls: radia ratowników wiedzą, że słyszą bazę; przez internet puls idzie co 30 s.</div></div>
    <div class="card"><div class="sec">Eter i słyszalność</div>
      <div class="rings" style="grid-template-columns:repeat(3,1fr)">${kv('do 3 min', String(ok), 'ok')}${kv('3–10 min', String(mid), mid ? 'warn' : '')}${kv('ponad 10 min', String(bad), bad ? 'bad' : '')}</div>
      <div><div class="row between t13"><span>Nadawanie dowódcy · ostatnia godzina</span><b class="${air > 8 ? 'bad' : air > 5 ? 'warn' : ''}">${air.toLocaleString('pl-PL', { maximumFractionDigits: 1 })}%</b></div><div class="bar"><div style="width:${Math.min(100, air * 10)}%;background:${air > 8 ? 'var(--red)' : air > 5 ? 'var(--warn)' : 'var(--ok)'}"></div></div>
      <div class="t12 muted">${tenPct ? 'Pasmo 869,4–869,65 MHz: limit 10% czasu nadawania.' : 'Sprawdź limit czasu nadawania dla używanego pasma.'} Interwał pozycji w akcji: ${A.action ? A.action.interval + ' s' : '—'}.</div></div></div>
    <div class="card" style="grid-column:1/-1;min-height:0;display:flex;flex-direction:column"><div class="row between"><div class="sec">Ratownicy w sieci · ${ms.length}</div><span class="row" style="gap:10px;align-items:center"><span class="t12 muted">najdłużej niesłyszani na górze · SNR i skoki z ostatniej ramki</span>${pingRadiaBtn()}<button class="btn small" id="pingAll" ${A.action && S.connected ? '' : 'disabled'} title="Każde radio odpowiada samo (firmware 0.8.0) — wynik po ok. 25 s">Ping wszystkich</button></span></div>${pingRadiaBox()}
      <div style="overflow:auto;min-height:0;flex:1"><table class="tbl"><tr><th>Nr</th><th>Kto</th><th>Zespół</th><th>Ostatnio słyszany</th><th>Skoki</th><th>SNR</th><th>Bateria</th><th>Sektor</th><th>Ping radia</th></tr>${rows || '<tr><td colspan="9" class="muted">Nikt jeszcze nie odezwał się w sieci akcji.</td></tr>'}</table></div></div>
  </div>`;
}
function scrWarunki() {
  const c = wxPoint(), w = lastConditions(), st = w && w.station;
  const noon = new Date(); noon.setHours(12, 0, 0, 0);
  const sun = c ? sunInfo(c.lat, c.lon, noon) : null, now = Date.now();
  const toDark = sun && sun.dusk ? sun.dusk - now : null;
  const chill = st ? windChill(st.temp, st.wind) : null;
  const kpi = (l, v, sub = '') => `<div class="kpi"><span>${l}</span><b>${v}</b>${sub ? `<div class="t12 muted">${sub}</div>` : ''}</div>`;
  return `${dHeader()}<div class="dgrid c3">
    <div class="card"><div class="row between"><div class="sec">Pogoda teraz · IMGW</div><button class="btn small" id="wxBtn" ${c ? '' : 'disabled'}>${w ? 'Odśwież' : 'Pobierz'}</button></div>
      ${st ? `<div class="t13 muted">Stacja ${esc(st.name)} · ${fmtDist(st.dist)} od punktu akcji${st.alt != null ? ' · ' + st.alt + ' m n.p.m.' : ''} · odczyt ${esc((st.tempAt || '').slice(11, 16))}</div>
      <div class="grid2" style="gap:8px">${kpi('Temperatura', nf1(st.temp) + ' °C', chill != null && st.temp != null && Math.abs(chill - st.temp) >= 1 ? 'odczuwalna ' + nf1(chill) + ' °C' : '')}${kpi('Wiatr', nf1(st.wind) + ' m/s ' + dirName(st.dir), st.gust != null ? 'porywy ' + nf1(st.gust) + ' m/s' : '')}${kpi('Opad (10 min)', nf1(st.rain10) + ' mm')}${kpi('Wilgotność', nf1(st.hum, 0) + ' %')}${st.ground != null ? kpi('Grunt', nf1(st.ground) + ' °C') : ''}</div>`
        : `<div class="t13 muted">${c ? 'Pobierz dane, gdy jest internet. Ostatni odczyt zostaje w telefonie.' : 'Wskaż ostatnie znane miejsce w Wywiadzie albo załóż akcję.'}</div>`}
      ${w && w.err ? `<div class="t12 warn">${esc(w.err)}</div>` : ''}
      ${w ? `<div class="t12 muted">Pobrano ${hhmm(w.at)} · dane IMGW-PIB</div>` : ''}
    </div>
    <div class="card"><div class="sec">Słońce i zmrok</div>
      ${sun ? `<div class="grid2" style="gap:8px">${kpi('Wschód', sun.rise ? hhmm(sun.rise) : '—')}${kpi('Zachód', sun.set ? hhmm(sun.set) : '—')}${kpi('Koniec zmierzchu', sun.dusk ? hhmm(sun.dusk) : '—', 'potem latarki')}${kpi('Do zmroku', toDark == null ? '—' : toDark > 0 ? Math.floor(toDark / 3600e3) + ' h ' + Math.round((toDark % 3600e3) / 60e3) + ' min' : 'po zmroku')}</div>` : '<div class="t13 muted">Brak punktu akcji.</div>'}
      <div class="sec" style="margin-top:6px">Na co uważać</div>
      <div class="t13" style="line-height:1.6">${[
        st && chill != null && chill <= 0 ? '• Mróz odczuwalny — ryzyko wychłodzenia zaginionego i ratowników; zmiany zespołów, ciepłe napoje.' : '',
        st && st.temp != null && st.temp >= 28 ? '• Upał — ryzyko odwodnienia; woda dla zespołów.' : '',
        st && st.gust != null && st.gust >= 15 ? '• Silne porywy — uwaga na drzewa w lesie, dron może nie polecieć.' : '',
        st && st.rain10 ? '• Pada — ślady szybko znikają, psy tropiące mają trudniej.' : '',
        toDark != null && toDark > 0 && toDark < 2 * 3600e3 ? '• Mniej niż 2 h do zmroku — zaplanuj oświetlenie i powrót zespołów.' : '',
      ].filter(Boolean).join('<br>') || '<span class="muted">Brak szczególnych zagrożeń z dostępnych danych.</span>'}</div>
    </div>
    <div class="card"><div class="sec">Ostrzeżenia IMGW${w && w.county ? ' · powiat ' + esc(w.county.name) : ''}</div>
      ${w ? (w.warnings.length ? w.warnings.map((x) => `<div class="ditem warn" style="flex-direction:column;align-items:flex-start"><b>${esc(x.name)} · stopień ${esc(x.level)}</b><span class="s">${esc((x.from || '').slice(0, 16))} → ${esc((x.to || '').slice(0, 16))}${x.prob ? ' · ' + esc(x.prob) + '%' : ''}</span><span class="t12">${esc(x.text || '')}</span></div>`).join('') : `<div class="t13 muted">${w.county ? 'Brak ostrzeżeń dla powiatu.' : 'Nie ustalono powiatu — ostrzeżeń nie pokazuję.'}</div>`) : '<div class="t13 muted">Pobierz dane.</div>'}
      <div class="t12 muted">Powiat z usługi ULDK GUGiK.</div>
    </div>
    ${bspCard(kpi)}${hourlyCard()}${hypoCard(kpi)}</div>`;
}
/* hipotermia: szacunek czasu do 35 / 32 / 28 °C (hypo.js) — bez „procentu przeżycia” */
function hypoCfg() { const h = store.get('hypo', {}); return { age: +(h.age ?? wyw.wiek ?? 70) || 70, kg: h.kg ?? 75, cm: h.cm ?? '', sex: h.sex ?? 'M', clo: h.clo ?? 1.5, wet: !!h.wet, sedated: !!h.sedated, shelter: h.shelter ?? 'forest', mobileH: h.mobileH ?? 4, sinceH: h.sinceH ?? 2, horizonH: h.horizonH ?? 48, ta: h.ta ?? 2, wind: h.wind ?? 3 }; }
function hypoCard(kpi) {
  const c = hypoCfg(), m = lastMeteo(), now = Date.now(), start = now - c.sinceH * 3600e3;
  const rows = m && m.rows && m.rows.length ? m.rows : null;
  const r = simulate({ ...c, cm: +c.cm || 0, start, horizonH: c.sinceH + c.horizonH }, weatherFn(rows, { ta: c.ta, wind: c.wind, rain: 0 }));
  const tNow = (r.series.find((x) => x[0] >= c.sinceH) || r.series[r.series.length - 1] || [0, 37])[1];
  const when = (h) => (h == null ? `<span class="ok">nie w ciągu ${c.horizonH} h</span>` : h <= c.sinceH ? '<span class="bad">możliwe już teraz</span>' : `za ${Math.floor(h - c.sinceH)} h ${Math.round(((h - c.sinceH) % 1) * 60)} min · ${hhmm(start + h * 3600e3)}`);
  // wykres: temperatura głęboka w czasie od zaginięcia
  const W = 560, H = 150, maxH = c.sinceH + c.horizonH, x = (h) => 30 + (h / maxH) * (W - 40), y = (t) => 10 + ((37.5 - t) / 13.5) * (H - 30);
  const path = r.series.map(([h, t], i) => `${i ? 'L' : 'M'}${x(h).toFixed(1)},${y(Math.max(24, t)).toFixed(1)}`).join('');
  const chart = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;max-height:150px" role="img" aria-label="Szacowana temperatura głęboka w czasie">
    ${THRESH.map(([t, , cls]) => `<line x1="30" x2="${W - 10}" y1="${y(t)}" y2="${y(t)}" stroke="var(--${cls === 'bad' ? 'red' : 'warn'})" stroke-dasharray="4 4" stroke-width="1"/><text x="2" y="${y(t) + 4}" font-size="11" fill="var(--muted)">${t}°</text>`).join('')}
    <line x1="${x(c.sinceH)}" x2="${x(c.sinceH)}" y1="6" y2="${H - 18}" stroke="var(--acc)" stroke-width="1.5"/><text x="${x(c.sinceH) + 4}" y="16" font-size="11" fill="var(--acc)">teraz</text>
    <path d="${path}" fill="none" stroke="var(--text)" stroke-width="2.5"/>
    ${[0, 12, 24, 36, 48, 60, 72].filter((h) => h <= maxH).map((h) => `<text x="${x(h) - 6}" y="${H - 4}" font-size="11" fill="var(--muted)">${h} h</text>`).join('')}</svg>`;
  const num = (k, lbl, v, extra = '') => `<div class="field"><label for="hy_${k}">${lbl}</label><input id="hy_${k}" data-hy="${k}" type="number" value="${v}" ${extra}></div>`;
  return `<div class="card" style="grid-column:1/-1"><div class="row between"><div class="sec">Hipotermia — szacunek wychłodzenia</div><span class="t12 muted">${rows ? 'pogoda godzinowa z Open-Meteo' : 'bez prognozy — stała temperatura i wiatr poniżej'}</span></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px">
      ${num('age', 'Wiek', c.age, 'min="1" max="110"')}${num('kg', 'Masa (kg)', c.kg, 'min="8" max="200"')}${num('cm', 'Wzrost (cm)', c.cm, 'placeholder="auto"')}
      <div class="field"><label for="hy_sex">Płeć</label><select id="hy_sex" data-hy="sex"><option value="M" ${c.sex === 'M' ? 'selected' : ''}>M</option><option value="K" ${c.sex === 'K' ? 'selected' : ''}>K</option></select></div>
      <div class="field" style="grid-column:span 2"><label for="hy_clo">Ubranie</label><select id="hy_clo" data-hy="clo">${CLO.map(([v, n]) => `<option value="${v}" ${c.clo === v ? 'selected' : ''}>${n} (${String(v).replace('.', ',')} clo)</option>`).join('')}</select></div>
      ${num('sinceH', 'Godz. od zaginięcia', c.sinceH, 'min="0" max="240" step="0.5"')}${num('mobileH', 'Godz. w ruchu', c.mobileH, 'min="0" max="48" step="0.5"')}${num('horizonH', 'Prognoza (h)', c.horizonH, 'min="6" max="72"')}
      <div class="field"><label for="hy_shelter">Teren</label><select id="hy_shelter" data-hy="shelter"><option value="forest" ${c.shelter === 'forest' ? 'selected' : ''}>Las (osłona)</option><option value="open" ${c.shelter === 'open' ? 'selected' : ''}>Otwarty</option><option value="roof" ${c.shelter === 'roof' ? 'selected' : ''}>Pod dachem</option></select></div>
      ${rows ? '' : num('ta', 'Temp. (°C)', c.ta, 'step="0.5"') + num('wind', 'Wiatr (m/s)', c.wind, 'min="0" step="0.5"')}
    </div>
    <div class="row" style="gap:16px;flex-wrap:wrap"><label class="row" style="gap:8px;align-items:center"><input type="checkbox" data-hy="wet" ${c.wet ? 'checked' : ''} style="width:20px;height:20px;min-height:0"><span class="t13">Przemoczony (deszcz, woda)</span></label><label class="row" style="gap:8px;align-items:center"><input type="checkbox" data-hy="sedated" ${c.sedated ? 'checked' : ''} style="width:20px;height:20px;min-height:0"><span class="t13">Alkohol / leki uspokajające (słabsze dreszcze)</span></label></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px">${kpi('Teraz (szac.)', nf1(tNow) + ' °C')}${THRESH.map(([t, n]) => kpi(n, when(r.cross[t]))).join('')}</div>
    ${chart}
    <div class="t12 muted" style="line-height:1.5">Szacunek fizyczny (bilans cieplny: produkcja ciepła w marszu i z dreszczy, straty przez odzież, wiatr, przemoczenie, podłoże; pogoda godzina po godzinie). Model nie zna chorób, leków, schronienia ani tego, ile naprawdę szła osoba — ludzie przeżywali znacznie dłużej. <b>Wynik służy do ustalenia pilności i sprzętu (koce, ogrzewanie, ratownik medyczny), nigdy do decyzji o zakończeniu poszukiwań.</b> „Nikt nie jest martwy, dopóki nie jest ciepły i martwy.”${r.wetAt && !c.wet ? ' Uwaga: w prognozie jest opad — model przyjął przemoczenie odzieży.' : ''}</div>
  </div>`;
}
/* warunki BSP (Open-Meteo): wiatr na wysokościach, widoczność, podstawa chmur, oblodzenie, ocena */
function bspCard(kpi) {
  const m = lastMeteo(), r = nowRow(m), b = bsp(r);
  const ms = (v) => (v == null ? '—' : nf1(v) + ' m/s');
  const bar = (v, max = 20) => `<div class="bar" style="height:8px"><div style="width:${Math.min(100, ((v || 0) / max) * 100)}%;background:${v >= 12 ? 'var(--red)' : v >= 8 ? 'var(--warn)' : 'var(--ok)'}"></div></div>`;
  return `<div class="card" style="grid-column:span 1"><div class="row between"><div class="sec">Warunki BSP · Open-Meteo</div>${b ? `<span class="chip ${BSP_LVL[b.lvl][1]}">${BSP_LVL[b.lvl][0]}</span>` : ''}</div>
    ${b ? `<div class="grid2" style="gap:8px">${kpi('Wiatr 10 m', ms(b.w10), 'porywy ' + ms(b.gust10) + ' · ' + dirName(b.dir))}${kpi('Wiatr 120 m', ms(b.w120), 'porywy ~' + ms(b.gust120))}${kpi('Widoczność', b.vis == null ? '—' : b.vis >= 10000 ? '> 10 km' : nf1(b.vis / 1000) + ' km')}${kpi('Podstawa chmur', b.base == null ? '—' : '~' + b.base + ' m', 'zachm. niskie ' + nf1(r.cloud_cover_low, 0) + '%')}${kpi('Izoterma 0°C', b.freeze == null ? '—' : Math.round(b.freeze) + ' m')}${kpi('Oblodzenie', b.icing ? '<span class="bad">możliwe</span>' : 'brak', 'temp. na 120 m ~' + nf1(b.t120) + ' °C')}</div>
      <div class="t13 muted">Profil wiatru</div>
      <div style="display:grid;grid-template-columns:56px 1fr 64px;gap:6px 10px;align-items:center;font-size:13px">${[['120 m', b.w120], ['80 m', b.w80], ['10 m', b.w10]].map(([n, v]) => `<span class="muted">${n}</span>${bar(v)}<b>${ms(v)}</b>`).join('')}</div>
      ${b.why.length ? `<div class="t13" style="line-height:1.6">${b.why.map((w) => '• ' + esc(w)).join('<br>')}</div>` : '<div class="t13 ok">Bez przeciwwskazań z prognozy.</div>'}
      <div class="t12 muted">Ocena orientacyjna (wiatr na 120 m: ≥ 8 m/s ograniczenia, ≥ 12 m/s nie lot; porywy 11/15 m/s). Decyduje operator wg instrukcji drona. Pobrano ${hhmm(m.at)}.</div>
      <div class="t13">Strefy dla dronów: <a href="https://dronemap.pansa.pl/" target="_blank" rel="noopener">DroneMap PAŻP</a> (aktualne strefy i aktywacje) · na mapie: warstwa „Przestrzeń powietrzna (openAIP)” lub własny plik KML ze strefami.</div>`
      : `<div class="t13 muted">${m && m.err ? esc(m.err) : 'Pobierz dane („Pobierz” u góry), gdy jest internet.'}</div>`}</div>`;
}
function hourlyCard() {
  const rows = meteoNext(lastMeteo(), 12);
  if (!rows.length) return '';
  const dot = (r) => { const b = bsp(r); return `<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:var(${['--ok', '--warn', '--red'][b.lvl]})" title="${BSP_LVL[b.lvl][0]}"></span> <span class="t12">${['lot', 'ogr.', 'nie'][b.lvl]}</span>`; };
  return `<div class="card" style="grid-column:span 2"><div class="sec">Prognoza godzinowa</div><div style="overflow-x:auto"><table class="tbl"><tr><th>Godz.</th><th>Temp. / odczuw.</th><th>Opad</th><th>Wiatr 10 m / porywy</th><th>Wiatr 120 m</th><th>Widoczność</th><th>Pogoda</th><th>BSP</th></tr>
    ${rows.map((r) => `<tr><td><b>${hhmm(r.t)}</b></td><td>${nf1(r.temperature_2m)}° / ${nf1(r.apparent_temperature)}°</td><td>${r.precipitation ? nf1(r.precipitation) + ' mm' : '—'}${r.precipitation_probability != null ? ' · ' + r.precipitation_probability + '%' : ''}</td><td>${nf1(r.wind_speed_10m)} / ${nf1(r.wind_gusts_10m)} m/s ${dirName(r.wind_direction_10m)}</td><td>${nf1(r.wind_speed_120m)} m/s</td><td>${r.visibility == null ? '—' : r.visibility >= 10000 ? '> 10 km' : nf1(r.visibility / 1000) + ' km'}</td><td>${esc(wmo(r.weather_code))}</td><td>${dot(r)}</td></tr>`).join('')}</table></div></div>`;
}
/* Reguły akcji i alarmy — progi używane przez mapę, listę zespołów i pasek alarmów dowódcy */
function rulesCard() {
  const R = rules(), num = (k, label, unit, min, max, step = 1) => `<label class="rule"><span>${label}</span><span class="row" style="gap:6px"><input type="number" data-rule="${k}" value="${R[k]}" min="${min}" max="${max}" step="${step}" inputmode="numeric" aria-label="${label}"><i>${unit}</i></span></label>`;
  const chk = (k, label) => `<label class="row" style="gap:10px;align-items:center"><input type="checkbox" data-rulec="${k}" ${R[k] ? 'checked' : ''} style="width:22px;height:22px;min-height:0;flex:none"><span class="t13">${label}</span></label>`;
  return `<div class="card"><div class="sec">Reguły akcji i alarmy</div>
    <div class="t12 muted">Progi dla mapy, listy zespołów i paska alarmów. Dotyczą tego stanowiska dowódcy.</div>
    <div class="rulegrid">
      <label class="rule"><span>Brak kontaktu — alarm po</span><span class="row" style="gap:6px"><input type="number" data-watchmin value="${watchMin()}" min="2" max="60" inputmode="numeric" aria-label="Alarm braku kontaktu po"><i>min</i></span></label>
      ${num('lateMin', 'Łączność opóźniona (pierścień przerywany) po', 'min', 1, 30)}
      ${num('lowBat', 'Próg niskiej baterii', '%', 5, 50)}
      ${num('covDone', 'Sektor „pokryty” od', '% śladu', 50, 100)}
      ${num('autoApelMin', 'Kontrola „czy wszystko OK?” (apel) co', 'min · 0 = ręcznie', 0, 180, 5)}
    </div>
    ${chk('batAlarm', 'Alarm, gdy bateria radia albo telefonu spadnie poniżej progu')}
    ${chk('geoOn', 'Alarm po wyjściu ratownika poza sektor swojego zespołu (geofencing)')}
    <div class="rulegrid">${num('geoTol', 'Tolerancja granicy sektora', 'm', 5, 300, 5)}${num('geoN', 'Kolejnych pozycji poza sektorem do alarmu', 'poz.', 1, 10)}</div>
    ${chk('stillOn', 'Alarm, gdy ratownik ze statusem „Szuka” stoi w miejscu (pozycje dochodzą, ale się nie zmieniają)')}
    <div class="rulegrid">${num('stillMin', 'Bezruch — alarm po', 'min', 2, 30)}</div>
    <div class="t12 muted">Bezruch liczy się z pozycji, które naprawdę doszły. Przez radio pozycja przychodzi co interwał akcji, przez internet co kilka sekund — z internetem alarm jest pewniejszy. Ruch poniżej 25 m (albo 1,5 × dokładność GPS) to szum GPS, nie ruch.</div>
    ${chk('hazOn', 'Wpis w dzienniku, gdy ratownik zbliża się do stromego stoku albo wody (warstwa „Zagrożenia terenu”) — bez dymków i dźwięku')}
    <div class="rulegrid">${num('hazSlope', 'Stromy stok od', '°', 20, 45)}${num('hazM', 'Ostrzegaj z odległości', 'm', 20, 300, 10)}</div>
    ${chk('workOn', 'Alarm, gdy zespół pracuje w sektorze dłużej niż szacowany czas')}
    <div class="rulegrid">${num('workPct', 'Zapas ponad szacunek', '%', 0, 200, 5)}</div>
    <button class="btn small" id="rulesReset">Przywróć domyślne</button></div>`;
}
function scrDUst() { return `${dHeader()}<div class="scroll"><div class="pad" style="max-width:640px;margin:0 auto;width:100%;padding-top:16px">${settingsBody()}${rulesCard()}<div class="card"><div class="row between"><div class="sec">Przekazanie zmiany</div><span class="row" style="gap:6px"><button class="btn small" data-handover>${A.action ? 'Przekaż zmianę' : 'Przenieś plan na inne urządzenie'}</button><button class="btn small" id="takeOver">Przejmij akcję z pliku</button></span></div><div class="t13 muted">Raport zmiany i zaszyfrowany plik akcji dla następnego dowódcy (na jego tablecie: „Przejmij akcję z pliku”). Działa też przed startem akcji — tak przeniesiesz wywiad i plan z telefonu na komputer albo między app.mesar.pl a serwerem bazy.</div></div><div class="card"><div class="row between"><div class="sec">Skróty klawiszowe</div><button class="btn small" id="keysSet">Lista i wyłącznik</button></div><div class="t13 muted">${keysOn() ? 'Włączone' : 'Wyłączone'} na tym urządzeniu. Na laptopie: „?” pokazuje listę.</div></div></div></div>`; }

/* ---------- Pulpit dowódcy: własny układ okien (model w pulpit.js) ---------- */
let pEdit = false, pBusy = false, pDrag = null, pDrop = null, pScroll = 0;
let pMap = null, pMapGroup = null, pMapFit = false;
const pMapHold = {};
const PROW = 132, PGAP = 12;   // wysokość wiersza siatki i odstęp (te same liczby są w CSS)
const P_GO = { minimapa: '@mapa', zespoly: 'zespoly', dziennik: 'dziennik', sektory: 'sektory', tropy: 'znaleziska', lacznosc: 'lacznosc', pogoda: 'warunki', czaspracy: 'zespoly', alarmy: 'zespoly' };
const pCov = new Map();   // pokrycie śladem liczymy najwyżej raz na minutę na sektor
const pCoverage = (s) => { const c = pCov.get(s.no); if (c && Date.now() - c.at < 60e3) return c.v; const v = Math.round(coverage(s)); pCov.set(s.no, { v, at: Date.now() }); return v; };
const pNone = (t) => `<div class="t13 muted">${t}</div>`;
const pKpi = (v, label, cls = '', go = '') => `<${go ? `button data-go="${go}"` : 'div'} class="pkpi"><b class="${cls}">${v}</b><span>${label}</span></${go ? 'button' : 'div'}>`;
const P_BODY = {
  liczniki() {
    const ms = membersList().filter((m) => m.id !== 0), n = Date.now(), heard = ms.filter((m) => m.heard), silent = heard.filter((m) => n - m.heard > watchMin() * 60e3).length;
    const secs = [...A.sectors.values()], done = secs.filter((s) => s.status === 2).length, al = activeAlarms().length, sosN = ms.filter((m) => m.sos).length, wait = logUnacked();
    return `<div class="pkpis">${pKpi(heard.length, 'w terenie', 'ok', 'zespoly')}${pKpi(A.teams.size, 'zespoły', '', 'zespoly')}${pKpi(`${done}/${secs.length}`, 'sektory zamknięte', '', 'sektory')}${pKpi(clues().length, 'tropy i znaleziska', '', 'znaleziska')}${pKpi(silent, 'bez kontaktu', silent ? 'bad' : '', 'lacznosc')}${pKpi(al + sosN, 'alarmy', al + sosN ? 'bad' : 'ok', 'zespoly')}${pKpi(wait, 'do potwierdzenia', wait ? 'warn' : '', 'dziennik')}</div>`;
  },
  minimapa: () => '<div id="pmap" class="map pmap"></div>',
  zespoly() { const l = membersList().filter((m) => m.id !== 0); return l.length ? obsadaHtml(l) : pNone('Nikt jeszcze nie nadaje.'); },
  alarmy: () => attnHtml(),
  dziennik: () => `<div class="list">${A.log.slice(-30).reverse().map(logItem).join('') || pNone('Dziennik jest pusty.')}</div>`,
  sektory() {
    const secs = [...A.sectors.values()].sort((a, b) => a.no - b.no);
    if (!secs.length) return pNone('Nie ma jeszcze sektorów.');
    return `<table class="ptab"><thead><tr><th>Sektor</th><th>Zespół</th><th>Stan</th><th title="Jaka część sektora leży w zasięgu śladów GPS">Pokrycie śladem</th></tr></thead><tbody>${secs.map((s) => { const pc = pCoverage(s); return `<tr><td><b>${secName(s.no)}</b></td><td>${s.team ? esc(teamName(s.team)) : '<span class="muted">—</span>'}</td><td>${esc((SECTOR_STATUS[s.status] || '').toLowerCase())}</td><td><span class="pbarc"><i style="width:${Math.min(100, pc)}%" class="${pc >= rules().covDone ? 'ok' : ''}"></i></span> ${pc}%</td></tr>`; }).join('')}</tbody></table>`;
  },
  tropy() {
    const l = clues().slice(-12).reverse();
    return l.length ? `<div class="list">${l.map((e) => `<div class="ditem ${e.code === REPORT.FOUND ? 'sos' : ''}"><div class="col"><b>${esc(e.text)}</b><span class="s">${hhmm(e.ts)} · ${esc(label(e.id))}${e.lat != null ? ' · ' + esc(ll(e.lat, e.lon)) : ''}</span></div></div>`).join('')}</div>` : pNone('Nie ma jeszcze zgłoszeń z terenu.');
  },
  lacznosc() {
    const n = Date.now(), ms = membersList().filter((m) => m.id), h = (m) => (m.heard ? n - m.heard : Infinity);
    const ok = ms.filter((m) => h(m) < 3 * 60e3).length, mid = ms.filter((m) => h(m) >= 3 * 60e3 && h(m) < 10 * 60e3).length, bad = ms.length - ok - mid, air = myAirPct();
    const kv = (k, v, cls = '') => `<div><span>${k}</span><b class="${cls}">${v}</b></div>`;
    return `<div class="pkv">${kv('Radio', demo.on ? 'demo' : S.connected ? (S.channelOk ? 'połączone · kanał OK' : 'połączone · brak kanału') : 'rozłączone', demo.on ? '' : S.connected && S.channelOk ? 'ok' : 'bad')}
      ${kv('Bateria radia', batTxt(battPct()))}${kv('Internet', NS.state === 'on' ? 'połączono' : netEnabled() ? 'brak' : 'wyłączony', NS.state === 'on' ? 'ok' : '')}
      ${kv('Kanał zajęty', air.toFixed(1) + '%', air > 8 ? 'bad' : air > 5 ? 'warn' : '')}${kv('Słyszalność', `<span class="ok">${ok}</span> · <span class="warn">${mid}</span> · <span class="bad">${bad}</span>`)}</div>${carLinkLine()}`;
  },
  pogoda() {
    const st = (lastConditions() || {}).station, r = nowRow(lastMeteo()), b = r ? bsp(r) : null;
    if (!st && !r) return pNone('Brak danych pogodowych — otwórz „Warunki”.');
    const kv = (k, v, cls = '') => `<div><span>${k}</span><b class="${cls}">${v}</b></div>`;
    return `<div class="pkv">${st && st.temp != null ? kv('Temperatura', Math.round(st.temp) + '°C') : ''}${st && st.wind != null ? kv('Wiatr', `${Math.round(st.wind * 3.6)} km/h ${dirName(st.dir) || ''}`) : ''}${st && st.dir != null ? kv('Zapach niesie na', dirName((st.dir + 180) % 360) || '—') : ''}${b ? kv('Dron (BSP)', BSP_LVL[b.lvl][0], BSP_LVL[b.lvl][1]) : ''}</div>${st && st.name ? `<div class="t12 muted">Stacja IMGW: ${esc(st.name)}</div>` : ''}`;
  },
  slonce() {
    const a = A.action, c = wxPoint(), noon = new Date(); noon.setHours(12, 0, 0, 0);
    const sun = c ? sunInfo(c.lat, c.lon, noon) : null, left = sun && sun.set ? sun.set - Date.now() : null;
    return `<div class="pclock"><b data-pnow>${new Date().toLocaleTimeString('pl-PL')}</b>${a ? `<span>czas akcji <b data-clock="${a.startedAt}">${fmtClock(Date.now() - a.startedAt)}</b></span>` : '<span class="muted">brak akcji</span>'}</div>
      ${sun && sun.rise && sun.set ? `<div class="t13">Wschód <b>${hhmm(sun.rise)}</b> · zachód <b>${hhmm(sun.set)}</b>${left != null ? (left > 0 && left < 12 * 3600e3 ? ` · do zachodu <b class="${left < 3600e3 ? 'warn' : ''}">${fmtClock(left).slice(0, 5)}</b>` : left <= 0 ? ' · <b class="warn">po zachodzie</b>' : '') : ''}</div>` : ''}`;
  },
  czaspracy() {
    const l = teamList().map((t) => ({ t, w: teamWork(t.no) }));
    return l.length ? `<table class="ptab"><thead><tr><th>Zespół</th><th>Bez przerwy</th><th>Łącznie</th></tr></thead><tbody>${l.map(({ t, w }) => `<tr><td><b>${esc(t.name || teamName(t.no))}</b>${w.inField ? '' : ' <span class="muted">· w bazie</span>'}</td><td class="${w.level === 'warn' ? 'warn' : ''}">${wtHm(w.cont)}</td><td class="${w.level === 'total' ? 'bad' : ''}">${wtHm(w.total)}</td></tr>`).join('')}</tbody></table>` : pNone('Nie ma jeszcze zespołów.');
  },
  baterie() {
    const l = membersList().filter((m) => m.id !== 0 && batMin(m) <= 100).sort((a, b) => batMin(a) - batMin(b)).slice(0, 12);
    return l.length ? `<table class="ptab"><tbody>${l.map((m) => `<tr><td><b>${esc(label(m.id))}</b></td><td class="${batMin(m) < rules().lowBat ? 'bad' : ''}">${bat2(m)}</td></tr>`).join('')}</tbody></table>` : pNone('Nikt jeszcze nie podał stanu baterii.');
  },
  drony() { const l = activeDrones(5 * 60e3); return l.length ? `<div class="list">${l.map(droneItem).join('')}</div>` : pNone(DR.state === 'on' ? 'Odbiornik działa — nie widać dronów.' : 'Odbiornik dronów rozłączony.'); },
  notatka: (it) => `<textarea class="pnote" data-pnote="${it.id}" maxlength="2000" placeholder="Ustalenia, numery, zadania na później…" aria-label="Notatka">${esc(it.text || '')}</textarea>`,
};
const P_STATIC = ['minimapa', 'notatka'];   // tych okien nie przerysowujemy przy odświeżaniu danych
function pWin(it) {
  const c = pCatOf(it.k), goTo = P_GO[it.k];
  const tools = pEdit ? `<button class="pwb-b" data-pshift="-1" aria-label="Przesuń wcześniej" title="Przesuń wcześniej">‹</button><button class="pwb-b" data-pshift="1" aria-label="Przesuń dalej" title="Przesuń dalej">›</button><button class="pwb-b" data-pdel aria-label="Usuń okno ${c[1]}" title="Usuń okno">✕</button>` : goTo ? `<button class="pwb-b" data-go="${goTo}" aria-label="Otwórz: ${c[1]}" title="Otwórz całą stronę">↗</button>` : '';
  return `<section class="pwin" data-pw="${it.id}" data-pk="${it.k}" style="grid-column:span ${it.w};grid-row:span ${it.h}" ${pEdit ? 'draggable="true"' : ''}>
    <header><b>${c[1]}</b><span class="row" style="gap:4px">${pEdit ? `<i class="psize">${it.w}×${it.h}</i>` : ''}${tools}</span></header>
    <div class="pwbody" data-pwb>${P_BODY[it.k](it)}</div>${pEdit ? '<i class="prs" data-prs title="Przeciągnij, żeby zmienić rozmiar" aria-hidden="true"></i>' : ''}</section>`;
}
/* na szerokim ekranie nazwy pulpitów i „Edytuj układ” są w nagłówku (obok nazwy akcji i ustawień); na wąskim — w pasku nad oknami */
const pHead = () => me.isCmd && dtab === 'pulpit' && innerWidth >= 900;
const pChips = () => `<span class="row ppick" style="gap:6px">${pulpits().map((x) => `<button class="btn small ${x.id === curPulpit().id ? 'on' : ''}" data-psel="${x.id}">${esc(x.name)}</button>`).join('')}${pulpits().length < MAX_PULPITS ? '<button class="btn small" id="pNew" aria-label="Nowy pulpit" title="Nowy pulpit">+</button>' : ''}</span>`;
/* ---------- dowódca: Akcje (Makieta 1) — archiwum odbytych akcji i ćwiczeń, akcja na żywo na górze ----------
 * Zdjęcie stanu co 2 min i przy zakończeniu (archive.js). Szczegóły: mapka z sektorami i śladami, suwak czasu, liczby,
 * raport HTML i GPX z zapisanego stanu, „Wznów jako nową” (sektory jako plan). Dane osobowe z wywiadu nie są archiwizowane. */
let akList = null, akSel = null, akQ = '', akF = 'all', akYear = 'all', akT = null, akMap = null, akPlay = 0, akCur = null;
setInterval(() => { if (me.isCmd && A.action) archiveNow({ isDemo: demo.full, lkp: wyw.lkp, coverage }).catch(() => {}); }, 120000);
function akKill() { clearInterval(akPlay); akPlay = 0; if (akMap) { akMap.remove(); akMap = null; } }
let akAt = 0;
async function akLoad() { akAt = Date.now(); akList = await listArchive(); if (dtab === 'akcje') render(true); }
/* archiwum na koncie (archsync.js): zakończone akcje z każdego urządzenia; wysyłka i pobieranie w tle */
const akSync = () => { if (me.isCmd && !demo.on) archSync(() => { if (dtab === 'akcje') akLoad(); }).then(() => { if (dtab === 'akcje' && $('akSyncNote')) $('akSyncNote').textContent = akSyncTxt(); }).catch(() => {}); };
const akSyncTxt = () => (!AS.on ? (AS.err ? 'Archiwum na koncie: ' + AS.err : '') : AS.left > 0 ? `Pobieram akcje z konta — zostało ${AS.left}…` : AS.err ? 'Archiwum na koncie: ' + AS.err : 'Akcje są wspólne dla wszystkich urządzeń Twojego konta.');
setTimeout(akSync, 8000); setInterval(akSync, 300000);
const akDate = (ts) => new Date(ts).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short', year: 'numeric' });
const akDur = (m) => (m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m + ' min');
function akLive() { return A.action ? { ...akSnap({ isDemo: demo.full, lkp: wyw.lkp, coverage }), live: true, key: 'live' } : null; }
function scrAkcje() {
  if (!akList || render.prev !== 'akcje' || Date.now() - akAt > 60000) { akLoad(); akSync(); }
  const live = akLive(), all = [...(live ? [live] : []), ...(akList || []).filter((x) => !live || x.key !== live.key)];
  const years = [...new Set(all.map((x) => new Date(x.startedAt).getFullYear()))].sort((a, b) => b - a);
  const q = akQ.trim().toLowerCase();
  const list = all.filter((x) => (!q || (x.name || '').toLowerCase().includes(q)) && (akF === 'all' || (akF === 'cw') === !!x.drill) && (akYear === 'all' || new Date(x.startedAt).getFullYear() === +akYear));
  if (!akSel || !all.some((x) => x.key === akSel)) akSel = list[0] ? list[0].key : null;
  const cur = akCur = all.find((x) => x.key === akSel) || null;
  const item = (x) => { const k = akKpis(x); return `<button class="item ${x.key === akSel ? 'sel' : ''}" data-ak="${esc(x.key)}" style="flex-direction:column;align-items:stretch;gap:4px">
      <span class="row between"><b>${esc(x.name)}</b>${x.live ? '<span class="chip" style="border-color:var(--red);color:var(--red)">● NA ŻYWO</span>' : x.drill ? '<span class="chip">ćwiczenie</span>' : '<span class="chip">akcja</span>'}</span>
      <span class="t12 muted">${akDate(x.startedAt)} · ${akDur(k.min)} · ${k.sectors} sekt. · ${k.teams} zesp.${x.result ? ' · <b class="ok">odnaleziono</b>' : ''}</span></button>`; };
  let right = `<div class="t13 muted">${akList ? 'Brak zapisanych akcji. Akcja trafia tu sama — co 2 minuty w trakcie i przy zakończeniu.' : 'Wczytuję…'}</div>`;
  if (cur) {
    const k = akKpis(cur), end = cur.live ? Date.now() : cur.endedAt || cur.savedAt;
    if (akT == null || akT < cur.startedAt || akT > end) akT = end;
    right = `<div class="row between"><div><div class="t20">${esc(cur.name)}</div><div class="t13 muted">${new Date(cur.startedAt).toLocaleString('pl-PL')} → ${cur.live ? 'trwa' : new Date(end).toLocaleString('pl-PL')}${cur.endedAt || cur.live ? '' : ' · zapis z ' + new Date(cur.savedAt).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }) + ' (akcja nie została zakończona w aplikacji)'}</div></div>
        ${cur.live ? '<button class="btn small" data-go="@mapa">Otwórz mapę akcji</button>' : ''}</div>
      <div class="row" style="gap:8px;flex-wrap:wrap">${[['Czas', akDur(k.min)], ['Zespoły', k.teams], ['Osoby w terenie', k.people], ['Sektory', k.sectors], ['Śr. pokrycie śladem', k.cov + '%'], ['Znaleziska', k.clues], ['Ślady', k.km.toLocaleString('pl-PL') + ' km']].map(([n, v]) => `<div class="kpi grow"><span>${n}</span><b>${v}</b></div>`).join('')}</div>
      <div id="akMap" style="height:420px;border-radius:14px;overflow:hidden;border:1px solid var(--line)"></div>
      <div class="row" style="gap:10px;align-items:center"><button class="btn small" id="akPlay">${akPlay ? '❚❚ Pauza' : '▶ Odtwórz'}</button><input id="akT" type="range" min="${cur.startedAt}" max="${end}" step="10000" value="${akT}" style="flex:1"><b id="akTl" class="t13" style="min-width:52px">${hhmm(akT)}</b></div>
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn small" id="akRep">Raport</button><button class="btn small" id="akGpx">GPX śladów</button><button class="btn small" id="akResume" ${A.action || cur.live ? 'disabled title="Najpierw zakończ bieżącą akcję"' : ''}>Wznów jako nową</button>${cur.live ? '' : '<div style="flex:1"></div><button class="btn small" id="akDel">Usuń z archiwum</button>'}</div>
      <div class="t12 muted">${AS.on ? 'Archiwum jest wspólne dla urządzeń Twojego konta (zaszyfrowane kluczem konta).' : 'Archiwum jest tylko na tym urządzeniu.'} Bez danych osoby zaginionej z wywiadu — w raporcie z archiwum nie ma tej części. „Wznów jako nową” wczytuje sektory jako plan (bez zespołów).</div>`;
  }
  return `${dHeader()}<div class="dgrid" id="akRoot" style="grid-template-columns:minmax(0,1fr) minmax(0,2fr)">
    <div class="card"><div class="sec">Akcje i ćwiczenia · ${all.length}</div>
      <input id="akQ" value="${esc(akQ)}" placeholder="Szukaj po nazwie…" autocomplete="off">
      <div class="row" style="gap:6px;flex-wrap:wrap">${[['all', 'Wszystkie'], ['ak', 'Akcje'], ['cw', 'Ćwiczenia']].map(([k, n]) => `<button class="chipsel ${akF === k ? 'on' : ''}" data-akf="${k}">${n}</button>`).join('')}
        <select id="akY" style="width:auto"><option value="all">Każdy rok</option>${years.map((y) => `<option ${String(akYear) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}</select></div>
      <div class="list">${list.map(item).join('') || '<div class="t13 muted">Nic nie pasuje.</div>'}</div><div class="t12 muted" id="akSyncNote">${esc(akSyncTxt())}</div></div>
    <div class="card">${right}</div></div>`;
}
function akDraw() {
  const s = akCur; if (!s || !akMap) return;
  if (!akMap.__g) akMap.__g = L.layerGroup().addTo(akMap);
  const g = akMap.__g, T = akT, col = (i) => ['#00B0FF', '#FFAB00', '#00E676', '#E040FB', '#FF5252', '#18FFFF', '#FFD740'][i % 7];
  g.clearLayers();
  for (const x of s.sectors) if (x.points && x.points.length >= 3) L.polygon(x.points.map((p) => [p.lat, p.lon]), { color: secCol(x.status), weight: 2, fillOpacity: 0.08 }).bindTooltip(secName(x.no), { permanent: false }).addTo(g);
  s.members.forEach((m, i) => { const tr = m.track.filter((p) => p[2] <= T); if (tr.length > 1) L.polyline(tr.map((p) => [p[0], p[1]]), { color: col(i), weight: 2.5, opacity: 0.85 }).addTo(g); const l = tr[tr.length - 1]; if (l) L.circleMarker([l[0], l[1]], { radius: 5, color: '#fff', weight: 2, fillColor: col(i), fillOpacity: 1 }).bindTooltip((s.names || {})[m.id] || 'R' + m.id).addTo(g); });
  for (const e of s.log) if (e.lat != null && !e.deleted && e.ts <= T && (isClue(e.code) || e.code === REPORT.FOUND)) L.circleMarker([e.lat, e.lon], { radius: 6, color: e.code === REPORT.FOUND ? '#FF1744' : '#FFD600', weight: 3, fillOpacity: 0.3 }).bindTooltip(e.text || '').addTo(g);
  if (s.lkp) L.circleMarker([s.lkp.lat, s.lkp.lon], { radius: 7, color: '#FF1744', weight: 3, fillColor: '#fff', fillOpacity: 1 }).bindTooltip('LKP').addTo(g);
  if (s.action && s.action.baseLat != null) L.circleMarker([s.action.baseLat, s.action.baseLon], { radius: 5, color: '#fff', weight: 2, fillColor: '#000', fillOpacity: 1 }).bindTooltip('Sztab').addTo(g);
}
function akBind() {
  if (!akList) return;
  const s = akCur;
  if ($('akQ')) $('akQ').oninput = () => { akQ = $('akQ').value; const c = $('akQ').selectionStart; render(true); $('akQ').focus(); $('akQ').setSelectionRange(c, c); };
  app.querySelectorAll('[data-akf]').forEach((b) => (b.onclick = () => { akF = b.dataset.akf; render(true); }));
  if ($('akY')) $('akY').onchange = () => { akYear = $('akY').value; render(true); };
  app.querySelectorAll('[data-ak]').forEach((b) => (b.onclick = () => { akSel = b.dataset.ak; akT = null; render(true); }));
  if (!s || !$('akMap')) return;
  akMap = L.map($('akMap'), { zoomControl: true, attributionControl: false });
  const bl = baseTileLayer(BASES.osmm); if (bl) bl.addTo(akMap);
  const pts = [...s.sectors.flatMap((x) => (x.points || []).map((p) => [p.lat, p.lon])), ...s.members.flatMap((m) => m.track.map((p) => [p[0], p[1]])), ...(s.lkp ? [[s.lkp.lat, s.lkp.lon]] : []), ...(s.action.baseLat != null ? [[s.action.baseLat, s.action.baseLon]] : [])];
  if (pts.length) akMap.fitBounds(L.latLngBounds(pts).pad(0.15), { maxZoom: 16 }); else akMap.setView([52, 19], 6);
  akDraw();
  const rng = $('akT'), lab = $('akTl'), setT = (t) => { akT = +t; rng.value = akT; lab.textContent = hhmm(akT); akDraw(); };
  rng.oninput = () => setT(rng.value);
  $('akPlay').onclick = () => {
    if (akPlay) { clearInterval(akPlay); akPlay = 0; $('akPlay').textContent = '▶ Odtwórz'; return; }
    const a = +rng.min, b = +rng.max, step = (b - a) / 160; if (akT >= b) setT(a);
    $('akPlay').textContent = '❚❚ Pauza';
    akPlay = setInterval(() => { const n = Math.min(b, akT + step); setT(n); if (n >= b) { clearInterval(akPlay); akPlay = 0; if ($('akPlay')) $('akPlay').textContent = '▶ Odtwórz'; } }, 125);
  };
  const run = (fn) => act(async () => (s.live ? fn() : withArchived(s, fn)));
  $('akRep').onclick = () => run(() => exportReport({ wywiad: s.live ? { ...wyw } : {}, coverage, secName, clueNo: (e) => clues().indexOf(e) + 1 }));
  $('akGpx').onclick = () => run(() => saveFile(`MeSAR-${(s.name || 'akcja').replace(/[^\w-]+/g, '-').slice(0, 40)}-slady.gpx`, gpx(s.members.map((m) => m.id), s.name), 'application/gpx+xml'));
  if ($('akResume')) $('akResume').onclick = () => act(async () => {
    if (A.action) throw new Error('Najpierw zakończ bieżącą akcję');
    if (!await askConfirm(`Wczytać ${s.sectors.length} sektorów z „${s.name}” jako plan nowej akcji? Obecne sektory planu zostaną zastąpione.`)) return;
    for (const no of [...A.sectors.keys()]) await deleteSector(no);
    for (const x of s.sectors) await sendSector({ no: x.no, team: 0, points: x.points, status: 0, pct: 0 });
    toast(`Wczytano ${s.sectors.length} sektorów jako plan`, 3000); go('sektory');
  });
  if ($('akDel')) $('akDel').onclick = () => act(async () => { if (!await askConfirm(AS.on && s.key !== 'demo' ? `Usunąć „${s.name}” z archiwum? Zniknie ze wszystkich urządzeń Twojego konta.` : `Usunąć „${s.name}” z archiwum na tym urządzeniu?`)) return; await archDelete(s.key); akSel = null; await akLoad(); });
}
function scrPulpit() {
  const p = curPulpit(), list = pulpits();
  const pal = pEdit ? `<aside class="ppal" aria-label="Okna do wyboru"><div class="sec">Okna</div><div class="t12 muted">Przeciągnij okno na pulpit albo kliknij, żeby dodać je na końcu. Okna na pulpicie przestawiasz przeciąganiem, a rozmiar zmieniasz rogiem.</div>
      ${CATALOG.map(([k, n, d, , , multi]) => { const used = !multi && pHasKind(k); return `<button class="pitem ${used ? 'used' : ''}" data-padd="${k}" ${used ? 'disabled' : 'draggable="true"'}><b>${n}</b><span>${used ? 'już na pulpicie' : d}</span></button>`; }).join('')}</aside>` : '';
  const editTools = `<input id="pName" value="${esc(p.name)}" maxlength="24" aria-label="Nazwa pulpitu" style="width:170px;min-height:40px"><button class="btn small" id="pReset">Przywróć domyślny</button><button class="btn small" id="pDelete" ${list.length > 1 ? '' : 'disabled'}>Usuń pulpit</button>`;
  const bar = pHead() ? (pEdit ? `<div class="ppbar"><span class="t13 muted">Edycja pulpitu „${esc(p.name)}”</span><div class="row" style="gap:6px;flex-wrap:wrap">${editTools}</div></div>` : '')
    : `<div class="ppbar">${pChips()}<div class="row" style="gap:6px;flex-wrap:wrap">${pEdit ? editTools : ''}<button class="btn small ${pEdit ? 'acc' : ''}" id="pEditBtn">${pEdit ? 'Gotowe' : 'Edytuj układ'}</button></div></div>`;
  return `${dHeader()}<div class="pwrap ${pEdit ? 'edit' : ''}">
    ${bar}
    <div class="pmain"><div class="pscroll" id="pscroll"><div class="pgrid" id="pgrid">${p.items.map(pWin).join('')}</div>
      ${p.items.length ? '' : `<div class="pempty">${pEdit ? 'Pulpit jest pusty. Przeciągnij tu okno z listy po prawej.' : 'Pulpit jest pusty. Naciśnij „Edytuj układ” i wybierz okna.'}</div>`}</div>${pal}</div></div>`;
}
function pMapKill() { if (pMap) { try { pMap.remove(); } catch { /* już usunięta */ } pMap = null; pMapGroup = null; pMapHold.list = []; } }
/* mini-mapa rysuje to samo co mapa akcji (sektory, punkty, kręgi, zespoły, ślady, tropy, drony) — tymi samymi funkcjami,
   na chwilę podstawiając swoją mapę i warstwę; o tym, co widać, decydują te same ptaszki „na mapie” */
function pMapDraw() {
  if (!pMap) return;
  const sm = map, sl = layers, sd = dtab;
  map = pMap; layers = pMapGroup; dtab = 'mapa';
  try {
    layers.clearLayers();
    drawLkp(true, store.get('ringsOn', true));
    if (visOn('sektory')) drawSectors(false);
    if (visOn('slady')) for (const m of A.members.values()) if (m.id && m.track.length > 1) L.polyline(m.track.map((x) => [x[0], x[1]]), { color: kindCol(kindOf(m.id)), weight: 2, opacity: 0.7, interactive: false }).addTo(layers);
    if (visOn('punkty')) drawPoints();
    if (visOn('ludzie')) drawMembers();
    if (visOn('tropy')) drawClues(undefined);
    if (visOn('drony')) drawDrones();
  } catch (e) { console.error(e); } finally { map = sm; layers = sl; dtab = sd; }
  if (!pMapFit) {
    const pts = [];   // kadr: sektory, ludzie, punkty i tropy (bez kręgów, które sięgają kilku kilometrów)
    for (const x of A.sectors.values()) (x.points || []).forEach((q) => pts.push([q.lat, q.lon]));
    for (const m of A.members.values()) if (m.id && m.lat != null) pts.push([m.lat, m.lon]);
    for (const q of A.points.values()) if (q.lat != null) pts.push([q.lat, q.lon]);
    for (const e of clues()) if (e.lat != null) pts.push([e.lat, e.lon]);
    if (A.action) pts.push([A.action.baseLat, A.action.baseLon]);
    if (pts.length > 1) { pMapFit = true; pMap.fitBounds(L.latLngBounds(pts), { padding: [28, 28], maxZoom: 16, animate: false }); }
    else if (pts.length) { pMapFit = true; pMap.setView(pts[0], 14, { animate: false }); }
  }
}
function pMapInit() {
  const el = $('pmap'); if (!el || pMap) return;
  const c = A.action ? [A.action.baseLat, A.action.baseLon] : pos.lat != null ? [pos.lat, pos.lon] : [unitBase().lat, unitBase().lon];
  /* 20.12.2026: mini-mapa to zawsze zwykła mapa rastrowa z najszybszym podkładem — bez silnika wektorowego, cieniowania i nakładek (pokazuje się od razu) */
  pMap = L.map(el, { zoomControl: false, attributionControl: false, fadeAnimation: false }).setView(c, 13);
  applyLayers(pMap, pMapHold, { fast: true }); pMapGroup = L.layerGroup().addTo(pMap); pMapFit = false;
  pMapDraw(); setTimeout(() => { if (pMap) { pMap.invalidateSize({ pan: false }); pMapFit = false; pMapDraw(); } }, 60);
}
/* odświeżenie danych bez przebudowy układu (mapa nie skacze, notatka nie gubi kursora) */
function pRefresh() {
  if (pBusy) return;
  const p = curPulpit();
  for (const it of p.items) { if (P_STATIC.includes(it.k)) continue; const b = app.querySelector(`[data-pw="${it.id}"] [data-pwb]`); if (b) { const st = b.scrollTop; b.innerHTML = P_BODY[it.k](it); b.scrollTop = st; } }
  pMapDraw();
  if ($('hdrChips')) $('hdrChips').innerHTML = hdrChips();
  if ($('alarmBar')) $('alarmBar').innerHTML = alarmBar();
  app.querySelectorAll('.pgrid [data-go]').forEach((b) => (b.onclick = () => go(b.dataset.go)));
  bindAcks(); bindAlarm(); updRail();
}
function bindPulpit() {
  const grid = $('pgrid'); if (!grid) return;
  const sc = $('pscroll'); sc.scrollTop = pScroll; sc.onscroll = () => { pScroll = sc.scrollTop; };
  app.querySelectorAll('[data-psel]').forEach((b) => (b.onclick = () => { pScroll = 0; selectPulpit(b.dataset.psel); }));
  if ($('pNew')) $('pNew').onclick = () => act(() => { addPulpit(); pEdit = true; pScroll = 0; render(true); });
  if ($('pEditBtn')) $('pEditBtn').onclick = () => { pEdit = !pEdit; render(true); };
  if ($('pName')) $('pName').onchange = () => renamePulpit($('pName').value);
  if ($('pReset')) $('pReset').onclick = async () => { if (await askConfirm('Przywrócić domyślny układ tego pulpitu? Obecne okna i notatki z niego znikną.')) resetPulpit(); };
  if ($('pDelete')) $('pDelete').onclick = async () => { if (await askConfirm(`Usunąć pulpit „${curPulpit().name}”?`)) act(() => { pScroll = 0; removePulpit(); }); };
  app.querySelectorAll('[data-pnote]').forEach((t) => { t.oninput = () => setItemText(t.dataset.pnote, t.value); });
  pMapInit();
  if (!pEdit) return;
  const idOf = (el) => el.closest('.pwin').dataset.pw, idx = (id) => curPulpit().items.findIndex((i) => i.id === id);
  app.querySelectorAll('[data-pdel]').forEach((b) => (b.onclick = () => removeItem(idOf(b))));
  app.querySelectorAll('[data-pshift]').forEach((b) => (b.onclick = () => shiftItem(idOf(b), +b.dataset.pshift)));
  app.querySelectorAll('[data-padd]').forEach((b) => {
    b.onclick = () => act(() => { addItem(b.dataset.padd); pScroll = 1e6; });
    b.ondragstart = (e) => { pDrag = { add: b.dataset.padd }; e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/plain', b.dataset.padd); };
    b.ondragend = () => pDragEnd();
  });
  const clear = () => { grid.querySelectorAll('.dropL, .dropR').forEach((x) => x.classList.remove('dropL', 'dropR')); sc.classList.remove('dropEnd'); };
  const pDragEnd = () => { pDrag = null; pDrop = null; pBusy = false; clear(); grid.querySelectorAll('.dragging').forEach((x) => x.classList.remove('dragging')); };
  grid.querySelectorAll('.pwin').forEach((w) => {
    w.ondragstart = (e) => { if (pBusy && !pDrag) { e.preventDefault(); return; } pDrag = { mv: w.dataset.pw }; pBusy = true; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', w.dataset.pw); setTimeout(() => w.classList.add('dragging'), 0); };
    w.ondragend = () => pDragEnd();
  });
  sc.ondragover = (e) => {
    if (!pDrag) return;
    e.preventDefault(); e.dataTransfer.dropEffect = pDrag.add ? 'copy' : 'move';
    clear();
    const w = e.target.closest ? e.target.closest('.pwin') : null;
    if (w && w.dataset.pw !== pDrag.mv) { const r = w.getBoundingClientRect(), after = e.clientX > r.left + r.width / 2; w.classList.add(after ? 'dropR' : 'dropL'); pDrop = idx(w.dataset.pw) + (after ? 1 : 0); }
    else if (!w) { pDrop = curPulpit().items.length; sc.classList.add('dropEnd'); }
  };
  sc.ondragleave = (e) => { if (!sc.contains(e.relatedTarget)) clear(); };
  sc.ondrop = (e) => {
    if (!pDrag) return;
    e.preventDefault();
    const d = pDrag, at = pDrop == null ? curPulpit().items.length : pDrop;
    pDragEnd();
    act(() => { if (d.add) addItem(d.add, at); else moveItem(d.mv, at); });
  };
  /* zmiana rozmiaru rogiem: szerokość w kolumnach siatki, wysokość w wierszach */
  grid.querySelectorAll('[data-prs]').forEach((h) => {
    h.onpointerdown = (e) => {
      e.preventDefault(); e.stopPropagation();
      const win = h.closest('.pwin'), id = win.dataset.pw, g = grid.getBoundingClientRect(), r = win.getBoundingClientRect(), col = (g.width - PGAP * (P_COLS - 1)) / P_COLS, badge = win.querySelector('.psize');
      let w = null, hh = null;
      pBusy = true; win.classList.add('resizing'); win.draggable = false;
      try { h.setPointerCapture(e.pointerId); } catch { /* starsza przeglądarka */ }
      const mv = (ev) => {
        w = Math.max(P_MIN_W, Math.min(P_COLS, Math.round((ev.clientX - r.left + PGAP) / (col + PGAP))));
        hh = Math.max(1, Math.min(P_MAX_H, Math.round((ev.clientY - r.top + PGAP) / (PROW + PGAP))));
        win.style.gridColumn = `span ${w}`; win.style.gridRow = `span ${hh}`; if (badge) badge.textContent = `${w}×${hh}`;
      };
      const up = () => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); pBusy = false; win.classList.remove('resizing'); if (w != null) resizeItem(id, w, hh); else win.draggable = true; };
      h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
    };
  });
}
pulpit.on('change', () => { if (me.isCmd && dtab === 'pulpit') render(true); });
setInterval(() => { document.querySelectorAll('[data-pnow]').forEach((e) => { e.textContent = new Date().toLocaleTimeString('pl-PL'); }); }, 1000);

/* ---------- PIN dowódcy (zabezpieczenie przed przypadkowym przełączeniem roli) ---------- */
const PIN_SALT = 'mesar-pin:';
async function pinHash(pin) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(PIN_SALT + pin)); return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join(''); }
async function storedPinHash() { return store.get('cmdPin', null); }   // 15.12.2026 (audyt 3.4): bez domyślnego PIN-u 7896 — przy pierwszym wejściu dowódca ustala własny
async function setupLocalPin() {
  for (let i = 0; i < 3; i++) {
    const a = await askPin('Ustal PIN dowódcy', i ? 'PIN-y się różniły — jeszcze raz' : 'Pierwsze wejście jako dowódca na tym urządzeniu — wybierz 4 cyfry'); if (a == null) return false;
    const b = await askPin('Powtórz PIN', ''); if (b == null) return false;
    if (a === b) { store.set('cmdPin', await pinHash(a)); toast('PIN dowódcy ustawiony', 2500); return true; }
  }
  return false;
}
function askPin(title, sub = '') {
  return new Promise((resolve) => {
    let v = '';
    const el = document.createElement('div'); el.id = 'pinScreen';
    const draw = (err) => {
      el.innerHTML = `<div class="pinbox"><div class="t20">${esc(title)}</div><div class="t13 muted">${esc(sub)}</div>
        <div class="pindots">${[0, 1, 2, 3].map((i) => `<span class="${i < v.length ? 'on' : ''}"></span>`).join('')}</div>
        <div class="t13 bad" style="min-height:18px">${err || ''}</div>
        <div class="pinpad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', 'x', '0', '<'].map((k) => `<button data-k="${k}" aria-label="${k === 'x' ? 'Anuluj' : k === '<' ? 'Usuń' : k}">${k === 'x' ? 'Anuluj' : k === '<' ? '⌫' : k}</button>`).join('')}</div></div>`;
      el.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => {
        const k = b.dataset.k;
        if (k === 'x') { el.remove(); return resolve(null); }
        if (k === '<') { v = v.slice(0, -1); return draw(); }
        if (v.length < 4) v += k;
        draw();
        if (v.length === 4) setTimeout(() => { el.remove(); resolve(v); }, 120);
      }));
    };
    draw(); document.body.appendChild(el);
  });
}
async function checkCmdPin() {
  if (ACC.web && ACC.user) {
    if (!canCommand()) { toast('Twoje konto ma rolę ratownika — rolę dowódcy nadaje administrator', 4000); return false; }
    if (!hasAccountPin()) return newAccountPin('Ustal PIN dowódcy', 'Pierwsze wejście jako dowódca — wybierz 4 cyfry');
    for (let i = 0; i < 3; i++) {
      const p = await askPin('PIN dowódcy', i ? 'Błędny PIN — spróbuj ponownie' : 'Podaj swój PIN dowódcy');
      if (p == null) return false;
      if (await verifyAccountPin(p)) { lastPin = p; return true; }
      navigator.vibrate?.(300);
    }
    toast('Trzy błędne próby — rola bez zmian. Zapomniany PIN skasuje administrator.', 4000);
    return false;
  }
  if (!store.get('cmdPin', null)) return setupLocalPin();
  for (let i = 0; i < 3; i++) {
    const p = await askPin('PIN dowódcy', i ? 'Błędny PIN — spróbuj ponownie' : 'Podaj PIN, aby przełączyć na dowódcę');
    if (p == null) return false;
    if ((await pinHash(p)) === (await storedPinHash())) return true;
    navigator.vibrate?.(300);
  }
  toast('Trzy błędne próby — rola bez zmian', 3000);
  return false;
}
/* ---------- konto: logowanie w aplikacji natywnej, numer telefonu, stały numer w sieci ---------- */
function loginScreen() {
  guestResume();   // telefon gościa: aplikacja otwarta ponownie w trakcie akcji wraca na stronę gościa
  let mode = 'konto';
  const el = document.createElement('div'); el.id = 'loginScreen'; el.className = 'pinscreen'; el.style.cssText = 'position:fixed;inset:0;z-index:2200;overflow:auto;display:flex;align-items:center;justify-content:center;background:var(--bg);padding:16px';
  const draw = (msg = '', ok = false) => {
    el.innerHTML = `<div class="pinbox" style="max-width:380px;width:100%"><div class="t20">MeSAR — logowanie</div>
      <div class="row" style="gap:6px;width:100%"><button class="stbtn ${mode === 'konto' ? 'on' : ''}" style="flex:1" data-lm="konto">Moje konto</button><button class="stbtn ${mode === 'woz' ? 'on' : ''}" style="flex:1" data-lm="woz">Telefon z bazy</button></div>
      ${mode === 'konto' ? `<div class="field" style="width:100%"><label for="lgEmail">E-mail</label><input id="lgEmail" type="email" autocomplete="username"></div>
        <div class="field" style="width:100%"><label for="lgPass">Hasło</label><input id="lgPass" type="password" autocomplete="current-password"></div>
        <button class="btn acc big" style="width:100%" id="lgGo">Zaloguj</button>
        <button class="btn small" id="lgForgot">Nie pamiętam hasła</button>`
      : `<div class="t13 muted">Telefony grupy „Ratownik 1–6”. Kod parowania (6 cyfr) daje admin w panelu kont na mesar.pl.</div>
        <div class="field" style="width:100%"><label for="lgCode">Kod parowania</label><input id="lgCode" inputmode="numeric" maxlength="6" autocomplete="one-time-code" style="font-size:24px;letter-spacing:6px;text-align:center"></div>
        <button class="btn acc big" style="width:100%" id="lgPair">Sparuj telefon</button>`}
      <div class="t13 ${ok ? 'ok' : 'bad'}" style="min-height:18px">${esc(msg)}</div>
      <div class="t12 muted">Po zalogowaniu aplikacja działa także bez internetu.</div>
      ${GUEST_IN_APP ? '<div style="width:100%;border-top:1px solid var(--bord);padding-top:12px;display:flex;flex-direction:column;gap:6px;align-items:center"><button class="btn" style="width:100%" id="lgGuest">Gość — kod QR akcji</button><div class="t12 muted" style="text-align:center">Inna OSP, policja, PCK: wejście do jednej akcji bez konta.</div></div>' : ''}</div>`;
    if (el.querySelector('#lgGuest')) el.querySelector('#lgGuest').onclick = () => guestEntry();
    el.querySelectorAll('[data-lm]').forEach((b) => (b.onclick = () => { mode = b.dataset.lm; draw(); }));
    const done = () => { el.remove(); location.reload(); };
    const run = async (f) => { try { await f(); } catch (e) { draw(navigator.onLine ? e.message : 'Brak internetu — pierwsze logowanie wymaga połączenia'); } };
    if (el.querySelector('#lgGo')) el.querySelector('#lgGo').onclick = () => run(async () => { await loginPassword(el.querySelector('#lgEmail').value.trim(), el.querySelector('#lgPass').value); done(); });
    if (el.querySelector('#lgForgot')) el.querySelector('#lgForgot').onclick = () => run(async () => { const e = el.querySelector('#lgEmail').value.trim(); if (!e) return draw('Wpisz najpierw e-mail'); await forgotPassword(e); draw('Jeśli konto istnieje, link do ustawienia hasła jest na e-mailu.', true); });
    if (el.querySelector('#lgPair')) el.querySelector('#lgPair').onclick = () => run(async () => { await pairDevice(el.querySelector('#lgCode').value.trim()); done(); });
  };
  draw(); document.body.appendChild(el);
}
let phoneAsked = false;
function askPhone(force) {
  if (phoneAsked && !force) return; phoneAsked = true;
  const el = document.createElement('div'); el.id = 'pinScreen';
  el.innerHTML = `<div class="pinbox" style="max-width:380px"><div class="t20">Numer telefonu</div>
    <div class="t13 muted">${isDevice() ? 'Numer tego telefonu z bazy' : 'Twój numer'} — widzi go tylko dowódca, żeby mógł zadzwonić w akcji.</div>
    <div class="field" style="width:100%"><label for="phIn">Telefon</label><input id="phIn" type="tel" inputmode="tel" value="${esc(ACC.user?.phone || '')}" placeholder="600 000 000"></div>
    <button class="btn acc big" style="width:100%" id="phSave">Zapisz</button>${force ? '<button class="btn small" id="phX">Anuluj</button>' : ''}
    <div class="t13 bad" id="phErr" style="min-height:18px"></div></div>`;
  document.body.appendChild(el);
  el.querySelector('#phSave').onclick = async () => {
    const v = el.querySelector('#phIn').value.trim();
    if (v.replace(/\D/g, '').length < 9) { el.querySelector('#phErr').textContent = 'Podaj numer (co najmniej 9 cyfr)'; return; }
    try { await updateMe({ phone: v }); el.remove(); toast('Numer zapisany', 2000); render(true); } catch (e) { el.querySelector('#phErr').textContent = e.message; }
  };
  if (el.querySelector('#phX')) el.querySelector('#phX').onclick = () => el.remove();
}
/** konto ma stały numer w sieci (Ratownik 1–6 albo przydzielony do osoby) i nazwę — ustaw je w aplikacji */
function applyAccountIdentity() {
  const u = ACC.user; if (!u || !u.netno) return;
  store.set('rescuerId', u.netno); store.set('fixedId', true);
  const r = roster(); const n = accountLabel();
  if (n && r[u.netno] !== n) { r[u.netno] = n; setRoster(r); }
  if (!me.isCmd && me.id !== u.netno) { me.id = u.netno; pushSarVars(me.id, me.team); hello().catch(() => {}); render(true); }
}
/* ---------- Demo akcji: całe ćwiczenie w jednym urządzeniu, bez radia i internetu ---------- */
async function startFullDemo() {
  if (A.action && !demo.on && !await askConfirm('Demo zastąpi bieżącą akcję w tym urządzeniu (nic nie zostanie wysłane do innych). Dalej?')) return;
  if (demo.on) stopDemo();
  stopNet(); resetLocal();
  startDemo(true);
  if (me.isCmd) {
    const B = DEMO_BASE;
    Object.assign(wyw, { profile: 'demencja', teren: 'gory', kto: 'Pan Jan (DEMO)', wiek: '78', ubior: 'czerwona kurtka, laska', zdrowie: 'demencja, cukrzyca', lkp: { lat: B.lat + B.sy * 0.0012, lon: B.lon - 0.0068 } });
    store.set('wywiad', wyw);
    await startAction({ name: B.name, lat: B.lat, lon: B.lon, interval: 30 });
    await savePoint({ no: nextPointNo(), kind: 0, lat: B.lat - B.sy * 0.0005, lon: B.lon - 0.0002, radius: 0, name: 'Sztab' });
    await savePoint({ no: nextPointNo(), kind: 1, lat: B.lat + B.sy * 0.0012, lon: B.lon - 0.0068, radius: 150, name: 'Dom' });
    await savePoint({ no: nextPointNo(), kind: 2, lat: B.lat + B.sy * 0.0062, lon: B.lon - 0.0041, radius: 80, name: 'Szałas' });
    startGuestDemo(B.name, B);
    toast('Demo akcji: za chwilę zgłoszą się ratownicy (Zespoły), potem znaleziska, brak kontaktu, SOS i raport z sektora', 7000);
    go('mapa');
  } else {
    toast('Demo akcji: za chwilę dowódca ogłosi akcję — dołącz na ekranie startowym', 6000);
    go('start');
  }
}
/* ---------- demo planowania krok po kroku (plandemo.js, 15.12.2026) ----------
 * Przykładowa osoba przy zaporze w Wapienicy; tylko przed akcją (bez ramek radia). Kopia wywiadu, sektorów i POA wraca po zakończeniu. */
const PD_LKP = { lat: 49.77335, lon: 18.97189 };
async function startPlanDemoUI() {
  if (!me.isCmd) return;
  if (A.action) return showInfo('Demo planowania działa przed akcją.\n\nZakończ bieżącą akcję albo demo akcji i uruchom je jeszcze raz.');
  if (planEff().src !== 'mesar' && !await askConfirm('Demo planowania przełączy źródło planu na MeSAR. Dalej?')) return;
  if (!store.get('pdemoBak', null)) store.set('pdemoBak', { wyw: JSON.parse(JSON.stringify(wyw)), secs: [...A.sectors.values()], ps: psGet(), base: PT.base, src: planSrc() });
  if (planSrc() !== 'mesar') store.set('planSrc', 'mesar');
  for (const no of [...A.sectors.keys()]) await deleteSector(no);
  const t = new Date(Date.now() - 3 * 3600e3), hm = String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0');
  for (const k of Object.keys(wyw)) delete wyw[k];
  Object.assign(wyw, { profile: 'demencja', teren: 'gory', kto: 'Pan Jan (DEMO)', wiek: '78', plec: 'M', transport: 'pieszo', kiedy: 'dziś ' + hm, ubior: 'czerwona kurtka, laska', zdrowie: 'demencja, cukrzyca', nazwa: 'Demo planowania — Wapienica', lkp: { ...PD_LKP } });
  store.set('wywiad', wyw); wywPlacesSync();
  PT.theo = null; PT.marks = null; PT.err = ''; PT.base = 'teo'; store.set('planBase', 'teo'); PW.res = null; PW.err = ''; psSet({ final: null, src: '', model: null, raters: [], passes: {}, hist: [] });
  splitPrev = null; areaPts = null;
  if (map) map.setView([PD_LKP.lat - 0.004, PD_LKP.lon - 0.003], 14);
  render(true);
  const m = await import('./plandemo.js');
  await m.startPlanDemo({
    go, dtab: () => dtab, openStep(n) { PU.step = n; planUi(); },
    st: () => ({ theo: !!(PT.theo && wyw.lkp && Math.abs(PT.theo.lkp.lat - wyw.lkp.lat) < 1e-6), marks: !!PT.marks, wed: wedOk(), prev: !!splitPrev, base: PT.base, secs: planSecs().length, poa: !!psGet().final, busy: PT.busy || PW.busy, err: PT.err || PW.err }),
    async end(restore) {
      const b = store.get('pdemoBak', null); store.set('pdemoBak', null);
      if (restore && b) {
        splitPrev = null; areaPts = null;
        for (const no of [...A.sectors.keys()]) await deleteSector(no);
        for (const sc of b.secs || []) await sendSector(sc);
        for (const k of Object.keys(wyw)) delete wyw[k]; Object.assign(wyw, b.wyw || {}); store.set('wywiad', wyw); wywPlacesSync();
        psSet(b.ps || { final: null, src: '', model: null, raters: [], passes: {}, hist: [] }); PT.base = b.base || 'teo'; store.set('planBase', PT.base);
        if (b.src) store.set('planSrc', b.src);
        PT.theo = null; PT.marks = null; PW.res = null;
        toast('Demo planowania zakończone — wywiad i sektory wróciły', 3500);
      } else toast('Demo planowania zakończone — dane z demo zostały', 3500);
      updateMap(); render(true);
    },
  });
}
/* ---------- ĆWICZENIE: symulator dowódcy z zespołami AI (S1, 17.12.2026; cwiczenie.js, cwsim.js, docs/SYMULATOR.md) ---------- */
const exCtx = {
  isolate() {
    if (!store.get('exBak', null)) store.set('exBak', { wyw: JSON.parse(JSON.stringify(wyw)) });
    for (const k of Object.keys(wyw)) delete wyw[k];
    wyw.profile = 'demencja'; store.set('wywiad', wyw); wywPlacesSync();
    PT.theo = null; PT.marks = null; PW.res = null;
    demo.on = true; stopNet();
  },
  restore() {
    demo.on = false; demo.ex = false;
    const b = store.get('exBak', null); store.set('exBak', null);
    for (const k of Object.keys(wyw)) delete wyw[k];
    Object.assign(wyw, (b && b.wyw) || { profile: 'demencja' }); store.set('wywiad', wyw); wywPlacesSync();
    PT.theo = null; PT.marks = null; PW.res = null;
    $('exBar')?.remove();
    updTransport(); startNet(channelCfg().secret);
    render(true);
  },
  log(text) { addLog({ id: 0, kind: 'akcja', text }); },
  busy(text) { toast(text, 3000); },
  changed() { exBar(); },
  found(r) { setTimeout(() => exAarDialog(r, false), 1800); },
};
const exDlgCss = () => { if ($('exdlgcss')) return; const s = document.createElement('style'); s.id = 'exdlgcss'; s.textContent = `.exdlg{position:fixed;inset:0;z-index:19000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.6)}
.exdlg .box{width:100%;max-width:640px;max-height:calc(100vh - 40px);overflow:auto;display:flex;flex-direction:column;gap:10px;padding:20px;border-radius:18px;background:var(--surf);border:1px solid var(--bord2);color:var(--text)}
.exdlg h3{margin:0;font-size:19px}.exdlg .opts{display:flex;gap:6px;flex-wrap:wrap}.exdlg table{width:100%;border-collapse:collapse;font-size:13.5px}.exdlg td,.exdlg th{padding:5px 6px;border-bottom:1px solid var(--bord);text-align:left}
.exdlg .big{font-size:22px;font-weight:800}.exdlg .foot{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:6px}`; document.head.appendChild(s); };
function exDialog(html, bind) {
  exDlgCss(); $('exDlg')?.remove();
  const el = document.createElement('div'); el.id = 'exDlg'; el.className = 'exdlg'; el.innerHTML = `<div class="box">${html}</div>`;
  document.body.appendChild(el);
  const close = () => el.remove();
  el.onclick = (e) => { if (e.target === el) close(); };
  el.querySelectorAll('[data-close]').forEach((b) => (b.onclick = close));
  bind && bind(el, close);
  return el;
}
function exStartDialog() {
  if (!me.isCmd) return;
  if (A.action) return showInfo('Ćwiczenie zakłada własną akcję.\n\nZakończ bieżącą akcję (albo demo) i uruchom ćwiczenie jeszcze raz.');
  const sc = SCENARIOS[0]; let level = 'podpowiedzi', speed = 2;
  exDialog(`<h3>Ćwiczenie dowódcy — symulator</h3>
    <div class="t13 muted">Prowadzisz akcję na zwykłym MeSAR, a zespoły w terenie odgrywa symulator: przyjeżdżają grupami, idą do sektorów, przeszukują, meldują i mogą znaleźć zaginionego. <b>Nic nie idzie radiem ani internetem</b> — łącze internetowe jest na czas ćwiczenia wyłączone.</div>
    <div class="card" style="padding:10px 12px"><b>${esc(sc.name)}</b><div class="t13 muted">${esc(sc.brief[0])}</div></div>
    <div class="t13"><b>Poziom</b></div><div class="opts">${[['podpowiedzi', 'Z podpowiedziami — grupy zatwierdzone i w zespołach od razu'], ['realizm', 'Pełny realizm — zatwierdzasz i układasz zespoły sam, zespoły czasem się mylą']].map(([k, n]) => `<button class="btn small ${k === level ? 'acc' : ''}" data-lv="${k}">${n}</button>`).join('')}</div>
    <div class="t13"><b>Tempo czasu</b></div><div class="opts">${[1, 2, 5].map((v) => `<button class="btn small ${v === speed ? 'acc' : ''}" data-sp="${v}">×${v}</button>`).join('')}</div>
    <label class="t13">Ziarno losowania (puste = losowe; to samo ziarno = ta sama droga zaginionego, do porównań między dowódcami)<input id="exSeed" inputmode="numeric" placeholder="np. 4821" style="width:100%;margin-top:4px"></label>
    <div class="t12 muted">Twój wywiad i plan zostaną odłożone na bok i wrócą po ćwiczeniu. Etap S1: jeden scenariusz, zespoły piesze (szybka trójka, tyraliera), łączność bez zakłóceń.</div>
    <div class="foot"><button class="btn" data-close>Anuluj</button><button class="btn acc" id="exGo">Rozpocznij ćwiczenie</button></div>`, (el, close) => {
    const sel = (a, v) => el.querySelectorAll(`[data-${a}]`).forEach((b) => b.classList.toggle('acc', b.dataset[a] === String(v)));
    el.querySelectorAll('[data-lv]').forEach((b) => (b.onclick = () => { level = b.dataset.lv; sel('lv', level); }));
    el.querySelectorAll('[data-sp]').forEach((b) => (b.onclick = () => { speed = +b.dataset.sp; sel('sp', speed); }));
    el.querySelector('#exGo').onclick = async () => {
      const sd = parseInt(el.querySelector('#exSeed').value, 10);
      el.querySelector('#exGo').disabled = true; el.querySelector('#exGo').textContent = 'Przygotowuję teren i drogę zaginionego…';
      try {
        if (demo.on && !demo.ex) { stopDemo(); }
        await startExercise({ id: sc.id, level, speed, ...(sd > 0 ? { seed: sd } : {}) }, exCtx);
        close(); go('mapa'); if (map) map.setView([sc.base.lat, sc.base.lon], 15);
        exBar(); exBrief();
      } catch (e) { close(); demo.ex = false; showInfo('Nie udało się uruchomić ćwiczenia.\n\n' + (e.message || e)); }
    };
  });
}
function exBar() {
  if (!EX.on) { $('exBar')?.remove(); return; }
  let el = $('exBar'); if (!el) { el = document.createElement('div'); el.id = 'exBar'; el.className = 'showbar exbar'; document.body.appendChild(el); }
  const env = exEnv(), sig = `${exClock()}|${EX.paused}|${EX.speed}|${EX.show}|${env ? env.text : ''}`; if (el.dataset.sig === sig) return; el.dataset.sig = sig;
  el.innerHTML = `<div class="row between" style="gap:8px;flex-wrap:wrap"><b>ĆWICZENIE · ${exClock()} <span class="muted t13">(ćw. ${exElapsed()}, ×${EX.speed}${EX.paused ? ', pauza' : ''})</span> <span class="t13" style="font-weight:400">${env ? esc(env.text) : ''}</span></b>
    <span class="row" style="gap:6px;flex-wrap:wrap"><button class="btn small" data-ex="pause">${EX.paused ? 'Wznów' : 'Pauza'}</button><button class="btn small" data-ex="speed">×${EX.speed === 1 ? 2 : EX.speed === 2 ? 5 : 1}</button><button class="btn small" data-ex="brief">Zgłoszenie</button><button class="btn small ${EX.show ? 'acc' : ''}" data-ex="lead">Prowadzący</button><button class="btn small" data-ex="end">Zakończ</button></span></div>`;
  el.querySelectorAll('[data-ex]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.ex;
    if (k === 'pause') setPaused(!EX.paused);
    else if (k === 'speed') setSpeed(EX.speed === 1 ? 2 : EX.speed === 2 ? 5 : 1);
    else if (k === 'brief') exBrief();
    else if (k === 'lead') act(exLead);
    else if (k === 'end') act(exEnd);
    el.dataset.sig = ''; exBar();
  }));
}
function exBrief() {
  const sc = EX.sc; if (!sc) return;
  const seen = new Date(Date.now() - (sc.lastSeenMin * 60 + (EX.sim ? EX.sim.t : 0)) * 1000), hm = String(seen.getHours()).padStart(2, '0') + ':' + String(seen.getMinutes()).padStart(2, '0');
  exDialog(`<h3>Zgłoszenie</h3>${sc.brief.map((l) => `<div class="t13">${esc(l)}</div>`).join('')}
    <div class="t12 muted">Czas ćwiczenia: ${exClock()}. W wywiadzie MeSAR godzinę ostatniego widzenia wpisz według zegara komputera: <b>dziś ${hm}</b> (to samo co ${sc.lastSeenMin} min przed zgłoszeniem).</div>
    <div class="foot">${EX.level !== 'realizm' ? '<button class="btn" id="exWyw">Wpisz zgłoszenie do wywiadu</button>' : ''}<button class="btn acc" data-close>Rozumiem</button></div>`, (el, close) => {
    const b = el.querySelector('#exWyw');
    if (b) b.onclick = () => { Object.assign(wyw, { profile: sc.cat, kto: sc.person.name, wiek: String(sc.person.age), plec: sc.person.sex, ubior: sc.person.look, transport: 'pieszo', kiedy: 'dziś ' + hm, nazwa: A.action ? A.action.name : '', lkp: { ...sc.lkp } }); store.set('wywiad', wyw); wywPlacesSync(); PT.theo = null; close(); toast('Zgłoszenie wpisane do wywiadu — sprawdź je w zakładce Wywiad', 4000); render(true); };
  });
}
async function exLead() {
  if (!EX.show && !await askConfirm('Podgląd prowadzącego pokazuje na mapie, gdzie naprawdę jest zaginiony i jego drogę.\n\nWłączyć? (dowódca ćwiczący nie powinien go widzieć)')) return;
  EX.show = !EX.show; updateMap();
}
async function exEnd() {
  if (!EX.on) return;
  if (!await askConfirm('Zakończyć ćwiczenie? Akcja ćwiczenia zostanie zamknięta i zobaczysz odprawę.')) return;
  const r = exAarNow();
  if (A.action) { await archiveNow({ ended: true, lkp: wyw.lkp, coverage }).catch(() => {}); await endAction().catch(() => {}); }
  stopExercise(); clearChat();
  exAarDialog(r, true);
}
const exFmtMin = (m) => (m == null ? '—' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`);
function exAarDialog(r, ended) {
  const res = r.found ? `<div class="big ok">Odnaleziony po ${exFmtMin(r.found.min)} ćwiczenia</div><div class="t13">Znalazł zespół ${esc((r.teams.find((t) => t.no === r.found.team) || {}).name || r.found.team)} (${esc(exModeTxt(r.found.mode))}) · stan: ${EX_STATE[r.found.state] || '?'} · ${r.personDistM} m od miejsca ostatniego widzenia</div>`
    : `<div class="big warn">Nie odnaleziony</div><div class="t13">Zaginiony był ${r.personDistM} m od miejsca ostatniego widzenia, ${r.personSector ? 'w sektorze ' + esc(secName(r.personSector)) : 'poza wszystkimi sektorami'} (${exFmtMin(r.sinceLastSeenMin)} od ostatniego widzenia), stan: ${EX_STATE[r.state] || '?'}.</div>`;
  const heatOk = (r.heat || []).find((h) => h.real), heatFalse = (r.heat || []).filter((h) => !h.real).length;
  exDialog(`<h3>Odprawa po ćwiczeniu</h3>${res}
    <table><tr><td>Pierwszy zespół wysłany do sektora</td><td><b>${exFmtMin(r.firstDispatchMin)}</b> od zgłoszenia</td></tr>
      <tr><td>Znalezisko (${esc(SCENARIOS[0].clue.text)})</td><td>${r.clue != null ? 'znalezione po ' + exFmtMin(r.clue) : 'nie znalezione'}</td></tr>
      <tr><td>Szansa wykrycia w miejscu, gdzie był zaginiony (łączne POD z przejść zespołów)</td><td><b>${r.podAtPerson ?? '—'}%</b></td></tr>
      <tr><td>Termowizja z drona</td><td>${heatOk ? 'punkt ciepła na zaginionym po ' + exFmtMin(heatOk.min) : 'nie wykryła zaginionego'}${heatFalse ? ` · fałszywe punkty ciepła: ${heatFalse}` : ''}</td></tr>
      ${r.falseClues ? `<tr><td>Fałszywe znaleziska</td><td>${r.falseClues}</td></tr>` : ''}
      <tr><td>Zmierzch</td><td>${r.nightMin != null ? 'po ' + exFmtMin(r.nightMin) + ' ćwiczenia' : 'przed zmrokiem'}</td></tr>
      <tr><td>Czas ćwiczenia</td><td>${exFmtMin(Math.round(r.t / 60))}</td></tr>
      <tr><td>Scenariusz</td><td>${esc(r.sc)} · ziarno ${r.seed} · ${r.level === 'realizm' ? 'pełny realizm' : 'z podpowiedziami'}</td></tr>
      <tr><td>Teren</td><td>${esc(r.terrain)}</td></tr></table>
    <div class="t13"><b>Zespoły</b></div><table><tr><th>Zespół</th><th>Sposób</th><th>W ruchu</th><th>Czekał</th><th>Pokrycie</th></tr>${r.teams.map((t) => `<tr><td>${esc(t.name)}</td><td>${esc(exModeTxt(t.mode))}${t.trackOk === false ? ' (nie podjął tropu)' : ''}</td><td>${exFmtMin(t.busyMin)}</td><td>${exFmtMin(t.idleMin)}</td><td>${t.pct != null ? t.pct + '%' : t.sector ? 'w trakcie' : '—'}${t.drift ? ' · zszedł z sektora' : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">żaden zespół nie dostał sektora</td></tr>'}</table>
    <details><summary class="t13">Przebieg (${r.log.length} zdarzeń; <i>kursywą</i> — czego dowódca w trakcie nie wiedział)</summary>${r.log.map((e) => `<div class="t12"${e.hidden ? ' style="font-style:italic"' : ''}><span class="muted">${exFmtMin(Math.round(e.t / 60))}</span> · ${esc(e.text)}</div>`).join('')}</details>
    <div class="foot"><button class="btn" id="exMap">${store.get('exAarMap', false) ? 'Ukryj na mapie' : 'Pokaż na mapie drogę zaginionego i ślady'}</button>${!ended ? '<button class="btn" id="exEndNow">Zakończ ćwiczenie</button>' : ''}<button class="btn acc" data-close>${ended ? 'Zamknij' : 'Ćwiczymy dalej'}</button></div>`, (el, close) => {
    el.querySelector('#exMap').onclick = () => { EX.aarShow = r; store.set('exAarMap', !store.get('exAarMap', false)); close(); go('mapa'); updateMap(); };
    const e2 = el.querySelector('#exEndNow'); if (e2) e2.onclick = () => { close(); act(exEnd); };
  });
}
/* mapa: podgląd prowadzącego (w trakcie) i odprawa (droga zaginionego, ślady zespołów, miejsce odnalezienia) */
function drawExercise() {
  if (A.action && !EX.on && store.get('exAarMap', false)) { store.set('exAarMap', false); EX.aarShow = null; }   // nowa akcja — odprawa ćwiczenia schodzi z mapy
  const live = EX.on && EX.sim && EX.show, r = !EX.on && store.get('exAarMap', false) ? EX.aarShow || EX.last_aar : null;
  /* 19.12.2026: odprawa na mapie ma przycisk „Ukryj” — po ćwiczeniu dane ćwiczenia nie zostają na mapie bez końca */
  const box = map && map.getContainer && map.getContainer().parentElement; let chip = box && box.querySelector('#exAarChip');
  if (!r) { if (chip) chip.remove(); } else if (box) {
    if (!chip) { chip = document.createElement('div'); chip.id = 'exAarChip'; chip.className = 'wedleg'; chip.style.cssText = 'left:50%;bottom:70px;transform:translateX(-50%);width:auto;flex-direction:row;gap:12px;align-items:center'; box.appendChild(chip); }
    chip.innerHTML = '<b>Odprawa ćwiczenia na mapie</b><span class="muted">droga zaginionego i ślady zespołów</span><button class="btn small acc" id="exAarHide">Ukryj</button>';
    chip.querySelector('#exAarHide').onclick = () => { store.set('exAarMap', false); EX.aarShow = null; chip.remove(); updateMap(); };
  }
  if (!live && !r) return;
  const path = live ? EX.sim.personPath() : r.path, mg = '#ff2bd6';
  if (r) for (const tr of r.tracks) if (tr.pts.length > 1) L.polyline(tr.pts.map((p) => [p.lat, p.lon]), { color: cssv('--muted'), weight: 2, opacity: 0.55, interactive: false }).addTo(layers);
  if (path.length > 1) L.polyline(path.map((p) => [p.lat, p.lon]), { color: mg, weight: 3, dashArray: '6 6', opacity: 0.9, interactive: false }).addTo(layers);
  const end = live ? EX.sim.personNow() : path[path.length - 1], lkp = live ? EX.sc.lkp : r.lkp, clue = live ? EX.sim.clueLL() : r.clueLL;
  L.circleMarker([lkp.lat, lkp.lon], { radius: 6, color: mg, weight: 2, fillOpacity: 0, interactive: false }).addTo(layers);
  L.circleMarker([clue.lat, clue.lon], { radius: 5, color: '#fff', weight: 2, fillColor: mg, fillOpacity: 0.6, interactive: false }).bindTooltip('znalezisko (kaszkiet)').addTo(layers);
  L.marker([end.lat, end.lon], { interactive: false, icon: L.divIcon({ className: 'wedlab', html: `<span style="border-color:${mg}">${live ? 'ZAGINIONY (prowadzący)' : r.found ? 'odnaleziony' : 'zaginiony — tu był'}</span>`, iconSize: null }) }).addTo(layers);
}

/* ---------- POKAZ 10 min z prawdziwym radiem (demo.js startShow) ---------- */
async function startShowUI() {
  if (show.on) return stopShowUI();
  const u = unitBase();
  if (!await askConfirm(`POKAZ (10 min)\n\nAkcja „POKAZ — poszukiwania” przy ${u.name} pójdzie radiem jak prawdziwa — radio ratownika dołączy do niej (zatwierdzisz go i przydzielisz do zespołu).\n\nObok: 6 symulowanych ratowników, dron, znaleziska, SOS, odnalezienie — tylko na tym ekranie.${A.action ? '\n\nBieżąca akcja zostanie zakończona.' : ''}\n\nZaczynamy?`)) return;
  if (demo.full) await stopFullDemo();
  if (A.action) { await archiveNow({ ended: true, lkp: wyw.lkp, coverage }).catch(() => {}); await endAction().catch(() => {}); }
  if (!hasTransport()) { setTransport(SHOW_NOOP); toast('Bez radia i internetu — pokaz tylko na tym ekranie', 5000); }
  const b = { lat: u.lat, lon: u.lon }, ll = (e, n) => ({ lat: b.lat + n / 111320, lon: b.lon + e / (111320 * Math.cos(b.lat * Math.PI / 180)) });
  const home = ll(-520, 60);
  Object.assign(wyw, { profile: 'demencja', teren: 'gory', kto: 'Pan Jan (POKAZ)', wiek: '78', ubior: 'czerwona kurtka i czapka, laska', zdrowie: 'demencja, cukrzyca', lkp: home, nazwa: 'POKAZ — poszukiwania' });
  store.set('wywiad', wyw);
  await startAction({ name: 'POKAZ — poszukiwania', lat: b.lat, lon: b.lon, interval: 30, clearSectors: true, clearTeams: true });
  await savePoint({ no: nextPointNo(), kind: 0, lat: b.lat, lon: b.lon, radius: 0, name: 'Sztab' }).catch(() => {});
  await savePoint({ no: nextPointNo(), kind: 1, lat: home.lat, lon: home.lon, radius: 150, name: 'Dom' }).catch(() => {});
  const sz = ll(-820, 250); await savePoint({ no: nextPointNo(), kind: 2, lat: sz.lat, lon: sz.lon, radius: 80, name: 'Szałas' }).catch(() => {});
  startShow(b); showBarTick(); go('mapa');
  for (const ms of [2000, 10000, 40000]) setTimeout(() => { if (show.on && dtab === 'mapa') { fittedAll = -1; fitAll(); } }, ms);
}
async function stopShowUI() {
  if (!await askConfirm('Zakończyć pokaz? Akcja zostanie zakończona (radio ratownika też ją zamknie).')) return;
  stopShow();
  if (A.action) { await archiveNow({ ended: true, isDemo: true, lkp: wyw.lkp, coverage }).catch(() => {}); await endAction().catch(() => {}); }
  clearWyw();   // dane „Pana Jana” z pokazu nie zostają w Wywiadzie (10.12.2026)
  updTransport(); $('showBar')?.remove(); toast('Pokaz zakończony', 2500); render(true);
}
/* wywiad po zakończeniu akcji: dane osoby i nazwa akcji usunięte, profil zostaje */
function clearWyw() { for (const k of Object.keys(wyw)) if (k !== 'profile') delete wyw[k]; store.set('wywiad', wyw); wywPlacesSync(); }
/* pasek prowadzącego: czas, co się teraz dzieje, co za chwilę */
function showBarTick() {
  if (!show.on) { $('showBar')?.remove(); return; }
  let el = $('showBar'); if (!el) { el = document.createElement('div'); el.id = 'showBar'; el.className = 'showbar'; document.body.appendChild(el); }
  const { t, cur, nxt } = showStep(), mm = (v) => `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, '0')}`;
  el.innerHTML = `<div class="row between"><b>POKAZ ${mm(Math.min(t, SHOW_LEN))} / ${mm(SHOW_LEN)}</b><button class="btn small" id="showStop">Zakończ</button></div>
    <div class="t13">${esc(cur[2])}</div>${nxt ? `<div class="t12 muted">za ${mm(nxt[0] - t)}: ${esc(nxt[2])}</div>` : ''}`;
  el.querySelector('#showStop').onclick = stopShowUI;
  setTimeout(showBarTick, 1000);
}
async function stopFullDemo() {
  if (A.action) { await archiveNow({ ended: true, isDemo: true, lkp: wyw.lkp, coverage }).catch(() => {}); await endAction().catch(() => {}); }
  if (guestsOn()) await closeGuests().catch(() => {});
  await endScreens().catch(() => {});
  clearChat();
  resetLocal(); stopDemo(); clearWyw(); updTransport(); startNet(channelCfg().secret);
  toast('Demo zakończone', 2500); render(true);
}
let lastPin = '';
let showKey = false;
async function newAccountPin(title, sub, current) {
  const a = await askPin(title, sub); if (a == null) return false;
  const b = await askPin('Powtórz PIN', ''); if (b == null) return false;
  if (a !== b) { toast('PIN-y się różnią — spróbuj jeszcze raz', 3000); return false; }
  const r = await setAccountPin(a, current);
  toast(r.ok ? 'PIN dowódcy zapisany na Twoim koncie' : r.message, 3500);
  return r.ok;
}
async function changeCmdPin() {
  if (ACC.web && ACC.user) {
    lastPin = '';
    if (hasAccountPin() && !(await checkCmdPin())) return;
    await newAccountPin('Nowy PIN', '4 cyfry', lastPin);
    return;
  }
  if (!(await checkCmdPin())) return;
  const a = await askPin('Nowy PIN', '4 cyfry'); if (a == null) return;
  const b = await askPin('Powtórz nowy PIN', ''); if (b == null) return;
  if (a !== b) return toast('PIN-y się różnią — bez zmian', 3000);
  store.set('cmdPin', await pinHash(a)); toast('PIN dowódcy zmieniony', 2500);
}

/* ---------- ratownik: znalezisko (rodzaj, opis, zdjęcie) ---------- */
function openSheet(html, onBind) {
  document.getElementById('sheet')?.remove();
  const el = document.createElement('div'); el.id = 'sheet';
  el.innerHTML = `<div class="sheetbox">${html}</div>`;
  el.onclick = (e) => { if (e.target === el) el.remove(); };
  document.body.appendChild(el);
  el.querySelector('[data-x]')?.addEventListener('click', () => el.remove());
  onBind(el, () => el.remove());
  return el;
}
function clueSheet(preText = '') {
  let kind = preText ? REPORT.CL_OTHER : null, photo = null, photoFull = null;
  const el = openSheet(`<div class="row between"><div class="t17">Znalezisko</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
    <div class="t13 muted">Pozycja ${pos.acc != null ? '±' + Math.round(pos.acc) + ' m ' : ''}dołączona automatycznie${A.mySector ? ' · sektor ' + A.mySector : ''}</div>
    <div class="grid2" style="gap:8px" id="clKinds"></div>
    <div class="field"><label for="clText">Opis (przez radio do 12 znaków)</label><input id="clText" maxlength="24" value="${esc(preText)}" placeholder="np. czapka czerwona"></div>
    <div class="row" style="align-items:center"><label class="btn small" style="display:inline-flex;align-items:center;gap:8px;cursor:pointer">${svg(IC.cam).replace('<svg', '<svg width="20" height="20" style="fill:none;stroke:currentColor;stroke-width:2"')}<span id="clPhLbl">Zdjęcie</span><input type="file" accept="image/*" capture="environment" id="clPhoto" hidden></label><span id="clPrev"></span></div>
    <div class="t12 muted">Zdjęcie idzie tylko przez internet${netOn() ? '' : ' — teraz brak, wyślę, gdy wróci zasięg'}. Nie ruszaj znaleziska, oznacz miejsce.</div>
    <button class="btn acc big" id="clSend" style="width:100%;font-size:17px" disabled>WYŚLIJ ZNALEZISKO</button>`, (el, close) => {
    const kinds = () => { el.querySelector('#clKinds').innerHTML = CLUE_KINDS.map(([c, n]) => `<button class="stbtn ${kind === c ? 'on' : ''}" style="font-size:14px" data-ck="${c}">${n}</button>`).join(''); el.querySelectorAll('[data-ck]').forEach((b) => (b.onclick = () => { kind = +b.dataset.ck; kinds(); el.querySelector('#clSend').disabled = false; })); };
    kinds(); if (kind) el.querySelector('#clSend').disabled = false;
    el.querySelector('#clPhoto').onchange = (ev) => act(async () => {
      const f = ev.target.files && ev.target.files[0]; if (!f) return;
      el.querySelector('#clPhLbl').textContent = 'Zmniejszam…';
      photo = await shrink(f); photoFull = await shrink(f, 1280, 240000).catch(() => null);   // pełne ≈ 180 kB (base64 do 240 kB)
      el.querySelector('#clPhLbl').textContent = 'Zmień zdjęcie';
      el.querySelector('#clPrev').innerHTML = `<img class="thumb" src="${photo}" alt="Podgląd zdjęcia">`;
    });
    el.querySelector('#clSend').onclick = () => act(async () => {
      if (!kind) return;
      const text = el.querySelector('#clText').value.trim();
      el.querySelector('#clSend').disabled = true;
      const f = await report(kind, text);
      if (photo) {
        const key = me.id + ':' + f.seq, e = A.log.find((x) => x.id === me.id && x.seq === f.seq);
        if (e) e.photo = true;
        await putPhoto(key, photo); sendPhoto(key, photo);   // miniatura: od razu, tylko internet
        if (photoFull) queueFull(key, photoFull);   // pełne: czeka w lokalnej bazie na stabilny internet (sync.js)
      }
      close(); toast((f.queued ? 'W kolejce (brak radia i internetu): ' : 'Wysłano: ') + REPORT_LABEL[kind] + (photo && !netOn() ? ' · zdjęcie czeka na internet' : ''), 2500);
    });
  });
  void el;
}
/* ---------- ratownik: raport z sektora po powrocie ---------- */
function debriefSheet() {
  if (!A.mySector) return toast('Nie masz przydzielonego sektora', 2500);
  const t = myTask(), prev = t && t.debrief;
  let pct = prev ? prev.pct : null, cond = prev ? prev.cond : 0;
  const n = myClues(A.mySector).length;
  openSheet(`<div class="row between"><div class="t17">Raport z sektora ${A.mySector}</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
    <div class="sec">Ile sektora przeszukaliście?</div><div class="grid4" id="dbPct" style="grid-template-columns:repeat(5,minmax(0,1fr))"></div>
    <div class="sec">Warunki (widoczność, teren)</div><div class="grid4" id="dbCond" style="grid-template-columns:repeat(3,minmax(0,1fr))"></div>
    <div class="t13">Znaleziska w tym sektorze: <b>${n}</b></div>
    <div class="field"><label for="dbText">Uwagi (do 12 znaków)</label><input id="dbText" maxlength="24" value="${esc(prev?.text || '')}" placeholder="np. jeżyny, bagno"></div>
    <label class="row" style="gap:10px;align-items:center"><input type="checkbox" id="dbRet" ${A.myStatus === REPORT.ST_SEARCHING ? 'checked' : ''} style="width:22px;height:22px"><span class="t13">Ustaw status „Powrót”</span></label>
    <button class="btn acc big" id="dbSend" style="width:100%;font-size:17px" ${pct == null ? 'disabled' : ''}>WYŚLIJ RAPORT</button>`, (el, close) => {
    const draw = () => {
      el.querySelector('#dbPct').innerHTML = [25, 50, 75, 90, 100].map((v) => `<button class="stbtn ${pct === v ? 'on' : ''}" data-p="${v}">${v}%</button>`).join('');
      el.querySelector('#dbCond').innerHTML = DEBRIEF_COND.map((nm, i) => `<button class="stbtn ${cond === i ? 'on' : ''}" data-c="${i}">${nm}</button>`).join('');
      el.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => { pct = +b.dataset.p; el.querySelector('#dbSend').disabled = false; draw(); }));
      el.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => { cond = +b.dataset.c; draw(); }));
    };
    draw();
    el.querySelector('#dbSend').onclick = () => act(async () => {
      el.querySelector('#dbSend').disabled = true;
      await debrief({ pct, cond, text: el.querySelector('#dbText').value.trim() });
      if (el.querySelector('#dbRet').checked && A.myStatus !== REPORT.ST_RETURN) await setStatus(REPORT.ST_RETURN);
      close(); toast('Raport wysłany do dowódcy', 2500);
    });
  });
}
/* ---------- ratownik: czuwak — brak ruchu i obsługi telefonu ---------- */
sar.on('czuwak', () => {
  pushNote({ title: 'Wszystko w porządku?', body: 'Nie ruszasz się — potwierdź w aplikacji. Za 60 s wyślę SOS.', alarm: true, group: 'alarm', extra: { go: 'app' } });
  document.getElementById('czuwak')?.remove();
  const el = document.createElement('div'); el.id = 'czuwak';
  let left = 60;
  el.innerHTML = `<div class="confbox"><div class="t20" style="text-align:center">Wszystko w porządku?</div><div class="t13 muted" style="text-align:center">Od ${czuwak.min} min nie ruszasz się i nie dotykasz telefonu.</div>
    <div style="font-size:44px;font-weight:800;text-align:center" id="czLeft">60</div><div class="t13" style="text-align:center">Po tym czasie wyślę <b>SOS (brak ruchu)</b></div>
    <button class="btn acc big" style="width:100%;font-size:20px" id="czOk">JESTEM OK</button></div>`;
  document.body.appendChild(el);
  const stop = () => { clearInterval(iv); el.remove(); };
  const iv = setInterval(() => {
    left--; const n = el.querySelector('#czLeft'); if (n) n.textContent = left;
    if (left % 5 === 0) { beep(2, 1200); navigator.vibrate?.([500, 200, 500]); }
    if (left <= 0) { stop(); czuwakOk(); act(() => sos(2)); }
  }, 1000);
  beep(3, 1200); navigator.vibrate?.([500, 200, 500]);
  el.querySelector('#czOk').onclick = () => { stop(); czuwakOk(); toast('Czuwak: OK', 1500); };
});

/* ---------- ekran SOS ---------- */
function renderSos() {
  const el = $('sosScreen');
  if (!A.mySos) { el.classList.add('hidden'); el.innerHTML = ''; return; }
  el.classList.remove('hidden');
  const s = A.mySos, next = s.nextAt ? Math.max(0, Math.round((s.nextAt - Date.now()) / 1000)) : null;
  el.innerHTML = `<div class="lbl">ALARM AKTYWNY</div><div class="ring"><div class="core">SOS</div></div>
    <div style="font-size:24px;font-weight:800">SOS wysłane</div>
    <div style="font-size:15px;font-weight:${s.acked ? 800 : 400};color:${s.acked ? '#7fe0a8' : '#ffd6d8'}">${s.acked ? 'Dowódca przyjął – pomoc w drodze' : 'Czekam na potwierdzenie dowódcy'}</div>
    <div class="srow"><span>Kolejne nadanie</span><b data-sosnext>${next == null ? '—' : 'za ' + next + ' s'}</b></div>
    <div class="srow"><span>Nadano</span><b>${s.sent || 1} ${(s.sent || 1) === 1 ? 'raz' : 'razy'}</b></div>
    <div class="srow"><span>Pozycja</span><b>${pos.lat != null ? ll(pos.lat, pos.lon) : '—'}</b></div>
    <div class="srow"><span>Przyczyna</span><b>${esc((SOS_REASON[s.reason || 0] || '').toLowerCase())}</b></div>
    ${s.acked ? '' : '<div class="note">Po potwierdzeniu: „Dowódca przyjął – pomoc w drodze” i nadawanie co 2 min</div>'}
    <div style="flex:1"></div><button class="btn" id="sosCancel" style="width:100%;min-height:60px;background:#2a1414;border-color:#5a3a3a;color:#fff;font-size:16px">Odwołaj SOS – przytrzymaj 3 s</button>`;
  holdButton($('sosCancel'), 3000, () => act(() => cancelSos()));
}

/* ---------- ZASTĘPCA DOWÓDCY i dowódca na telefonie ----------
 * Zastępca (ratownik z uprawnieniami od dowódcy) i dowódca na telefonie mają ten sam układ: Pulpit · Mapa · Obsada.
 * Zastępca wysyła polecenia do dowódcy (deputyOp → ramka POLECENIE), dowódca wykonuje je od razu. Kafelki bez uprawnienia mają kłódkę. */
const deskView = () => store.get('deskView', false);
const ZC = () => me.isCmd && PH() && !deskView();
const ZR = () => !me.isCmd && isDeputy();
const TABS_Z = [['zpulpit', 'Pulpit', IC.grid], ['mapa', 'Mapa', IC.map], ['zobsada', 'Obsada', RIC.lud], ['wiad', 'Wiadomości', IC.inbox], ['start', 'Menu', IC.menu]];
const TABS_ZC = [['zpulpit', 'Pulpit', IC.grid], ['mapa', 'Mapa', IC.map], ['zobsada', 'Obsada', RIC.lud], ['dziennik', 'Dziennik', IC.inbox], ['zmenu', 'Menu', IC.menu]];
const permCount = (p) => PERM_LABEL.filter((_, i) => p & (1 << i)).length;
const zTag = () => `<span class="ztag ${me.isCmd ? 'cmd' : ''}">${me.isCmd ? 'DOWÓDCA' : 'ZASTĘPCA'}</span>`;
function zHead(title) {
  const a = A.action;
  return `<div class="hdr"><div class="col" style="min-width:0;flex:1"><div class="row" style="gap:8px">${zTag()}<span class="t12 muted">${a ? `<span data-clock="${a.startedAt}">${fmtClock(Date.now() - a.startedAt)}</span>${A.preset ? ' · <b class="bad">SF9</b>' : ''}` : 'brak akcji'}</span></div><div class="t20" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${title || (a ? esc(a.name) : 'Brak akcji')}</div></div>${me.isCmd && A.action ? chatBtn() : ''}</div>`;
}
/* osoby czekające na zatwierdzenie: dowódca ma własną listę, zastępca widzi zgłoszenia (HELLO) i zatwierdzenia z eteru */
const zPending = () => me.isCmd ? [...A.pending.keys()].filter((id) => !isApproved(id)).map((id) => A.members.get(id) || { id }) : [...A.members.values()].filter((m) => m.id && m.id !== me.id && m.wantsIn && !m.okAt);
const lockAttr = (bit) => `data-zask="${bit}" aria-label="Brak uprawnienia — poproś dowódcę"`;
function zTile(id, ic, t, s, bit, attrs = '') {
  const ok = bit == null || can(bit), off = !A.action && id !== 'obsada' && id !== 'tv' && id !== 'desk';
  return `<button class="ztile ${ok ? '' : 'lock'}" ${ok ? `data-zt="${id}" ${attrs}` : lockAttr(bit)} ${off && ok ? 'disabled' : ''}>${svg(ic)}<b>${t}${ok ? '' : ' 🔒'}</b><span>${s}</span></button>`;
}
function zAttn() {
  const out = [];
  if (me.isCmd) out.push(attnHtml(true));
  else {
    for (const m of A.members.values()) if (m.id && m.sos) out.push(`<div class="attn" style="border-left-color:var(--sos)"><b>SOS · ${esc(label(m.id))}</b><span>${esc((SOS_REASON[m.sos.reason] || 'SOS').toLowerCase())} · ${shortAgo(Date.now() - m.sos.since)} temu${m.sos.acked ? ' · przyjęte' : ''}</span></div>`);
    const p = zPending();
    if (p.length) out.push(`<div class="attn" style="border-left-color:var(--warn)"><b>Czekają na zatwierdzenie · ${p.length}</b>${p.map((m) => `<div class="row between"><span>${esc(label(m.id))} · nr ${m.id}</span>${can(PERM.APPROVE) ? `<button class="btn small acc" data-zok="${m.id}">Zatwierdź</button>` : ''}</div>`).join('')}</div>`);
    if (!out.length) out.push(A.action ? '<div class="note-ok">Wszystko w normie.</div>' : '');
  }
  return out.join('');
}
function scrZPulpit() {
  const a = A.action, n = me.isCmd ? attnItems().length : zPending().length + [...A.members.values()].filter((m) => m.id && m.sos).length;
  const secs = A.sectors.size, people = membersList().filter((m) => m.id).length;
  const tiles = [
    zTile('obsada', RIC.lud, 'Obsada', `${people} os. · ${zPending().length} czeka`, null),
    zTile('sektory', RIC.sek, 'Sektory', `${secs} · przydział, status`, null),
    zTile('rysuj', IC.pin, '+ Sektor palcem', can(PERM.DRAW_DIRECT) ? 'od razu do zespołów' : 'projekt dla dowódcy', PERM.DRAW),
    zTile('zadanie', IC.route, 'Zadanie', 'dla zespołu w sektorze', PERM.TASK),
    zTile('wiad', IC.msg, 'Wiadomość', 'do wszystkich', PERM.MSG),
    zTile('apel', IC.inbox, 'Apel', A.apel ? `ostatni ${hhmm(A.apel.at)}` : 'sprawdź obecność', PERM.MSG),
  ];
  if (!me.isCmd) tiles.push(zTile('meld', IC.msg, 'Meldunki', 'mój status i meldunek', null));
  if (!me.isCmd && can(PERM.END)) tiles.push(zTile('end', IC.warn, 'Zakończ akcję', 'dla wszystkich', PERM.END).replace('class="ztile ', 'class="ztile bad '));
  if (me.isCmd) tiles.push(
    zTile('tv', IC.map, 'Ekrany TV', 'ekran sztabu, telewizory', null),
    `<button class="ztile bad" id="endBtn" ${a ? '' : 'disabled'}>${svg(IC.warn)}<b>Zakończ akcję</b><span>dla wszystkich</span></button>`,
    zTile('desk', IC.gear, 'Widok komputera', 'pełny pulpit dowódcy', null));
  const perms = me.isCmd ? '' : `<div class="t12 muted">Twoje uprawnienia: ${permCount(A.myPerms)} z ${PERM_LABEL.length}. Kafelek z kłódką — dotknij, żeby poprosić dowódcę.</div>`;
  return `${zHead()}<div class="scroll"><div class="pad">
    ${a ? '' : `<div class="card"><div class="t13 muted">${me.isCmd ? 'Nie ma akcji. Nową akcję założysz w Menu → Wywiad.' : 'Akcja się skończyła.'}</div></div>`}
    ${a ? `<div class="sec">Wymaga uwagi · ${n}</div><div class="list" id="zattn">${zAttn()}</div>` : ''}
    <div class="zgrid">${tiles.join('')}</div>${perms}
  </div></div>`;
}
function zMemberRow(m) {
  const L = linkOf(m), tm = teamOf(m.id), sec = m.sector || (tm ? (teamSectors(tm)[0] || {}).no : 0);
  const pend = zPending().some((x) => x.id === m.id), dep = me.isCmd && A.deputies.has(m.id);
  const btns = [
    pend && can(PERM.APPROVE) ? `<button class="btn small acc" data-zok="${m.id}">Zatwierdź</button>` : '',
    me.isCmd && m.heard ? `<button class="btn small" data-zping="${m.id}">Ping</button>` : '',
    A.action && can(PERM.REMOVE) && !dep ? `<button class="btn small" data-zrm="${m.id}" aria-label="Usuń z akcji">Usuń</button>` : '',
    me.isCmd && A.action ? `<button class="btn small ${dep ? 'on' : ''}" data-zdep="${m.id}">${dep ? 'Zastępca ✎' : 'Zastępca'}</button>` : '',
  ].join('');
  return `<div class="ditem ${m.sos ? 'sos' : ''}"><div class="col" style="min-width:0"><b>${esc(label(m.id))}${dep ? ' <span class="ztag">ZASTĘPCA</span>' : ''}${pend ? ' <span class="chip warn" style="font-size:11px">czeka</span>' : ''}</b>
    <span class="s">${tm ? esc(teamName(tm)) : 'bez zespołu'}${sec ? ' · ' + esc(secName(sec)) : ''} · ${m.heard ? heardTxt(m) : 'nie słyszany'} · ${bat2(m)}</span></div>
    <div class="row" style="gap:6px;flex-wrap:nowrap"><span class="lk ${L.radio}" title="radio"><span class="d"></span>R</span><span class="lk ${L.net}" title="internet"><span class="d"></span>I</span>${btns}</div></div>`;
}
function linkOf(m) { const n = Date.now(), f = (t, lim) => (!t ? 'off' : n - t < lim ? 'ok' : n - t < lim * 3 ? 'warn' : 'off'); return { radio: f(m.rxRadio, 3 * 60e3), net: f(m.rxNet, 70e3) }; }
function scrZObsada() {
  const list = membersList().filter((m) => m.id && m.id !== me.id), p = zPending();
  const deps = me.isCmd ? [...A.deputies] : [];
  return `${zHead('Obsada · ' + list.length)}<div class="scroll"><div class="pad">
    ${p.length ? `<div class="sec">Czekają na zatwierdzenie · ${p.length}</div><div class="list">${p.map((m) => `<div class="ditem"><div class="col"><b>${esc(label(m.id))}</b><span class="s">nr ${m.id}</span></div>${can(PERM.APPROVE) ? `<button class="btn small acc" data-zok="${m.id}">Zatwierdź</button>` : lockBtn(PERM.APPROVE)}</div>`).join('')}</div>` : ''}
    ${deps.length ? `<div class="sec">Zastępcy</div><div class="list">${deps.map(([id, pm]) => `<button class="ditem" data-zdep="${id}" style="text-align:left"><div class="col"><b>${esc(label(id))} <span class="ztag">ZASTĘPCA</span></b><span class="s">uprawnienia ${permCount(pm)} z ${PERM_LABEL.length}</span></div><span class="t13">✎</span></button>`).join('')}</div>` : ''}
    <div class="sec">W akcji</div><div class="list">${list.map(zMemberRow).join('') || '<div class="t13 muted">Nikt jeszcze nie nadaje</div>'}</div>
    ${me.isCmd ? '<div class="t12 muted">Zastępca: najpierw ustal przez radio, potem nadaj uprawnienia. Ping sprawdza zasięg radia (odpowiada samo radio).</div>' : ''}
  </div></div>`;
}
const lockBtn = (bit) => `<button class="btn small" ${lockAttr(bit)}>🔒</button>`;
function scrZMenu() {
  const it = (go, ic, t) => `<button class="menuitem" data-go="${go}">${svg(ic)}${t}</button>`;
  return `${zHead('Menu')}<div class="scroll"><div class="pad">
    ${it('wywiad', IC.route, A.action ? 'WYWIAD' : 'NOWA AKCJA · WYWIAD')}${it('zespoly', RIC.lud, 'ZESPOŁY')}${it('sektory', RIC.sek, 'SEKTORY')}${it('zadania', IC.msg, 'ZADANIA')}${it('lacznosc', IC.inbox, 'ŁĄCZNOŚĆ')}${it('akcje', IC.map, 'AKCJE · ARCHIWUM')}${it('ustawienia', IC.gear, 'USTAWIENIA')}
    <button class="menuitem" data-zt="tv">${svg(IC.map)}EKRANY TV</button>
    <button class="menuitem" data-zt="desk">${svg(IC.gear)}WIDOK KOMPUTERA</button>
    <div class="t12 muted" style="text-align:center">MeSAR ${esc(APP_VERSION)}${APP_BUILT ? ' · ' + esc(APP_BUILT) : ''}</div>
  </div></div>`;
}
/* arkusz sektora: przydział zespołu, status, zadanie */
function zSecList() {
  const l = [...A.sectors.values()].sort((a, b) => a.no - b.no);
  openSheet(`<div class="row between"><div class="t17">Sektory · ${l.length}</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
    <div class="list">${l.map((x) => `<button class="ditem" data-zsec="${x.no}" style="text-align:left;border-left:4px solid ${secCol(x.status)}"><div class="col"><b>${esc(secName(x.no))}</b><span class="s">${x.team ? esc(teamName(x.team)) : 'bez zespołu'} · ${(SECTOR_STATUS[x.status] || '').toLowerCase()}${A.tasks.get(x.no)?.sentAt ? ' · zadanie wysłane' : ''}</span></div><span>›</span></button>`).join('') || '<div class="t13 muted">Brak sektorów. Narysuj palcem na mapie.</div>'}</div>`,
    (el, close) => el.querySelectorAll('[data-zsec]').forEach((b) => (b.onclick = () => { close(); zSecSheet(+b.dataset.zsec); })));
}
function zSecSheet(no) {
  const s = A.sectors.get(no); if (!s) return;
  const t = A.tasks.get(no) || {}, d = t.due ? new Date(t.due) : null;
  const teams = teamList();
  openSheet(`<div class="row between"><div class="t17">${esc(secName(no))}</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
    <div class="sec">Zespół</div>${can(PERM.ASSIGN) ? `<div class="row"><select id="zTeam" class="grow"><option value="0">bez zespołu</option>${teams.map((x) => `<option value="${x.no}" ${x.no === s.team ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select><button class="btn acc small" id="zTeamOk">Przydziel</button></div>` : `<div class="row between"><span>${s.team ? esc(teamName(s.team)) : 'bez zespołu'}</span>${lockBtn(PERM.ASSIGN)}</div>`}
    <div class="sec">Status</div>${can(PERM.STATUS) ? `<div class="grid2" style="gap:8px">${SECTOR_STATUS.map((n, i) => `<button class="stbtn ${s.status === i ? 'on' : ''}" style="font-size:13px" data-zst="${i}">${n}</button>`).join('')}</div>` : `<div class="row between"><span>${esc(SECTOR_STATUS[s.status] || '')}</span>${lockBtn(PERM.STATUS)}</div>`}
    <div class="sec">Zadanie</div>${can(PERM.TASK) ? `<select id="zKind">${TASK_KIND.map((n, i) => `<option value="${i}" ${t.kind === i ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <input id="zGoal" maxlength="18" placeholder="cel, np. potok i szałas" value="${esc(t.goal || '')}" aria-label="Cel zadania (do 18 znaków)">
      <div class="row"><label class="t13 muted" for="zDue">Powrót</label><input id="zDue" type="time" value="${d ? String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') : ''}" class="grow"><select id="zPrio" aria-label="Priorytet"><option value="1" ${t.prio === 1 ? 'selected' : ''}>pilne</option><option value="2" ${t.prio !== 1 && t.prio !== 3 ? 'selected' : ''}>zwykłe</option><option value="3" ${t.prio === 3 ? 'selected' : ''}>niskie</option></select></div>
      <button class="btn acc" id="zTaskOk">Wyślij zadanie</button>${t.sentAt ? `<div class="t12 muted">Wysłane ${hhmm(t.sentAt)} · potwierdzeń ${(t.acks || []).length}</div>` : ''}` : `<div class="row between"><span class="t13 muted">${t.sentAt ? 'wysłane ' + hhmm(t.sentAt) : 'brak'}</span>${lockBtn(PERM.TASK)}</div>`}
    ${me.isCmd ? '' : '<div class="t12 muted">Polecenia idą do dowódcy — on je wysyła do zespołów.</div>'}`,
    (el, close) => {
      const run = (op, msg) => act(async () => { await deputyOp(op); toast(msg, 2200); close(); });
      el.querySelector('#zTeamOk')?.addEventListener('click', () => run({ op: 2, no, team: +el.querySelector('#zTeam').value }, 'Przydział wysłany'));
      el.querySelectorAll('[data-zst]').forEach((b) => (b.onclick = () => run({ op: 3, no, status: +b.dataset.zst }, 'Status wysłany')));
      el.querySelector('#zTaskOk')?.addEventListener('click', () => { const tm = el.querySelector('#zDue').value; const [h, m] = tm ? tm.split(':').map(Number) : [null, 0]; run({ op: 4, no, kind: +el.querySelector('#zKind').value, prio: +el.querySelector('#zPrio').value, dueH: h, dueM: m, goal: el.querySelector('#zGoal').value.trim() }, 'Zadanie wysłane'); });
      zBindLocks(el);
    });
}
function zMsgSheet() {
  openSheet(`<div class="row between"><div class="t17">Wiadomość do wszystkich</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
    <input id="zMsg" maxlength="24" placeholder="np. zbiórka przy bazie" aria-label="Wiadomość do wszystkich">
    <button class="btn acc" id="zMsgOk">Wyślij</button>${me.isCmd ? '' : '<div class="t12 muted">Pójdzie od dowódcy do wszystkich radiów i telefonów.</div>'}`,
    (el, close) => { const i = el.querySelector('#zMsg'); setTimeout(() => i.focus(), 50); el.querySelector('#zMsgOk').onclick = () => { const v = i.value.trim(); if (!v) return; act(async () => { await deputyOp({ op: 5, text: v }); toast('Wysłano', 2000); close(); }); }; });
}
/* nadanie i edycja uprawnień zastępcy (dowódca: komputer i telefon) */
function permSheet(id) {
  let p = A.deputies.get(id) ?? PERM_DEFAULT;
  const box = () => PERM_LABEL.map((n, i) => i === PERM.SF9 ? '' : `<label class="row permrow"><input type="checkbox" data-pb="${i}" ${p & (1 << i) ? 'checked' : ''}><span>${n}${PERM_DEFAULT & (1 << i) ? '' : ' <span class="t12 muted">· poza domyślnymi</span>'}</span></label>`).join('');
  openSheet(`<div class="row between"><div class="t17">Zastępca: ${esc(label(id))}</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
    <div class="t13 muted">Najpierw ustal przez radio. Polecenia zastępcy wykonuje Twoja aplikacja — w dzienniku widać, kto co zlecił.</div>
    <div class="row" style="gap:6px"><button class="btn small" data-pset="def">Domyślne</button><button class="btn small" data-pset="all">Wszystkie</button></div>
    <div class="col" id="pBox" style="gap:4px">${box()}</div>
    <button class="btn acc" id="pOk">${A.deputies.has(id) ? 'Zapisz uprawnienia' : 'Ustaw jako zastępcę'}</button>
    ${A.deputies.has(id) ? '<button class="btn" id="pOff">Odbierz rolę zastępcy</button>' : ''}`,
    (el, close) => {
      const sync = () => el.querySelectorAll('[data-pb]').forEach((c) => (c.onchange = () => { const b = 1 << +c.dataset.pb; p = c.checked ? p | b : p & ~b; }));
      sync();
      el.querySelectorAll('[data-pset]').forEach((b) => (b.onclick = () => { p = b.dataset.pset === 'all' ? ALL_PERMS : PERM_DEFAULT; el.querySelector('#pBox').innerHTML = box(); sync(); }));
      el.querySelector('#pOk').onclick = () => act(async () => { if (!p) return toast('Zaznacz co najmniej jedno uprawnienie'); await grantDeputy(id, p); toast(`${label(id)}: zastępca`, 2000); close(); });
      el.querySelector('#pOff')?.addEventListener('click', () => act(async () => { await grantDeputy(id, 0); close(); }));
    });
}
function zBindLocks(root) {
  root.querySelectorAll('[data-zask]').forEach((b) => (b.onclick = async (e) => {
    e.stopPropagation(); const bit = +b.dataset.zask;
    if (!A.action) return;
    if (!await askConfirm(`Nie masz uprawnienia: ${PERM_LABEL[bit]}.\n\nPoprosić dowódcę? (Najlepiej uprzedź go przez radio.)`)) return;
    act(async () => { await deputyOp({ op: 8, bit }); toast('Prośba wysłana do dowódcy', 2500); });
  }));
}
/* rysowanie sektora palcem: dotknięcia mapy = narożniki (3–10) */
let zDraw = null, zDrawDraft = null;   // zDrawDraft: klucz projektu poprawianego przez dowódcę
const ZDRAW_MAX = 10;
function zEditDraft(key) {
  const d = A.drafts.find((x) => x.key === key); if (!d) return;
  zDraw = d.points.map((p) => ({ ...p })); zDrawDraft = key;
  if (dtab !== 'mapa') go('mapa'); if (ZC()) phSetFull(true);
  setTimeout(() => { zDrawBar(); try { map.fitBounds(L.latLngBounds(zDraw.map((p) => [p.lat, p.lon])).pad(0.4)); } catch { /* mapa */ } updateMap(); }, 120);
}
function zDrawStart() { zDraw = []; if ((me.isCmd ? dtab : screen) !== 'mapa') go(me.isCmd ? 'mapa' : 'mapa'); if (ZC()) phSetFull(true); setTimeout(zDrawBar, 80); }
function zDrawStop() { zDraw = null; zDrawDraft = null; $('zdrawBar')?.remove(); updateMap(); }
function zDrawBar() {
  if (!zDraw) return;
  let el = $('zdrawBar'); if (!el) { el = document.createElement('div'); el.id = 'zdrawBar'; el.className = 'zdrawbar'; document.body.appendChild(el); }
  const n = zDraw.length, direct = can(PERM.DRAW_DIRECT), dr = zDrawDraft && A.drafts.find((x) => x.key === zDrawDraft);
  el.innerHTML = `<div class="t13"><b>${dr ? `Poprawa projektu od ${esc(label(dr.from))}` : 'Sektor palcem'}</b> · dotknij mapy, by dodać narożnik, przeciągnij, by przesunąć · ${n}/${ZDRAW_MAX}${n >= 3 ? ` · <b>${areaHa(zDraw).toFixed(1)} ha</b>` : ''}</div>${n >= 3 ? segHint(areaHa(zDraw)) : ''}
    <div class="row" style="gap:6px"><button class="btn small" id="zdUndo" ${n ? '' : 'disabled'}>Cofnij</button><button class="btn small" id="zdNo">Anuluj</button><button class="btn acc small grow" id="zdOk" ${n >= 3 ? '' : 'disabled'}>${dr ? 'Zatwierdź i wyślij' : direct ? 'Wyślij do zespołów' : 'Wyślij projekt do dowódcy'}</button></div>`;
  $('zdUndo').onclick = () => { zDraw.pop(); updateMap(); zDrawBar(); };
  $('zdNo').onclick = zDrawStop;
  $('zdOk').onclick = () => { const pts = zDraw.slice(); if (dr) return act(async () => { const no = await approveDraft(dr.key, pts); zDrawStop(); if (no) toast(`Projekt poprawiony i wysłany → ${secName(no)}`, 2800); }); act(async () => { await deputyOp({ op: 7, points: pts }); zDrawStop(); toast(direct ? 'Sektor wysłany do zespołów' : 'Projekt wysłany — czeka na dowódcę', 2800); }); };
}
function inPoly(pt, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.lat > pt.lat) !== (b.lat > pt.lat) && pt.lon < ((b.lon - a.lon) * (pt.lat - a.lat)) / (b.lat - a.lat) + a.lon) c = !c; } return c; }
const sectorAt = (pt) => [...A.sectors.values()].reverse().find((s) => s.points && s.points.length >= 3 && inPoly(pt, s.points));
function zBindAttn() {
  app.querySelectorAll('[data-dfok]').forEach((b) => (b.onclick = () => act(async () => { const no = await approveDraft(b.dataset.dfok); if (no) toast(`Projekt zatwierdzony → ${secName(no)}`, 2500); })));
  app.querySelectorAll('[data-dfno]').forEach((b) => (b.onclick = () => rejectDraft(b.dataset.dfno)));
  app.querySelectorAll('[data-dfed]').forEach((b) => (b.onclick = () => zEditDraft(b.dataset.dfed)));
  app.querySelectorAll('[data-pmok]').forEach((b) => (b.onclick = () => { const [id, bit] = b.dataset.pmok.split(':').map(Number); act(() => grantDeputy(id, (A.deputies.get(id) || 0) | (1 << bit))); }));
  app.querySelectorAll('[data-pmno]').forEach((b) => (b.onclick = () => { const [id, bit] = b.dataset.pmno.split(':').map(Number); A.permAsks = A.permAsks.filter((x) => !(x.id === id && x.bit === bit)); render(true); }));
}
function zBind() {
  app.querySelectorAll('[data-zt]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.zt;
    if (k === 'obsada') go('zobsada');
    else if (k === 'sektory' || k === 'zadanie') zSecList();
    else if (k === 'rysuj') zDrawStart();
    else if (k === 'wiad') zMsgSheet();
    else if (k === 'apel') askConfirm('Ogłosić apel? Każde radio odpowie automatycznie.').then((ok) => ok && act(async () => { await deputyOp({ op: 6 }); toast('Apel ogłoszony', 2000); }));
    else if (k === 'meld') go('meldunki');
    else if (k === 'end') askConfirm('Zakończyć akcję dla wszystkich?\n\nUzgodnij to wcześniej z dowódcą przez radio.').then((ok) => ok && act(async () => { await deputyOp({ op: 11 }); toast('Polecenie zakończenia wysłane do dowódcy', 2500); }));
    else if (k === 'tv') { if (me.isCmd) go('ekrany'); }
    else if (k === 'desk') { store.set('deskView', true); phSetFull(false); go('mapa'); }
  }));
  app.querySelectorAll('[data-zok]').forEach((b) => (b.onclick = () => act(async () => { await deputyOp({ op: 1, who: +b.dataset.zok }); toast(me.isCmd ? 'Zatwierdzono' : 'Wysłano do dowódcy', 2000); })));
  app.querySelectorAll('[data-zrm]').forEach((b) => (b.onclick = async () => { const id = +b.dataset.zrm; if (await askConfirm(`Usunąć ${label(id)} z akcji?`)) act(async () => { await deputyOp({ op: 9, who: id }); toast(me.isCmd ? 'Usunięto z akcji' : 'Polecenie wysłane do dowódcy', 2000); }); }));
  app.querySelectorAll('[data-zping]').forEach((b) => (b.onclick = () => act(async () => { await ping(+b.dataset.zping); toast('Ping wysłany', 1500); })));
  app.querySelectorAll('[data-zdep]').forEach((b) => (b.onclick = () => permSheet(+b.dataset.zdep)));
  if ($('zDepAdd')) $('zDepAdd').onclick = () => permSheet(+$('zDepSel').value);
  zBindAttn();
  zBindLocks(app);
  if ($('phViewBtn')) $('phViewBtn').onclick = () => { store.set('deskView', false); go('zpulpit'); };
}

/* ---------- render ---------- */
const SCR_R = { mapa: scrMapaR, meldunki: scrMeldunki, wiad: scrWiad, punkt: scrPunkt, start: scrStart, ustawienia: scrUstawienia, slady: scrSlady, zpulpit: scrZPulpit, zobsada: scrZObsada };
const SCR_D = { plan: scrPlan, zpulpit: scrZPulpit, zobsada: scrZObsada, zmenu: scrZMenu, warunki: scrWarunki, wywiad: scrWywiad, mapa: scrMapaD, zespoly: scrZespoly, lacznosc: scrLacznosc, sektory: scrSektory, cele: scrCele, teren: scrTeren, pogoda: scrPogoda, bsp: scrBsp, ekrany: scrEkrany, zadania: scrZadania, znaleziska: scrZnaleziska, pokrycie: scrPokrycie, dziennik: scrDziennik, pulpit: scrPulpit, akcje: scrAkcje, ustawienia: scrDUst };
let lastFull = 0, sosShown = false;
function render(force) {
  if (!me.isCmd && !ZR() && ['zpulpit', 'zobsada'].includes(screen)) screen = 'mapa';
  if (me.isCmd && !ZC() && ['zpulpit', 'zobsada', 'zmenu'].includes(dtab)) dtab = 'mapa';
  if (ZC() && dtab === 'mapa' && !phFull) phFull = true;
  if (zDraw && (me.isCmd ? dtab : screen) !== 'mapa') zDrawStop();
  document.body.classList.toggle('zc', ZC()); document.body.classList.toggle('zr', ZR());
  document.body.classList.toggle('cmdph', PH()); document.body.classList.toggle('phfull', PH() && phFull);
  lkWas = LK(); document.body.classList.toggle('lekki', lkWas); if (lkWas) requestAnimationFrame(lkFit);
  applyTheme(); renderTabs();
  if (chatOpen && !A.action) { chatOpen = false; renderChat(); }
  if (!!A.mySos !== sosShown || A.mySos) { sosShown = !!A.mySos; renderSos(); }
  const focus = document.activeElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName);
  if (map && !force && ((!me.isCmd && screen === 'mapa') || (me.isCmd && dtab === 'mapa'))) {
    updateMap(); // odśwież bez przebudowy mapy
    if (me.isCmd) {
      const list = membersList().filter((m) => m.id !== 0);
      const o = $('obsada'); if (o) o.innerHTML = obsadaHtml(list);
      if ($('obsN')) $('obsN').textContent = obsTitle(list);
      if ($('attn')) { $('attn').innerHTML = attnHtml(); $('attN').textContent = 'Wymaga uwagi · ' + attnItems().length; }
      if ($('apelInfo')) $('apelInfo').textContent = apelTxt(list);
      if ($('secChips')) $('secChips').innerHTML = secChips();
      if ($('airChip')) $('airChip').textContent = `Kanał zajęty ${myAirPct().toFixed(1)}% · ostatnia godzina`;
      if ($('phStat')) $('phStat').innerHTML = phStatHtml();
      const d = $('dziennik'); if (d) d.innerHTML = logList(40); updRail();
      if ($('alarmBar')) $('alarmBar').innerHTML = alarmBar();
      if ($('droneList')) { $('droneList').innerHTML = droneListHtml(); bindPoints(); }
      bindAcks(); bindAlarm();
    } else if (!focus) {
      const keep = app.querySelector('.ov-top'), fresh = document.createElement('div'); fresh.innerHTML = scrMapaR();
      const nt = fresh.querySelector('.ov-top'), nb = fresh.querySelector('.ov-bottom'), ob = app.querySelector('.ov-bottom');
      if (keep && nt) keep.replaceWith(nt);
      if (ob && nb) { ob.replaceWith(nb); bind(); }
    }
    return;
  }
  // inne zakładki dowódcy z mapą: częste zdarzenia (pozycje, dron, goście) tylko odświeżają warstwy — mapa nie skacze i nie gubi kafli
  if (map && !force && me.isCmd && ['plan', 'sektory', 'cele', 'pokrycie', 'wywiad', 'pogoda', 'bsp'].includes(dtab) && !(dtab === 'pokrycie' && Date.now() - lastFull > 60000)) {
    updateMap();
    if ($('hdrChips')) $('hdrChips').innerHTML = hdrChips();
    if ($('alarmBar')) { $('alarmBar').innerHTML = alarmBar(); bindAlarm(); }
    if (['sektory', 'cele', 'teren'].includes(dtab) && !focus) renderSide();
    updRail();
    return;
  }
  if (!force && me.isCmd && dtab === 'pulpit' && render.key === 'pulpit' && $('pgrid')) { pRefresh(); return; }
  /* Ustawienia: zwykłe odświeżenie danych akcji (pakiety, w demo co 3 s) NIE przebudowuje strony — inaczej migała.
     Odświeżamy tylko znaczki w nagłówku i pasek alarmów; zdarzenia, które zmieniają treść ustawień, wołają render(setForce()). */
  if (!force && render.key === 'ustawienia' && (me.isCmd ? dtab : screen) === 'ustawienia' && app.querySelector('.card')) {
    if ($('hdrChips')) $('hdrChips').innerHTML = hdrChips();
    if ($('alarmBar')) { $('alarmBar').innerHTML = alarmBar(); bindAlarm(); }
    return;
  }
  if (!force && render.key === 'akcje' && dtab === 'akcje' && $('akRoot')) { if ($('hdrChips')) $('hdrChips').innerHTML = hdrChips(); return; }
  if (focus && !force) return;
  if (!force && Date.now() - lastFull < 300) { clearTimeout(render.t); render.t = setTimeout(() => render(), 300); return; }
  lastFull = Date.now();
  const SCR = me.isCmd ? SCR_D : SCR_R;
  const key = me.isCmd ? dtab : screen;
  // jedna mapa: między trybami i przy przebudowie panelu ta sama mapa zostaje (nie skacze, nie gubi kafli)
  const keepMap = me.isCmd && map && MAPTABS.includes(render.key) && MAPTABS.includes(key) ? $('map') : null;
  if (!keepMap) destroyMap();
  pMapKill();
  const oldSc = app.querySelector('.scroll, .dgrid'), keepTop = oldSc && render.key === key ? oldSc.scrollTop : 0;
  render.prev = render.key; render.key = key;
  akKill();
  let html; try { html = (SCR[key] || SCR.mapa)(); } catch (e) {   // 15.12.2026: błąd jednego ekranu nie może zostawić czarnej strony
    console.error('[MeSAR] ekran', key, e); dlog('err', { scr: key, e: String(e && e.message || e).slice(0, 200) });
    html = `${me.isCmd ? (() => { try { return dHeader(); } catch { return ''; } })() : ''}<div class="scroll" style="padding:24px"><div class="card bad"><b>Ten ekran się nie otworzył</b><div class="t13">${esc(String(e && e.message || e))}</div><div class="row" style="gap:8px;margin-top:10px"><button class="btn small acc" data-go="${me.isCmd ? '@mapa' : 'mapa'}">Wróć do mapy</button><button class="btn small" data-go="wywiad">Wywiad</button></div></div></div>`;
  }
  app.innerHTML = html;
  if (keepMap && $('map')) $('map').replaceWith(keepMap); else if (keepMap) destroyMap();
  const newSc = app.querySelector('.scroll, .dgrid'); if (newSc && keepTop) newSc.scrollTop = keepTop;
  ovFit();
  app.classList.toggle('cmd', me.isCmd);
  bind();
  if ($('map')) { const fresh = !map, kv = keepView || (fresh ? lastViews[viewKey()] || null : null); ensureMap($('map')); updateMap(); setTimeout(() => { if (!map) return; map.invalidateSize({ pan: false }); if (kv) map.setView(kv.c, kv.z, { animate: false }); else if (fresh) { fittedAll = 0; fittedSector = null; } updateMap(); }, 60); }
  if (me.isCmd && ['sektory', 'cele', 'teren'].includes(dtab)) renderSide();
  if (me.isCmd && dtab === 'akcje') akBind();
  if (!me.isCmd && screen === 'wiad') bindWiad();
  if (me.isCmd && secMulti.size) secMultiBar();
  if (!me.isCmd && screen === 'punkt') drawCompass();
}
app.addEventListener('click', (ev) => { const x = ev.target.closest('[data-logack]'); if (!x || ev.target.closest('button')) return; ackLog(x.dataset.logack); });
app.addEventListener('keydown', (ev) => { if (ev.key !== 'Enter' && ev.key !== ' ') return; const x = ev.target.closest?.('[data-logack]'); if (x && ev.target === x) { ev.preventDefault(); ackLog(x.dataset.logack); } });
/* reguły akcji: zapis przez delegację — ekran ustawień odświeża się co chwilę i pole nie może zgubić wpisanej wartości */
const ruleVal = (i) => Math.max(+i.min, Math.min(+i.max, +i.value || 0));
app.addEventListener('click', (ev) => { if (ev.target.closest && ev.target.closest('[data-wxgo]')) go('pogoda'); }); // z „Wymaga uwagi” (lista odświeżana bez bind)
app.addEventListener('input', (ev) => { const i = ev.target; if (i && i.dataset && i.dataset.rc) rcDraft[i.dataset.rc] = i.value; });
app.addEventListener('change', (ev) => { const i = ev.target; if (i && i.dataset && i.dataset.rc) rcDraft[i.dataset.rc] = i.value; });
app.addEventListener('input', (ev) => { const i = ev.target; if (i && i.dataset && i.dataset.rule) setRules({ [i.dataset.rule]: ruleVal(i) }, true); });
app.addEventListener('change', (ev) => { const i = ev.target; if (i && i.dataset && i.dataset.rule) { const v = ruleVal(i); i.value = v; setRules({ [i.dataset.rule]: v }); } });
/* seria zmian (np. 20 nowych sektorów, paczka ramek): pierwsza rysuje od razu, reszta raz na 150 ms */
let rsT = null, rsAt = -1e9;
function renderSoon() {
  if (rsT) return; const d = 150 - (performance.now() - rsAt);
  if (d <= 0) { try { render(); } finally { rsAt = performance.now(); } return; }
  rsT = setTimeout(() => { rsT = null; try { render(); } finally { rsAt = performance.now(); } }, d);
}
sar.on('change', () => { if (EX.batch) { EX.dirty = true; return; } renderSoon(); });   // ćwiczenie: paczka ramek z jednego kroku = jedno odświeżenie
setInterval(() => { // zegar akcji i licznik SOS co sekundę, bez przebudowy ekranu
  document.querySelectorAll('[data-clock]').forEach((e) => { e.textContent = fmtClock(Date.now() - +e.dataset.clock); });
  document.querySelectorAll('[data-lkdots]').forEach((e) => { const h = lkDots(!!e.dataset.short); if (e.innerHTML !== h) e.innerHTML = h; });
  const n = document.querySelector('[data-sosnext]'); if (n && A.mySos?.nextAt) n.textContent = 'za ' + Math.max(0, Math.round((A.mySos.nextAt - Date.now()) / 1000)) + ' s';
}, 1000);

async function act(fn) { try { await fn(); } catch (e) { toast(e.message || String(e)); } }
function bindPoints() { app.querySelectorAll('[data-ptedit]').forEach((b) => (b.onclick = () => { const p = A.points.get(+b.dataset.ptedit); if (!p) return; pointSheet(p.no); if (map) map.setView([p.lat, p.lon], Math.max(map.getZoom(), 16)); })); }
function bindAlarm() {
  app.querySelectorAll('[data-adack]').forEach((b) => (b.onclick = () => { adsbAcked.add(b.dataset.adack); render(true); }));
  app.querySelectorAll('[data-wxack]').forEach((b) => (b.onclick = () => { wxAcked.add(b.dataset.wxack); render(true); }));
  app.querySelectorAll('[data-wtack]').forEach((b) => (b.onclick = () => { wtAcked.add(b.dataset.wtack); if ($('alarmBar')) { $('alarmBar').innerHTML = alarmBar(); bindAlarm(); } }));
  app.querySelectorAll('[data-alack]').forEach((b) => (b.onclick = () => { const [k, id] = b.dataset.alack.split(':'); ackAlarm(k, +id); if (k === 'gsos') guestSosAck(+id).catch(() => {}); }));   // potwierdzenie alarmu SOS gościa idzie też na jego telefon
  app.querySelectorAll('[data-attshow]').forEach((b) => (b.onclick = () => { const [la, lo] = b.dataset.attshow.split(',').map(Number); if (!MAPTABS.includes(dtab)) go('@mapa'); setTimeout(() => map && map.setView([la, lo], Math.max(map.getZoom(), 16)), 80); }));
  app.querySelectorAll('[data-attback]').forEach((b) => (b.onclick = () => act(async () => { const id = +b.dataset.attback; await broadcast(cutText(`${label(id)} wróć do sektora`)); toast(`Wysłano: ${label(id)} wróć do sektora`, 2500); })));
  app.querySelectorAll('[data-attwarn]').forEach((b) => (b.onclick = () => act(async () => { const id = +b.dataset.attwarn; await broadcast(cutText(`${label(id)} uwaga stok`)); ackAlarm('teren', id); toast(`Ostrzeżono ${label(id)}`, 2500); })));
  app.querySelectorAll('[data-call]').forEach((b) => (b.onclick = () => act(async () => { const n = label(+b.dataset.call); await broadcast(cutText(`${n} odezwij`)); ackAlarm('kontakt', +b.dataset.call); toast(`Wywołano ${n}`, 2000); })));
  zBindAttn();
  app.querySelectorAll('[data-tsel]').forEach((b) => (b.onclick = () => { taskSel = +b.dataset.tsel; taskDraft = null; if (dtab !== 'zadania') go('zadania'); else render(true); }));
}
function bindAcks() { app.querySelectorAll('[data-ack]').forEach((b) => (b.onclick = () => { const [id, s] = b.dataset.ack.split(':').map(Number); act(() => ack(id, s)); })); }
function bind() {
  zBind();
  if ($('diagOn')) $('diagOn').onchange = (e) => { setDiagOn(e.target.checked); };
  if ($('diagSave')) $('diagSave').onclick = () => act(async () => { const ts = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, ''); await saveFile(`MeSAR-diag-${me.isCmd ? 'dowodca' : 'nr' + me.id}-${ts}.jsonl`, diagText(diagHeader()), 'application/x-ndjson'); });
  if ($('diagCopy')) $('diagCopy').onclick = () => act(async () => { await navigator.clipboard.writeText(diagText(diagHeader())); toast('Skopiowano dziennik diagnostyczny', 2000); });
  if ($('diagClr')) $('diagClr').onclick = async () => { if (await askConfirm('Wyczyścić dziennik diagnostyczny?')) { diagClear(); render(true); } };
  app.querySelectorAll('[data-rulec]').forEach((i) => (i.onchange = () => setRules({ [i.dataset.rulec]: i.checked })));
  app.querySelectorAll('[data-watchmin]').forEach((i) => (i.onchange = () => { const v = Math.max(2, Math.min(60, +i.value || 10)); i.value = v; setWatchMin(v); }));
  if ($('rulesReset')) $('rulesReset').onclick = () => { store.set('rules', {}); setWatchMin(10); render(true); toast('Przywrócono domyślne reguły', 2500); };
  setTimeout(arrangeSettings, 0);
  app.querySelectorAll('[data-visq]').forEach((c) => (c.onchange = () => { setVis(c.dataset.visq, c.checked); updateMap(); }));
  if ($('logAckAll')) $('logAckAll').onclick = () => { ackLog(null); render(true); };
  app.querySelectorAll('[data-lf]').forEach((b) => (b.onclick = () => { logFilter = b.dataset.lf; logWho = null; render(true); }));
  /* Dziennik (makieta D1): szukanie bez przerysowania całego ekranu, rozwijanie wpisów systemowych, mapa, odpowiedź w czacie */
  if ($('dzQ')) $('dzQ').oninput = () => { logQ = $('dzQ').value.trim().toLowerCase(); $('dziennik').innerHTML = dzTimeline(); dzBind(); };
  dzBind();
  app.querySelectorAll('[data-dzreply]').forEach((b) => (b.onclick = () => { const id = +b.dataset.dzreply, t = teamOf(id); openChat(t ? 't' + t : 'r' + id); }));
  app.querySelectorAll('[data-lwho]').forEach((b) => (b.onclick = () => { logWho = b.dataset.lwho === '' || logWho === +b.dataset.lwho ? null : +b.dataset.lwho; render(true); }));
  app.querySelectorAll('[data-logok]').forEach((b) => (b.onclick = () => { ackLog(b.dataset.logok); render(true); }));
  app.querySelectorAll('[data-chatopen]').forEach((b) => (b.onclick = () => openChat()));
  if (me.isCmd && dtab === 'bsp') bspUi();
  if (me.isCmd && dtab === 'plan') planUi();
  if (dtab === 'ustawienia') app.querySelectorAll('[data-plansrc]').forEach((b) => (b.onclick = () => act(() => planSetSrc(b.dataset.plansrc))));
  app.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => go(b.dataset.go)));
  // listwa: ikona otwiera panel (także schowany); strzałka na dole chowa go
  app.querySelectorAll('.rail [data-go]').forEach((b) => (b.onclick = () => { const k = b.dataset.go, was = panelHid(); if (was) store.set('panelHid', false); if (k !== dtab) go(k); else if (was) render(true); }));
  /* chowanie/wysuwanie panelu: mapa zostaje w miejscu na ekranie (prawa krawędź się nie rusza) — 13.12.2026 */
  if ($('railHide')) $('railHide').onclick = () => {
    const sz = map && map.getSize(), pin = sz && map.containerPointToLatLng([sz.x, sz.y / 2]);
    store.set('panelHid', !panelHid()); render(true);
    if (pin) setTimeout(() => { if (!map) return; map.invalidateSize({ pan: false }); const s2 = map.getSize(), q = map.latLngToContainerPoint(pin), dx = q.x - s2.x; if (Math.abs(dx) > 1) map.setView(map.containerPointToLatLng([s2.x / 2 + dx, s2.y / 2]), map.getZoom(), { animate: false }); }, 90);
  };
  bindTools(); bindSide();
  app.querySelectorAll('[data-rep]').forEach((b) => (b.onclick = () => {
    const code = +b.dataset.rep, t = b.dataset.text || ($('repText') ? $('repText').value : '');
    if (code === REPORT.CLUE) { clueSheet(t); if ($('repText')) $('repText').value = ''; return; }
    if (code === REPORT.FOUND) { foundSheet(t); return; }
    confirmAct(REPORT_LABEL[code] + (t ? ` „${t}”` : ''), () => act(async () => {
      const f = await report(code, t); if ($('repText')) $('repText').value = '';
      toast((f.queued ? 'W kolejce (brak radia i internetu): ' : 'Wysłano: ') + REPORT_LABEL[code], 2000);
    }), code === REPORT.FOUND);
  }));
  app.querySelectorAll('[data-st]').forEach((b) => (b.onclick = () => { const c = +b.dataset.st; if (c === A.myStatus) return; confirmAct('Status: ' + REPORT_LABEL[c], () => act(() => setStatus(c))); }));
  /* przerwa: osobny przełącznik — po końcu wraca status sprzed przerwy */
  const brkEnd = () => confirmAct('Koniec przerwy', () => act(async () => { const prev = store.get('stPrev', REPORT.ST_SEARCHING); await setStatus(prev === REPORT.ST_BREAK ? REPORT.ST_SEARCHING : prev); toast('Koniec przerwy — ' + REPORT_LABEL[A.myStatus], 2000); }));
  if ($('brkBtn')) $('brkBtn').onclick = () => { if (A.myStatus === REPORT.ST_BREAK) return brkEnd(); confirmAct('Przerwa', () => act(async () => { store.set('stPrev', A.myStatus); store.set('brkAt', Date.now()); await setStatus(REPORT.ST_BREAK); })); };
  if ($('brkEnd')) $('brkEnd').onclick = brkEnd;
  app.querySelectorAll('[data-going]').forEach((b) => (b.onclick = () => { const id = +b.dataset.going; confirmAct('Idę na pomoc → ' + label(id), () => act(async () => { const f = await report(REPORT.GOING, '', 0, id); store.set('goingTo', id); toast((f.queued ? 'W kolejce: ' : 'Wysłano: ') + 'Idę na pomoc → ' + label(id), 2500); render(true); })); }));
  app.querySelectorAll('[data-sosmap]').forEach((b) => (b.onclick = () => { target = 'm' + b.dataset.sosmap; go('punkt'); }));
  app.querySelectorAll('[data-tg]').forEach((b) => (b.onclick = () => { target = b.dataset.tg; render(true); }));
  if ($('voiceBtn')) $('voiceBtn').onclick = () => voiceSheet();
  bindAcks(); bindAlarm(); bindPoints();
  app.querySelectorAll('[data-debrief]').forEach((b) => (b.onclick = () => debriefSheet()));
  app.querySelectorAll('[data-czon]').forEach((b) => (b.onclick = () => { czuwak.on = b.dataset.czon === '1'; pushSarVars(me.id, me.team); render(true); }));
  app.querySelectorAll('[data-czmin]').forEach((b) => (b.onclick = () => { czuwak.min = +b.dataset.czmin; pushSarVars(me.id, me.team); render(true); }));
  app.querySelectorAll('[data-watch]').forEach((b) => (b.onclick = () => setWatchMin(+b.dataset.watch)));
  // po wyjściu z całego ekranu: środek na wybrany punkt; bez punktu — na wóz (pozycja dowódcy albo przekaźnika wozu), a bez GPS wozu — na remizę
  if ($('lkpFull')) $('lkpFull').onclick = () => { lkpFull = !lkpFull; $('lkpBox').classList.toggle('full', lkpFull); $('lkpFull').textContent = lkpFull ? 'Gotowe' : 'Cały ekran'; if (map) { const c = lkpFull ? map.getCenter() : lkpCenter(); setTimeout(() => { map.invalidateSize(); map.setView(c, map.getZoom(), { animate: false }); }, 50); } };
  if ($('lkpDel')) $('lkpDel').onclick = () => { wyw.lkp = null; store.set('wywiad', wyw); drawLkp.fit = false; toast('Usunięto ostatnie znane miejsce', 2000); render(true); };
  app.querySelectorAll('[data-wq]').forEach((i) => (i.oninput = () => { wyw.odp = { ...(wyw.odp || {}), [i.dataset.wq]: i.value }; store.set('wywiad', wyw); const a = wywAnswered(wyw.profile, wyw.odp), c = $('wqCount'); if (c) c.innerHTML = `odpowiedzi ${a.n}/${a.of}${a.star ? ` · <b class="warn">★ bez odpowiedzi: ${a.star}</b>` : ''}`; }));
  app.querySelectorAll('[data-wq]').forEach((i) => (i.onchange = () => { if (i.dataset.wq === 'smierc') render(true); }));
  if ($('wpTyp')) $('wpTyp').onchange = () => { wyw.wpTyp = $('wpTyp').value; store.set('wywiad', wyw); };
  app.querySelectorAll('[data-wpdel]').forEach((b) => (b.onclick = () => act(async () => {
    const id = b.dataset.wpdel, no = celPtOf('wyw:' + id);
    if (no != null && await askConfirm(`Usunąć też punkt „${(A.points.get(no) || {}).name || ''}” u zespołów?`, { sub: 'To miejsce zostało wysłane zespołom jako punkt.', ok: 'Usuń też punkt', cancel: 'Zostaw punkt', danger: true })) await removePoint(no);
    if (no != null) celUnlinkPt(no);
    wyw.miejsca = (wyw.miejsca || []).filter((p) => p.id !== id); store.set('wywiad', wyw); wywPlacesSync(); if (celSel && celSel.id === 'wyw:' + id) celSel = null; render(true);
  })));
  wyBind();
  app.querySelectorAll('[data-teren]').forEach((b) => (b.onclick = () => { wyw.teren = b.dataset.teren; store.set('wywiad', wyw); render(true); }));
  app.querySelectorAll('[data-wyp]').forEach((b) => (b.onclick = () => { const s = new Set(wyw.wypos || []); s.has(b.dataset.wyp) ? s.delete(b.dataset.wyp) : s.add(b.dataset.wyp); wyw.wypos = [...s]; store.set('wywiad', wyw); render(true); }));
  app.querySelectorAll('[data-wzag]').forEach((b) => (b.onclick = () => { wyw.zagrozenia = !wyw.zagrozenia; store.set('wywiad', wyw); render(true); }));
  app.querySelectorAll('select[data-w]').forEach((i) => (i.onchange = () => { wyw[i.dataset.w] = i.value; store.set('wywiad', wyw); render(true); }));
  if ($('osmBtn')) $('osmBtn').onclick = () => osmSheet();
  if ($('ptBtn')) $('ptBtn').onclick = () => { pointMode = !pointMode; $('ptBtn').classList.toggle('on', pointMode); $('ptBtn').textContent = pointMode ? 'Dotknij mapy…' : '+ Punkt'; };
  if ($('ringsBtn')) $('ringsBtn').onclick = () => { store.set('ringsOn', !store.get('ringsOn', true)); render(true); };
  // zadania
  app.querySelectorAll('[data-tkind]').forEach((b) => (b.onclick = () => { taskDraft.kind = +b.dataset.tkind; render(true); }));
  app.querySelectorAll('[data-tprio]').forEach((b) => (b.onclick = () => { taskDraft.prio = +b.dataset.tprio; render(true); }));
  app.querySelectorAll('[data-tdue]').forEach((b) => (b.onclick = () => { taskDraft.due = Math.ceil((Date.now() + +b.dataset.tdue * 60e3) / 300e3) * 300e3; render(true); }));
  if ($('tDue')) $('tDue').onchange = () => { const v = $('tDue').value; if (!v) { taskDraft.due = null; return; } const [h, m] = v.split(':').map(Number); const d = new Date(); d.setHours(h, m, 0, 0); if (d.getTime() < Date.now() - 6 * 3600e3) d.setDate(d.getDate() + 1); taskDraft.due = d.getTime(); };
  if ($('tGoal')) $('tGoal').oninput = () => { taskDraft.goal = $('tGoal').value; const n = bytes(taskDraft.goal); $('tGoalN').textContent = n; $('tGoalN').className = n > 18 ? 'bad' : ''; };
  if ($('tNotes')) $('tNotes').oninput = () => { taskDraft.notes = $('tNotes').value; };
  if ($('tSave')) $('tSave').onclick = () => { saveTaskDraft({ ...taskDraft }); toast('Zapisano kartę ' + secName(taskDraft.no), 1500); };
  if ($('tSend')) $('tSend').onclick = () => act(async () => {
    const d = { ...taskDraft };
    if (bytes(d.goal) > 18) toast(`Cel zostanie skrócony do „${cutText(d.goal, 18)}”`, 3000);
    await sendTask(d); toast(`Wysłano zadanie ${secName(d.no)}`, 2000); render(true);
  });
  if ($('tPrint')) $('tPrint').onclick = () => act(async () => { saveTaskDraft({ ...taskDraft }); const s = A.sectors.get(taskDraft.no); await exportTaskCard({ sector: s, task: A.tasks.get(taskDraft.no), secName, teams: teamsOfSec(s), wywiad: wyw, area: areaHa(s.points), profileName: (PROFILES.find((x) => x[0] === wyw.profile) || [])[1] }); });
  // znaleziska
  app.querySelectorAll('[data-tdel]').forEach((b) => (b.onclick = async () => {
    const k = b.dataset.tdel, e = clues().find((x) => clueKey(x) === k); if (!e) return;
    const sent = sariaOn() && sariaCfg().auto && e.seq != null;
    if (!await askConfirm(`Usunąć trop „${e.text || REPORT_LABEL[e.code] || ''}”?${e.code === REPORT.FOUND ? '\n\nTo jest zgłoszenie ODNALEZIONO.' : ''}\n\nZniknie z mapy, listy tropów, ekranów sztabu i raportu. W dzienniku zostanie wpis o usunięciu.${sent ? '\nW SARIA (skrzynka „do zatwierdzenia”) trzeba go odrzucić osobno.' : ''}`)) return;
    removeClue(k); if (clueSel === k) clueSel = null; toast('Usunięto trop', 2000); render(true);
  }));
  app.querySelectorAll('[data-csel]').forEach((b) => (b.onclick = () => { clueSel = clueSel === b.dataset.csel ? null : b.dataset.csel; render(true); }));
  app.querySelectorAll('[data-rate]').forEach((b) => (b.onclick = () => { const [k1, k2, r] = b.dataset.rate.split(':'); setClueMeta(k1 + ':' + k2, { st: +r, rating: +r === 2 ? 1 : +r === 3 ? 2 : 0, stAt: Date.now() }); render(true); }));
  app.querySelectorAll('[data-cred]').forEach((b) => (b.onclick = () => { const [k1, k2, r] = b.dataset.cred.split(':'); const k = k1 + ':' + k2; setClueMeta(k, { cred: (A.clueMeta[k] || {}).cred === +r ? 0 : +r }); render(true); }));
  const clueBy = (k) => clues().find((e) => clueKey(e) === k);
  app.querySelectorAll('[data-tlkp]').forEach((b) => (b.onclick = () => { const e = clueBy(b.dataset.tlkp); if (!e) return; wyw.lkp = { lat: e.lat, lon: e.lon }; store.set('wywiad', wyw); toast('Ustawiono ostatnie znane miejsce', 2000); render(true); }));
  app.querySelectorAll('[data-tpt]').forEach((b) => (b.onclick = () => { const e = clueBy(b.dataset.tpt); if (e) pointSheet(null, { lat: e.lat, lon: e.lon, kind: 7, name: ('Trop ' + (clues().indexOf(e) + 1)).slice(0, 12), note: e.text }); }));
  if ($('tropBtn')) $('tropBtn').onclick = () => { tropMode = !tropMode; $('tropBtn').classList.toggle('on', tropMode); $('tropBtn').textContent = tropMode ? 'Dotknij mapy…' : '+ Trop'; };
  app.querySelectorAll('[data-big]').forEach((b) => (b.onclick = () => openSheet(`<div class="row between"><div class="t17">Zdjęcie znaleziska</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div><img id="bigPh" src="${photoSync(b.dataset.big + ':full') || photoSync(b.dataset.big)}" alt="Zdjęcie znaleziska" style="width:100%;border-radius:12px"><div class="t12 muted" id="bigPhSt"></div>`, (el) => {
    const k = b.dataset.big, st = el.querySelector('#bigPhSt'), show = (d) => { el.querySelector('#bigPh').src = d; st.textContent = 'Pełne zdjęcie (1280 px)'; };
    getPhoto(k + ':full').then((d) => { if (d) return show(d); st.textContent = 'Miniatura — pełne zdjęcie przyjdzie, gdy ratownik złapie stabilny internet'; if (netOn()) fetchFull(k).then((ok) => ok && getPhoto(k + ':full').then((x) => x && show(x))); });
  })));
  app.querySelectorAll('[data-cfmt]').forEach((b) => (b.onclick = () => { store.set('coordFmt', b.dataset.cfmt); render(true); }));
  app.querySelectorAll('[data-thm]').forEach((b) => (b.onclick = () => { store.set('theme', b.dataset.thm); render(true); }));
  app.querySelectorAll('[data-dev]').forEach((b) => (b.onclick = () => act(async () => { const d = scanList.find((x) => x.id === b.dataset.dev); await stopScan(); await connect(d); scanList = []; })));
  if ($('notifOn')) $('notifOn').onchange = (e) => { setNotifCfg({ on: e.target.checked }); if (e.target.checked && NT.perm !== 'granted') askNotify().then(() => render(true)); else render(true); };
  if ($('notifAsk')) $('notifAsk').onclick = () => askNotify().then(() => render(true));
  if ($('keepOn')) $('keepOn').onchange = (e) => { setNotifCfg({ keep: e.target.checked }); refreshKeep(); };
  app.querySelectorAll('[data-netpos]').forEach((b) => (b.onclick = () => { setNetPosIv(+b.dataset.netpos); render(true); }));
  app.querySelectorAll('[data-gps]').forEach((b) => (b.onclick = () => { setGpsMode(b.dataset.gps); render(true); }));
  app.querySelectorAll('[data-prof]').forEach((b) => (b.onclick = () => { wyw.profile = b.dataset.prof; store.set('wywiad', wyw); drawLkp.fit = false; render(true); }));
  app.querySelectorAll('[data-w]').forEach((i) => (i.oninput = () => { wyw[i.dataset.w] = i.value; store.set('wywiad', wyw); }));
  const kc = $('kiedyCal'); if (kc) kc.onchange = () => { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(kc.value); if (!m) return; wyw.kiedy = `${m[3]}.${m[2]}.${m[1]} ${m[4]}:${m[5]}`; store.set('wywiad', wyw); if (A.action) addLog({ id: 0, kind: 'plan', text: `Ostatnio widziany: ${wyw.kiedy}` }); render(true); };
  if ($('teamAdd')) $('teamAdd').onclick = () => teamSheet(null);
  app.querySelectorAll('[data-tedit]').forEach((b) => (b.onclick = () => teamSheet(+b.dataset.tedit)));
  if ($('locNew')) $('locNew').onclick = () => act(async () => { const n = await askPrompt('Imię osoby (do opisu na mapie):', ''); if (n === null) return; const tl = await askPrompt('Numer telefonu sztabu na SMS awaryjny z pozycją (gdy osoba straci internet) — możesz zostawić puste:', store.get('locTel', '') || ''); if (tl === null) return; store.set('locTel', tl.trim()); const l = await newLocator(n.trim() || 'Osoba', tl.trim()); render(true); locSheet(l.lid); });
  if ($('locSms')) $('locSms').onclick = () => locSmsSheet(GS.locs.length ? GS.locs[GS.locs.length - 1].lid : null);
  document.querySelectorAll('[data-loc]').forEach((b) => (b.onclick = () => locSheet(+b.dataset.loc)));
  if ($('gOpen')) $('gOpen').onclick = () => act(async () => { await openGuests(A.action ? A.action.name : 'Akcja'); guestQrSheet(); render(true); });
  if ($('gQr')) $('gQr').onclick = () => guestQrSheet();
  if ($('gPrint')) $('gPrint').onclick = () => guestPrint();
  if ($('gShare')) $('gShare').onclick = () => guestShare();
  app.querySelectorAll('[data-scrwin]').forEach((b) => (b.onclick = () => { const w = window.open('ekran.html?okno=1#r=' + b.dataset.scrwin, 'mesar-ekran-' + b.dataset.scrwin, 'popup,width=1280,height=760'); if (!w) toast('Przeglądarka zablokowała nowe okno — zezwól na wyskakujące okna dla MeSAR', 4000); }));
  if ($('scrPair')) $('scrPair').onclick = () => screenPairSheet();
  if ($('printBtn')) $('printBtn').onclick = () => printSheet();
  if ($('rpBtn')) $('rpBtn').onclick = () => { if (RP.on) rpClose(); else { saveTracks(); rpOpen(); } render(true); };
  bindRp();
  app.querySelectorAll('[data-wt]').forEach((b) => (b.onclick = () => { const [k, v] = b.dataset.wt.split(':'); setWtCfg(k, +v); if (wtCfg().alarm <= wtCfg().warn) setWtCfg('alarm', wtCfg().warn + 60); render(true); }));
  if ($('keysBtn')) $('keysBtn').onclick = () => keysSheet();
  if ($('keysSet')) $('keysSet').onclick = () => keysSheet();
  app.querySelectorAll('[data-ext]').forEach((b) => (b.onclick = () => { if (b.dataset.ext === 'ekr') { go('ekrany'); return; } extTab = extTab === b.dataset.ext && !b.dataset.keep ? '' : b.dataset.ext; if (!extTab) zesDismiss = true; render(true); }));
  /* Zespoły (makieta B): wybór zespołu, filtr, narzędzia, progi, mapa, karta, przydział osoby z sieci */
  app.querySelectorAll('[data-zsel]').forEach((b) => (b.onclick = () => { zesSel = +b.dataset.zsel; if (extTab) { extTab = ''; zesDismiss = true; } render(true); }));
  app.querySelectorAll('[data-zf]').forEach((b) => (b.onclick = () => { zesFilter = b.dataset.zf; render(true); }));
  if ($('zLimits')) $('zLimits').onclick = () => zesLimitsSheet();
  zMapMount();
  if ($('zBack')) $('zBack').onclick = () => { extTab = ''; zesDismiss = true; render(true); };
  app.querySelectorAll('[data-zfree]').forEach((b) => (b.onclick = () => zesAssignSheet(+b.dataset.zfree)));
  app.querySelectorAll('[data-zcard]').forEach((b) => (b.onclick = () => act(() => printTeamCard(+b.dataset.zcard))));
  app.querySelectorAll('[data-zmap]').forEach((b) => (b.onclick = () => { const i = teamInfo(A.teams.get(+b.dataset.zmap)); const pts = [...i.ms.filter((m) => m.lat != null).map((m) => [m.lat, m.lon]), ...i.secs.flatMap((x) => (x.points || []).map((q) => [q.lat, q.lon]))]; if (!showOnMap(pts, 16)) toast('Zespół nie ma jeszcze sektora ani pozycji', 2500); }));
  bindExt();
  if ($('scrNew')) $('scrNew').onclick = () => screenNewSheet();
  if (dtab === 'ekrany') bindEkrany();
  app.querySelectorAll('[data-scrqr]').forEach((b) => (b.onclick = () => screenLinkSheet(SCR.links.find((l) => l.id === b.dataset.scrqr))));
  app.querySelectorAll('[data-scrcopy]').forEach((b) => (b.onclick = () => copyScreenLink(SCR.links.find((l) => l.id === b.dataset.scrcopy))));
  app.querySelectorAll('[data-scrdel]').forEach((b) => (b.onclick = async () => { const l = SCR.links.find((x) => x.id === b.dataset.scrdel); if (l && await askConfirm(`Zamknąć link „${l.name}”? Ekrany z tym linkiem przestaną pokazywać akcję.`)) act(async () => { await removeLink(l.id); render(true); }); }));
  if ($('gClose')) $('gClose').onclick = async () => { if (await askConfirm('Zakończyć dostęp gości? Ich telefony przestaną działać w akcji, a dane gości (imiona, telefony, pozycje, zdjęcia) zostaną skasowane z serwera.')) act(async () => { await closeGuests(); render(true); }); };
  app.querySelectorAll('[data-gok]').forEach((b) => (b.onclick = () => act(async () => {
    const gid = +b.dataset.gok; let team = (app.querySelector(`[data-gtm="${gid}"]`) || {}).value || '';
    if (team === '__') { team = await askPrompt('Nazwa zespołu gościa', '') || ''; }
    await guestDecide(gid, guestFields(team, (app.querySelector(`[data-gsec="${gid}"]`) || {}).value, undefined)); toast(`Zatwierdzono gościa ${guestName(gid)}`, 2000); render(true);
  })));
  if ($('gAllOk')) $('gAllOk').onclick = () => act(async () => {   // 19.12.2026: zatwierdzanie hurtem — np. 10 policjantów naraz do jednego zespołu
    const pend = GS.list.filter((g) => g.status === 'pending'); if (!pend.length) return;
    let team = $('gAllTm').value || ''; const sec = $('gAllSec').value;
    if (team === '__') team = await askPrompt('Nazwa zespołu gości', '') || '';
    if (!await askConfirm(`Zatwierdzić ${pend.length} czekających${team ? ' do zespołu „' + team + '”' : ' (bez zespołu)'}?`, { sub: pend.map((g) => `${g.name} · ${g.unit || '—'}`).join('\n') })) return;
    let n = 0, bad = 0; for (const g of pend) { try { await guestDecide(g.gid, guestFields(team, sec, undefined)); n++; } catch { bad++; } }
    toast(`Zatwierdzono ${n} gości${team ? ' → ' + team : ''}${bad ? ` · nie udało się: ${bad}` : ''}`, 4000); render(true);
  });
  app.querySelectorAll('[data-gno]').forEach((b) => (b.onclick = () => act(async () => { await guestDecide(+b.dataset.gno, { ok: false }); render(true); })));
  app.querySelectorAll('[data-grev]').forEach((b) => (b.onclick = async () => { if (await askConfirm(`Odebrać dostęp ${guestName(+b.dataset.grev)}?`)) act(async () => { await guestDecide(+b.dataset.grev, { ok: false }); render(true); }); }));
  app.querySelectorAll('[data-gsay]').forEach((b) => (b.onclick = () => guestSaySheet(+b.dataset.gsay)));
  app.querySelectorAll('[data-gsosack]').forEach((b) => (b.onclick = () => act(async () => { await guestSosAck(+b.dataset.gsosack); toast('Gość widzi potwierdzenie odbioru SOS', 2500); render(true); })));
  if ($('gSayAll')) $('gSayAll').onclick = () => guestSaySheet(0);
  app.querySelectorAll('[data-gedit]').forEach((b) => (b.onclick = () => guestAssignSheet(+b.dataset.gedit)));
  app.querySelectorAll('[data-gph]').forEach((b) => (b.onclick = () => act(async () => { const u = await guestPhoto(+b.dataset.gph); const el = openSheet('', () => {}); el.querySelector('.sheetbox').innerHTML = `<div class="row between"><div class="t17">Zdjęcie od gościa</div><button class="ibtn" data-x>✕</button></div><img src="${u}" style="width:100%;border-radius:10px">`; el.querySelector('[data-x]').onclick = () => el.remove(); })));
  if ($('autoAppr')) $('autoAppr').onchange = () => { setAutoApprove($('autoAppr').checked); setTimeout(() => render(true), 300); };
  if ($('apprList')) $('apprList').onclick = () => { showApproved = !showApproved; render(true); };
  app.querySelectorAll('[data-appr]').forEach((b) => (b.onclick = () => act(async () => { const id = +b.dataset.appr; await approveNav(id); render(true); })));
  app.querySelectorAll('[data-apsel]').forEach((b) => (b.onclick = () => { const id = +b.dataset.apsel, no = +b.dataset.no; AP.sec.set(id, AP.sec.get(id) === no ? 0 : no); AP.team.delete(id); render(true); }));
  app.querySelectorAll('[data-apcnt]').forEach((b) => (b.onclick = () => { const id = +b.dataset.apcnt, p = A.pending.get(id), cur = AP.cnt.get(id) || (p && p.nav && p.nav.persons) || 1; AP.cnt.set(id, Math.max(1, Math.min(PERSONS_MAX, cur + +b.dataset.d))); render(true); }));
  app.querySelectorAll('[data-aptm]').forEach((s2) => (s2.onchange = () => { const id = +s2.dataset.aptm; if (s2.value) { AP.team.set(id, +s2.value); AP.sec.delete(id); } else AP.team.delete(id); render(true); }));
  app.querySelectorAll('[data-rej]').forEach((b) => (b.onclick = () => { A.pending.delete(+b.dataset.rej); render(true); }));
  app.querySelectorAll('[data-mdel]').forEach((b) => (b.onclick = () => act(async () => { const id = +b.dataset.mdel; if (!await askConfirm(`Usunąć ${label(id)} z akcji?`, { sub: 'Zniknie z mapy, obsady i zespołu; telefon dostanie informację o odebraniu dostępu.', ok: 'Usuń z akcji', danger: true })) return; await removeMember(id); render(true); })));
  app.querySelectorAll('[data-revoke]').forEach((b) => (b.onclick = () => act(async () => { if (await askConfirm(`Odebrać dostęp ${label(+b.dataset.revoke)}?`)) { await revoke(+b.dataset.revoke); render(true); } })));
  app.querySelectorAll('[data-tst]').forEach((b) => (b.onclick = () => { const [no, d] = b.dataset.tst.split(':').map(Number); const t = A.teams.get(no); const cur = teamStatus(t).status; const i = Math.max(0, Math.min(ST_ORDER.length - 1, ST_ORDER.indexOf(cur) + d)); setTeamStatus(no, ST_ORDER[i]); }));
  app.querySelectorAll('[data-selsec]').forEach((b) => (b.onclick = () => { selSector = +b.dataset.selsec; edit = null; render(true); }));
  app.querySelectorAll('[data-covt]').forEach((b) => (b.onclick = () => { covT = +b.dataset.covt; store.set('covT', covT); render(true); }));
  if ($('covR')) $('covR').onchange = () => { covR = +$('covR').value; store.set('covR', covR); render(true); };
  if ($('sosBtn')) holdButton($('sosBtn'), 2000, () => act(() => sos(0)));
  if ($('apelBtn')) $('apelBtn').onclick = () => act(() => apel());
  if ($('phMoreBtn')) $('phMoreBtn').onclick = phMore;

  if ($('drawBtn')) $('drawBtn').onclick = () => { drawPts = drawPts ? null : []; selSector = null; edit = null; render(true); };
  if ($('undoBtn')) $('undoBtn').onclick = () => { drawPts.pop(); render(true); };
  if ($('celAddBtn')) $('celAddBtn').onclick = () => { celAdd = !celAdd; celAddUi(); };
  if ($('lineBtn')) $('lineBtn').onclick = () => { linePts = linePts ? null : []; selSector = null; edit = null; render(true); };
  if ($('lineUndo')) $('lineUndo').onclick = () => { linePts.pop(); render(true); };
  if ($('measBtn')) $('measBtn').onclick = () => { measPts = measPts ? null : []; pointMode = false; render(true); };
  renderMeas();
  if ($('bcBtn')) $('bcBtn').onclick = () => act(async () => { const t = $('bcText').value.trim(); if (!t) return; await broadcast(t); $('bcText').value = ''; toast('Wysłano do wszystkich', 2000); });
  if ($('pkShow')) $('pkShow').onclick = () => { pkShow = true; render(true); };
  if ($('pkHide')) $('pkHide').onclick = () => { pkShow = false; render(true); };
  if ($('pkCopy')) $('pkCopy').onclick = () => { navigator.clipboard.writeText(S.self.pubKey.toUpperCase()).then(() => toast('Skopiowano klucz', 2000), () => toast('Nie udało się skopiować — zaznacz klucz ręcznie', 3000)); };
  document.querySelectorAll('[data-ping]').forEach((b) => (b.onclick = () => act(async () => { await ping(+b.dataset.ping); render(); })));
  if ($('pingRadia')) $('pingRadia').onclick = () => act(async () => { await pingRadios(); if (PINGR.err) throw new Error(PINGR.err); toast('Ping do radiów LoRa — odpowiedzi do ok. 25 s', 3000); render(); });
  if ($('pingAll')) $('pingAll').onclick = () => act(async () => { await ping(255); toast('Ping do wszystkich radiów — wynik po ok. 25 s', 3000); render(); });
  document.querySelectorAll('[data-beat]').forEach((b) => (b.onclick = () => { setBeatMin(+b.dataset.beat); render(); }));
  { const sc = document.getElementById('sigCompat'); if (sc) sc.onchange = () => { setSigCompat(sc.checked); render(); }; }
  if ($('navMinus')) { const st = (d) => { const e = $('navCnt'); e.textContent = String(Math.max(1, Math.min(PERSONS_MAX, (+e.textContent || 1) + d))); }; $('navMinus').onclick = () => st(-1); $('navPlus').onclick = () => st(1); }
  if ($('joinBtn')) $('joinBtn').onclick = () => {
    if ($('navFull') && !demo.on) {   // demo: bez obowiązkowych danych
      const v = navFormRead();
      if (v.full.split(' ').length < 2) { toast('Wpisz imię i nazwisko', 2500); $('navFull').focus(); return; }
      if (v.phone.replace(/\D/g, '').length < 9) { toast('Wpisz numer telefonu (9 cyfr)', 2500); $('navPhone').focus(); return; }
      setNavInfo(v);
    }
    joinOffered(); restoreTracks().then(() => render()).catch(() => {}); go('mapa'); };
  if ($('endBtn')) $('endBtn').onclick = async () => {
    if (!await askConfirm(me.isCmd ? 'Zakończyć akcję dla wszystkich?\n\nZapisz najpierw „Raport + GPX” — po zakończeniu dane osoby zaginionej zostaną usunięte z telefonu.' : 'Opuścić akcję?')) return;
    act(async () => {
      if (me.isCmd) await archiveNow({ ended: true, isDemo: demo.full, lkp: wyw.lkp, coverage }).catch(() => {});
      if (!me.isCmd) await saveTracks();   // ślady (mój i innych) zostają w telefonie — wracają po „Wróć do akcji”
      await endAction();
      if (me.isCmd && guestsOn()) await closeGuests().catch(() => {});
      if (me.isCmd) await endScreens().catch(() => {});
      clearChat();
      if (me.isCmd) { clearWyw(); render(true); }
    });
  };
  if ($('actRename')) $('actRename').onclick = () => act(async () => {
    const n = ((await askPrompt('Nazwa akcji', A.action.name || '')) || '').trim().slice(0, 40); if (!n || n === A.action.name) return;
    renameAction(n); wyw.nazwa = n; store.set('wywiad', wyw); toast('Nazwa akcji: ' + n, 2000); render(true);
  });
  if ($('startBtn')) $('startBtn').onclick = () => act(async () => {
    const car = pos.lat != null ? { lat: pos.lat, lon: pos.lon } : null;
    const c = wyw.lkp || car || { lat: unitBase().lat, lon: unitBase().lon };
    const name = $('acName').value.trim() || 'Akcja';
    wyw.nazwa = name; store.set('wywiad', wyw);
    await startAction({ name, no: nextActNo(), ...c, interval: +$('acIv').value, clearSectors: $('acClrSec') ? $('acClrSec').checked : false, clearTeams: $('acClrTeam') ? $('acClrTeam').checked : false });
    go('mapa');
  });
  if ($('connBtn')) $('connBtn').onclick = () => act(async () => { if (ble.native) { scanList = []; await startScan(); render(true); } else await connect(); });
  if ($('usbBtn')) $('usbBtn').onclick = () => act(() => connectSerial());
  /* ustawienia companiona */
  const rcDone = (keys, msg) => { keys.forEach((k) => delete rcDraft[k]); toast(msg); render(true); };
  if ($('rcRead')) $('rcRead').onclick = () => act(async () => { await readCompanion(); render(true); });
  if ($('rcNameSave')) $('rcNameSave').onclick = () => act(async () => { await rcSetName(rcV('name', S.self.name)); rcDone(['name'], 'Nazwa radia zapisana'); });
  if ($('rcPosGps')) $('rcPosGps').onclick = () => { if (pos.lat == null) return; rcDraft.lat = pos.lat.toFixed(6); rcDraft.lon = pos.lon.toFixed(6); render(true); };
  if ($('rcPosSave')) $('rcPosSave').onclick = () => act(async () => { const n = (x) => parseFloat(String(x).replace(',', '.')); await rcSetPos(n(rcV('lat', S.self.lat)), n(rcV('lon', S.self.lon))); rcDone(['lat', 'lon'], 'Pozycja radia zapisana'); });
  if ($('rcAdv0')) $('rcAdv0').onclick = () => act(async () => { await rcAdvert(false); toast('Advert lokalny wysłany'); });
  if ($('rcAdv1')) $('rcAdv1').onclick = () => act(async () => { await rcAdvert(true); toast('Advert flood wysłany'); });
  if ($('rcClock')) $('rcClock').onclick = () => act(async () => { await rcSyncClock(); toast('Zegar radia ustawiony'); render(true); });
  if ($('rcGpsIntSave')) $('rcGpsIntSave').onclick = () => act(async () => { await rcSetVar('gps_interval', rcV('gps_interval', RC.vars.gps_interval)); rcDone(['gps_interval'], 'Zapisano'); });
  if ($('rcTxSave')) $('rcTxSave').onclick = () => act(async () => { await rcSetTx(rcV('tx', S.self.txPower)); rcDone(['tx'], 'Moc nadawania zapisana'); });
  if ($('rcReboot')) $('rcReboot').onclick = async () => { if (!await askConfirm('Zrestartować radio? Połączenie zerwie się na kilkanaście sekund.')) return; act(async () => { await rebootCompanion(); toast('Radio się restartuje'); }); };
  app.querySelectorAll('[data-rcs]').forEach((el) => (el.onchange = () => act(async () => { try { await rcSetOther({ [el.dataset.rcs]: +el.value }); toast('Zapisano w radiu'); } finally { render(true); } })));
  app.querySelectorAll('[data-rcc]').forEach((el) => (el.onchange = () => act(async () => { try { if (el.dataset.rcc === 'gps') await rcSetVar('gps', el.checked ? '1' : '0'); else await rcSetOther({ [el.dataset.rcc]: el.checked ? 1 : 0 }); toast('Zapisano w radiu'); } finally { render(true); } })));
  app.querySelectorAll('[data-rcvar]').forEach((el) => (el.onclick = () => act(async () => { const k = el.dataset.rcvar; await rcSetVar(k, rcV('var:' + k, RC.vars[k])); rcDone(['var:' + k], 'Zapisano'); })));
  /* przekaźnik bazy */
  if ($('rptLogin')) { const go = () => act(async () => { const i = $('rptPw'), v = i.value; i.value = ''; try { await loginRpt(v); toast('Zalogowano do przekaźnika'); readRpt().catch((e) => toast(e.message)); } finally { render(true); } }); $('rptLogin').onclick = go; $('rptPw').onkeydown = (e) => { if (e.key === 'Enter') go(); }; }
  if ($('rptLogout')) $('rptLogout').onclick = () => { logoutRpt(); Object.keys(rcDraft).filter((k) => k.startsWith('rpt')).forEach((k) => delete rcDraft[k]); render(true); };
  if ($('rptRead')) $('rptRead').onclick = () => act(async () => { Object.keys(rcDraft).filter((k) => k.startsWith('rpt:')).forEach((k) => delete rcDraft[k]); await readRpt(); toast('Odczytano ustawienia przekaźnika'); });
  if ($('rptPosHere')) $('rptPosHere').onclick = () => { if (pos.lat == null) return; rcDraft['rpt:lat'] = pos.lat.toFixed(6); rcDraft['rpt:lon'] = pos.lon.toFixed(6); render(true); toast('Wstawiono — zapisz szerokość i długość'); };
  app.querySelectorAll('[data-rptset]').forEach((el) => (el.onclick = () => act(async () => { const k = el.dataset.rptset; await setRptField(k, String(rcV('rpt:' + k, RPT.vals[k])).replace(',', '.')); rcDone(['rpt:' + k], 'Zapisano w przekaźniku'); })));
  app.querySelectorAll('[data-rptcmd]').forEach((el) => (el.onclick = () => act(async () => { const r = await rptCmd(el.dataset.rptcmd); toast(r.slice(0, 90)); })));
  if ($('rptCliSend')) { const go = () => act(async () => { const c = String(rcDraft.rptcli || '').trim(); if (cliBlocked(c)) throw new Error('Presetu radia i klucza przekaźnika aplikacja nie zmienia'); await rptCmd(c); delete rcDraft.rptcli; render(true); }); $('rptCliSend').onclick = go; $('rptCli').onkeydown = (e) => { if (e.key === 'Enter') go(); }; }
  if ($('rptReboot')) $('rptReboot').onclick = async () => { if (!await askConfirm('Zrestartować przekaźnik bazy? Przez około minutę nie będzie przekazywał ramek.')) return; act(async () => { await rebootRpt(); toast('Przekaźnik się restartuje — zaloguj się ponownie za minutę'); render(true); }); };
  bindPulpit();
  if ($('bzZdalne')) $('bzZdalne').onclick = () => { BZ.reczne = false; bzTick(); };
  if ($('discBtn')) $('discBtn').onclick = () => act(() => { if (ble.device && ble.device.zdalna) BZ.reczne = true; return disconnect(); });
  if ($('showBtn')) $('showBtn').onclick = () => act(startShowUI);
  if ($('fullDemoBtn')) $('fullDemoBtn').onclick = () => act(() => (demo.full ? stopFullDemo() : startFullDemo()));
  if ($('planDemoBtn')) $('planDemoBtn').onclick = () => act(startPlanDemoUI);
  if ($('exBtn')) $('exBtn').onclick = () => act(EX.on ? exEnd : exStartDialog);
  if ($('demoBtn')) $('demoBtn').onclick = () => { if (demo.on) { stopDemo(); updTransport(); } else startDemo(); render(true); };
  if ($('logoutBtn')) $('logoutBtn').onclick = async () => { if (await askConfirm(isDevice() ? 'Odłączyć ten telefon? Ponowne użycie wymaga kodu parowania od admina.' : 'Wylogować?')) logout(); };
  if ($('accPhone')) $('accPhone').onclick = () => askPhone(true);
  if ($('accHolder')) $('accHolder').onchange = () => act(async () => { await updateMe({ holder: $('accHolder').value.trim() }); applyAccountIdentity(); toast('Zapisano', 1500); });
  if ($('myRole')) $('myRole').onchange = async () => {
    const toCmd = $('myRole').value === 'cmd';
    if (toCmd && !me.isCmd && !(await checkCmdPin())) { $('myRole').value = 'r'; return; }
    const v = toCmd ? 0 : store.get('rescuerId', 10 + Math.floor(Math.random() * (MAX_ID - 10)));
    if (!me.isCmd && toCmd) store.set('rescuerId', me.id);
    me.id = v; pushSarVars(v, me.team); destroyMap(); render(true);
  };
  if ($('drUsb')) $('drUsb').onclick = () => act(async () => { await droneUsb(); render(true); });
  if ($('drBle')) $('drBle').onclick = () => act(async () => { await droneBle(); render(true); });
  if ($('drOff')) $('drOff').onclick = () => act(async () => { await disconnectDrones(); render(true); });
  if ($('ubSave')) $('ubSave').onclick = () => { const lat = +String($('ubLat').value).replace(',', '.'), lon = +String($('ubLon').value).replace(',', '.'); if (!(lat > 48 && lat < 56 && lon > 13 && lon < 25)) return toast('Współrzędne poza Polską — sprawdź', 3000); store.set('unitBase', { name: $('ubName').value.trim() || UNIT_DEF.name, addr: $('ubAddr').value.trim(), lat, lon }); toast('Remiza zapisana', 2000); render(true); };
  if ($('ubDef')) $('ubDef').onclick = () => { store.set('unitBase', {}); toast('Przywrócono OSP Stare Bielsko', 2000); render(true); };
  if ($('drRelay')) $('drRelay').onchange = () => { store.set('droneRelay', $('drRelay').checked); render(true); };
  app.querySelectorAll('[data-drname]').forEach((i) => (i.onchange = () => setDroneName(i.dataset.drname, i.value.trim())));
  if ($('pinBtn')) $('pinBtn').onclick = () => changeCmdPin();
  if ($('myName')) $('myName').onchange = () => { const r = roster(); r[me.id] = $('myName').value.trim() || r[me.id]; setRoster(r); };
  if ($('myNo')) $('myNo').onchange = () => { const v = Math.round(+$('myNo').value); if (!(v >= 1 && v <= MAX_ID)) { $('myNo').value = me.id; return toast(`Numer 1–${MAX_ID}`, 2000); } const r = roster(); if (r[me.id] && !r[v]) { r[v] = r[me.id]; setRoster(r); } me.id = v; pushSarVars(v, me.team); hello().catch(() => {}); render(true); };
  if ($('chShow')) $('chShow').onclick = () => { showKey = !showKey; render(true); };
  if ($('chSave')) $('chSave').onclick = () => act(async () => { await setChannelCfg($('chName').value.trim(), $('chKey').value.trim().toLowerCase() || null); startNet(channelCfg().secret); toast('Kanał zapisany', 2000); render(true); });
  if ($('netOnBtn')) $('netOnBtn').onclick = () => { setNet(!netEnabled(), null); render(true); };
  if ($('netSave')) $('netSave').onclick = () => { setNet(true, $('netUrlIn').value); toast('Adres serwera zapisany', 2000); render(true); };
  if ($('meBtn')) $('meBtn').onclick = centerMe;
  if ($('qBtn')) $('qBtn').onclick = () => queueSheet().catch(() => {});
  if ($('courseBtn')) $('courseBtn').onclick = () => toggleCourse();
  if ($('pocketBtn')) $('pocketBtn').onclick = () => pocketOpen();
  if ($('rptLoad')) $('rptLoad').onclick = () => act(async () => { rptList = (await loadRepeaters()).filter((c) => /mesar/i.test(c.name)); render(true); });   // tylko przekaźniki MeSAR
  if ($('rptPing')) $('rptPing').onclick = () => act(async () => { await pingCar(); render(true); });
  if ($('rptClear')) $('rptClear').onclick = () => { setCarRpt(null); pushSarVars(me.id, me.team); render(true); };
  app.querySelectorAll('[data-rpt]').forEach((b) => (b.onclick = () => { const c = rptList.find((x) => x.pubKey === b.dataset.rpt); setCarRpt(c); pushSarVars(me.id, me.team); rptList = null; toast('Przekaźnik bazy: ' + c.name, 2000); pingCar(); render(true); }));
  if ($('gpxBtn')) $('gpxBtn').onclick = () => act(() => exportMyGpx());
  app.querySelectorAll('[data-report]').forEach((b) => (b.onclick = () => act(async () => {
    await exportReport({ wywiad: { ...wyw, profileName: (PROFILES.find((x) => x[0] === wyw.profile) || [])[1], rings: wyw.lkp ? myRings().map((r, i) => RING_PCT[i] + '% ' + kmTxt(r)).join(' · ') : '' }, coverage, secName, clueNo: (e) => clues().indexOf(e) + 1 });
    await exportAllGpx();
  })));
  app.querySelectorAll('[data-layers]').forEach((b) => (b.onclick = () => layerSheet()));
  app.querySelectorAll('[data-handover]').forEach((b) => (b.onclick = () => handoverSheet()));
  if ($('takeOver')) $('takeOver').onclick = () => takeOverSheet();
  mountLayerUi();
  app.querySelectorAll('[data-srmode]').forEach((b) => (b.onclick = () => { setSariaCfg({ mode: b.dataset.srmode }); render(true); }));
  const srSave = () => setSariaCfg({ ...($('srTok') ? { token: $('srTok').value.trim() } : {}), ...($('srUrl') ? { url: $('srUrl').value.trim(), key: $('srKey').value.trim() } : {}), auto: $('srAuto') ? $('srAuto').checked : true });
  if ($('srSave')) $('srSave').onclick = () => { srSave(); toast('Zapisano ustawienia SARIA', 1500); render(true); };
  if ($('srTest')) $('srTest').onclick = () => act(async () => { srSave(); await listActions(); render(true); });
  if ($('srList')) $('srList').onclick = () => act(async () => { await listActions(); render(true); });
  if ($('srLoad')) $('srLoad').onclick = () => act(async () => { await loadPlan(true); render(true); });
  if ($('srShow')) $('srShow').onclick = () => { setSariaCfg({ show: !sariaCfg().show }); render(true); };
  if ($('srPls')) $('srPls').onclick = () => { const p = planPls(); if (!p) return; wyw.lkp = { lat: p.lat, lon: p.lon }; store.set('wywiad', wyw); drawLkp.fit = false; toast('Ostatnie znane miejsce = punkt z SARIA', 2000); render(true); };
  app.querySelectorAll('[data-sract]').forEach((b) => (b.onclick = () => act(async () => { setSariaCfg({ actionId: b.dataset.sract }); await loadPlan(true); render(true); })));
  if ($('aipKeySave')) $('aipKeySave').onclick = () => { store.set('openaipKey', $('aipKey').value.trim()); toast('Klucz openAIP zapisany', 2000); render(true); };
  app.querySelectorAll('[data-ulrm]').forEach((b) => (b.onclick = () => { removeUserLayer(b.dataset.ulrm); render(true); }));
  if ($('ulFile')) $('ulFile').onchange = (ev) => act(async () => {
    const f = ev.target.files && ev.target.files[0]; if (!f) return;
    if (f.size > 3e6) throw new Error('Plik za duży (maks. 3 MB)');
    const gj = parseGeoFile(f.name, await f.text());
    addUserLayer(f.name.replace(/\.[^.]+$/, ''), gj); toast(`Wczytano ${gj.features.length} obiektów — warstwa włączona`, 2500); render(true);
  });
  if ($('mapyKeySave')) $('mapyKeySave').onclick = () => { store.set('mapyKey', $('mapyKey').value.trim()); toast('Klucz Mapy.com zapisany', 2000); render(true); };
  if ($('bdotBody')) { if (bdotSt) bdotDraw(); if (!bdotSt || Date.now() - bdotAt > 30000) bdotLoad(); }
  if ($('glMapChk')) $('glMapChk').onchange = () => { store.set('glMap', $('glMapChk').checked); location.reload(); };
  if ($('steepChk')) $('steepChk').onchange = () => store.set('steepOn', $('steepChk').checked);
  if ($('rescVecChk')) $('rescVecChk').onchange = () => { store.set('rescVec', $('rescVecChk').checked); location.reload(); };
  if ($('offClear')) $('offClear').onclick = () => act(async () => { if (!await askConfirm('Usunąć wszystkie zapisane kafelki map?')) return; await tileClear(); offN = 0; render(true); });
  if ($('offGet')) $('offGet').onclick = () => act(async () => {
    const r = +$('offR').value, c = A.action ? { lat: A.action.baseLat, lon: A.action.baseLon } : pos.lat != null ? { lat: pos.lat, lon: pos.lon } : null;
    if (!c) throw new Error('Brak punktu: dołącz do akcji albo poczekaj na GPS');
    const b = $('offGet'); b.disabled = true;
    const res = await downloadArea(c, r, me.isCmd ? OFFLINE_KEYS : rescKeys(), (d, n, f) => { b.textContent = `Pobieram ${d}/${n}${f ? ' · błędy ' + f : ''}`; });
    offN = await tileCount(); toast(`Zapisano ${res.ok} kafelków${res.fail ? ', nie udało się ' + res.fail : ''}`, 3500); render(true);
  });
  app.querySelectorAll('[data-hy]').forEach((i) => (i.onchange = () => { const h = store.get('hypo', {}); const k = i.dataset.hy; h[k] = i.type === 'checkbox' ? i.checked : ['sex', 'shelter'].includes(k) ? i.value : k === 'cm' ? i.value : +i.value; store.set('hypo', h); render(true); }));
  if ($('wxBtn')) $('wxBtn').onclick = () => act(async () => { const c = wxPoint(); if (!c) throw new Error('Brak punktu akcji i GPS'); $('wxBtn').textContent = 'Pobieram…'; await Promise.all([loadConditions(c.lat, c.lon), loadMeteo(c.lat, c.lon)]); render(true); });
}

/* ---------- pierwsze uruchomienie: kim jesteś? ---------- */
function roleChooser() {
  if (store.get('roleChosen', false)) return;
  const el = document.createElement('div'); el.id = 'pinScreen';
  el.innerHTML = `<div class="pinbox" style="max-width:380px"><div class="t20">Kim jesteś?</div><div class="t13 muted">Zmienisz to później w Ustawieniach.</div>
    ${canCommand() ? '<button class="btn acc big" style="width:100%" data-role="cmd">Dowódca (baza)</button>' : ''}
    <div class="field" style="width:100%"><label for="rcName">Ratownik — kryptonim</label><input id="rcName" maxlength="20" placeholder="np. Żbik-3" value="${esc(ACC.user?.name || '')}"></div>
    <button class="btn big" style="width:100%" data-role="r">Ratownik</button>
    <div class="t12 muted">Numer w sieci dostaniesz automatycznie, a zespół przydzieli dowódca.</div></div>`;
  el.querySelectorAll('[data-role]').forEach((b) => (b.onclick = async () => {
    if (b.dataset.role === 'cmd') { el.style.display = 'none'; const ok = await checkCmdPin(); el.style.display = ''; if (!ok) return; me.id = 0; }
    else { if (me.isCmd) me.id = 10 + Math.floor(Math.random() * (MAX_ID - 10)); const n = el.querySelector('#rcName').value.trim(); if (n) { const r = roster(); r[me.id] = n; setRoster(r); } }
    store.set('roleChosen', true); el.remove(); destroyMap(); render(true);
  }));
  document.body.appendChild(el);
}

/* ---------- start ---------- */
applyTheme();
startPhone();
startCarLink(() => !!A.action && !me.isCmd);
car.on('change', () => render(setForce()));
rcfg.on('change', () => { if (me.isCmd ? dtab === 'ustawienia' : screen === 'ustawienia') render(true); });
let drT = 0;
let drSig = '';
drones.on('change', () => { if (Date.now() - drT > 1000) { drT = Date.now(); if (dtab === 'ustawienia' && me.isCmd) { const sig = DR.state + ':' + activeDrones(5 * 60e3).map((d) => d.id || d.sn || '').join(','); if (sig !== drSig) { drSig = sig; render(setForce()); } } else render(); } });   // w ustawieniach: tylko gdy zmienił się stan odbiornika albo lista dronów
camLoop();   // okno obrazu z kamery drona (gdy dron ma kamerę)
saria.on('plan', (v) => toast(`SARIA: nowa wersja planu (${v})`, 5000));
saria.on('change', () => { if (me.isCmd && ['wywiad', 'ustawienia', 'mapa', 'sektory'].includes(dtab)) render(dtab === 'ustawienia' && setForce()); });
/* adres leśny przy meldunkach, znaleziskach i SOS — dowódca liczy go u siebie z pozycji, radiem nie idzie nic więcej (8.12.2026) */
sar.on('log', (e) => { if (!me.isCmd || e.lat == null || !forestOn()) return; forestAt(e.lat, e.lon).then((f) => { if (f) { e.las = f.label; render(); } }).catch(() => {}); });
/* ratownik: pasek „Jesteś w: 197d · Nadl. …” na mapie — sprawdzane co 15 s z kafelka mapy (offline, jeśli kafelek był pobrany) */
var hereF = null, hereAt = { lat: null, lon: null };   // var/function: używane w szablonie ekranu, który może się narysować wcześniej
function lasBarHtml() { return hereF ? `<div class="card lasbar"><span class="lk">JESTEŚ W</span><b>${esc(hereF.label)}</b><span class="muted">${esc(hereF.short)}</span></div>` : ''; }
setInterval(() => {
  if (me.isCmd || pos.lat == null || !forestOn()) { if (hereF) { hereF = null; const b = $('lasBar'); if (b) b.innerHTML = ''; } return; }
  if (hereAt.lat != null && distM(hereAt, pos) < 15) return;
  hereAt = { lat: pos.lat, lon: pos.lon };
  forestAt(pos.lat, pos.lon).then((f) => { if ((f && f.label + f.short) === (hereF && hereF.label + hereF.short)) return; hereF = f; const b = $('lasBar'); if (b) b.innerHTML = lasBarHtml(); }).catch(() => {});
}, 15000);
sar.on('log', (e) => { if (me.isCmd && sariaCfg().auto && (isClue(e.code) || e.code === REPORT.FOUND) && e.lat != null && e.seq != null) sendObservation(e, teamOf(e.id) ? teamName(teamOf(e.id)) : '').catch(() => {}); });
photos.on('change', () => { if (me.isCmd && dtab === 'znaleziska') render(true); });
osm.on('change', () => { if (me.isCmd && ['mapa', 'sektory'].includes(dtab)) { updateMap(); const b = $('osmBtn'); if (b) { const n = OS.on ? OS.list.length : 0; b.classList.toggle('on', !!n); b.textContent = 'Obiekty OSM' + (n ? ' · ' + n : ''); } } });
/* meldunki z zadań SARIA: przydział zespołu i raport po powrocie (do skrzynki „do zatwierdzenia” w SARIA) */
const COND_EFF = [0.8, 0.6, 0.4];
/* Uzgodnione z SARIA (issue #1): jeden meldunek na zadanie strefy; pokrycie i POD = średnia ważona powierzchnią obszarów
 * (obszar bez raportu = 0); POD obszaru po kilku przejściach = 1 − Π(1 − POD_k). */
const passKey = () => 'sariaPass:' + (A.action ? A.action.startedAt : 0);
function notePass(d) {
  const all = store.get(passKey(), {}), k = String(d.no);
  all[k] = { ...(all[k] || {}), [`${d.id}:${d.seq}`]: { pct: d.pct, pod: (d.pct / 100) * (COND_EFF[d.cond] ?? 0.6) } };
  store.set(passKey(), all);
}
const taskAgg = (taskId) => {
  const secs = [...A.sectors.values()].filter((x) => x.sariaTask === taskId), all = store.get(passKey(), {});
  let ha = 0, cov = 0, pod = 0, done = 0;
  for (const x of secs) {
    const a = areaHa(x.points) || 1, ps = Object.values(all[String(x.no)] || {});
    ha += a; if (!ps.length) continue; done++;
    cov += a * Math.max(...ps.map((p) => p.pct));
    pod += a * 100 * (1 - ps.reduce((m, p) => m * (1 - p.pod), 1));
  }
  return { n: secs.length, done, cov: ha ? cov / ha : 0, pod: ha ? pod / ha : 0 };
};
sar.on('assigned', (x) => { if (me.isCmd && x && x.sariaTask && sariaCfg().auto) sendTaskStatus(x.sariaTask, { external_id: `mesar-${x.sariaTask}-w${A.action ? A.action.startedAt : 0}`, status: 'w_toku', team_name: teamName(x.team) }); });
sar.on('debrief', (d) => {
  const x = A.sectors.get(d.no); if (!me.isCmd || !x || !x.sariaTask || !sariaCfg().auto) return;
  notePass(d);
  const g = taskAgg(x.sariaTask), cond = (DEBRIEF_COND[d.cond] || '').toLowerCase();
  sendTaskStatus(x.sariaTask, { external_id: `mesar-${x.sariaTask}-r${d.id}-${d.seq}`, status: g.done >= g.n ? 'zakonczone' : 'w_toku', coverage_pct: Math.round(g.cov), pod_pct: g.pod, team_name: x.team ? teamName(x.team) : label(d.id),
    note: [`obszar ${secName(d.no)}: ${d.pct}%, warunki ${cond}`, `raporty z ${g.done}/${g.n} obszarów`, d.clues ? `znalezisk ${d.clues}` : '', d.text].filter(Boolean).join(' · ') });
});
/* otwarta lista rozwijana albo pole w trakcie pisania: nie przebudowujemy ekranu (lista by się zamknęła) */
const typing = () => { const a = document.activeElement; return !!a && ['INPUT', 'SELECT', 'TEXTAREA'].includes(a.tagName) && app.contains(a); };
/* ustawienia: przebuduj stronę, bo zmieniło się coś, co na niej widać (radio, internet, przekaźnik, SARIA) — ale nie w trakcie pisania */
const setForce = () => (me.isCmd ? dtab : screen) === 'ustawienia' && !typing();
sar.on('change', guestSectorSync);
guests.on('change', () => { guestSectorSync(); if (me.isCmd && ['zespoly', 'mapa'].includes(dtab)) render(dtab === 'zespoly' && !typing()); });
guests.on('pending', (gid) => { if (me.isCmd) { toast(`Zgłoszenie gościa: ${guestName(gid)} — zatwierdź w Zespołach`, 6000); beep(1); } });
guests.on('event', (e) => { if (me.isCmd) toast(`Gość ${guestName(e.gid)}: ${e.kind === 'znalezisko' ? 'ZNALEZISKO ' : ''}${e.text || ''}`, 6000); });
if (me.isCmd && guestsOn()) guestPoll();
const guestSecList = () => [...A.sectors.values()].filter((x) => x.points && x.points.length > 2).map((x) => ({ name: secName(x.no), points: x.points }));   // obrysy wszystkich sektorów — gość widzi je na szaro
setInterval(() => { if (me.isCmd && guestsOn()) guestPoints(guestSecList()).catch(() => {}); }, 60e3);
sar.on('pending', (id) => { if (!me.isCmd) return; toast(`Zgłoszenie do akcji: ${label(id)} · nr ${id} — zatwierdź w Zespołach`, 5000); if (dtab === 'zespoly') render(!typing()); });
render(true);
guestLinks(needLogin() ? '' : ACC.user?.name || 'w tym telefonie');
if (needLogin()) loginScreen(); else { guestResume();   // konto + udział jako gość: po ponownym otwarciu wracamy do akcji
  if (ACC.web && ACC.user && !canCommand()) store.set('roleChosen', true); roleChooser(); }
setTimeout(() => packFromHash(), 900);
/* pozostałość po pokazie zakończonym przed 10.12.2026 (wywiad nie był czyszczony) */
if (!A.action && !show.on && !demo.full && /\((POKAZ|DEMO)\)/.test(wyw.kto || "")) clearWyw();
/* dowódca: adresy PRG i nazwy okolicy remizy i bieżącej akcji zapisują się z wyprzedzeniem (wyszukiwarka bez internetu) */
if (me.isCmd && !window.MESAR_TOUR) setTimeout(() => { prefetchGeo(unitBase()); if (A.action) prefetchGeo({ lat: A.action.baseLat, lon: A.action.baseLon }); }, 8000);
window.__mesarMap = () => map;   // testy i makiety (rzut współrzędnych na ekran)
/* DEMO z samouczkiem (demo.<domena>): bez radia i internetu, sterowanie przejmuje tour.js (index.html czyści dane przy starcie) */
if (window.MESAR_TOUR) {
  demo.on = true; demo.show = true; setTransport(SHOW_NOOP); stopNet();
  window.__mesar = {
    go, render, wyw, dtab: () => dtab, map: () => map, unitBase, planStep(n) { PU.step = n; planUi(); },
    fit() { fittedAll = -1; fitAll(); },
    ext(k) { extTab = k; render(true); },
    info(lat, lon) { if (map) mapInfo(L.latLng(lat, lon), true); },
    secPop(no) { const s = A.sectors.get(no); if (!s || !map) return; const c = s.points.reduce((a, p) => [a[0] + p.lat / s.points.length, a[1] + p.lon / s.points.length], [0, 0]); secPopup(no, L.latLng(c[0], c[1])); },
    report() { return exportReport({ html: true, wywiad: { ...wyw, profileName: (PROFILES.find((x) => x[0] === wyw.profile) || [])[1], rings: wyw.lkp ? myRings().map((r, i) => RING_PCT[i] + '% ' + kmTxt(r)).join(' · ') : '' }, coverage, secName, clueNo: (e) => clues().indexOf(e) + 1 }); },
    async end() {
      await archiveNow({ ended: true, isDemo: demo.full, lkp: wyw.lkp, coverage }).catch(() => {});   // ten sam klucz co zapis co 2 min (jedna pozycja w archiwum)
      await endAction().catch(() => {});
      if (guestsOn()) await closeGuests().catch(() => {});
      for (const k of Object.keys(wyw)) if (k !== 'profile') delete wyw[k]; store.set('wywiad', wyw); wywPlacesSync();
      akList = null; render(true);
    },
  };
  import('./tour.js').then((m) => m.startTour(window.__mesar)).catch((e) => console.error('[MeSAR] demo', e));
}
onAccount(() => {
  applyGroupChannel();
  applyAccountIdentity();
  if (!ACC.user.phone && navigator.onLine) askPhone(false);
  if (!canCommand() && me.isCmd) { me.id = store.get('rescuerId', 10 + Math.floor(Math.random() * (MAX_ID - 10))); pushSarVars(me.id, me.team); destroyMap(); toast('Konto ratownika — przełączono na rolę ratownika', 4000); render(true); }
  const rc = document.getElementById('pinScreen'); if (rc && !store.get('roleChosen', false)) { rc.remove(); roleChooser(); } if (dtab === 'ustawienia' || screen === 'ustawienia') render(true); });



/* ---------- wydruk mapy A4 / A3 (dowódca) ----------
 * Osobny widok do druku (albo „Zapisz jako PDF” w oknie drukowania): podkład jak na mapie, sektory z numerami i zespołami,
 * punkty, siatka UTM z opisami (km), skala liczbowa i podziałka, północ, legenda i tabela sektorów, nagłówek akcji. */
const PAPER = { A4: [297, 210], A3: [420, 297] };
function printSheet() {
  const o = { fmt: 'A4', orient: 'l', area: 'akcja', grid: true, pts: true, sens: false, teams: true, tracks: false, table: true, ...store.get('printOpt', {}) };
  const el = openSheet('', () => {}), box = el.querySelector('.sheetbox');
  const draw = () => {
    const ch = (k, v, n) => `<button class="chipsel ${o[k] === v ? 'on' : ''}" data-po="${k}:${v}">${n}</button>`;
    const tg = (k, n) => `<button class="stbtn ${o[k] ? 'on' : ''}" style="font-size:13px;min-height:38px" data-pt="${k}" aria-pressed="${!!o[k]}">${n}</button>`;
    box.innerHTML = `<div class="row between"><div class="t17">Wydruk mapy</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
      <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center"><span class="t13 muted" style="width:80px">Format</span>${ch('fmt', 'A4', 'A4')}${ch('fmt', 'A3', 'A3')}<span style="width:12px"></span>${ch('orient', 'l', 'poziomo')}${ch('orient', 'p', 'pionowo')}</div>
      <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center"><span class="t13 muted" style="width:80px">Obszar</span>${ch('area', 'akcja', 'cała akcja')}${ch('area', 'widok', 'jak na ekranie')}${selSector ? ch('area', 'sektor', secName(selSector)) : ''}</div>
      <div class="grid2" style="gap:6px">${tg('grid', 'Siatka UTM (km)')}${tg('teams', 'Ratownicy na mapie')}${tg('pts', 'Punkty akcji')}${tg('sens', 'Punkty istotne (dom, praca)')}${tg('tracks', 'Ślady ratowników')}${tg('table', 'Tabela sektorów')}</div>
      <div class="t12 muted">Podkład: ${esc((BASES[mapCfg().base] || {}).name || '')} (zmienisz w Warstwach). W oknie drukowania wybierz drukarkę albo „Zapisz jako PDF”; skala wydruku zgodna przy marginesach domyślnych i 100%.${o.sens ? ' <b class="warn">Wydruk z punktami istotnymi — nie zostawiaj go na widoku.</b>' : ''}</div>
      <button class="btn acc" id="printGo">Przygotuj wydruk</button>`;
    box.querySelector('[data-x]').onclick = () => el.remove();
    box.querySelectorAll('[data-po]').forEach((b) => (b.onclick = () => { const [k, v] = b.dataset.po.split(':'); o[k] = v; store.set('printOpt', o); draw(); }));
    box.querySelectorAll('[data-pt]').forEach((b) => (b.onclick = () => { o[b.dataset.pt] = !o[b.dataset.pt]; store.set('printOpt', o); draw(); }));
    box.querySelector('#printGo').onclick = () => { el.remove(); doPrint(o); };
  };
  draw();
}
function utmGrid(g, b, step) {
  const c = b.getCenter(), z = toUTM(c.lat, c.lng).zone;
  const corners = [b.getSouthWest(), b.getNorthEast(), b.getNorthWest(), b.getSouthEast()].map((p) => toUTM(p.lat, p.lng, z));
  const e0 = Math.floor(Math.min(...corners.map((x) => x.e)) / step) * step, e1 = Math.ceil(Math.max(...corners.map((x) => x.e)) / step) * step;
  const n0 = Math.floor(Math.min(...corners.map((x) => x.n)) / step) * step, n1 = Math.ceil(Math.max(...corners.map((x) => x.n)) / step) * step;
  const sty = { color: '#1d4ed8', weight: 1, opacity: 0.7, interactive: false };
  const kmLab = (v) => { const k = (v / 1000) % 100; return step % 1000 ? k.toLocaleString('pl-PL', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).padStart(4, '0') : String(Math.round(k)).padStart(2, '0'); };
  const lab = (ll, t, dir) => g.addLayer(L.tooltip({ permanent: true, direction: dir, className: 'pgrid', offset: [0, 0], interactive: false }).setLatLng(ll).setContent(t));
  for (let e = e0; e <= e1; e += step) {
    const line = []; for (let n = n0; n <= n1; n += step / 4) { const p = fromUTM(z, e, n); line.push([p.lat, p.lon]); }
    L.polyline(line, sty).addTo(g);
    const top = fromUTM(z, e, n1); if (b.contains([top.lat, b.getNorth()])) lab([b.getNorth(), top.lon], kmLab(e), 'bottom');
  }
  for (let n = n0; n <= n1; n += step) {
    const line = []; for (let e = e0; e <= e1; e += step / 4) { const p = fromUTM(z, e, n); line.push([p.lat, p.lon]); }
    L.polyline(line, sty).addTo(g);
    const lp = fromUTM(z, e0, n); if (lp.lat > b.getSouth() && lp.lat < b.getNorth()) lab([lp.lat, b.getWest()], kmLab(n), 'right');
  }
  return z;
}
function doPrint(o) {
  document.getElementById('printView')?.remove();
  const [W, H] = o.orient === 'l' ? PAPER[o.fmt] : [...PAPER[o.fmt]].reverse();
  const M = 8, head = 14, side = o.table ? (o.orient === 'l' ? 62 : 0) : 0, foot = o.table && o.orient === 'p' ? 48 : 0;
  const mapW = W - 2 * M - side - (side ? 4 : 0) - 1, mapH = H - 2 * M - head - foot - (foot ? 4 : 0) - 5;
  const pv = document.createElement('div'); pv.id = 'printView';
  const act = A.action, secs = [...A.sectors.values()];
  const now = new Date();
  pv.innerHTML = `<style>@page { size: ${o.fmt} ${o.orient === 'l' ? 'landscape' : 'portrait'}; margin: ${M}mm; }</style>
    <div class="pv-page" style="width:${W - 2 * M - 0.5}mm;height:${H - 2 * M - 1.5}mm">
      <div class="pv-head" style="height:${head}mm"><b>${esc(act ? act.name : 'MeSAR')}</b><span>${now.toLocaleDateString('pl-PL')} ${now.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}${act ? ' · start ' + hhmm(act.startedAt) : ''}</span><span id="pvScale"></span><span class="pv-logo">MeSAR</span></div>
      <div class="pv-body" style="flex-direction:${o.orient === 'l' ? 'row' : 'column'}">
        <div id="pvMap" style="width:${mapW}mm;height:${mapH}mm"></div>
        ${o.table ? `<div class="pv-side" style="${o.orient === 'l' ? `width:${side}mm` : `height:${foot}mm;flex-direction:row;gap:6mm`}">
          <div class="pv-leg"><b>Legenda</b>${[[0, 'do przeszukania'], [6, 'w trakcie'], [2, 'przeszukany'], [1, 'do ponownego'], [3, 'woda / dron'], [5, 'wyłączony']].map(([st, n]) => `<span><i style="border-color:${secCol(st)};background:${secCol(st)}33"></i>${n}</span>`).join('')}${o.grid ? '<span><i style="border-color:#1d4ed8;border-width:0 0 0 2px;width:2px"></i>siatka UTM, opis w km</span>' : ''}<span><i class="pv-dot"></i>ratownik</span><span><i class="pv-car"></i>baza</span></div>
          <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2mm"><table class="pv-tbl"><tr><th>Sektor</th><th>Zespół</th><th>ha</th><th>Stan</th></tr>${secs.map((x) => `<tr><td><b>${secName(x.no)}</b></td><td>${x.team ? esc(teamName(x.team)) : '—'}</td><td>${areaHa(x.points).toLocaleString('pl-PL', { maximumFractionDigits: 1 })}</td><td>${esc((SECTOR_STATUS[x.status] || '').toLowerCase())}${x.pct ? ' ' + x.pct + '%' : ''}</td></tr>`).join('') || '<tr><td colspan="4">brak sektorów</td></tr>'}</table>
          <div class="pv-note" id="pvUtm"></div></div></div>` : ''}
      </div></div>
    <div class="pv-bar noprint"><span id="pvStat">Wczytuję mapę…</span><button class="btn small" id="pvClose">Zamknij</button><button class="btn small acc" id="pvPrint" disabled>Drukuj / PDF</button></div>`;
  document.body.appendChild(pv); document.body.classList.add('printing');
  const pm = GL_MAP ? glMap('pvMap', { flat: true, print: true, zoomSnap: 0.25 }) : L.map('pvMap', { zoomControl: false, attributionControl: false, zoomSnap: 0.25, fadeAnimation: false, zoomAnimation: false, inertia: false });
  const base = makeTileLayer(BASES[mapCfg().base] || BASES.osmm, PRINT_LIGHT) || makeTileLayer(BASES.osmm, PRINT_LIGHT);   // wydruk na papier: jasny podkład
  let loading = 0, loaded = false;
  const ready = () => { $('pvStat').textContent = 'Gotowe — sprawdź podgląd i drukuj'; $('pvPrint').disabled = false; };
  if (base) { base.on('loading', () => { loading++; }); base.on('load', () => { loaded = true; ready(); }); base.addTo(pm); }
  const g = L.layerGroup().addTo(pm), pts = [];
  for (const x of secs) {
    if (!x.points || x.points.length < 3) continue; const ll = x.points.map((p) => [p.lat, p.lon]); pts.push(...ll);
    L.polygon(ll, { color: secCol(x.status), weight: 2.5, fillColor: secCol(x.status), fillOpacity: 0.12, dashArray: [0, 1, 6].includes(x.status) ? '7 5' : null, interactive: false }).addTo(g);
    g.addLayer(L.tooltip({ permanent: true, direction: 'center', className: 'psec', interactive: false }).setLatLng(L.polygon(ll).getBounds().getCenter()).setContent(`${secName(x.no)}${x.team ? '<br>' + esc(teamName(x.team)) : ''}`));
  }
  if (o.pts) for (const p of A.points.values()) {
    if ((p.kind === 1 || p.sensitive) && !o.sens) continue;
    pts.push([p.lat, p.lon]);
    if (p.radius) L.circle([p.lat, p.lon], { radius: p.radius, color: '#b45309', weight: 1.5, dashArray: '5 5', fill: false, interactive: false }).addTo(g);
    L.circleMarker([p.lat, p.lon], { radius: 5, color: '#000', weight: 2, fillColor: '#ffd400', fillOpacity: 1, interactive: false }).addTo(g);
    g.addLayer(L.tooltip({ permanent: true, direction: 'right', offset: [6, 0], className: 'ppt', interactive: false }).setLatLng([p.lat, p.lon]).setContent(esc(p.name || POINT_KIND[p.kind] || 'Punkt')));
  }
  if (o.tracks) for (const m of A.members.values()) if (m.id && m.track.length > 1) L.polyline(m.track.map((x) => [x[0], x[1]]), { color: '#16a34a', weight: 2, opacity: 0.8, interactive: false }).addTo(g);
  if (o.teams) for (const m of A.members.values()) {
    if (m.lat == null) continue; pts.push([m.lat, m.lon]);
    if (m.id === 0) { L.marker([m.lat, m.lon], { icon: L.divIcon({ className: '', iconSize: [14, 14], html: '<div class="pv-car"></div>' }), interactive: false }).addTo(g); continue; }
    L.circleMarker([m.lat, m.lon], { radius: 4.5, color: '#fff', weight: 1.5, fillColor: '#111', fillOpacity: 1, interactive: false }).addTo(g);
    const t = teamOf(m.id); g.addLayer(L.tooltip({ permanent: true, direction: 'right', offset: [5, 0], className: 'ppt small', interactive: false }).setLatLng([m.lat, m.lon]).setContent(esc(t ? teamName(t) : 'R' + m.id)));
  }
  if (act) pts.push([act.baseLat, act.baseLon]);
  let b;
  if (o.area === 'widok' && map) b = map.getBounds();
  else if (o.area === 'sektor' && selSector && A.sectors.get(selSector)) b = L.latLngBounds(A.sectors.get(selSector).points.map((p) => [p.lat, p.lon])).pad(0.15);
  else b = pts.length > 1 ? L.latLngBounds(pts).pad(0.08) : L.latLng(act ? [act.baseLat, act.baseLon] : [49.8, 19.0]).toBounds(2000);
  pm.fitBounds(b, { animate: false });
  setTimeout(() => {
    pm.invalidateSize(); pm.fitBounds(b, { animate: false });
    const vb = pm.getBounds(), mpp = pm.distance(pm.containerPointToLatLng([0, 0]), pm.containerPointToLatLng([100, 0])) / 100; // m na piksel
    const pxPerMm = $('pvMap').clientWidth / mapW, scale = Math.round(mpp * pxPerMm * 1000 / 500) * 500;
    $('pvScale').textContent = `skala ok. 1:${scale.toLocaleString('pl-PL')}`;
    L.control.scale({ metric: true, imperial: false, maxWidth: 160, position: 'bottomleft' }).addTo(pm);
    pm.getContainer().insertAdjacentHTML('beforeend', '<div class="pv-north">N<br>▲</div>');
    if (o.grid) { const w = vb.getEast() - vb.getWest(), km = pm.distance([vb.getSouth(), vb.getWest()], [vb.getSouth(), vb.getEast()]) / 1000; const step = km > 12 ? 2000 : km > 5 ? 1000 : 500; const z = utmGrid(g, vb, step); if ($('pvUtm')) $('pvUtm').textContent = `Siatka UTM strefa ${z}N, co ${step >= 1000 ? step / 1000 + ' km' : step + ' m'}. WGS84.`; void w; }
    if (!base || loaded) ready();
    setTimeout(() => { if ($('pvPrint') && $('pvPrint').disabled) { $('pvStat').textContent = 'Część kafelków jeszcze się wczytuje — możesz drukować'; $('pvPrint').disabled = false; } }, 8000);
  }, 150);
  const close = () => { pm.remove(); pv.remove(); document.body.classList.remove('printing'); };
  $('pvClose').onclick = close;
  $('pvPrint').onclick = () => window.print();
}


/* ---------- przekazanie zmiany dowódcy ---------- */
function handoverText(note) {
  const a = A.action, n = Date.now(), L1 = [];
  L1.push(`PRZEKAZANIE ZMIANY — ${a ? a.name : ''}`, `${new Date().toLocaleString('pl-PL')} · akcja trwa ${fmtClock(n - (a ? a.startedAt : n)).slice(0, 5)}`, '');
  L1.push('ZESPOŁY');
  for (const t of teamList()) { const st = teamStatus(t), w = teamWork(t.no), sec = teamSectors(t.no).map((x) => secName(x.no)).join(', '); const ms = (t.ids || []).map((i) => A.members.get(i)).filter(Boolean); const h = ms.filter((m) => m.heard).map((m) => n - m.heard); L1.push(`- ${t.name || teamName(t.no)} (${(t.ids || []).length + (t.extra || 0)} os.): ${REPORT_LABEL[st.status] || ''}${sec ? ' · ' + sec : ''} · w terenie ${wtHm(w.cont)} (łącznie ${wtHm(w.total)})${h.length ? ' · kontakt ' + shortAgo(Math.min(...h)) + ' temu' : ''}`); }
  L1.push('', 'SEKTORY');
  for (const x of A.sectors.values()) L1.push(`- ${secName(x.no)}: ${(SECTOR_STATUS[x.status] || '').toLowerCase()}${x.pct ? ' ' + x.pct + '%' : ''}${x.team ? ' · ' + teamName(x.team) : ''} · ${areaHa(x.points).toLocaleString('pl-PL', { maximumFractionDigits: 1 })} ha`);
  const al = activeAlarms(); L1.push('', `ALARMY OTWARTE (${al.length})`); for (const x of al) L1.push(`- ${alarmText(x)}`);
  const tasks = [...A.tasks.values()].filter((k) => k.sentAt && !k.debrief); L1.push('', `ZADANIA W TOKU (${tasks.length})`); for (const k of tasks) L1.push(`- ${secName(k.sector || k.no)}${k.due ? ' · powrót ' + hhmm(k.due) : ''}`);
  const cl = clues(); L1.push('', `TROPY (${cl.length}, ostatnie 8)`); for (const e of cl.slice(-8)) L1.push(`- ${hhmm(e.ts)} ${label(e.id)}: ${e.text || REPORT_LABEL[e.code] || ''}${(A.clueMeta[clueKey(e)] || {}).rating === 1 ? ' ★' : ''}`);
  L1.push('', 'ŁĄCZNOŚĆ', `- radio dowódcy: ${S.connected ? radioName() : 'brak'} · internet: ${NS.state} · przerwy w łączności: ${A.gaps.length}`);
  if (note) L1.push('', 'UWAGI DLA NASTĘPNEJ ZMIANY', note);
  return L1.join('\n');
}
function handoverSheet() {
  const el = openSheet('', () => {}), box = el.querySelector('.sheetbox'); box.style.maxWidth = '720px';
  const draw = () => {
    box.innerHTML = `<div class="row between"><div class="t17">Przekazanie zmiany</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
      <div class="field"><label for="hoNote">Uwagi dla następnej zmiany</label><textarea id="hoNote" rows="3" placeholder="np. S-03 czeka na drona, rodzina dzwoni o 18:00, policja sprawdza monitoring">${esc(store.get('hoNote', ''))}</textarea></div>
      <pre id="hoText" style="white-space:pre-wrap;font:13px/1.45 Inter,sans-serif;background:var(--surf2);border:1px solid var(--bord);border-radius:12px;padding:10px;max-height:38vh;overflow:auto;margin:0">${esc(handoverText(store.get('hoNote', '')))}</pre>
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn" id="hoCopy">Kopiuj tekst</button><button class="btn" id="hoPrint">Drukuj / PDF</button></div>
      <div class="sec" style="margin-top:6px">Przejęcie akcji na innym urządzeniu</div>
      <div class="t13 muted">Plik zawiera cały stan dowódcy (zespoły, sektory, dziennik, wywiad, klucz kanału, ślady) zaszyfrowany hasłem. Nowy dowódca: Ustawienia → <b>Przejmij akcję z pliku</b>. Hasło przekaż ustnie. Po przejęciu odłącz radio i zamknij aplikację na tym urządzeniu — dwóch dowódców naraz to podwójne ramki.</div>
      <div class="row" style="gap:8px;align-items:flex-end"><div class="field" style="flex:1"><label for="hoPass">Hasło do pliku (min. 6 znaków)</label><input id="hoPass" type="password" autocomplete="new-password" minlength="6"></div><button class="btn acc" id="hoFile">Zapisz plik akcji</button></div>
      <div class="t13 bad" id="hoErr" role="alert"></div>`;
    box.querySelector('[data-x]').onclick = () => el.remove();
    const nt = box.querySelector('#hoNote'); nt.oninput = () => { store.set('hoNote', nt.value); box.querySelector('#hoText').textContent = handoverText(nt.value); };
    box.querySelector('#hoCopy').onclick = async () => { try { await navigator.clipboard.writeText(handoverText(nt.value)); toast('Skopiowano raport zmiany', 2000); } catch { toast('Nie udało się skopiować', 2000); } };
    box.querySelector('#hoPrint').onclick = () => { const w = window.open('', '_blank'); if (!w) return toast('Przeglądarka zablokowała nowe okno', 3000); w.document.write(`<!doctype html><meta charset="utf-8"><title>Przekazanie zmiany</title><pre style="white-space:pre-wrap;font:12pt/1.45 Inter,Arial,sans-serif">${esc(handoverText(nt.value))}</pre><script>print()<\/script>`); w.document.close(); };
    box.querySelector('#hoFile').onclick = () => act(async () => {
      $('hoErr').textContent = '';
      try {
        await saveTracks();
        const txt = await exportState($('hoPass').value, { tracks: [...A.members.values()].filter((m) => m.track && m.track.length).map((m) => [m.id, m.track]), gaps: A.gaps });
        const a = document.createElement('a'), nm = `MeSAR-przekazanie-${(A.action?.name || 'akcja').replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 30)}-${hhmm(Date.now()).replace(':', '')}.mesar`;
        a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = nm; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        toast('Zapisano plik akcji — hasło przekaż ustnie', 4000);
      } catch (e) { $('hoErr').textContent = e.message; }
    });
  };
  draw();
}
function takeOverSheet() {
  const el = openSheet('', () => {}), box = el.querySelector('.sheetbox');
  box.innerHTML = `<div class="row between"><div class="t17">Przejmij akcję z pliku</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
    <div class="t13 muted">Plik „.mesar” od poprzedniego dowódcy. Zastąpi akcję na tym urządzeniu${A.action ? ` (teraz: ${esc(A.action.name)})` : ''}. Po wczytaniu podłącz radio dowódcy.</div>
    <div class="field"><label for="toFile">Plik akcji</label><input id="toFile" type="file" accept=".mesar,application/json"></div>
    <div class="field"><label for="toPass">Hasło</label><input id="toPass" type="password" autocomplete="off"></div>
    <div class="t13 bad" id="toErr" role="alert"></div><button class="btn acc" id="toGo">Przejmij akcję</button>`;
  box.querySelector('[data-x]').onclick = () => el.remove();
  box.querySelector('#toGo').onclick = () => act(async () => {
    $('toErr').textContent = '';
    const f = $('toFile').files[0]; if (!f) { $('toErr').textContent = 'Wybierz plik.'; return; }
    try {
      const o = await importState(await f.text(), $('toPass').value);
      if (o.tracks) { const k = 'akcja:' + (JSON.parse(o.data.action || 'null') || {}).id; await new Promise((res) => { const q = indexedDB.open('mesar-replay', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => { const t = q.result.transaction('kv', 'readwrite'); t.objectStore('kv').put({ tracks: o.tracks, gaps: o.gaps || [], at: Date.now() }, k); t.oncomplete = res; t.onerror = res; }; q.onerror = res; }); }
      toast('Przejęto akcję — przeładowuję', 2000); setTimeout(() => location.reload(), 800);
    } catch (e) { $('toErr').textContent = e.message; }
  });
}


/* ---------- meldunek głosem (ratownik) ---------- */
const VOICE_CODES = [REPORT.CLUE, REPORT.NEED_HELP, REPORT.NO_ACCESS, REPORT.SECTOR_DONE, REPORT.CALL_ME, REPORT.LOW_BATT, REPORT.TEXT, REPORT.FOUND];
function voiceSheet() {
  let text = '', code = REPORT.TEXT, manual = false, listening = false, err = '';
  const el = openSheet('', () => {}), box = el.querySelector('.sheetbox');
  const draw = () => {
    box.innerHTML = `<div class="row between"><div class="t17">Meldunek głosem</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
      <button class="btn ${listening ? 'acc' : ''}" id="vRec" style="min-height:72px;font-size:20px;font-weight:800" aria-pressed="${listening}">${listening ? '● Słucham… dotknij, żeby skończyć' : text ? '🎤 Nagraj jeszcze raz' : '🎤 Dotknij i mów'}</button>
      ${err ? `<div class="t13 bad" role="alert">${esc(err)}</div>` : ''}
      <div class="field"><label for="vText">Tekst (możesz poprawić)</label><textarea id="vText" rows="3" maxlength="500" placeholder="np. znaleźliśmy czapkę przy potoku, idziemy dalej w górę">${esc(text)}</textarea></div>
      <div class="sec">Rodzaj${manual ? '' : ' (rozpoznany po słowach)'}</div>
      <div class="chips" style="flex-wrap:wrap;gap:6px">${VOICE_CODES.map((c) => `<button class="chipsel ${code === c ? 'on' : ''}" data-vc="${c}" style="${c === REPORT.FOUND ? 'border-color:var(--sos)' : ''}">${REPORT_LABEL[c]}</button>`).join('')}</div>
      <div class="t12 muted">Radiem idzie rodzaj, pozycja i początek tekstu (12 znaków): „${esc(cutText(text))}”. Pełny tekst — internetem do dowódcy (czat), a bez sieci poczeka w kolejce.</div>
      <button class="btn acc" id="vSend" ${text.trim() ? '' : 'disabled'} style="min-height:56px">Wyślij: ${esc(REPORT_LABEL[code])}</button>`;
    box.querySelector('[data-x]').onclick = async () => { if (listening) await voiceStop(); el.remove(); };
    const ta = box.querySelector('#vText'); ta.oninput = () => { text = ta.value; if (!manual) code = voiceClassify(text); upd(); };
    box.querySelectorAll('[data-vc]').forEach((b) => (b.onclick = () => { code = +b.dataset.vc; manual = true; draw(); }));
    box.querySelector('#vRec').onclick = async () => {
      if (listening) { listening = false; const t = await voiceStop(); if (t) text = t; if (!manual) code = voiceClassify(text); return draw(); }
      err = ''; listening = true; draw();
      try {
        await voiceStart((t, fin, e) => { if (t) text = t; if (!manual) code = voiceClassify(text); if (e) err = e; if (fin) listening = false; const ta2 = box.querySelector('#vText'); if (!fin && ta2) { ta2.value = text; upd(); } else draw(); });
      } catch (e) { listening = false; err = e.message; draw(); }
    };
    box.querySelector('#vSend').onclick = () => {
      const full = text.trim(); if (!full) return;
      const go = () => act(async () => {
        if (listening) { listening = false; await voiceStop(); }
        const f = await report(code, cutText(full));
        if (A.action) sendChat('cmd', `🎤 ${REPORT_LABEL[code]}: ${full}${pos.lat != null ? ` (${pos.lat.toFixed(5)}, ${pos.lon.toFixed(5)})` : ''}`);
        el.remove(); toast((f.queued ? 'W kolejce (brak radia i internetu): ' : 'Wysłano: ') + REPORT_LABEL[code], 2500);
      });
      confirmAct(`${REPORT_LABEL[code]} „${cutText(full)}”`, go, code === REPORT.FOUND);
    };
  };
  const upd = () => { const sb = box.querySelector('#vSend'); if (sb) { sb.disabled = !text.trim(); sb.textContent = 'Wyślij: ' + REPORT_LABEL[code]; } box.querySelectorAll('[data-vc]').forEach((b) => b.classList.toggle('on', +b.dataset.vc === code)); };
  draw();
}

/* ---------- czat akcji (tylko internet) ---------- */
function chatBtn() {
  const n = chatUnread();
  if (LK()) return `<button class="ibtn ${chatOpen ? 'on' : ''}" data-chat aria-label="Czat${n ? ', nieprzeczytane: ' + n : ''}" title="Czat" style="position:relative">${svg('<path d="M4 5h16v11H9l-5 4z"/>')}${n ? `<span class="badge lkb">${n}</span>` : ''}</button>`;
  return `<button class="btn small ${chatOpen ? 'on' : ''}" data-chat aria-label="Czat${n ? ', nieprzeczytane: ' + n : ''}" style="min-height:40px;${n ? 'border-color:var(--acc)' : ''}">Czat${n ? ` <span class="badge">${n}</span>` : ''}</button>`;
}
const convName = (c) => c === 'all' ? 'Wszyscy' : c === 'cmd' ? 'Dowódca' : c[0] === 't' ? teamName(+c.slice(1)) : label(+c.slice(1)) + (teamOf(+c.slice(1)) ? ' · ' + teamName(teamOf(+c.slice(1))) : '');
function chatConvs() {
  if (!me.isCmd) { const t = teamOf(me.id); return ['cmd', ...(t ? ['t' + t] : []), 'all']; }
  const people = [...new Set(chatMsgs().map((m) => chatConvOf(m)).filter((c) => c[0] === 'r'))];
  return ['all', ...teamList().map((t) => 't' + t.no), ...people];
}
function readTxt(m) {
  if (!m.out && m.f !== me.id) return '';
  if (!m.sent) return '<span class="warn">czeka na internet</span>';
  const rd = (m.rd || []).length;
  if (m.to === 'cmd' || m.to[0] === 'r') return rd ? '<span class="ok">przeczytane</span>' : 'wysłane';
  if (m.to[0] === 't') { const t = teamList().find((x) => x.no === +m.to.slice(1)); const n = t ? (t.ids || []).filter((id) => id !== me.id).length : 0; return `przeczytało ${rd}${n ? '/' + n : ''}`; }
  return `przeczytało ${rd}`;
}
function chatHtml() {
  const convs = chatConvs(); if (!chatConv || !convs.includes(chatConv)) chatConv = convs[0];
  const msgs = chatMsgs(chatConv), canAll = me.isCmd, online = netOn();
  const others = me.isCmd ? [...A.members.values()].filter((m) => m.id && !convs.includes('r' + m.id)) : [];
  return `<div class="row between" style="gap:8px"><b class="t17">Czat akcji</b><span class="t12 ${online ? 'ok' : 'warn'}">${online ? 'internet' : 'bez internetu — wiadomości poczekają'}${chatPending() ? ' · w kolejce ' + chatPending() : ''}</span><button class="ibtn" data-chatx aria-label="Zamknij czat">✕</button></div>
    <div class="t12 muted">Tylko przez internet — nie zajmuje radia. Pilne (SOS, apel, wiadomość do wszystkich na radiach) zostają w radiu.</div>
    <div class="chips" role="tablist" aria-label="Rozmowy">${convs.map((c) => { const n = chatUnread(c); return `<button class="chipsel ${c === chatConv ? 'on' : ''}" role="tab" aria-selected="${c === chatConv}" data-conv="${c}">${esc(convName(c))}${n ? ` <span class="badge">${n}</span>` : ''}</button>`; }).join('')}
      ${others.length ? `<select id="chatNew" aria-label="Napisz do ratownika" style="min-height:36px;max-width:170px;padding:4px 8px;font-size:14px"><option value="">+ do ratownika…</option>${others.map((m) => `<option value="r${m.id}">${esc(label(m.id))}${teamOf(m.id) ? ' · ' + esc(teamName(teamOf(m.id))) : ''}</option>`).join('')}</select>` : ''}</div>
    <div id="chatList" class="chatlist" aria-live="polite">${msgs.length ? msgs.map((m) => { const mine = m.f === me.id; return `<div class="cmsg ${mine ? 'mine' : ''}"><div class="t12 muted">${mine ? 'Ty' : esc(label(m.f))}${chatConv === 'all' && m.to !== 'all' ? '' : ''} · ${hhmm(m.ts)}${mine ? ' · ' + readTxt(m) : ''}</div>${m.p ? chatImg(m) : ''}${m.x ? `<div class="cbody">${esc(m.x).replace(/\n/g, '<br>')}</div>` : ''}</div>`; }).join('') : `<div class="t13 muted" style="padding:12px 0">Brak wiadomości w rozmowie „${esc(convName(chatConv))}”.</div>`}</div>
    ${chatConv === 'all' && !canAll ? '<div class="t13 muted">Do wszystkich pisze dowódca. Ty piszesz do dowódcy albo do swojego zespołu.</div>' : `<div class="row" style="gap:8px;align-items:flex-end">${me.isCmd ? `<label class="ibtn chphb" for="chatPh" title="Dołącz zdjęcie" aria-label="Dołącz zdjęcie"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></label><input type="file" id="chatPh" accept="image/*" hidden>` : ''}<textarea id="chatIn" rows="2" maxlength="500" placeholder="Wiadomość do: ${esc(convName(chatConv))}" style="flex:1;min-height:48px;resize:vertical"></textarea><button class="btn acc" id="chatSend">Wyślij</button></div>`}`;
}
/* zdjęcie w czacie (dowódca → rozmowa): miniatura; dotknięcie = pełny ekran. Obraz przychodzi osobno (photos.js) — do tego czasu napis */
function chatImg(m) {
  const k = chatPhotoKey(m), d = photoSync(k);
  if (!d) { warmPhotos([k]).then(() => { if (photoSync(k) && chatOpen) renderChat(); }); return '<div class="cbody t13 muted">Zdjęcie — wczytuję…</div>'; }
  return `<button class="chimg" data-chimg="${esc(k)}" aria-label="Powiększ zdjęcie"><img src="${d}" alt="Zdjęcie od ${esc(label(m.f))}"></button>`;
}
function chatImgFull(k) {
  const d = photoSync(k); if (!d) return;
  openSheet(`<div class="row between"><b>Zdjęcie z czatu</b><button class="ibtn" data-x aria-label="Zamknij">✕</button></div><img src="${d}" alt="Zdjęcie" style="width:100%;max-height:78vh;object-fit:contain;border-radius:10px;margin-top:8px">`, (el, close) => { el.querySelector('[data-x]').onclick = close; });
}
function renderChat(keepInput = true) {
  let el = $('chatPanel');
  const wasOpen = document.body.classList.contains('chatopen');
  if (!chatOpen || !A.action) { if (el) el.remove(); document.body.classList.remove('chatopen'); if (wasOpen && map) setTimeout(() => map && map.invalidateSize(), 30); return; }
  const prev = keepInput && $('chatIn') ? $('chatIn').value : '', focused = document.activeElement && document.activeElement.id === 'chatIn';
  if (!el) { el = document.createElement('div'); el.id = 'chatPanel'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Czat akcji'); document.body.appendChild(el); }
  document.body.classList.add('chatopen'); if (!wasOpen && map) setTimeout(() => map && map.invalidateSize(), 30);
  el.innerHTML = chatHtml();
  const db = document.querySelector('.dbody'); if (me.isCmd && db && innerWidth >= 900) el.style.top = Math.round(db.getBoundingClientRect().top) + 'px'; else el.style.top = '';
  const list = el.querySelector('#chatList'); list.scrollTop = list.scrollHeight;
  chatSeen(chatConv);
  el.querySelector('[data-chatx]').onclick = () => { chatOpen = false; renderChat(); render(); };
  el.querySelectorAll('[data-conv]').forEach((b) => (b.onclick = () => { chatConv = b.dataset.conv; renderChat(false); }));
  const nw = el.querySelector('#chatNew'); if (nw) nw.onchange = () => { if (nw.value) { chatConv = nw.value; renderChat(false); setTimeout(() => $('chatIn')?.focus(), 30); } };
  el.querySelectorAll('[data-chimg]').forEach((b) => (b.onclick = () => chatImgFull(b.dataset.chimg)));
  const ph = el.querySelector('#chatPh');
  if (ph) ph.onchange = async () => {
    const f = ph.files && ph.files[0]; ph.value = ''; if (!f) return;
    try {
      const d = await shrink(f, 1024, 68000), conv = chatConv, who = conv === 'all' ? 'wszystkich' : convName(conv);
      openSheet(`<div class="row between"><b class="t17">Zdjęcie do: ${esc(who)}</b><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
        <img src="${d}" alt="Podgląd zdjęcia" style="width:100%;max-height:52vh;object-fit:contain;border-radius:10px;margin:8px 0">
        <div class="field"><label for="chPhTxt">Opis (nieobowiązkowo)</label><input id="chPhTxt" maxlength="500" value="${esc(($('chatIn') || {}).value || '')}" placeholder="np. zdjęcie osoby, której szukamy"></div>
        <div class="t12 muted">Idzie tylko internetem, szyfrowane kluczem akcji, na telefony odbiorców. Goście i ekrany sztabowe go nie dostają.</div>
        <div class="row" style="gap:8px;margin-top:8px"><button class="btn acc grow" id="chPhGo">Wyślij</button><button class="btn grow" data-no>Anuluj</button></div>`, (sh, close) => {
        sh.querySelector('[data-no]').onclick = close;
        sh.querySelector('#chPhGo').onclick = () => { const t = sh.querySelector('#chPhTxt').value; if (sendChat(conv, t, d)) { close(); if ($('chatIn')) $('chatIn').value = ''; renderChat(false); toast(`Zdjęcie wysłane do: ${who}`, 2000); } };
      });
    } catch (e) { toast(e.message || 'Nie udało się odczytać zdjęcia', 2500); }
  };
  const inp = el.querySelector('#chatIn');
  if (inp) {
    inp.value = prev; if (focused) { inp.focus(); inp.setSelectionRange(prev.length, prev.length); }
    const send = () => { const t = inp.value.trim(); if (!t) return; if (sendChat(chatConv, t)) { inp.value = ''; renderChat(false); $('chatIn')?.focus(); } };
    el.querySelector('#chatSend').onclick = send;
    inp.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } if (e.key === 'Escape') { chatOpen = false; renderChat(); render(); } };
  }
}
function openChat(conv) { chatOpen = true; if (conv) chatConv = conv; renderChat(); render(); setTimeout(() => $('chatIn')?.focus(), 50); }
document.addEventListener('click', (e) => { const b = e.target.closest('[data-chat]'); if (b) { if (chatOpen) { chatOpen = false; renderChat(); render(); } else openChat(); } });
const chatBadges = () => document.querySelectorAll('#app [data-chat]').forEach((b) => { if (b.classList.contains('menuitem')) return; const t = document.createElement('div'); t.innerHTML = chatBtn(); b.replaceWith(t.firstElementChild); });
worktime.on('change', () => { if (me.isCmd && $('alarmBar')) { $('alarmBar').innerHTML = alarmBar(); bindAlarm(); } });
setInterval(() => { if (me.isCmd && A.action && $('alarmBar')) { $('alarmBar').innerHTML = alarmBar(); bindAlarm(); } }, 60000);
photos.on('change', (k) => { if (chatOpen && typeof k === 'string' && k.startsWith('ch:')) renderChat(); });
chat.on('change', () => { if (chatOpen) renderChat(); chatBadges(); if (!me.isCmd && screen === 'start') render(); });
chat.on('msg', (m) => {
  const c = chatConvOf(m);
  pushNote({ title: `${label(m.f)}${m.to === 'all' ? ' · do wszystkich' : ''}`, body: m.x || (m.p ? 'Zdjęcie' : ''), group: 'czat', extra: { go: 'chat', conv: c } });
  if (chatOpen && chatConv === c) return;
  toast(`Czat · ${label(m.f)}${m.to === 'all' ? ' (do wszystkich)' : ''}: ${m.x.slice(0, 80)}`, 5000);
  try { navigator.vibrate?.(120); } catch { /* nic */ }
});

/* dotknięcie powiadomienia systemowego: czat otwiera rozmowę, reszta po prostu pokazuje aplikację */
notify.on((x) => { if (!x) return; if (x.action === 'ack' && x.key) { inboxAck(x.key); return; } if (x.go === 'chat') openChat(x.conv); else if (x.go === 'wiad' && !me.isCmd) go('wiad'); });
/* Live Activity (iOS, ekran blokady i Dynamic Island) — ratownik w akcji: sektor, zespół, status, powrót, nieprzeczytane,
 * ostatnia wiadomość, łączność, SOS. Aktualizuje aplikacja działająca w tle (bez pusha z serwera). Wtyczka: app/native. */
const LA = window.Capacitor?.isNativePlatform?.() && window.Capacitor.getPlatform() === 'ios' ? window.Capacitor.Plugins?.LiveActivity : null;
let laOn = false, laLast = '', laAt = 0, laAlertKey = '';
function laState() {
  const t = myTask(), team = me.team ? A.teams.get(me.team) : null, sosM = [...A.members.values()].find((m) => m.sos && m.id !== me.id);
  const cmd = [...A.inbox].reverse().find((x) => x.kind === 'cmd' || x.kind === 'task');
  const radio = !!(S && S.connected), inet = NS.state === 'on';
  return { action: A.action.name || 'Akcja', started: A.action.startedAt || Date.now(), sector: A.mySector ? secName(A.mySector) : '', team: team ? team.name : '', status: REPORT_LABEL[A.myStatus] || '',
    due: t && t.due ? hhmm(t.due) : '', unread: inboxUnread(), last: cmd ? cmd.title.replace(/^„|”$/g, '') : '', link: radio && inet ? 'radio · internet' : radio ? 'radio' : inet ? 'internet' : 'brak łączności',
    sos: A.mySos ? 'Twój SOS wysłany' : sosM ? 'SOS — ' + label(sosM.id) : '', queued: qCount() };
}
async function laTick(force = false) {
  if (!LA || me.isCmd) return;
  const want = !!(A.action && A.action.joined);
  try {
    if (!want) { if (laOn) { laOn = false; laLast = ''; await LA.end(); } return; }
    const st = laState(), key = JSON.stringify({ ...st, started: 0 });
    if (!laOn) { const r = await LA.start(st); laOn = !!(r && r.ok); laLast = key; laAt = Date.now(); return; }
    if (key === laLast) return;
    const alertKey = st.sos + '|' + (st.unread > JSON.parse(laLast || '{}').unread ? st.last : '');
    const urgent = st.sos !== JSON.parse(laLast || '{}').sos || st.unread !== JSON.parse(laLast || '{}').unread;
    if (!force && !urgent && Date.now() - laAt < 15000) return;   // zwykłe zmiany najwyżej co 15 s (limit iOS na aktualizacje)
    laLast = key; laAt = Date.now();
    const alert = urgent && alertKey !== laAlertKey && (st.sos || st.last) ? (st.sos || st.last) : '';
    if (alert) laAlertKey = alertKey;
    await LA.update({ ...st, alert });
  } catch { /* brak wtyczki albo wyłączone Live Activities w ustawieniach iOS */ }
}
sar.on('change', () => laTick()); sar.on('inbox', () => laTick()); net.on('change', () => laTick());
setInterval(() => laTick(true), 60000);

/* widżety iOS (ekran główny i blokady, od 7.12.2026): ten sam stan co Live Activity, zapis do grupy aplikacji najwyżej co 15 s
 * (od razu przy SOS i nowej wiadomości). Dowódca: nazwa akcji i liczba spraw „Wymaga uwagi”. */
let wgLast = '', wgAt = 0, wgTimer = null;
function wgState() {
  if (!A.action || (!me.isCmd && !A.action.joined)) return { action: '', started: 0, sector: '', team: '', status: '', due: '', unread: 0, last: '', link: '', sos: '', queued: 0 };
  if (me.isCmd) { const n = attnItems().length, sosM = [...A.members.values()].find((m) => m.sos); return { action: A.action.name || 'Akcja', started: A.action.startedAt || Date.now(), sector: 'DOW', team: 'Dowódca', status: n ? `wymaga uwagi: ${n}` : 'wszystko w normie', due: '', unread: n, last: '', link: S && S.connected ? 'radio' + (NS.state === 'on' ? ' · internet' : '') : NS.state === 'on' ? 'internet' : 'brak łączności', sos: sosM ? 'SOS — ' + label(sosM.id) : '', queued: qCount() }; }
  return laState();
}
function wgTick() {
  if (!LA || !LA.setWidget) return;
  const st = wgState(), key = JSON.stringify({ ...st, started: 0 }), old = wgLast ? JSON.parse(wgLast) : {};
  if (key === wgLast) return;
  const urgent = st.sos !== old.sos || st.unread !== old.unread || st.action !== old.action;
  clearTimeout(wgTimer);
  if (!urgent && Date.now() - wgAt < 15000) { wgTimer = setTimeout(wgTick, 15000 - (Date.now() - wgAt)); return; }
  wgLast = key; wgAt = Date.now();
  LA.setWidget(st).catch(() => {});
}
sar.on('change', wgTick); sar.on('inbox', wgTick); net.on('change', wgTick);
setTimeout(wgTick, 3000);
/* adresy mesar://… z widżetów i Live Activity: wiad, meldunki, mapa, sos (SOS tylko otwiera mapę z przyciskiem — wysłanie przytrzymaniem) */
function openMesarUrl(url) {
  const k = String(url || '').replace(/^mesar:\/\//, '').split(/[/?#]/)[0];
  if (!k) return;
  dlog('nav', { url: k });
  if (me.isCmd) { go(k === 'wiad' ? 'dziennik' : 'mapa'); return; }
  if (k === 'wiad' || k === 'meldunki' || k === 'mapa') go(k);
  else if (k === 'sos') { go('mapa'); setTimeout(() => { const b = $('sosBtn'); if (b) { b.classList.add('flash'); setTimeout(() => b.classList.remove('flash'), 4000); } toast('SOS: przytrzymaj czerwony przycisk 2 sekundy', 5000); }, 400); }
}
if (LA && LA.addListener) { try { LA.addListener('openUrl', (e) => openMesarUrl(e && e.url)); LA.takeUrl?.().then((r) => r && r.url && openMesarUrl(r.url)).catch(() => {}); } catch { /* starsza wersja wtyczki */ } }

/* ekran nie gaśnie w czasie akcji; o zgodę na powiadomienia pytamy przy pierwszej akcji */
let notifAsked = false;
function actionSide() {
  const on = !!(A.action && A.action.joined) || (!me.isCmd && !!me.id);   // ratownik: ekran nie gaśnie, dopóki aplikacja jest otwarta (też przed akcją)
  keepScreen(on);
  if (on && !notifAsked && notifCfg().on && NT.perm !== 'granted' && NT.perm !== 'denied' && NT.perm !== 'brak') { notifAsked = true; askNotify().then(() => render()); }
}
initNotify().then(actionSide);
sar.on('change', actionSide);

/* ---------- skróty klawiszowe dowódcy (laptop) ----------
 * Tylko widok i narzędzia — nic nie wysyła radiem i nie zmienia stanu akcji (Apel, wysyłanie sektorów i zadań,
 * zatwierdzanie i koniec akcji celowo nie mają akcji do skrótu). Nie działają przy pisaniu w polach. Lista i edycja: „?”.
 * Skrót = jeden klawisz („F”, „Shift+S”, „1”) albo dwa po kolei („G Z”). Własne przypisania w `keyMap` {akcja: skrót | ''}. */
const KEY_ACTIONS = [
  // [id, grupa, opis, domyślny skrót]
  ['help', 'Ogólne', 'Lista i edycja skrótów', '?'],
  ['go:wywiad', 'Zakładki', 'Wywiad', 'G W'], ['go:mapa', 'Zakładki', 'Mapa', 'G M'], ['go:zespoly', 'Zakładki', 'Zespoły', 'G Z'], ['go:sektory', 'Zakładki', 'Sektory', 'G S'],
  ['go:cele', 'Zakładki', 'Cele', 'G C'], ['go:zadania', 'Zakładki', 'Zadania', 'G D'], ['go:znaleziska', 'Zakładki', 'Tropy', 'G T'], ['go:pokrycie', 'Zakładki', 'Pokrycie', 'G P'],
  ['go:lacznosc', 'Zakładki', 'Łączność', 'G L'], ['go:warunki', 'Zakładki', 'Warunki', 'G R'], ['go:ustawienia', 'Zakładki', 'Ustawienia', 'G U'],
  ['sos', 'Alarmy', 'Pokaż aktywny SOS na mapie', 'Shift+S'], ['alarm', 'Alarmy', 'Pokaż najnowszy alarm', 'A'],
  ['fit', 'Mapa', 'Dopasuj do całej akcji', 'F'], ['layers', 'Mapa', 'Panel warstw', 'W'], ['base', 'Mapa', 'Następny podkład', 'L'], ['labels', 'Mapa', 'Podpisy przy znacznikach', 'H'],
  ['tracks', 'Mapa', 'Ślady: 15 min → 1 h → 3 h → całe', 'T'], ['measure', 'Mapa', 'Pomiar', 'P'], ['sector', 'Mapa', 'Narysuj nowy sektor', 'N'],
  // bez domyślnego klawisza — do przypisania
  ['car', 'Mapa', 'Pokaż bazę', ''], ['print', 'Mapa', 'Wydruk mapy A4 / A3', ''], ['replay', 'Mapa', 'Odtwarzanie akcji', ''], ['handover', 'Ogólne', 'Przekazanie zmiany', ''], ['rings', 'Mapa', 'Kręgi ISRID: pokaż / ukryj', ''], ['osm', 'Mapa', 'Obiekty OSM', ''], ['point', 'Mapa', 'Nowy punkt (dotknij mapy)', ''],
  ['vis:ludzie', 'Na mapie', 'Ratownicy: pokaż / ukryj', ''], ['vis:slady', 'Na mapie', 'Ślady: pokaż / ukryj', ''], ['vis:sektory', 'Na mapie', 'Sektory: pokaż / ukryj', ''], ['vis:saria', 'Na mapie', 'Plan SARIA: pokaż / ukryj', ''], ['vis:all', 'Na mapie', 'Pokaż wszystkie warstwy akcji', ''],
  ['chat', 'Ogólne', 'Czat akcji: otwórz / zamknij', 'C'], ['theme', 'Ogólne', 'Dzień / noc', ''], ['full', 'Ogólne', 'Pełny ekran', ''], ['win:tablica', 'Ekrany', 'Okno: Tablica zespołów', ''], ['win:mapa', 'Ekrany', 'Okno: Mapa sztabowa', ''],
];
const KEY_FIXED = [['1–9', 'Pokaż zespół nr 1–9 z listy zespołów'], ['Esc', 'Przerwij narzędzie / zamknij okienko']]; // nie do zmiany
function keysOn() { return store.get('keysOn', true); }
const keyMap = () => store.get('keyMap', {});
const keyOf = (id) => { const m = keyMap(); return id in m ? m[id] : (KEY_ACTIONS.find((x) => x[0] === id) || [])[3] || ''; };
/* zapis skrótu: litery wielkie, „Shift+” przed literą/cyfrą, sekwencja ze spacją */
function keyName(e) {
  let k = e.key; if (k === ' ') k = 'Spacja';
  if (k.length === 1) k = k.toUpperCase();
  if (k === 'Ł' || k === 'ł') k = 'L';
  return (e.shiftKey && k.length === 1 && /[A-Z0-9]/.test(k) ? 'Shift+' : '') + k;
}
const KEY_RESERVED = ['ESCAPE', 'ESC', 'TAB', 'ENTER', 'BACKSPACE', 'DELETE', 'SPACJA', 'ARROWUP', 'ARROWDOWN', 'ARROWLEFT', 'ARROWRIGHT', 'F5', 'F11', 'F12'];
/* kolizje: ten sam skrót, klawisz pojedynczy = początek sekwencji, cyfry 1–9 (zespoły), klawisze systemowe */
function keyConflict(id, combo) {
  if (!combo) return null;
  const parts = combo.split(' '), up = combo.toUpperCase();
  if (parts.some((p) => KEY_RESERVED.includes(p.toUpperCase()))) return 'Ten klawisz jest zarezerwowany (Esc, Tab, Enter, strzałki, F5/F11/F12).';
  if (parts.length === 1 && /^[1-9]$/.test(combo)) return 'Cyfry 1–9 pokazują zespoły z listy.';
  for (const [oid, , name] of KEY_ACTIONS) {
    if (oid === id) continue; const o = keyOf(oid); if (!o) continue; const op = o.split(' ');
    if (o.toUpperCase() === up) return `Ten skrót ma już „${name}”.`;
    if (parts.length === 1 && op.length === 2 && op[0].toUpperCase() === up) return `„${combo}” zaczyna skróty dwuklawiszowe (np. „${o}” — ${name}).`;
    if (parts.length === 2 && op.length === 1 && op[0].toUpperCase() === parts[0].toUpperCase()) return `„${parts[0]}” to już osobny skrót („${name}”) — nie może zaczynać sekwencji.`;
  }
  return null;
}
function setKey(id, combo) { const m = { ...keyMap() }, def = (KEY_ACTIONS.find((x) => x[0] === id) || [])[3] || ''; if (combo === def) delete m[id]; else m[id] = combo; store.set('keyMap', m); }
let keyCapture = null; // {id, keys:[], t, onDone}
function keysSheet() {
  const el = openSheet('', () => {}), box = el.querySelector('.sheetbox');
  let msg = '', filter = '';
  const draw = () => {
    const groups = [...new Set(KEY_ACTIONS.map((x) => x[1]))];
    const kbd = (k) => (k ? k.split(' ').map((p) => `<kbd style="font:700 13px Inter,sans-serif;padding:3px 8px;border:1px solid var(--bord);border-radius:6px;background:var(--surf)">${esc(p)}</kbd>`).join(' ') : '<span class="t12 muted">brak</span>');
    const cap = keyCapture ? keyCapture.id : null, q = filter.trim().toLowerCase();
    box.innerHTML = `<div class="row between"><div class="t17">Skróty klawiszowe</div><button class="ibtn" data-x aria-label="Zamknij">✕</button></div>
      <div class="row" style="gap:10px;align-items:center;flex-wrap:wrap"><label class="row" style="gap:8px;align-items:center"><input type="checkbox" id="keysOn" ${keysOn() ? 'checked' : ''} style="width:22px;height:22px;min-height:0"><span class="t13">Włączone na tym urządzeniu</span></label><span class="grow"></span>
        <input id="keyQ" value="${esc(filter)}" placeholder="Szukaj akcji…" style="max-width:220px;min-height:36px" aria-label="Szukaj akcji">${Object.keys(keyMap()).length ? '<button class="btn small" id="keyReset">Przywróć domyślne</button>' : ''}</div>
      ${msg ? `<div class="t13 ${msg.startsWith('✓') ? 'ok' : 'bad'}" role="alert">${esc(msg)}</div>` : ''}
      ${groups.map((g) => { const list = KEY_ACTIONS.filter((x) => x[1] === g && (!q || x[2].toLowerCase().includes(q) || keyOf(x[0]).toLowerCase().includes(q))); return list.length ? `<div class="sec">${g}</div><table class="tbl">${list.map(([id, , name, def]) => `<tr><td style="width:150px">${cap === id ? `<b class="acc">${keyCapture.keys.length ? esc(keyCapture.keys.join(' ')) + ' …' : 'Naciśnij klawisz…'}</b>` : kbd(keyOf(id))}</td><td>${esc(name)}${keyOf(id) !== def ? ' <span class="t12 muted">(własny)</span>' : ''}</td>
          <td style="width:170px;text-align:right">${cap === id ? '<button class="btn small" data-kcancel>Anuluj</button>' : `<button class="btn small" data-kset="${id}">${keyOf(id) ? 'Zmień' : 'Przypisz'}</button>${keyOf(id) ? ` <button class="btn small" data-kclr="${id}" aria-label="Usuń skrót: ${esc(name)}">✕</button>` : ''}`}</td></tr>`).join('')}</table>` : ''; }).join('')}
      ${!q ? `<div class="sec">Stałe</div><table class="tbl">${KEY_FIXED.map(([k, d]) => `<tr><td style="width:150px">${kbd(k)}</td><td>${d}</td><td></td></tr>`).join('')}</table>` : ''}
      <div class="t12 muted">Zmień: naciśnij jeden klawisz (z Shift albo bez) albo dwa po kolei w ciągu sekundy (np. G, potem Z). Skróty z Ctrl i Alt zostają dla przeglądarki. Nie działają podczas pisania w polach. Apel, wysyłanie sektorów i zadań, zatwierdzanie i koniec akcji nie mają skrótów.</div>`;
    box.querySelector('[data-x]').onclick = () => { keyCapture = null; el.remove(); };
    box.querySelector('#keysOn').onchange = (e) => { store.set('keysOn', e.target.checked); render(); };
    const qi = box.querySelector('#keyQ'); qi.oninput = () => { filter = qi.value; const pos = qi.selectionStart; draw(); const n = box.querySelector('#keyQ'); n.focus(); n.setSelectionRange(pos, pos); };
    if (box.querySelector('#keyReset')) box.querySelector('#keyReset').onclick = () => { store.set('keyMap', {}); msg = '✓ Przywrócono domyślne skróty'; draw(); };
    box.querySelectorAll('[data-kset]').forEach((b) => (b.onclick = () => { msg = ''; keyCapture = { id: b.dataset.kset, keys: [], t: 0, redraw: draw, done: (res) => { msg = res; draw(); if (res) toast(res, res.startsWith('✓') ? 2500 : 5000); } }; draw(); }));
    box.querySelectorAll('[data-kclr]').forEach((b) => (b.onclick = () => { setKey(b.dataset.kclr, ''); msg = '✓ Usunięto skrót'; draw(); }));
    if (box.querySelector('[data-kcancel]')) box.querySelector('[data-kcancel]').onclick = () => { keyCapture = null; msg = ''; draw(); };
  };
  draw();
}
/* przechwytywanie nowego skrótu w okienku edycji */
let capTimer = null;
function captureKey(e) {
  const c = keyCapture; e.preventDefault(); e.stopPropagation();
  if (e.key === 'Escape') { keyCapture = null; return c.done(''); }
  if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(e.key)) return;
  if (e.ctrlKey || e.altKey || e.metaKey) return c.done('Skróty z Ctrl, Alt i Cmd zostają dla przeglądarki.');
  c.keys.push(keyName(e)); c.redraw();
  clearTimeout(capTimer);
  const finish = () => {
    const combo = c.keys.slice(0, 2).join(' '), why = keyConflict(c.id, combo);
    keyCapture = null;
    if (why) return c.done(`Nie zapisano „${combo}”: ${why}`);
    setKey(c.id, combo); c.done(`✓ Zapisano „${combo}” — ${(KEY_ACTIONS.find((x) => x[0] === c.id) || [])[2]}`);
  };
  if (c.keys.length >= 2 || c.keys[0].startsWith('Shift+') || c.keys[0] === '?') finish(); else capTimer = setTimeout(finish, 1000);
}
/* na mapie: przejdź do zakładki Mapa i pokaż miejsce / obszar */
function showOnMap(pts, zoom = 17) {
  pts = pts.filter((p) => p && p[0] != null);
  if (!pts.length) return false;
  const doIt = () => { if (!map) return; if (pts.length === 1) map.setView(pts[0], Math.max(map.getZoom(), zoom)); else map.fitBounds(L.latLngBounds(pts).pad(0.25), { maxZoom: zoom }); };
  if (!['mapa', 'sektory', 'cele'].includes(dtab)) { go('mapa'); setTimeout(doIt, 250); } else doIt();
  return true;
}
function runKey(id) {
  const mapTab = ['mapa', 'sektory', 'cele', 'wywiad'].includes(dtab);
  if (id.startsWith('go:')) return go(id.slice(3));
  if (id.startsWith('vis:')) {
    if (!visMapTab()) go('mapa');
    if (id === 'vis:all') { store.set('mapVis', {}); store.set('ringsOn', true); } else setVis(id.slice(4), !visOn(id.slice(4)));
    updateMap(); mountLayerUi(); if (layerDraw) layerDraw();
    return toast(id === 'vis:all' ? 'Wszystkie warstwy akcji widoczne' : `${(KEY_ACTIONS.find((x) => x[0] === id) || [])[2].split(':')[0]}: ${visOn(id.slice(4)) ? 'widoczne' : 'ukryte'}`, 1500);
  }
  if (id.startsWith('win:')) { const w = window.open('ekran.html?okno=1#r=' + id.slice(4), 'mesar-ekran-' + id.slice(4), 'popup,width=1280,height=760'); if (!w) toast('Przeglądarka zablokowała nowe okno', 3000); return; }
  switch (id) {
    case 'help': return keysSheet();
    case 'sos': { const m = [...A.members.values()].filter((x) => x.sos && x.lat != null).sort((a, b) => b.sos.since - a.sos.since)[0], g = (GS.list || []).find((x) => x.sos && x.lat != null);
      if (!showOnMap([m ? [m.lat, m.lon] : g ? [g.lat, g.lon] : null])) toast('Brak aktywnego SOS', 2000); return; }
    case 'alarm': { const a = [...A.alarms].filter((x) => !x.acked).sort((x, y) => y.at - x.at)[0] || [...A.alarms].sort((x, y) => y.at - x.at)[0];
      if (!a) return toast('Brak alarmów', 2000);
      const m = A.members.get(a.id), sec = a.kind === 'powrot' ? A.sectors.get(a.id) : null, gg = a.kind === 'gsos' ? (GS.list || []).find((x) => x.gid === a.id) : null, lc = a.kind === 'loc' ? GS.locs.find((x) => x.lid === a.id) : null;
      showOnMap(sec ? (sec.points || []).map((p) => [p.lat, p.lon]) : gg ? [[gg.lat, gg.lon]] : lc ? [[lc.lat, lc.lon]] : m ? [[m.lat, m.lon]] : [], 16); return toast(alarmText(a), 4000); }
    case 'fit': if (dtab !== 'mapa') return go('mapa'); fittedAll = -1; return fitAll();
    case 'car': { const b = A.action ? [A.action.baseLat, A.action.baseLon] : null, cm = A.members.get(0); if (!showOnMap([cm && cm.lat != null ? [cm.lat, cm.lon] : b], 16)) toast('Brak pozycji bazy', 2000); return; }
    case 'layers': if (!mapTab) go('mapa'); return setTimeout(layerSheet, mapTab ? 0 : 200);
    case 'base': { if (!mapTab) return; const f = favBases(), i = f.indexOf(mapCfg().base); setLayers((x) => { x.base = f[(i + 1) % f.length]; }); return toast(BASES[mapCfg().base].name, 1500); }
    case 'labels': if (!visMapTab()) return; setVis('podpisy', !visOn('podpisy')); updateMap(); mountLayerUi(); return toast(visOn('podpisy') ? 'Podpisy widoczne' : 'Podpisy po najechaniu', 1500);
    case 'tracks': { if (!visMapTab()) return; const seq = [15, 60, 180, 0], cur = store.get('trackMin', 0), nx = seq[(seq.indexOf(cur) + 1) % seq.length]; store.set('trackMin', nx); updateMap(); if (layerDraw) layerDraw(); return toast('Ślady: ' + (TRACK_MIN.find(([v]) => v === nx) || [0, 'całe'])[1], 1500); }
    case 'measure': if (dtab !== 'mapa') { go('mapa'); setTimeout(() => { measPts = []; render(true); }, 50); return; } measPts = measPts ? null : []; pointMode = false; return render(true);
    case 'sector': if (dtab !== 'sektory') go('sektory'); drawPts = []; selSector = null; edit = null; return render(true);
    case 'rings': store.set('ringsOn', !store.get('ringsOn', true)); return render(true);
    case 'osm': if (dtab !== 'mapa') go('mapa'); return setTimeout(() => osmSheet(), 150);
    case 'point': if (dtab !== 'mapa') go('mapa'); setTimeout(() => { pointMode = true; measPts = null; render(true); toast('Dotknij mapy, żeby dodać punkt', 2500); }, 100); return;
    case 'print': return printSheet();
    case 'handover': if (!A.action) return; return handoverSheet();
    case 'replay': if (!A.action) return; if (dtab !== 'mapa') go('mapa'); if (RP.on) rpClose(); else { saveTracks(); rpOpen(); } return render(true);
    case 'theme': return document.querySelector('[data-themetg]')?.click();
    case 'chat': if (!A.action) return toast('Czat działa w trakcie akcji', 2000); if (chatOpen) { chatOpen = false; renderChat(); return render(); } return openChat();
    case 'full': return (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
  }
}
let keyPrefix = '', keyPrefixAt = 0;
document.addEventListener('keydown', (e) => {
  if (keyCapture) return captureKey(e);
  if (!me.isCmd || !keysOn() || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target, tag = (t && t.tagName) || '';
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag) || (t && t.isContentEditable)) return;
  if (document.getElementById('pinScreen') || document.getElementById('confirm')) return;
  if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(e.key)) return;
  if (e.key === 'Escape') {
    keyPrefix = '';
    if ($('sheet')) { $('sheet').remove(); layerDraw = null; document.body.classList.remove('lyopen'); if (map) setTimeout(() => map && map.invalidateSize(), 30); }
    if (secMulti.size) { secMultiClear(); return; }
    if (measPts || drawPts || linePts || pointMode || lkpFull) { const wasFull = lkpFull; measPts = null; drawPts = null; linePts = null; pointMode = false; lkpFull = false; render(true); if (wasFull && map) setTimeout(() => map && map.setView(lkpCenter(), map.getZoom(), { animate: false }), 80); }
    return;
  }
  const k = keyName(e), all = KEY_ACTIONS.map(([id]) => [id, keyOf(id).toUpperCase()]).filter(([, c]) => c);
  if (keyPrefix && Date.now() - keyPrefixAt < 1500) {
    const hit = all.find(([, c]) => c === (keyPrefix + ' ' + k).toUpperCase()); keyPrefix = '';
    if (hit) { e.preventDefault(); return runKey(hit[0]); }
  }
  keyPrefix = '';
  const one = all.find(([, c]) => c === k.toUpperCase());
  if (one) { e.preventDefault(); return runKey(one[0]); }
  if (all.some(([, c]) => c.startsWith(k.toUpperCase() + ' '))) { keyPrefix = k; keyPrefixAt = Date.now(); e.preventDefault(); return; }
  if (/^[1-9]$/.test(e.key) && !e.shiftKey) {
    const tm = teamList()[+e.key - 1]; if (!tm) return;
    e.preventDefault(); const pts = (tm.ids || []).map((id) => A.members.get(id)).filter((m) => m && m.lat != null).map((m) => [m.lat, m.lon]);
    const sec = teamSectors(tm.no)[0];
    if (!showOnMap(pts.length ? pts : sec ? sec.points.map((p) => [p.lat, p.lon]) : [], 17)) toast(`${tm.name || teamName(tm.no)}: brak pozycji i sektora`, 2500); else toast(tm.name || teamName(tm.no), 1500);
  }
});

if (A.action) restoreTracks();   // też ratownik: po ponownym uruchomieniu aplikacji wraca jego ślad
initScreens({ linkInfo: () => ({ radio: S.connected, radioName: S.connected ? radioName() : '', net: NS.state, peers: NS.peers, air: myAirPct(), demo: demo.on, extra: ekrExtra }) });
screens.on('change', () => { if (me.isCmd && dtab === 'ekrany' && !$('sheet') && !/^(SELECT|INPUT)$/.test((document.activeElement || {}).tagName === 'INPUT' && document.activeElement.type === 'checkbox' ? '' : (document.activeElement || {}).tagName || '')) render(true); });
setInterval(() => { if (me.isCmd && dtab === 'ekrany' && !document.hidden) bazaOdswiez(4000); }, 2000);
refreshAccount();
const last = store.get('device', null);
if (last && ble.native) connect(last).catch(() => {});
// komputer (PWA): radio USB, na które użytkownik już raz pozwolił, łączy się samo po otwarciu aplikacji
if (last && last.id === 'usb' && me.isCmd && ble.serialAvailable()) navigator.serial.getPorts().then((p) => { if (p.length === 1) connect({ id: 'usb', name: last.name, serial: p[0] }).catch(() => {}); });
setInterval(() => { if (screen !== 'ustawienia' && dtab !== 'ustawienia') render(); }, 15000); // „x min temu”

