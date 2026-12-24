// Widok panelu serwera bazy: schemat bazy z lewej, szczegóły wybranego elementu z prawej (makieta K4, 22.12.2026).
// Dane i czynności są w panel.js, zakładka dronów w rid.js. Tu: elementy schematu, linie i treść szczegółów.
'use strict';
const W = 1240, H = 790;     // pole schematu; skaluje się do okna
const KOL = { ok: '#46C37B', wa: '#F5A524', bad: '#FF6B6F', off: '#8F949B', ask: '#FFD400' };
/* stare adresy zakładek (linki z aplikacji, zakładki przeglądarki) */
const ALIAS = { 'Ekrany TV': 'Ekrany', 'LoRa': 'Przekaźnik', 'Urządzenia': 'Serwer', 'Mapy offline': 'Mapy', 'Sieć i łącza': 'Internet', 'Kopie i aktualizacje': 'Kopia zapasowa', 'Zdalne zarządzanie': 'Aktualizacje' };
const ik = (k, c, s = 30) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;
const wiekS = (s) => (s < 90 ? Math.round(s) + ' s temu' : s < 5400 ? Math.round(s / 60) + ' min temu' : s < 172800 ? Math.round(s / 3600) + ' h temu' : Math.round(s / 86400) + ' dni temu');
const sygnal = (snr) => (snr >= 5 ? ['ok', 'bardzo dobry'] : snr >= 0 ? ['ok', 'dobry'] : snr >= -8 ? ['wa', 'słaby'] : ['bad', 'bardzo słaby']);
const liczba = (t) => String(t).replace(/(\d)\.(\d)/g, '$1,$2');
const db = (x) => (x > 0 ? '+' : '') + x.toLocaleString('pl-PL', { maximumFractionDigits: 1 }).replace('-', '−') + ' dB';
const most = () => S.most || {};
const radio = (rola) => ((S.radia || {}).radia || []).find((r) => r.rola === rola);
const usl = (n) => (S.uslugi.find((u) => u.nazwa === n) || {}).stan;
const uslZle = () => S.uslugi.filter((u) => u.stan !== 'dziala' && u.stan !== 'uruchamia');

/* kogo słyszy przekaźnik: radia z kanału akcji i adverty, potem sąsiednie przekaźniki */
function wZasiegu() {
  const p = most().rpt || {}, lag = Math.max(0, Date.now() / 1000 - (p.odczyt || 0));
  const r = (p.slyszy || []).map((h) => ({ n: h.nr === 0 ? 'Companion bazy' : h.nazwa.replace(/^nr /, 'Radio nr '), nr: h.nr, kl: h.klucz, snr: h.snr, rssi: h.rssi, ile: h.ile, w: h.wiek + lag, baza: h.nr === 0, ic: 'man' }));
  const s = (p.sasiedzi || '').split('\n').map((l) => l.trim().split(':')).filter((a) => a.length >= 3).map((a) => ({ n: a[0], nr: null, kl: '', snr: +a[2] / 4, rssi: null, w: (+a[1] || 0) + lag, obcy: true, ic: 'radio' }));
  return [...r.sort((a, b) => a.w - b.w), ...s.sort((a, b) => a.w - b.w)];
}

/* mapy: zwykłe nazwy i obszar tam, gdzie jest znany */
const MAPA = { osmv: ['Drogi i ulice', 'cała Polska'], 'tiles/bdot': ['Lasy, wody, budynki'], 'tiles/nmt': ['Wysokość terenu i cieniowanie'], osm: ['Adresy, nazwy i obiekty'], trasy: ['Trasy dojazdu', 'cała Polska'], 'tiles/orto': ['Zdjęcia lotnicze'], 'tiles/topo': ['Mapa topograficzna'], 'tiles/mapa': ['Mapa miasta (obrazkowa)'], teren: ['Trudność i zagrożenia terenu'], 'tiles/doly': ['Doły i jary'], nmt5: ['Teren dla drona co 5 m'], nmt1: ['Teren co 1 m', 'powiat bielski z górami'], 'tiles/cop': ['Wysokość zapasowa'] };
const mapaBrak = (w) => (!w.pliki ? 'brak' : w.r2_pliki != null && w.r2_pliki > w.pliki ? `brakuje ${w.r2_pliki - w.pliki} plików` : (w.woj || []).some((x) => x.komplet === false) ? 'brakuje województw' : '');
const mapaObszar = (w) => ((w.woj || []).length ? (w.woj.length >= 16 && w.woj.every((x) => x.komplet !== false) ? 'cała Polska' : `${w.woj.filter((x) => x.komplet !== false).length} województw`) : (MAPA[w.id] || [])[1] || (w.strefy || []).map((z) => z.nazwa).filter(Boolean).slice(0, 2).join(', ') || mb(w.bajty));
const WOJ = [['32', 'Zachodnio-pomorskie', 1, 1], ['22', 'Pomorskie', 2, 1], ['28', 'Warmińsko-mazurskie', 4, 1], ['20', 'Podlaskie', 5, 1], ['08', 'Lubuskie', 1, 2], ['30', 'Wielko\u00adpolskie', 2, 2], ['04', 'Kujawsko-pomorskie', 3, 2], ['14', 'Mazowieckie', 4, 2], ['02', 'Dolno\u00adśląskie', 1, 3], ['16', 'Opolskie', 2, 3], ['10', 'Łódzkie', 3, 3], ['26', 'Święto\u00adkrzyskie', 4, 3], ['06', 'Lubelskie', 5, 3], ['24', 'Śląskie', 2, 4], ['12', 'Mało\u00adpolskie', 4, 4], ['18', 'Pod\u00adkarpackie', 5, 4]];

const tvZyje = (e) => e.temu != null && e.temu < 20;
const MALY_WIDOK = { radar: 'radar', qr: 'kod QR', off: 'wygaszony' };
const wifiS = (r) => (r >= -60 ? 'bardzo dobry' : r >= -70 ? 'dobry' : r >= -80 ? 'słaby' : 'bardzo słaby');
const TV_WIDOK = { mapa: 'mapa', tablica: 'tablica zespołów', podzial: 'mapa i zespoły', drony: 'drony', pogoda: 'pogoda i zmrok', auto: 'widoki na zmianę' };
/* ---------- elementy schematu: v = widok szczegółów, c = stan ---------- */
function elementy() {
  const m = most(), p = m.rpt || {}, c = m.companion || {}, r = m.rid || {}, g = gpsBazy(), n = S.siec || {}, w = (S.mapy_spis || {}).warstwy || [], zle = uslZle(), pros = (S.prosby || []).length, k = S.kopie || [];
  const brakM = w.filter(mapaBrak), kd = k.length ? (k[k.length - 1].plik.match(/(\d{4})-?(\d\d)-?(\d\d)[_T-]?(\d\d)?-?:?(\d\d)?/) || []) : [];
  return {
    rpt: { v: 'Przekaźnik', ic: 'radio', n: 'Przekaźnik', c: !S.most ? 'bad' : !p.jest ? 'bad' : p.blad ? 'wa' : 'ok', s: !S.most ? 'usługa radiowa nie działa' : !p.jest ? 'niepodłączony' : p.blad ? 'nie odpowiada' : g.t },
    rid: { v: RIDV, ic: 'dron', n: 'Odbiornik dronów', c: r.jest ? 'ok' : 'off', s: r.jest ? (r.n ? `w powietrzu: ${r.n}` : 'nic nie leci') : 'niepodłączony' },
    comp: { v: 'Companion', ic: 'radio', n: 'Companion', c: c.jest ? 'ok' : c.wstrzymany ? 'wa' : 'bad', s: c.jest ? 'radio dowódcy' : c.wstrzymany ? 'wgrywanie firmware' : 'niepodłączony' },
    srv: { v: 'Serwer', ic: 'srv', n: 'Serwer', c: zle.length ? 'bad' : 'ok', s: zle.length ? `nie działa: ${zle.map((u) => u.nazwa).join(', ')}` : `${S.uslugi.length} usług działa` },
    net: { v: 'Internet', ic: 'net', n: 'Internet', c: n.internet_ms == null ? 'bad' : n.internet_ms > 400 ? 'wa' : 'ok', s: n.internet_ms == null ? 'brak' : `${n.internet_ms} ms` },
    akt: { v: 'Aktualizacje', ic: 'up', n: pros ? 'Czeka na zgodę' : 'Aktualizacje', c: pros ? 'ask' : 'ok', s: pros ? S.prosby[0].opis : `wersja ${(S.wersja.sha || '—').slice(0, 7)}` },
    dow: { v: 'Urządzenia dowódcy', ic: 'tab', n: 'Dowódca', c: c.klienci ? 'ok' : 'off', s: c.klienci ? `połączone urządzenia: ${c.klienci}` : 'nikt nie jest połączony' },
    map: { v: 'Mapy', ic: 'map', n: 'Mapy', c: !w.length ? 'off' : brakM.length ? 'wa' : 'ok', s: !w.length ? 'brak spisu map' : brakM.length ? `niekompletne: ${brakM.length} z ${w.length}` : 'komplet, bez internetu' },
    tv: { v: 'Ekrany', ic: 'tv', n: 'Ekrany', c: S.ekrany.some(tvZyje) ? 'ok' : 'off', s: S.ekrany.length ? (S.ekrany.some(tvZyje) ? `działa ${S.ekrany.filter(tvZyje).length} z ${S.ekrany.length}` : `wyłączone (${S.ekrany.length})`) : 'brak' },
    kop: { v: 'Kopia zapasowa', ic: 'save', n: 'Kopia zapasowa', c: k.length ? 'ok' : 'wa', s: kd[3] ? `ostatnia ${+kd[3]}.${kd[2]}${kd[5] ? ` ${kd[4]}:${kd[5]}` : ''}` : k.length ? `zapisane: ${k.length}` : 'jeszcze nie było' },
  };
}
const POZ = { rpt: [330, 26, 250], rid: [622, 26, 250], comp: [326, 330, 226], srv: [564, 330, 226], net: [990, 10, 246], akt: [990, 174, 246], dow: [990, 334, 246], map: [330, 678, 236], tv: [596, 678, 190], kop: [816, 678, 230] };

function schemat() {
  const E = elementy(), z = wZasiegu().filter((x) => !x.baza), lew = z.slice(0, z.length > 7 ? 6 : 7), wys = 74;
  const el = (e, x, y, w) => `<button class="nd ${e.c}${e.v === view ? ' on' : ''}" data-v="${esc(e.v)}" title="${esc(e.n)}: ${esc(e.s)}" style="left:${x}px;top:${y}px;width:${w}px">${ik(e.ic, KOL[e.c])}<span><b>${esc(e.n)}</b><i>${esc(e.s)}</i></span></button>`;
  const ln = (d, c) => `<path d="${d}" fill="none" stroke="${c === 'off' ? '#5B626C' : KOL[c]}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" ${c === 'ok' || c === 'ask' ? '' : 'stroke-dasharray="2 12"'}/>`;
  const L = lew.map((x, i) => { const y = 47 + i * 92; return ln(`M250 ${y}C300 ${y} 290 63 330 63`, x.w > 1800 ? 'off' : sygnal(x.snr)[0]); }).reverse().join('')
    + ln('M450 100V288', E.rpt.c) + ln('M742 100V288', E.rid.c) + ln('M940 370H965', 'ok') + ln('M965 47V370', E.net.c) + ln('M965 47H990', E.net.c) + ln('M965 211H990', E.akt.c) + ln('M965 370H990', E.dow.c)
    + ln('M614 572V642M448 642H931', 'ok') + ln('M448 642V678', E.map.c) + ln('M691 642V678', E.tv.c) + ln('M931 642V678', E.kop.c);
  const auto = '<path d="M300 310a22 22 0 0 1 22-22h470c30 0 52 10 70 34l62 86c10 14 16 26 16 44v96a22 22 0 0 1-22 22H322a22 22 0 0 1-22-22z" fill="#12151A" stroke="#5B626C" stroke-width="4"/><path d="M810 316h16c16 0 28 6 38 20l48 68H810z" fill="#1D232B" stroke="#5B626C" stroke-width="3"/><circle cx="420" cy="572" r="44" fill="#0C0E11" stroke="#5B626C" stroke-width="8"/><circle cx="808" cy="572" r="44" fill="#0C0E11" stroke="#5B626C" stroke-width="8"/>';
  const g = gpsBazy();
  return `<svg class="linie" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${L}${auto}</svg>
    <div class="grp">W zasięgu radia</div>${lew.map((x, i) => el({ v: 'Przekaźnik', ic: x.ic, n: x.n, c: x.w > 1800 ? 'off' : sygnal(x.snr)[0], s: x.w > 1800 ? wiekS(x.w) : `sygnał ${sygnal(x.snr)[1]}` }, 20, 10 + i * 92, 230)).join('').replace(/ on"/g, '"')}
    ${z.length > lew.length ? `<button class="nd off" data-v="Przekaźnik" style="left:20px;top:${10 + lew.length * 92}px;width:230px">${ik('radio', KOL.off)}<span><b>Jeszcze ${z.length - lew.length}</b><i>cała lista w szczegółach</i></span></button>` : ''}
    ${z.length ? '' : `<div class="pusto" style="left:20px;top:22px;width:230px">${E.rpt.c === 'bad' ? 'Bez przekaźnika nie wiadomo, kto jest w zasięgu.' : 'Przekaźnik nie słyszy teraz żadnego radia w terenie.'}</div>`}
    <div class="grp">Na dachu</div>${['rpt', 'rid'].map((k) => el(E[k], ...POZ[k])).join('')}<div class="grp">W bazie</div>${['comp', 'srv'].map((k) => el(E[k], ...POZ[k])).join('')}
    <div class="nap" style="left:326px;top:432px;width:580px"><b>Baza</b> <span>${esc(g.k === 'ok' || g.k === 'wa' ? g.sm : 'pozycja nieznana')}</span></div>
    <div class="grp">Przez internet</div>${['net', 'akt', 'dow'].map((k) => el(E[k], ...POZ[k])).join('')}<div class="grp">Na serwerze</div>${['map', 'tv', 'kop'].map((k) => el(E[k], ...POZ[k])).join('')}`;
}
function skaluj() {
  const o = $('#sch'), i = $('#schIn'); if (!o || !i || getComputedStyle(i).position === 'static') { if (i) i.style.transform = ''; return; }
  const s = Math.min(1.3, (o.clientWidth - 32) / W, (o.clientHeight - 76) / H);
  i.style.transform = `translate(${Math.max(16, (o.clientWidth - W * s) / 2)}px, ${Math.max(16, (o.clientHeight - 48 - H * s) / 2)}px) scale(${s})`;
}
window.addEventListener('resize', skaluj);

/* ---------- szczegóły ---------- */
const tyt = (t, o) => `<div class="tyt"><div><h1>${t}</h1>${o ? `<p>${o}</p>` : ''}</div><button class="btn sm wroc" data-v="Przegląd">← Schemat</button><button class="btn sm szer" id="szerBtn">${szeroko ? 'Pokaż schemat' : 'Na cały ekran'}</button></div>`;
const wr = (k, v, c) => (v == null || v === '' ? '' : `<div class="wr"><span>${k}</span><b class="${c || ''}">${v}</b></div>`);
const sek = (t, h) => `<div class="sek"><h2>${t}</h2>${h}</div>`;
const zwin = (k, t, h, open) => `<details class="zw" data-k="${k}" ${open ? 'open' : ''}><summary>${t}</summary>${h}</details>`;
const czas = (x) => (x >= 86400 ? Math.floor(x / 86400) + ' d ' + Math.floor((x % 86400) / 3600) + ' h' : x >= 3600 ? Math.floor(x / 3600) + ' h ' + Math.floor((x % 3600) / 60) + ' min' : x >= 60 ? Math.floor(x / 60) + ' min' : x + ' s');

function fwStan(r) {   // czy na serwerze jest nowsze firmware niż w radiu
  const FW = S.fw || { pliki: {}, wgrane: {} }, k = r.rola === 'przekaźnik' ? 'rpt' : r.rola === 'companion' ? 'companion' : '', F = k && FW.pliki[k];
  const cmp = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
  if (!F || r.vid !== '2e8a') return null;
  if (r.fw_mesar && cmp(F.wersja, r.fw_mesar) > 0) return { nowe: true, t: `jest nowsze: ${F.wersja}` };
  if (!r.fw_mesar) return { nowe: true, t: `na serwerze jest ${F.wersja}` };
  // decyduje tylko numer wersji: GitHub przy każdej budowie wysyła na nowo wszystkie pliki, także te bez zmian
  return cmp(F.wersja, r.fw_mesar) < 0 ? { nowe: false, t: `nowsze niż na serwerze (${F.wersja})` } : { nowe: false, t: 'aktualne' };
}
const fwBtn = (r, k, t, acc) => `<button class="btn ${acc ? 'acc' : ''}" data-fw="${k}" data-sn="${esc(r.sn)}">${t}</button>`;
/* zegar radia: w radiu jest UTC (tak działa MeshCore), pokazujemy czas polski; roznica = radio minus serwer z ostatniego odczytu */
const dataPl = (rozn, tz = 'Europe/Warsaw') => new Date((S.czas + rozn) * 1000).toLocaleString('pl-PL', { timeZone: tz, day: 'numeric', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
function zegarR(r) {
  const d = r.zegar_roznica; if (d == null) return wr('Data i godzina w radiu', r.blad ? '' : 'nie odczytano', 'wa');
  const ok = Math.abs(d) <= 60, ile = czas(Math.abs(d));
  return `<div class="wr"><span>Data i godzina w radiu<small>${ok ? 'zgodne z serwerem' : d < 0 ? `spóźnia się o ${ile}, naciśnij „Ustaw zegar”` : `spieszy się o ${ile}, naciśnij „Restart”`}</small></span><b class="${ok ? 'ok' : 'wa'}">${dataPl(ok ? 0 : d)}</b></div>`;
}
function radioV(rola) {
  const rpt = rola === 'przekaźnik', k = rpt ? 'rpt' : 'companion', r = radio(rola), L = most()[k] || {}, T = tyt(rpt ? 'Przekaźnik' : 'Companion', rpt ? 'Przekazuje ramki między radiami w terenie a bazą.' : 'Radio dowódcy. Korzystają z niego wszystkie jego urządzenia.');
  const czyt = '<button class="btn" id="radiaRead">Odczytaj teraz</button>', inne = ((S.radia || {}).radia || []).filter((x) => x.rola !== 'przekaźnik' && x.rola !== 'companion');
  const log = fwLogCard(k), FW = ((S.fw || {}).pliki || {})[k];
  const fw = zwin('fw' + k, 'Wgrywanie firmware', `<p class="mu">Na serwerze: ${FW ? `MeSAR ${esc(FW.wersja)}, od ${new Date(FW.pobrano * 1000).toLocaleString('pl-PL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}` : 'brak pliku'}. Serwer sprawdza GitHub co pół godziny${(S.fw || {}).czas ? `, ostatnio ${ago(S.fw.czas)}` : ''}.${(S.fw || {}).blad ? ` <b class="bad">${esc(S.fw.blad)}</b>` : ''}</p><div class="cz"><button class="btn sm" id="fwCheck">Sprawdź teraz</button></div>${log}`, S.radia_log && S.radia_log.length && Date.now() / 1000 - S.radia_log[S.radia_log.length - 1].t < 600);
  const inn = inne.length ? sek('Inne radia na USB', inne.map((x) => `<div class="wr"><span>${esc(x.nazwa || x.uklad)}<small>${esc(x.uklad)} · nr ${esc(x.sn || x.dev)}${x.blad ? ' · ' + esc(x.blad) : ''}</small></span></div>${x.vid === '2e8a' && x.sn ? `<div class="cz">${fwBtn(x, 'rpt', 'Wgraj jako przekaźnik')}${fwBtn(x, 'companion', 'Wgraj jako companion')}</div>` : ''}`).join('')) : '';
  if (!r) return T + `<p class="duzy bad">Nie ma ${rpt ? 'przekaźnika' : 'companiona'} na USB.</p><p class="mu">Sprawdź kabel i zasilanie, potem kliknij „Odczytaj teraz”. Radio może być wpięte przez hub, w dowolne gniazdo.</p><div class="cz">${czyt}</div>${inn}${fw}`;
  const u = fwStan(r), t = r.stat || {}, g = gpsBazy(), zyje = rpt ? L.jest && !L.blad : L.jest;
  const nz = esc(r.nazwa || r.uklad), dane = [['Nazwa', nz], ['Częstotliwość', r.freq && liczba(esc(r.freq)) + ' MHz'], ['SF i pasmo', r.sf && `SF${esc(r.sf)}${r.bw ? `, ${liczba(esc(r.bw))} kHz` : ''}`, r.sf && r.sf !== '6' ? 'bad' : ''], ['Moc', r.moc && esc(String(r.moc).replace(/ ?dBm/, '')) + ' dBm'], ['MeshCore', esc(r.wersja || '')], ['Zegar w radiu (UTC)', r.zegar_roznica != null && dataPl(r.zegar_roznica, 'UTC')], ['Działa bez przerwy', t.uptime_secs != null && czas(t.uptime_secs)], ['Szum tła', t.noise_floor != null && t.noise_floor + ' dBm'], ['Ostatni pakiet', t.last_rssi != null && `${t.last_rssi} dBm, SNR ${liczba(t.last_snr)} dB`], ['Odebrane i wysłane', t.recv != null && `${t.recv} i ${t.sent}`], ['Błędy odbioru', t.recv_errors], ['Czas nadawania', t.tx_air_secs != null && czas(t.tx_air_secs)], ['Zasilanie', (r.bateria_mv || t.battery_mv) && ((r.bateria_mv || t.battery_mv) / 1000).toFixed(2).replace('.', ',') + ' V'], ['Układ', esc(r.uklad || '')], ['Numer seryjny', esc(r.sn || '')], ['Port', esc(r.dev || '')], ['Stan MeSAR', esc(r.sar || '')], ['Liczniki', esc(L.diag || '')]];
  const b = (co, n, k2 = '') => `<button class="btn ${k2}" data-ru="${co}" data-sn="${esc(r.sn)}" data-n="${esc(r.nazwa || '')}">${n}</button>`;
  return T + wr('Stan', r.blad ? esc(r.blad) : zyje ? 'działa' : L.wstrzymany ? 'wgrywanie firmware' : esc(L.blad || 'nie odpowiada'), r.blad || !zyje ? 'bad' : 'ok')
    + wr('Nazwa w sieci', nz) + zegarR(r)
    + (rpt ? wr('GPS bazy', esc(g.t.replace(/^GPS bazy:? ?/, '')), g.k === 'off' ? '' : g.k) + wr('Pozycja', g.k === 'ok' || g.k === 'wa' ? esc(g.sm) : '')
      : wr('Urządzenia dowódcy', String(L.klienci || 0), L.klienci ? 'ok' : '') + wr('Ostatnia ramka z radia', L.ostatnia_rx ? ago(L.ostatnia_rx) : 'jeszcze żadna') + wr('Ramki z radia i do radia', `${L.rx || 0} i ${L.tx || 0}`))
    + wr('Firmware', `${r.fw_mesar ? esc(r.fw_mesar) : 'bez MeSAR'}${u ? `, ${esc(u.t)}` : ''}`, u && u.nowe ? 'wa' : r.fw_mesar ? '' : 'bad')
    + `<div class="cz">${u && u.nowe ? fwBtn(r, k, 'Wgraj nowe firmware', 1) : ''}${!r.blad && r.sn ? b('advert', 'Wyślij advert') + (rpt ? b('discovery', 'Szukaj sąsiadów') : '') + b('nazwa', 'Zmień nazwę') + b('zegar', 'Ustaw zegar') : ''}${czyt}${!r.blad && r.sn ? b('restart', 'Restart', 'bad') : ''}</div>`
    + (rpt ? sek('W zasięgu radia', zasiegT(L)) : '')
    + zwin('dt' + k, 'Dane techniczne', dane.filter((x) => x[1]).map((x) => wr(...x)).join('') + (r.vid === '2e8a' && r.sn && !(u && u.nowe) ? `<div class="cz">${fwBtn(r, k, 'Wgraj firmware jeszcze raz')}</div>` : '')) + fw + inn;
}
function zasiegT(L) {
  const z = wZasiegu();
  return `${L.blad ? `<p class="wa">${esc(L.blad)}</p>` : ''}${z.length ? z.map((x) => { const [c, t] = sygnal(x.snr), p = Math.max(6, Math.min(100, (x.snr + 12) / 24 * 100)); return `<div class="zas"><span class="pas"><i style="width:${p}%;background:${KOL[c]}"></i></span><span><b>${esc(x.n)}</b><small>${[x.obcy ? 'sąsiedni przekaźnik' : x.nr ? 'nr ' + x.nr : '', x.kl ? esc(x.kl) : '', `sygnał ${t}, ${db(x.snr)}`, x.rssi != null ? x.rssi + ' dBm' : ''].filter(Boolean).join(' · ')}</small></span><em>${wiekS(x.w)}</em></div>`; }).join('') : '<p class="mu">Przekaźnik nie słyszał jeszcze żadnego radia bezpośrednio.</p>'}`;
}

// pobieranie terenu z Geoportalu w tle (usługa mesar-teren): jeden wiersz z postępem, po skończeniu znika
function terenW() {
  const t = S.teren;
  if (!t || t.stan === 'gotowe') return '';
  const z = t.zbiory || [], b = z.find((x) => x.opis === t.teraz), g = z.filter((x) => x.koniec).length;
  const co = S.akcja ? 'wstrzymane na czas akcji' : t.usluga !== 'active' ? (t.stan === 'braki' ? 'części jeszcze brakuje' : 'zatrzymane') : t.stan === 'czeka' ? 'Geoportal nie odpowiada, czeka' : t.stan === 'składa' ? 'składa gotowy plik' : 'pobiera się';
  return wr(`Teren dla drona z Geoportalu<small>${b ? `${esc(b.opis)}: ${b.gotowe} z ${b.razem} części. ` : ''}Gotowe zbiory: ${g} z ${z.length}.</small>`, co, 'wa');
}

function mapyV() {
  const sp = S.mapy_spis || {}, M = sp.warstwy || [], k = S.kafle, o = sp.ostatnia_kopia, br = M.filter(mapaBrak);
  const kol = Object.keys(MAPA), lista = M.slice().sort((a, b) => (kol.indexOf(a.id) + 1 || 99) - (kol.indexOf(b.id) + 1 || 99));
  const wj = M.filter((w) => (w.woj || []).length), stanW = (kod) => { const x = wj.map((w) => [w, w.woj.find((q) => String(q.kod).padStart(2, '0') === kod)]); const jest = x.filter(([, q]) => q && q.komplet !== false).length; return { c: jest === x.length ? 'ok' : jest ? 'wa' : 'off', t: x.map(([w, q]) => `${(MAPA[w.id] || [w.nazwa])[0]}: ${q && q.komplet !== false ? 'jest' : 'brak'}`).join('\n') }; };
  return tyt('Mapy', !M.length ? 'Nie ma jeszcze spisu map na serwerze.' : br.length ? 'Części map brakuje. Z internetem aplikacja dobierze je sama.' : 'Działają w bazie bez internetu.')
    + lista.map((w) => { const b = mapaBrak(w); return wr(`${esc((MAPA[w.id] || [w.nazwa])[0])}`, b ? esc(b) : esc(mapaObszar(w)), b ? 'wa' : 'ok'); }).join('')
    + terenW()
    + (wj.length ? `<div class="pol">${WOJ.map(([kod, n, x, y]) => { const s = stanW(kod); return `<span class="${s.c}" style="grid-column:${x};grid-row:${y}" title="${esc(s.t)}">${n}</span>`; }).join('')}</div>` : '')
    + sek('Kopia i miejsce', wr('Razem na dysku', S.mapy ? gb(S.mapy) : 'pusto') + wr('Ostatnia kopia', o ? `${esc(o.kiedy)}${o.bledy ? `, błędy: ${o.bledy}` : ''}` : 'jeszcze nie było', o && o.bledy ? 'wa' : '') + wr('Następna', 'w niedzielę w nocy') + wr('Usługa map', k ? (k.netDown ? 'działa bez internetu' : 'działa') : 'nie odpowiada', k ? 'ok' : 'bad'))
    + zwin('mp', 'Pliki, rozmiary i źródła', `<div class="scr"><table><tr><th>Warstwa</th><th>Źródło</th><th>Pliki</th><th>Rozmiar</th><th>Wersja</th><th>Stan</th></tr>${M.map((w) => `<tr><td><b>${esc(w.nazwa)}</b><div class="mu">${esc(w.id)}${w.zmax ? ' · do z' + w.zmax : ''}</div></td><td>${esc(w.zrodlo)}</td><td>${w.pliki.toLocaleString('pl-PL')}</td><td>${mb(w.bajty)}</td><td>${esc(w.wersja || w.zmieniono || '—')}</td><td>${mapyStan(w)}</td></tr>`).join('')}</table></div>${k ? `<p class="mu">Od startu: z dysku ${k.local}, z internetu ${k.remote}, brak ${k.miss}.</p>` : ''}`);
}

const uslT = () => S.uslugi.slice().sort((a, b) => (a.stan === 'dziala') - (b.stan === 'dziala')).map((u) => `<div class="wr usl"><span>${esc(OPIS[u.nazwa] || u.nazwa)}<small>${esc(u.nazwa)}${u.opis ? ' · ' + esc(u.opis) : ''}</small></span><b class="${u.stan === 'dziala' ? 'ok' : u.stan === 'uruchamia' ? 'wa' : 'bad'}">${{ dziala: 'działa', uruchamia: 'uruchamia się', brak: 'nie uruchomiona', inactive: 'zatrzymana' }[u.stan] || esc(u.stan)}</b><button class="btn sm" data-log="${esc(u.nazwa)}">Logi</button>${u.nazwa === 'panel' || u.nazwa === 'docker' ? '<i class="btnp"></i>' : `<button class="btn sm" data-rs="${esc(u.nazwa)}">Restart</button>`}</div>`).join('');
const trybAkcji = () => `<div class="wr"><span>Tryb akcji<small>Włączony blokuje zdalne zmiany i restarty.</small></span><button class="btn ${S.akcja ? 'acc' : ''}" data-akcja="1">${S.akcja ? 'Wyłącz' : 'Włącz'}</button></div>`;

const V = {
  'Przegląd': () => {
    const E = elementy(), zle = Object.values(E).filter((e) => e.c === 'bad' || e.c === 'wa'), d0 = S.dyski[0], d1 = S.dyski[1], pr = (d) => Math.round(100 * d.uzyte / d.razem);
    return `<div class="tyt"><div><h1>${zle.length ? `Do sprawdzenia: ${zle.length}` : 'Wszystko działa'}</h1><p>${S.prosby.length ? 'Nowa wersja czeka na Twoją zgodę.' : 'Kliknij element na schemacie, żeby zobaczyć szczegóły.'}</p></div></div>${askCard()}`
      + zle.map((e) => `<button class="prob ${e.c}" data-v="${esc(e.v)}">${ik(e.ic, KOL[e.c], 26)}<span><b>${esc(e.n)}</b><small>${esc(e.s)}</small></span></button>`).join('')
      + sek('Komputer', wr('Procesor', `${S.cpu}%${S.temp != null ? `, ${S.temp}°C` : ''}`, S.temp > 85 ? 'bad' : '') + wr('Pamięć', `${gb(S.ram.uzyte)} z ${gb(S.ram.razem)}`) + (d0 ? wr('Dysk systemu', `zajęte ${pr(d0)}%`, pr(d0) > 90 ? 'bad' : '') : '') + (d1 ? wr('Dysk danych', `zajęte ${pr(d1)}%`, pr(d1) > 90 ? 'bad' : '') : '')) + wykresy()
      + sek('Bezpieczeństwo', trybAkcji()) + '<div class="cz"><button class="btn" data-v="Dziennik">Dziennik zdarzeń</button></div>';
  },
  'Przekaźnik': () => radioV('przekaźnik'), 'Companion': () => radioV('companion'),
  'Odbiornik Remote ID': () => ridView(), 'Mapy': () => mapyV(),
  'Serwer': () => {
    const p = S.ups || {}, g = S.gps || {};
    return tyt('Serwer', `${esc(S.nazwa)}, komputer ${esc(S.host)}`) + wr('Działa bez przerwy', czas(S.uptime_s)) + wr('Restart systemu', S.restart_wymagany ? 'potrzebny po aktualizacji' : '', 'wa') + wr('Zasilanie awaryjne', p.bateria ? `${p.bateria}%${p.stan === 'OB' ? ', praca na baterii' : ''}` : 'brak UPS', p.stan === 'OB' ? 'bad' : '') + wr('Dokładność zegara', g.stratum ? `±${liczba(g.odchylka_ms)} ms` : 'brak danych')
      + wykresy() + sek('Usługi', uslT()) + sek('Urządzenia USB', `<div class="scr">${devCard()}</div>`) + zwin('usb', 'Wszystko na USB', `<pre class="log">${esc(S.usb.join('\n') || 'brak')}</pre>`) + '<div class="cz"><button class="btn" data-v="Dziennik">Dziennik zdarzeń</button></div>';
  },
  'Usługi': () => tyt('Logi: ' + esc(logU), esc(OPIS[logU] || '')) + `<div class="cz"><button class="btn" data-log="${esc(logU)}">Odśwież</button><button class="btn" data-v="Serwer">Wróć do serwera</button></div><pre class="log" id="logBox">…</pre>`,
  'Internet': () => { const n = S.siec; return tyt('Internet', n.internet_ms == null ? 'Brak internetu. Mapy, logowanie i radio w bazie działają dalej.' : 'Połączenie bazy ze światem.') + wr('Stan', n.internet_ms != null ? `działa, ${n.internet_ms} ms` : 'brak', n.internet_ms != null ? 'ok' : 'bad') + wr('Router', `${esc(n.brama || '?')} przez ${esc(n.interfejs || '?')}`)
    + sek('Adresy', wr('Adres serwera w sieci bazy', esc((n.adresy || []).join(', '))) + wr('Aplikacja w sieci bazy', S.tls ? 'https://' + esc(S.tls) : 'tylko po http', S.tls ? '' : 'wa') + wr('Ten panel w sieci bazy', `http://${esc((n.adresy || ['10.10.0.10'])[0])}/admin`) + wr('Ten panel przez internet', S.tunel ? 'baza.mesar.pl' : 'nie ustawiony')) + sek('Połączenia przez internet', polaczenia()); },
  'Aktualizacje': () => tyt('Aktualizacje', S.prosby.length ? 'Nowa wersja czeka na Twoją zgodę do 30 minut. Wgrywanie trwa kilka minut.' : 'Nic nie czeka na zgodę.') + askCard() + wr('Teraz działa wersja', esc((S.wersja.sha || '—').slice(0, 7))) + wr('Wgrana', esc(S.wersja.kiedy || '')) + trybAkcji() + sek('Ostatnie prośby', '<div id="hist" class="mu">…</div>') + sek('Połączenia przez internet', polaczenia())
    + zwin('zab', 'Zabezpieczenia', '<ul class="pts"><li>GitHub wykonuje tylko polecenia z listy, jako osobny użytkownik.</li><li>Wdrożenie, cofnięcie, aktualizacja systemu i restart komputera czekają na „Zatwierdź” tutaj.</li><li>W trybie akcji zdalne zmiany są odrzucane od razu.</li><li>Hasła i tokeny leżą tylko na serwerze, nie w repozytorium.</li></ul>'),
  'Urządzenia dowódcy': () => { const c = most().companion || {}; return tyt('Urządzenia dowódcy', 'Laptop, tablet i telefon dowódcy używają radia bazy bez kabla i bez Bluetooth.') + wr('Połączone teraz', String(c.klienci || 0), c.klienci ? 'ok' : '') + wr('Radio dowódcy', c.jest ? 'działa' : 'niepodłączone', c.jest ? 'ok' : 'bad')
    + sek('Jak się połączyć', wr('W sieci bazy', S.tls ? 'https://' + esc(S.tls) : `http://${esc((S.siec.adresy || ['10.10.0.10'])[0])}`) + wr('Z internetu', 'https://app.mesar.pl')) + sek('Konta', wr('Konta na serwerze', S.konta.ok ? `${S.konta.konta}, ${ago(S.konta.ok)}` : 'jeszcze nie pobrane', S.konta.ok && Date.now() / 1000 - S.konta.ok < 900 ? 'ok' : 'wa') + '<p class="mu">Dzięki kopii kont można się zalogować w bazie także bez internetu.</p>'); },
  Ekrany: () => { const male = S.ekrany.filter((e) => e.typ === 'maly'), tv = S.ekrany.filter((e) => e.typ !== 'maly'), N = nowyEkran;
    const w = (e) => `<div class="wr ekw"><span>${esc(e.nazwa)}<small>${tvZyje(e) ? `teraz: ${(e.typ === 'maly' ? MALY_WIDOK : TV_WIDOK)[e.widok] || 'czeka na akcję'}${e.rssi != null ? ' · Wi-Fi: sygnał ' + wifiS(e.rssi) : ''}${e.fw ? ' · wersja ' + esc(e.fw) : ''}` : e.temu != null ? 'ostatnio działał ' + wiekS(e.temu) : 'jeszcze się nie połączył'}</small></span><b class="${tvZyje(e) ? 'ok' : ''}">${tvZyje(e) ? 'podłączony' : 'niepodłączony'}</b>${e.typ === 'maly' ? `<button class="btn sm" data-ekkod="${esc(e.nazwa)}">Nowy kod</button>` : ''}<button class="btn sm bad" data-ekdel="${esc(e.nazwa)}">Odbierz dostęp</button></div>`;
    return tyt('Ekrany', 'Tu dodajesz ekran i widzisz, czy jest podłączony. Co ma pokazywać, ustawia dowódca w aplikacji MeSAR: ikona telewizora na górze.')
      + (N && N.kod ? `<div class="card ask"><b>Kod ekranu ${esc(N.nazwa)}</b><span class="mu">Wpisz go na małym ekranie. Ważny 30 minut, działa raz.</span><pre class="log" style="font-size:30px;letter-spacing:.08em">${esc(N.kod.replace(/(\d{4})(\d{4})/, '$1 $2'))}</pre><span class="mu">Adres serwera: ${esc((S.siec?.adresy || [])[0] || '10.10.0.10')}. Ekran zwykle znajdzie go sam.</span></div>` : N ? `<div class="card ask"><b>Adres ekranu ${esc(N.nazwa)}</b><span class="mu">Pokazany tylko raz. Wpisz go w Raspberry Pi przy telewizorze.</span><pre class="log" style="font-size:15px">${esc(tvUrl(N.klucz))}</pre></div>` : '')
      + sek('Małe ekrany', male.map(w).join('') || '<p class="mu">Nie ma jeszcze małego ekranu.</p>') + '<div class="cz"><button class="btn acc" id="malyAdd">Dodaj mały ekran</button></div>'
      + sek('Telewizory', tv.map(w).join('') || '<p class="mu">Nie ma jeszcze telewizora.</p>') + '<div class="cz"><button class="btn acc" id="ekranAdd">Dodaj telewizor</button></div>'; },
  'Kopia zapasowa': () => tyt('Kopia zapasowa', 'Dane i ustawienia serwera, 7 ostatnich kopii.') + (S.kopie.slice().reverse().map((k) => wr(esc(k.plik), `${Math.round(k.rozmiar / 1024)} kB`)).join('') || '<p class="mu">Jeszcze nie ma żadnej kopii.</p>') + '<div class="cz"><button class="btn acc" id="kopiaBtn">Zrób kopię teraz</button></div>',
  'Dziennik': () => tyt('Dziennik zdarzeń') + '<pre class="log" id="dzBox">…</pre>',
};
const polaczenia = () => wr('GitHub', S.runner.zainstalowany ? (S.runner.stan === 'active' ? 'działa' : esc(S.runner.stan)) : 'nie zainstalowany', S.runner.zainstalowany && S.runner.stan === 'active' ? 'ok' : 'wa') + wr('Panel i radio przez internet', S.tunel ? (usl('cloudflared') === 'dziala' ? 'działa' : 'nie działa') : 'nie ustawione', S.tunel ? (usl('cloudflared') === 'dziala' ? 'ok' : 'bad') : '') + wr('Konta z mesar.pl', S.konta.ok ? ago(S.konta.ok) : S.konta.token ? esc(S.konta.blad || 'czekam na pierwszą kopię') : 'nie ustawione', S.konta.ok && Date.now() / 1000 - S.konta.ok < 900 ? 'ok' : 'wa');

/* ---------- rysowanie: schemat co odświeżenie, szczegóły z zachowaniem rozwinięć i przewinięcia ---------- */
let szeroko = false, ostHtml = '', ostView = '';
function rysuj() {
  document.body.classList.toggle('dom', view === 'Przegląd'); document.body.classList.toggle('szeroko', szeroko && view !== 'Przegląd');
  const sch = schemat(), i = $('#schIn'); if (i._h !== sch) { i._h = sch; i.innerHTML = sch; } skaluj();
  const box = $('#view');
  if (view === RIDV) { ostHtml = ''; if (ostView !== view) { box.scrollTop = 0; $('.main').scrollTop = 0; } ostView = view; ridOpen(); return; }
  const h = V[view](), zm = ostView !== view; if (!zm && h === ostHtml) { wykLoad(); return; }
  const otw = {}, top = box.scrollTop; box.querySelectorAll('details[data-k]').forEach((d) => (otw[d.dataset.k] = d.open));
  const zach = ['#hist', '#dzBox', '#logBox', '#wyk'].map((q) => [q, $(q) && $(q).innerHTML, $(q) && $(q).scrollTop]);
  box.innerHTML = h; ostHtml = h; ostView = view;
  if (!zm) { box.querySelectorAll('details[data-k]').forEach((d) => { if (d.dataset.k in otw) d.open = otw[d.dataset.k]; }); zach.forEach(([q, t, s]) => { const e = $(q); if (e && t) { e.innerHTML = t; e.scrollTop = s; } }); }
  wykLoad(); box.scrollTop = zm ? 0 : top; if (zm) $('.main').scrollTop = 0;
}
