// Panel serwera bazy MeSAR — czyste JS, bez zewnętrznych bibliotek (działa bez internetu).
'use strict';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const gb = (b) => (b / 1e9).toFixed(b > 1e11 ? 0 : 1) + ' GB';
const IC = {
  home: '<path d="M3 11l9-7 9 7v9H3z"/>', box: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/>',
  usb: '<path d="M12 2v14M8 6l4-4 4 4M6 12h4v4M18 10v4h-4"/><circle cx="12" cy="19" r="3"/>', map: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/>',
  dron: '<circle cx="5.5" cy="5.5" r="2.8"/><circle cx="18.5" cy="5.5" r="2.8"/><circle cx="5.5" cy="18.5" r="2.8"/><circle cx="18.5" cy="18.5" r="2.8"/><path d="M7.5 7.5l9 9M16.5 7.5l-9 9"/>',
  tv: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8"/>', net: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h8"/>', log: '<path d="M4 6h16M4 12h16M4 18h10"/>', key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/>',
  radio: '<path d="M12 13v8M9 21h6"/><circle cx="12" cy="10" r="2"/><path d="M7.5 14.5a6.5 6.5 0 0 1 0-9M16.5 5.5a6.5 6.5 0 0 1 0 9M4.5 17.5a11 11 0 0 1 0-15M19.5 2.5a11 11 0 0 1 0 15"/>',
};
const NAV = [['home', 'Przegląd'], ['box', 'Usługi'], ['radio', 'LoRa'], ['dron', 'Odbiornik Remote ID'], ['usb', 'Urządzenia'], ['map', 'Mapy offline'], ['tv', 'Ekrany TV'], ['net', 'Sieć i łącza'], ['save', 'Kopie i aktualizacje'], ['key', 'Zdalne zarządzanie'], ['log', 'Dziennik']];
const OPIS = {
  caddy: 'Strona: aplikacja MeSAR i panel', mosquitto: 'MQTT dla dronów DJI', mediamtx: 'Wideo z dronów (RTMP → WebRTC)', cloudflared: 'Tunel zdalnego panelu',
  readsb: 'ADS-B 1090 MHz', panel: 'Ten panel', radio: 'Most radiowy: companion i przekaźnik po USB', auth: 'Logowanie do aplikacji (bez internetu)', chrony: 'Czas (NTP) dla sieci wozu', ups: 'Monitor UPS', docker: 'Kontenery usług', runner: 'Zadania z GitHub',
};
let S = null, view = 'Przegląd', logU = 'caddy', nowyEkran = null;
const tvUrl = (k) => `${S.tls ? 'https://' + S.tls : 'http://' + (S.siec?.adresy?.[0] || '10.10.0.10')}/tv/${k}`;

async function api(path, body) {
  const r = await fetch('api/' + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Mesar': '1' }, body: JSON.stringify(body) } : { cache: 'no-store' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.blad || ('HTTP ' + r.status));
  return j;
}
function toast(t, err) { const e = $('#toast'); e.textContent = t; e.className = 'on' + (err ? ' err' : ''); clearTimeout(toast.t); toast.t = setTimeout(() => (e.className = ''), 4000); }
const st = (s) => { const c = s === 'dziala' ? 'ok' : s === 'uruchamia' ? 'wa' : s === 'brak' || s === 'inactive' ? 'off' : 'bad'; const t = { dziala: 'działa', uruchamia: 'uruchamia się', brak: 'nie uruchomiona', inactive: 'zatrzymana' }[s] || s; return `<span class="st ${c}"><i></i>${esc(t)}</span>`; };
const dot = (c, t) => `<span class="dot ${c}"><i></i>${esc(t)}</span>`;
const bar = (p, c) => `<div class="bar"><div style="width:${Math.min(100, Math.max(0, p))}%;background:${c || (p > 90 ? 'var(--bad)' : p > 75 ? 'var(--wa)' : 'var(--ok)')}"></div></div>`;
const ago = (t) => { const s = Math.round(Date.now() / 1000 - t); return s < 90 ? s + ' s temu' : s < 5400 ? Math.round(s / 60) + ' min temu' : Math.round(s / 3600) + ' h temu'; };

function nav() {
  const n = S?.prosby?.length || 0;
  $('#nav').innerHTML = NAV.map(([k, t]) => `<button data-v="${t}" class="${t === view ? 'on' : ''}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${IC[k]}</svg><span>${t}</span>${t === 'Zdalne zarządzanie' && n ? `<b class="cnt">${n}</b>` : ''}${t === 'Odbiornik Remote ID' && ((S?.most || {}).rid || {}).n ? `<b class="cnt">${S.most.rid.n}</b>` : ''}</button>`).join('')
    + `<div class="foot">W sieci wozu: http://${esc(S?.siec?.adresy?.[0] || '10.10.0.10')}/admin<br>Zdalnie: baza.mesar.pl</div>`;
}

/* pozycja wozu z GPS przekaźnika LoRa (21.12.2026) — odczyt mostu radiowego co 30 s */
function gpsWozu() {
  const p = ((S.most || {}).rpt) || {}, g = p.gps, w = g ? Math.max(0, Date.now() / 1000 - (p.odczyt || 0)) + (g.wiek || 0) : 0;
  if (!p.jest) return { k: 'off', t: 'GPS wozu: brak przekaźnika', big: '—', sm: 'przekaźnik LoRa nie jest podłączony' };
  if (!g) return { k: 'off', t: 'GPS wozu: brak', big: '—', sm: 'przekaźnik nie podaje GPS' };
  if (!g.fix) return { k: 'wa', t: `GPS wozu szuka (${g.sat || 0} sat.)`, big: 'szuka', sm: g.opis || `widać ${g.sat || 0} satelitów` };
  const poz = `${g.lat.toFixed(5)}, ${g.lon.toFixed(5)} · ${g.wys} m n.p.m.`;
  return w > 300 ? { k: 'wa', t: `GPS wozu sprzed ${Math.round(w / 60)} min`, big: g.sat + ' sat.', sm: `${poz} · sprzed ${Math.round(w / 60)} min` } : { k: 'ok', t: `GPS wozu ${g.sat} sat.`, big: g.sat + ' sat.', sm: poz };
}

function header() {
  $('#hName').textContent = S.nazwa + ' · ' + S.host;
  const p = S.ups || {}, n = S.siec || {};
  $('#hDots').innerHTML = esc((n.adresy || [])[0] || '') + ' · '
    + ((rr) => dot(rr.some((r) => !r.blad) ? 'ok' : rr.length ? 'wa' : 'off', rr.length ? `LoRa ${rr.filter((r) => !r.blad).length}/${rr.length}` : 'LoRa'))((S.radia || {}).radia || [])   // radia rozpoznane na USB (mesarctl radia)
    + ((r) => (r && r.jest ? dot('ok', r.n ? `Drony ${r.n}` : 'Remote ID') : ''))((S.most || {}).rid)
    + ((x) => dot(x.k, x.t))(gpsWozu())
    + dot(n.internet_ms == null ? 'bad' : n.internet_ms > 400 ? 'wa' : 'ok', n.internet_ms == null ? 'Internet: brak' : `Internet ${n.internet_ms} ms`)
    + dot(p.bateria ? (+p.bateria > 50 ? 'ok' : 'wa') : 'off', p.bateria ? `UPS ${p.bateria}%` : 'UPS');
  const b = $('#akcjaBtn'); b.textContent = S.akcja ? 'TRWA AKCJA — zdalne zmiany wstrzymane' : 'Tryb akcji: wyłączony'; b.classList.toggle('on', S.akcja);
  if (location.hostname.startsWith('baza.')) $('#openApp').style.display = 'none';
}

function askCard() {
  if (!S.prosby.length) return '';
  return `<div class="card ask"><div class="cap"><span>Prośby o zgodę</span><span>zadania z GitHub czekają na Twoją decyzję (do 30 min)</span></div>`
    + S.prosby.map((p) => `<div class="row"><div class="t"><b>${esc(p.opis)}</b><div class="mu" style="font-size:12.5px">${ago(p.czas)}${p.run ? ' · zadanie ' + esc(p.run) : ''}</div></div><button class="btn bad sm" data-dec="${esc(p.id)}" data-tak="0">Odrzuć</button><button class="btn acc" data-dec="${esc(p.id)}" data-tak="1">Zatwierdź</button></div>`).join('') + '</div>';
}

function tiles() {
  const ram = S.ram, d0 = S.dyski[0], dd = S.dyski[1], g = S.gps || {}, p = S.ups || {}, n = S.siec || {};
  const t = (cap, big, sm, b) => `<div class="card tile"><div class="cap"><span>${cap}</span></div><div class="big">${big}</div>${b || ''}<div class="sm">${sm}</div></div>`;
  return `<div class="tiles">`
    + t('Procesor', S.cpu + '%', `${S.rdzenie} rdzenie · ${S.temp != null ? S.temp + '°C' : 'temp. ?'} · obciążenie ${S.load.toFixed(2)}`, bar(S.cpu))
    + t('Pamięć', gb(ram.uzyte), 'z ' + gb(ram.razem), bar(100 * ram.uzyte / ram.razem))
    + t('Dysk', d0 ? gb(d0.uzyte) : '?', d0 ? `system ${gb(d0.razem)}${dd ? ` · dane ${gb(dd.uzyte)} / ${gb(dd.razem)}` : ''}` : '', d0 ? bar(100 * d0.uzyte / d0.razem) : '')
    + t('UPS', p.bateria ? p.bateria + '%' : '—', p.stan ? `${p.stan === 'OL' ? 'z sieci 230 V' : p.stan === 'OB' ? 'NA BATERII' : p.stan}${p.czas_s ? ' · ' + Math.round(p.czas_s / 60) + ' min' : ''}` : 'nie podłączony / nie ustawiony')
    + ((x) => t('GPS wozu (LoRa)', x.big, `${esc(x.sm)}<br>czas serwera: ${g.stratum ? `±${g.odchylka_ms} ms` : 'brak danych'}`))(gpsWozu())
    + t('Internet', n.internet_ms != null ? n.internet_ms + ' ms' : 'brak', `przez ${esc(n.brama || '?')} (${esc(n.interfejs || '?')})`)
    + `</div>`;
}

function svcTable(all) {
  const rows = S.uslugi.filter((u) => all || u.rodzaj === 'docker' || u.nazwa === 'panel' || u.nazwa === 'auth' || u.nazwa === 'radio');
  return `<table><tr><th>Usługa</th><th>Do czego</th><th>Stan</th><th>Szczegóły</th><th></th></tr>`
    + rows.map((u) => `<tr><td><b>${esc(u.nazwa)}</b></td><td class="mu">${esc(OPIS[u.nazwa] || '')}</td><td>${st(u.stan)}</td><td class="mu" style="font-size:12.5px">${esc(u.opis)}</td><td><div class="acts"><button class="btn sm" data-log="${esc(u.nazwa)}">Logi</button>${u.nazwa === 'panel' || u.nazwa === 'docker' ? '' : `<button class="btn sm" data-rs="${esc(u.nazwa)}">Restart</button>`}</div></td></tr>`).join('')
    + `</table>`;
}

function devCard() {
  return `<table><tr><th>Urządzenie</th><th>Opis</th><th>Stan</th></tr>`
    + S.urzadzenia.map((d) => (d.nazwa === 'rid' && ((S.most || {}).rid || {}).jest ? { ...d, jest: true, cel: 'nadaje · MeSAR-RID ' + S.most.rid.fw } : d)).map((d) => `<tr><td><b>/dev/${esc(d.nazwa)}</b></td><td class="mu">${esc(d.opis)}</td><td>${d.jest ? `<span class="st ok"><i></i>podłączone</span> <span class="mu" style="font-size:12px">${esc(d.cel)}</span>` : '<span class="st off"><i></i>brak</span>'}</td></tr>`).join('')
    /* radia LoRa wpięte w porty USB (20.12.2026) — z odczytu `mesarctl radia`; szczegóły i zarządzanie w zakładce LoRa */
    + (((S.radia || {}).radia) || []).map((r) => `<tr><td><b>${esc(r.dev || '')}</b></td><td class="mu">LoRa · ${esc(r.rola)}${r.nazwa ? ' „' + esc(r.nazwa) + '”' : ''} · ${esc(r.uklad || '')}${r.sn ? ' · nr …' + esc(r.sn.slice(-8)) : ''}</td><td>${r.blad ? `<span class="st wa"><i></i>${esc(r.blad)}</span>` : `<span class="st ok"><i></i>podłączone</span> <span class="mu" style="font-size:12px">${r.fw_mesar ? 'MeSAR ' + esc(r.fw_mesar) : ''}${r.most ? ' · przez most radiowy' : ''}</span>`}</td></tr>`).join('')
    + '</table>';
}

/* Radia LoRa na USB (20.12.2026): odczyt z przekaźnika i companiona, wgrywanie firmware na RAK 11300 (mesarctl radia / radio-wgraj) */
function radiaCard() {
  const R = S.radia || { czas: 0, radia: [] }, rows = R.radia || [];
  const dur = (x) => (x >= 86400 ? Math.floor(x / 86400) + ' d ' + Math.floor((x % 86400) / 3600) + ' h' : x >= 3600 ? Math.floor(x / 3600) + ' h ' + Math.floor((x % 3600) / 60) + ' min' : x >= 60 ? Math.floor(x / 60) + ' min' : x + ' s');
  const kv = (k, v, cls) => (v == null || v === '' ? '' : `<span><i>${k}</i><b class="${cls || ''}">${v}</b></span>`);
  const FW = S.fw || { pliki: {}, wgrane: {} }, cmpV = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };
  const dt = (iso) => (iso ? new Date(iso).toLocaleString('pl-PL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : '?');
  /* czy na serwerze jest nowsze firmware niż w radiu: nowsza wersja albo nowsza kompilacja niż ta, którą serwer ostatnio wgrał na to radio */
  const upd = (r) => {
    const k = r.rola === 'przekaźnik' ? 'rpt' : r.rola === 'companion' ? 'companion' : '', F = k && FW.pliki[k], W = FW.wgrane[r.sn];
    if (!F || r.vid !== '2e8a') return null;
    if (r.fw_mesar && cmpV(F.wersja, r.fw_mesar) > 0) return { nowe: true, t: `nowa wersja ${F.wersja} (radio ma ${r.fw_mesar})` };
    if (!r.fw_mesar) return { nowe: true, t: `na serwerze jest ${F.wersja} — radio nie podaje wersji MeSAR` };
    if (W && W.plik === F.plik && W.wydano === F.wydano) return { nowe: false, t: `aktualne — wgrane z serwera ${dt(W.kiedy * 1000)}` };
    if (W) return { nowe: true, t: `nowsza kompilacja wersji ${F.wersja} z ${dt(F.wydano)}` };
    return { nowe: false, t: `ta sama wersja ${F.wersja}; nie wiadomo, czy radio ma kompilację z ${dt(F.wydano)}`, niepewne: true };
  };
  const one = (r) => {
    const u = upd(r);
    const t = r.stat || {}, ns = r.sasiedzi && r.sasiedzi !== '-none-' ? r.sasiedzi.split('\n').filter((l) => l.trim()).length : null;
    return `<div class="rad"><div class="radh"><b>${esc(r.nazwa || r.uklad)}</b><span class="st ${r.blad ? 'bad' : 'ok'}"><i></i>${esc(r.rola)}</span><span class="mu">${esc(r.uklad)} · nr ${esc(r.sn || r.dev)}</span></div>
      ${r.blad ? `<p class="bad" style="margin:6px 0">${esc(r.blad)}</p>` : `<div class="radk">
        ${kv('Firmware MeSAR', r.fw_mesar ? esc(r.fw_mesar) : 'brak albo starsze', r.fw_mesar ? '' : 'bad')}${u ? kv('Aktualizacja', esc(u.t), u.nowe ? 'wa' : u.niepewne ? '' : 'ok') : ''}${kv('MeshCore', esc(r.wersja))}${kv('Częstotliwość', r.freq ? esc(r.freq) + ' MHz' : '')}${kv('Pasmo', r.bw ? esc(r.bw) + ' kHz' : '')}${kv('SF', r.sf ? 'SF' + esc(r.sf) + (r.sf === '6' ? '' : ' — nie SF6') : '', r.sf === '6' ? 'ok' : 'bad')}${kv('Moc', esc(r.moc))}${kv('Płytka', esc(r.plytka))}
        ${kv('Zegar radia', r.zegar ? esc(r.zegar) + (r.zegar_ustawiony ? ' · ustawiony z serwera' : '') : '')}${kv('Sąsiedzi', ns)}${kv('Działa', t.uptime_secs != null ? dur(t.uptime_secs) : '')}
        ${kv('Szum tła', t.noise_floor != null ? t.noise_floor + ' dBm' : '')}${kv('Ostatni pakiet', t.last_rssi != null ? t.last_rssi + ' dBm · SNR ' + t.last_snr + ' dB' : '')}${kv('Odebrane / wysłane', t.recv != null ? t.recv + ' / ' + t.sent : '')}${kv('Błędy odbioru', t.recv_errors)}
        ${kv('Czas nadawania', t.tx_air_secs != null ? dur(t.tx_air_secs) : '')}${kv('Zasilanie', (r.bateria_mv || t.battery_mv) ? ((r.bateria_mv || t.battery_mv) / 1000).toFixed(2) + ' V' : '')}${kv('Pozycja', r.lat != null ? r.lat.toFixed(5) + ', ' + r.lon.toFixed(5) : '')}
        ${r.gps ? kv('GPS wozu', r.gps.fix ? `${r.gps.lat.toFixed(5)}, ${r.gps.lon.toFixed(5)} · ${r.gps.wys} m n.p.m. · ${r.gps.sat} sat.` : esc(r.gps.opis || `szuka satelitów (${r.gps.sat || 0} widocznych)`), r.gps.fix ? 'ok' : 'wa') : ''}</div>`}
      ${r.vid === '2e8a' && r.sn ? `<div class="radb">${r.rola !== 'companion' ? `<button class="btn sm ${u && u.nowe && r.rola === 'przekaźnik' ? 'acc' : ''}" data-fw="rpt" data-sn="${esc(r.sn)}">${r.rola === 'przekaźnik' ? 'Wgraj najnowsze firmware przekaźnika' : 'Wgraj przekaźnik'}</button>` : ''}${r.rola !== 'przekaźnik' ? `<button class="btn sm ${u && u.nowe && r.rola === 'companion' ? 'acc' : ''}" data-fw="companion" data-sn="${esc(r.sn)}">${r.rola === 'companion' ? 'Wgraj najnowsze firmware companiona' : 'Wgraj companion'}</button>` : ''}</div>` : ''}
      ${!r.blad && r.sn && (r.rola === 'przekaźnik' || r.rola === 'companion') ? `<div class="radb">
        <button class="btn sm" data-ru="nazwa" data-sn="${esc(r.sn)}" data-n="${esc(r.nazwa || '')}">Zmień nazwę</button>
        <button class="btn sm" data-ru="advert" data-sn="${esc(r.sn)}">${r.rola === 'companion' ? 'Ogłoś w sieci (advert)' : 'Wyślij advert'}</button>
        ${r.rola === 'przekaźnik' ? `<button class="btn sm" data-ru="discovery" data-sn="${esc(r.sn)}">Discovery sąsiadów</button>` : ''}
        <button class="btn sm" data-ru="zegar" data-sn="${esc(r.sn)}">Ustaw zegar z serwera</button>
        <button class="btn sm bad" data-ru="restart" data-sn="${esc(r.sn)}" data-n="${esc(r.nazwa || '')}">Restart radia</button></div>` : ''}
      ${r.sar ? `<p class="mu" style="font-size:12.5px;margin:0 0 6px">Stan MeSAR: ${esc(r.sar)}</p>` : ''}</div>`;
  };
  return `<div class="cap"><span>Radia LoRa na USB</span><span>${R.czas ? 'odczyt ' + ago(R.czas) : 'jeszcze nie czytano'} <button class="btn sm acc" id="radiaRead">Odczytaj teraz</button></span></div>`
    + (rows.map(one).join('') || '<p class="mu" style="margin:8px 0">Nie znaleziono radia na USB albo jeszcze nie czytano. Obsługiwane: RAK 11300 / 11310 (RP2040) oraz radia nRF52 (RAK4631, Wio). Radia rozpoznajemy po numerze seryjnym — mogą być wpięte przez hub USB, w dowolne gniazdo.</p>')
    + `<div class="rad"><div class="radh"><b>Firmware na serwerze</b><span class="mu">${FW.czas ? 'GitHub sprawdzony ' + ago(FW.czas) : 'jeszcze nie sprawdzano'}${FW.blad ? ' · <b class="bad">' + esc(FW.blad) + '</b>' : ''}</span><button class="btn sm" id="fwCheck">Sprawdź teraz</button></div>
      <div class="radk" style="grid-template-columns:repeat(auto-fill,minmax(280px,1fr))">${[['rpt', 'Przekaźnik RAK 11300'], ['companion', 'Companion USB RAK 11300']].map(([k, n]) => { const f = FW.pliki[k]; return kv(n, f ? `MeSAR ${esc(f.wersja)} · wydane ${dt(f.wydano)} · na serwerze od ${dt(f.pobrano * 1000)}` : 'brak pliku'); }).join('')}</div></div>`
    + '<p class="mu" style="font-size:12.5px;margin:10px 0 0">Serwer co pół godziny sprawdza, czy na GitHubie jest nowe firmware, pobiera je i zapisuje to w dzienniku niżej; przy radiu pojawia się wtedy „Aktualizacja”, a przycisk robi się żółty. Odczyt niczego w radiu nie zmienia poza zegarem przekaźnika, gdy się spóźnia. Wgrywanie firmware działa dla RAK 11300 / 11310: serwer pobiera najnowszy plik z wydania MeSAR, przełącza radio w tryb wgrywania po USB i sprawdza je po restarcie — trwa ok. minuty.</p>';
}

/* Most radiowy (usługa mesar-radio, 20.12.2026): companion dla aplikacji dowódcy + kogo słyszy przekaźnik */
function mostCard() {
  const M = S.most, c = (M || {}).companion || {}, p = (M || {}).rpt || {};
  const usl = (S.uslugi.find((u) => u.nazwa === 'radio') || {}).stan;
  if (!M) return `<div class="cap"><span>Most radiowy</span><span>${st(usl || 'brak')}</span></div><p class="mu" style="margin:8px 0">Usługa mesar-radio nie odpowiada — aplikacja dowódcy nie ma radia przez serwer. Sprawdź w „Usługi”.</p>`;
  const kv = (k, v, cls) => `<span><i>${k}</i><b class="${cls || ''}">${v}</b></span>`;
  return `<div class="cap"><span>Most radiowy — radio dla aplikacji dowódcy</span><span>${st(usl || 'dziala')}</span></div>
    <div class="radk" style="grid-template-columns:repeat(auto-fill,minmax(210px,1fr))">
      ${kv('Companion', c.jest ? 'połączony z serwerem' : c.wstrzymany ? `port oddany (wgrywanie) — ${c.wstrzymany} s` : esc(c.blad || 'nie znaleziony — kliknij „Odczytaj teraz”'), c.jest ? 'ok' : 'bad')}
      ${kv('Urządzenia dowódcy na radiu', String(c.klienci || 0), c.klienci ? 'ok' : '')}
      ${kv('Ramki z radia / do radia', `${c.rx || 0} / ${c.tx || 0}`)}
      ${kv('Ostatnia ramka z radia', c.ostatnia_rx ? ago(c.ostatnia_rx) : '—')}
      ${kv('Przekaźnik', p.jest ? (p.blad ? esc(p.blad) : 'odczyt ' + (p.odczyt ? ago(p.odczyt) : '—')) : 'nie znaleziony', p.jest && !p.blad ? 'ok' : 'wa')}
    </div>
    <p class="mu" style="font-size:12.5px;margin:0">Companion i przekaźnik są wpięte w serwer. Dowódca zalogowany na serwerze bazy (laptop, tablet, telefon w sieci wozu) korzysta z companiona przez ten most — bez kabla i bez Bluetooth. Przekaźnik serwer pyta co 30 s.</p>`;
}
function slyszyCard() {
  const p = ((S.most || {}).rpt) || {}, L = p.slyszy || [], od = p.odczyt || 0;
  const wiek = (w) => { const x = w + Math.max(0, Math.round(Date.now() / 1000 - od)); return x < 90 ? x + ' s temu' : x < 5400 ? Math.round(x / 60) + ' min temu' : Math.round(x / 3600) + ' h temu'; };
  const kl = (snr) => (snr >= 0 ? 'ok' : snr >= -8 ? 'wa' : 'bad');
  const ns = (p.sasiedzi || '').split('\n').map((l) => l.trim().split(':')).filter((a) => a.length >= 3);
  return `<div class="cap"><span>Kogo słyszy przekaźnik</span><span>${od ? 'odczyt ' + ago(od) : ''}</span></div>
    ${p.blad ? `<p style="margin:8px 0;color:var(--wa)">${esc(p.blad)}</p>` : ''}
    <table><tr><th>Radio</th><th>Nr</th><th>SNR</th><th>RSSI</th><th>Ostatnio</th><th>Pakiety</th></tr>
    ${L.slice().sort((a, b) => a.wiek - b.wiek).map((h) => `<tr><td><b>${esc(h.nr === 0 ? 'Baza (companion)' + (/^nr /.test(h.nazwa) ? '' : ' · ' + h.nazwa) : h.nazwa.replace(/^nr /, 'Radio nr '))}${h.klucz ? ' <span class="mu" style="font-weight:400">' + esc(h.klucz) + '</span>' : ''}</b></td><td>${h.nr == null ? '—' : h.nr === 0 ? '0 · dowódca' : h.nr}</td><td><b style="color:var(--${kl(h.snr)})">${h.snr.toLocaleString('pl-PL')} dB</b></td><td>${h.rssi} dBm</td><td>${wiek(h.wiek)}</td><td>${h.ile}</td></tr>`).join('') || '<tr><td colspan="6" class="mu">Przekaźnik nie słyszał jeszcze bezpośrednio żadnego radia z kanału akcji (lista zeruje się po restarcie przekaźnika).</td></tr>'}</table>
    ${ns.length ? `<div class="cap" style="margin-top:14px"><span>Sąsiednie przekaźniki</span></div><table><tr><th>Przekaźnik (początek klucza)</th><th>SNR</th><th>Ostatnio</th></tr>${ns.map((a) => `<tr><td><b>${esc(a[0])}</b></td><td>${(+a[2] / 4).toLocaleString('pl-PL')} dB</td><td>${wiek(+a[1] || 0)}</td></tr>`).join('')}</table>` : ''}
    <p class="mu" style="font-size:12.5px;margin:10px 0 0">Lista pokazuje radia, których pakiet z kanału akcji albo ogłoszenie (advert) doszły do przekaźnika bez pośredników — z siłą sygnału zmierzoną przez przekaźnik.${p.diag ? ' Liczniki przekaźnika: ' + esc(p.diag) + '.' : ''}</p>`;
}

/* dziennik wgrywania firmware: kroki każdej próby z czasem i wynikiem (mesarctl radio-wgraj → radia-wgrywanie.jsonl) */
function fwLogCard() {
  const L = S.radia_log || [], by = new Map();
  for (const w of L) { if (!by.has(w.proba)) by.set(w.proba, []); by.get(w.proba).push(w); }
  const hm = (t) => new Date(t * 1000).toLocaleTimeString('pl-PL'), day = (t) => new Date(t * 1000).toLocaleDateString('pl-PL', { day: 'numeric', month: 'numeric' });
  const one = (ws) => { const end = ws.find((w) => w.krok === 'koniec'), ok = end ? end.ok : null, f = ws[0];
    if (f.krok === 'nowe firmware') return `<div class="fwl"><div class="fwr" style="padding-left:0"><span class="mu">${day(f.t)} ${hm(f.t).slice(0, 5)}</span><span class="wa">★</span><b>nowe firmware</b><span>${esc(f.tekst)}</span></div></div>`;
    return `<details class="fwl" ${ws === last ? 'open' : ''}><summary><span class="st ${ok === true ? 'ok' : ok === false ? 'bad' : 'wa'}"><i></i>${ok === true ? 'wgrane' : ok === false ? 'nie wgrane' : 'w toku'}</span> <b>${f.rola === 'rpt' ? 'przekaźnik' : 'companion'}</b> <span class="mu">· radio …${esc((f.sn || '').slice(-8))} · ${day(f.t)} ${hm(f.t)} · ${f.kto === 'runner' ? 'z GitHub' : 'z panelu'}</span></summary>
      ${ws.map((w) => `<div class="fwr"><span class="mu">${hm(w.t)}</span><span class="${w.ok === true ? 'ok' : w.ok === false ? 'bad' : 'mu'}">${w.ok === true ? '✓' : w.ok === false ? '✕' : '·'}</span><b>${esc(w.krok)}</b><span>${esc(w.tekst)}</span></div>`).join('')}</details>`; };
  const groups = [...by.values()], last = groups[groups.length - 1];
  return `<div class="cap"><span>Dziennik wgrywania firmware</span><span>${groups.length ? 'prób: ' + groups.length : ''}</span></div>`
    + (groups.slice().reverse().map(one).join('') || '<p class="mu" style="margin:8px 0">Jeszcze nic nie wgrywano. Każda próba zapisze tu kroki: pobranie pliku, przełączenie radia w tryb wgrywania, kopiowanie, restart i sprawdzenie radia.</p>');
}

/* Mapy offline (17.12.2026): spis z ostatniej kopii (zadanie „mapy”, narzedzia/mapy.py --spis) + licznik usługi kafle */
const mb = (b) => (b == null ? '—' : b >= 1e9 ? gb(b) : (b / 1e6).toFixed(b > 1e8 ? 0 : 1) + ' MB');
function mapyStan(w) {
  if (w.r2_pliki == null) return w.pliki ? '<span class="st ok"><i></i>na dysku</span>' : '<span class="st off"><i></i>brak</span>';
  if (!w.pliki) return '<span class="st bad"><i></i>nie pobrane</span>';
  const brak = w.r2_pliki - w.pliki;
  return brak > 0 ? `<span class="st wa"><i></i>brakuje ${brak} z ${w.r2_pliki} plików</span>` : '<span class="st ok"><i></i>kompletna (jak w R2)</span>';
}
function mapyView() {
  const sp = S.mapy_spis || {}, W = sp.warstwy || [], k = S.kafle, o = sp.ostatnia_kopia;
  const woj = W.filter((w) => w.woj && w.woj.length);
  return `<h1>Mapy offline</h1>
  <div class="card"><div class="kv">
    <div>Razem na dysku</div><div><b>${S.mapy ? gb(S.mapy) : 'pusto'}</b>${W.length ? ` · ${W.length} warstw · ${W.reduce((a, w) => a + w.pliki, 0).toLocaleString('pl-PL')} plików` : ''}</div>
    <div>Ostatnia kopia</div><div>${o ? `${esc(o.kiedy)} — z R2 pobrane ${o.pobrane} plików, błędy ${o.bledy}` : 'jeszcze nie było'}${sp.kiedy ? ` · spis z ${esc(sp.kiedy)}` : ''}</div>
    <div>Źródła</div><div>R2 (mesar-tiles) i Dysk Google (ortofotomapa) — kopia, oryginały zostają; nowe pliki co niedzielę w nocy (zadanie „mapy”)</div>
    <div>Usługa kafli</div><div>${k ? `działa — z dysku ${k.local}, z internetu ${k.remote}, brak ${k.miss}${k.netDown ? ' · <span class="st wa"><i></i>bez internetu</span>' : ''}` : '<span class="st bad"><i></i>nie odpowiada</span>'}</div>
  </div></div>
  <div class="card"><div class="cap"><span>Warstwy</span><span class="mu">wersja = data zbudowania (ze spisu warstwy) albo najnowszego pliku</span></div>
  <table><tr><th>Warstwa</th><th>Źródło</th><th>Pliki</th><th>Rozmiar</th><th>Wersja</th><th>Stan</th></tr>${W.map((w) => `<tr><td><b>${esc(w.nazwa)}</b><div class="mu" style="font-size:12px">${esc(w.id)}${w.strefy ? ' · ' + w.strefy.map((z) => esc(`${z.nazwa} z${z.zmax}`)).join(', ') : w.zmax ? ' · do z' + w.zmax : ''}</div></td><td>${esc(w.zrodlo)}</td><td>${w.pliki.toLocaleString('pl-PL')}</td><td>${mb(w.bajty)}</td><td>${esc(w.wersja || w.zmieniono || '—')}</td><td>${mapyStan(w)}</td></tr>`).join('') || '<tr><td colspan="6" class="mu">spis pojawi się po pierwszej kopii map</td></tr>'}</table></div>
  ${woj.map((w) => `<div class="card"><div class="cap"><span>${esc(w.nazwa)} — województwa</span><span class="mu">${w.woj.filter((x) => x.komplet).length} z ${w.woj.length} na dysku</span></div>
  <table><tr><th>Województwo</th><th>Zbudowane</th><th>Rozmiar</th><th>Na dysku</th></tr>${w.woj.map((x) => `<tr><td>${esc(x.nazwa)} <span class="mu">${esc(x.kod)}</span></td><td>${esc(x.zbudowane || '—')}</td><td>${mb(x.bajty)}</td><td>${x.komplet == null ? '—' : x.komplet ? '<span class="st ok"><i></i>tak</span>' : '<span class="st bad"><i></i>nie</span>'}</td></tr>`).join('')}</table></div>`).join('')}`;
}

const V = {
  'Przegląd': () => `<h1>Przegląd</h1>${askCard()}${tiles()}<div class="cols"><div class="card"><div class="cap"><span>Usługi</span><span>wersja ${esc((S.wersja.sha || '—').slice(0, 7))} · ${esc(S.wersja.kiedy || '')}</span></div>${svcTable(false)}</div><div class="card"><div class="cap"><span>Urządzenia USB</span></div>${devCard()}</div></div>`,
  'Usługi': () => `<h1>Usługi</h1><div class="card">${svcTable(true)}</div><div class="card"><div class="cap"><span>Logi: ${esc(logU)}</span><span><button class="btn sm" data-log="${esc(logU)}">Odśwież</button></span></div><pre class="log" id="logBox">Wybierz „Logi” przy usłudze.</pre></div>`,
  'LoRa': () => `<h1>LoRa</h1><div class="card">${mostCard()}</div><div class="card">${radiaCard()}</div><div class="card">${slyszyCard()}</div><div class="card">${fwLogCard()}</div>`,
  'Odbiornik Remote ID': () => ridView(),
  'Urządzenia': () => `<h1>Urządzenia</h1><div class="card">${devCard()}<p class="mu" style="font-size:12.5px;margin:10px 0 0">Radia LoRa (companion, przekaźnik) mają własną zakładkę <b>LoRa</b>, a odbiornik dronów — <b>Odbiornik Remote ID</b>.</p></div><div class="card"><div class="cap"><span>Wszystko na USB</span></div><pre class="log">${esc(S.usb.join('\n') || 'brak')}</pre></div>`,
  'Mapy offline': () => mapyView(),
  'Ekrany TV': () => `<h1>Ekrany TV</h1>${nowyEkran ? `<div class="card ask"><div class="cap"><span>Adres dla ekranu ${esc(nowyEkran.nazwa)}</span><span>pokazany tylko raz — wpisz go w konfigurację Raspberry Pi</span></div><pre class="log" style="font-size:15px">${esc(tvUrl(nowyEkran.klucz))}</pre></div>` : ''}
    <div class="card"><div class="cap"><span>Ekrany z dostępem</span><span><button class="btn sm acc" id="ekranAdd">Dodaj ekran</button></span></div>
    <table><tr><th>Nazwa</th><th>Dodany</th><th></th></tr>${S.ekrany.map((e) => `<tr><td><b>${esc(e.nazwa)}</b></td><td class="mu">${esc(e.kiedy)}</td><td><div class="acts"><button class="btn sm bad" data-ekdel="${esc(e.nazwa)}">Odbierz dostęp</button></div></td></tr>`).join('') || '<tr><td colspan="3" class="mu">brak — dodaj ekran dla każdego Raspberry Pi przy telewizorze</td></tr>'}</table>
    <div class="mu" style="font-size:12.5px">Ekran z kluczem widzi tylko widok ekranu (bez danych osobowych), bez logowania. Klucz działa do odebrania dostępu.</div></div>`,
  'Sieć i łącza': () => { const n = S.siec; return `<h1>Sieć i łącza</h1><div class="card"><div class="kv"><div>Adresy serwera</div><div>${esc((n.adresy || []).join(', '))}</div><div>Brama (router wozu)</div><div>${esc(n.brama || '?')} przez ${esc(n.interfejs || '?')}</div><div>Internet</div><div>${n.internet_ms != null ? n.internet_ms + ' ms do 1.1.1.1' : 'brak'}</div><div>HTTPS w sieci wozu</div><div>${S.tls ? 'https://' + esc(S.tls) : 'nie ustawiony (aplikacja tylko po http)'}</div><div>Tunel zdalny</div><div>${S.tunel ? 'ustawiony — baza.mesar.pl' : 'nie ustawiony'}</div></div></div>`; },
  'Kopie i aktualizacje': () => `<h1>Kopie i aktualizacje</h1><div class="card"><div class="cap"><span>Wersja</span></div><div class="kv"><div>Wdrożona</div><div>${esc((S.wersja.sha || '—').slice(0, 7))} · ${esc(S.wersja.kiedy || '')}</div><div>Restart systemu</div><div>${S.restart_wymagany ? 'wymagany po aktualizacji' : 'niepotrzebny'}</div></div></div><div class="card"><div class="cap"><span>Kopie (ostatnie 7)</span><span><button class="btn sm" id="kopiaBtn">Zrób kopię teraz</button></span></div><table><tr><th>Plik</th><th>Rozmiar</th></tr>${S.kopie.map((k) => `<tr><td>${esc(k.plik)}</td><td>${Math.round(k.rozmiar / 1024)} kB</td></tr>`).join('') || '<tr><td colspan="2" class="mu">brak</td></tr>'}</table></div>`,
  'Zdalne zarządzanie': () => `<h1>Zdalne zarządzanie</h1>${askCard()}<div class="card"><div class="cap"><span>Połączenia</span></div><table><tr><th>Kanał</th><th>Stan</th><th>Do czego</th></tr>
    <tr><td><b>Runner GitHub</b></td><td>${S.runner.zainstalowany ? st(S.runner.stan === 'active' ? 'dziala' : S.runner.stan) : '<span class="st off"><i></i>nie zainstalowany</span>'}</td><td class="mu">zadania „Serwer bazy”: stan, logi, wdrożenia, kopie</td></tr>
    <tr><td><b>Konta z mesar.pl</b></td><td>${S.konta.ok ? `<span class="st ${Date.now() / 1000 - S.konta.ok < 900 ? 'ok' : 'wa'}"><i></i>${S.konta.konta} kont · ${ago(S.konta.ok)}</span>` : `<span class="st ${S.konta.token ? 'wa' : 'off'}"><i></i>${S.konta.token ? esc(S.konta.blad || 'czekam na pierwszą synchronizację') : 'nie ustawione'}</span>`}</td><td class="mu">logowanie do aplikacji w wozie bez internetu (kopia co 5 min)</td></tr>
    <tr><td><b>Tunel Cloudflare</b></td><td>${S.tunel ? st((S.uslugi.find((u) => u.nazwa === 'cloudflared') || {}).stan || 'brak') : '<span class="st off"><i></i>nie ustawiony</span>'}</td><td class="mu">ten panel z internetu: baza.mesar.pl</td></tr></table></div>
    <div class="card"><div class="cap"><span>Historia próśb</span></div><div id="hist" class="mu">…</div></div>
    <div class="card"><div class="cap"><span>Zabezpieczenia</span></div><ul class="pts"><li>Runner wykonuje tylko polecenia mesarctl z listy, jako osobny użytkownik.</li><li>Wdrożenie, cofnięcie, aktualizacja i restart komputera czekają na „Zatwierdź” tutaj.</li><li>W trybie akcji zdalne zmiany są odrzucane od razu.</li><li>Hasła i tokeny leżą tylko na serwerze (/opt/mesar/sekrety), nie w repo.</li></ul></div>`,
  'Dziennik': () => `<h1>Dziennik</h1><div class="card"><pre class="log" id="dzBox">…</pre></div>`,
};

function render() {
  nav(); header();
  if (view === 'Odbiornik Remote ID') { ridOpen(); return; }   // rid.js: własne odświeżanie, mapa zostaje
  $('#view').innerHTML = V[view] ? V[view]() : V['Przegląd']();
  if (view === 'Dziennik') api('dziennik').then((j) => ($('#dzBox').textContent = j.tekst || '(pusto)')).catch((e) => toast(e.message, 1));
  if (view === 'Zdalne zarządzanie') api('prosby').then((a) => ($('#hist').innerHTML = a.length ? '<table><tr><th>Kiedy</th><th>Co</th><th>Decyzja</th></tr>' + a.map((p) => `<tr><td>${new Date(p.czas * 1000).toLocaleString('pl-PL')}</td><td>${esc(p.opis)}</td><td>${esc({ tak: 'zatwierdzone', nie: 'odrzucone', czas: 'bez odpowiedzi' }[p.decyzja] || 'czeka')}</td></tr>`).join('') + '</table>' : 'brak')).catch(() => {});
  if (view === 'Usługi' && showLog.pending) showLog(logU);
}

async function showLog(u) {
  logU = u; showLog.pending = true;
  if (view !== 'Usługi') { view = 'Usługi'; location.hash = view; render(); return; }
  showLog.pending = false;
  const box = $('#logBox'); if (!box) return;
  box.textContent = 'Ładuję logi ' + u + '…';
  try { const j = await api('logi?u=' + encodeURIComponent(u) + '&n=400'); box.textContent = j.tekst || '(pusto)'; box.scrollTop = box.scrollHeight; } catch (e) { box.textContent = e.message; }
}

/* Odświeżanie stanu. W czasie wdrożenia usługi serwera i tunel restartują się na kilkanaście sekund (HTTP 502 / 530) — to nie jest błąd,
   więc komunikat pojawia się dopiero po trzech nieudanych próbach z rzędu. Po wdrożeniu nowej wersji panel sam się przeładowuje. */
let loadFail = 0, sha0 = null;
async function load() {
  try {
    S = await api('stan');
    if (loadFail >= 3) toast('Serwer znów odpowiada');
    loadFail = 0;
    const sha = (S.wersja || {}).sha || '';
    if (sha0 && sha && sha !== sha0 && !document.querySelector('#view .busy')) { location.reload(); return; }   // nowa wersja panelu po wdrożeniu
    sha0 = sha0 || sha;
    if (!document.querySelector('#view .busy')) render();
  } catch (e) {
    loadFail++;
    const chwilowe = /HTTP (502|503|504|52\d|530)|Failed to fetch|NetworkError|Load failed/i.test(e.message);
    if (!chwilowe && loadFail === 1) toast('Brak danych z serwera: ' + e.message, 1);
    else if (loadFail === 3 || (loadFail > 3 && loadFail % 12 === 0)) toast(chwilowe ? 'Serwer chwilowo nie odpowiada (aktualizacja albo restart usług) — ponawiam' : 'Brak danych z serwera: ' + e.message, 1);
  }
}

document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('button'); if (!b) return;
  try {
    if (b.dataset.v) { view = b.dataset.v; location.hash = view; render(); }
    else if (b.dataset.log) { await showLog(b.dataset.log); }
    else if (b.id === 'fwCheck') { b.disabled = true; b.textContent = 'Sprawdzam…'; await api('fw-sprawdz', {}); toast('Sprawdzone'); load(); }
    else if (b.id === 'radiaRead') { b.disabled = true; b.textContent = 'Czytam…'; await api('radia', {}); toast('Radia odczytane'); load(); }
    else if (b.dataset.fw) { const co = b.dataset.fw === 'rpt' ? 'przekaźnika' : 'companiona'; if (!confirm(`Wgrać firmware ${co} MeSAR na radio ${b.dataset.sn}? Radio zrestartuje się; ustawienia zapisane w radiu zostają.`)) return; b.disabled = true; b.textContent = 'Wgrywam…'; toast('Wgrywanie trwa ok. minuty — nie odłączaj radia'); await api('radio-wgraj', { rola: b.dataset.fw, sn: b.dataset.sn }); toast('Firmware wgrane, radio odpowiada'); load(); }
    else if (b.dataset.ru) {
      const co = b.dataset.ru, body = { sn: b.dataset.sn, co };
      if (co === 'nazwa') { const n = prompt('Nowa nazwa radia (do 31 znaków):', b.dataset.n || ''); if (n == null || !n.trim()) return; body.wartosc = n.trim(); }
      if (co === 'restart' && !confirm(`Zrestartować radio ${b.dataset.n || b.dataset.sn}? Przez kilka sekund nie będzie nadawać ani odbierać.`)) return;
      const txt = b.textContent; b.disabled = true; b.textContent = co === 'discovery' ? 'Szukam (10 s)…' : 'Wysyłam…';
      try { const j = await api('radio-ust', body); toast(j.wynik || 'Zrobione'); } finally { b.disabled = false; b.textContent = txt; }
      load();
    }
    else if (b.dataset.rs) { if (!confirm(`Zrestartować usługę ${b.dataset.rs}?`)) return; b.disabled = true; await api('restart', { u: b.dataset.rs }); toast('Zrestartowano ' + b.dataset.rs); load(); }
    else if (b.dataset.dec) { b.disabled = true; await api('decyzja', { id: b.dataset.dec, tak: b.dataset.tak === '1' }); toast(b.dataset.tak === '1' ? 'Zatwierdzone — zadanie rusza' : 'Odrzucone'); load(); }
    else if (b.id === 'akcjaBtn') { const on = !S.akcja; if (!confirm(on ? 'Włączyć tryb akcji? Zdalne wdrożenia i restarty będą odrzucane.' : 'Wyłączyć tryb akcji?')) return; await api('akcja', { on }); load(); }
    else if (b.id === 'ekranAdd') { const n = (prompt('Nazwa ekranu (np. tv2, tv3-zewnatrz):') || '').trim().toLowerCase(); if (!n) return; nowyEkran = await api('ekran', { nazwa: n }); await load(); }
    else if (b.dataset.ekdel) { if (!confirm(`Odebrać dostęp ekranowi ${b.dataset.ekdel}? Telewizor przestanie pokazywać MeSAR.`)) return; await api('ekran-usun', { nazwa: b.dataset.ekdel }); nowyEkran = null; toast('Dostęp odebrany'); load(); }
    else if (b.id === 'kopiaBtn') { b.disabled = true; b.textContent = 'Robię kopię…'; await api('kopia', {}); toast('Kopia zrobiona'); load(); }
  } catch (e) { toast(e.message, 1); b.disabled = false; }
});

window.addEventListener('hashchange', () => { const v = decodeURIComponent(location.hash.slice(1)) || 'Przegląd'; if (v !== view && V[v]) { view = v; if (S) render(); } });
view = decodeURIComponent(location.hash.slice(1)) || 'Przegląd';
load();
setInterval(() => { if (view !== 'Usługi' && view !== 'Dziennik') load(); else api('stan').then((j) => { S = j; nav(); header(); }).catch(() => {}); }, 5000);
