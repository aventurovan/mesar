// Panel serwera bazy MeSAR — czyste JS, bez zewnętrznych bibliotek (działa bez internetu).
'use strict';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const gb = (b) => (b / 1e9).toFixed(b > 1e11 ? 0 : 1).replace('.', ',') + ' GB';
const IC = {
  home: '<path d="M3 11l9-7 9 7v9H3z"/>', box: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/>',
  usb: '<path d="M12 2v14M8 6l4-4 4 4M6 12h4v4M18 10v4h-4"/><circle cx="12" cy="19" r="3"/>', map: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/>',
  man: '<circle cx="12" cy="7" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>', up: '<path d="M12 20V6M6 12l6-6 6 6"/>', tab: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M11 18h2"/>',
  srv: '<rect x="4" y="3" width="16" height="7" rx="1.5"/><rect x="4" y="14" width="16" height="7" rx="1.5"/><path d="M8 6.5h.01M8 17.5h.01"/>',
  dron: '<circle cx="5.5" cy="5.5" r="2.8"/><circle cx="18.5" cy="5.5" r="2.8"/><circle cx="5.5" cy="18.5" r="2.8"/><circle cx="18.5" cy="18.5" r="2.8"/><path d="M7.5 7.5l9 9M16.5 7.5l-9 9"/>',
  tv: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8"/>', net: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h8"/>', log: '<path d="M4 6h16M4 12h16M4 18h10"/>', key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/>',
  radio: '<path d="M12 13v8M9 21h6"/><circle cx="12" cy="10" r="2"/><path d="M7.5 14.5a6.5 6.5 0 0 1 0-9M16.5 5.5a6.5 6.5 0 0 1 0 9M4.5 17.5a11 11 0 0 1 0-15M19.5 2.5a11 11 0 0 1 0 15"/>',
};
const OPIS = {
  caddy: 'Strona: aplikacja MeSAR i panel', mosquitto: 'MQTT dla dronów DJI', mediamtx: 'Wideo z dronów (RTMP → WebRTC)', cloudflared: 'Tunel zdalnego panelu',
  readsb: 'ADS-B 1090 MHz', panel: 'Ten panel', radio: 'Most radiowy: companion i przekaźnik po USB', auth: 'Logowanie do aplikacji (bez internetu)', chrony: 'Czas (NTP) dla sieci bazy', ups: 'Monitor UPS', docker: 'Kontenery usług', runner: 'Zadania z GitHub',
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

/* pozycja bazy z GPS przekaźnika LoRa (21.12.2026) — odczyt mostu radiowego co 30 s */
function gpsBazy() {
  const p = ((S.most || {}).rpt) || {}, g = p.gps, w = g ? Math.max(0, Date.now() / 1000 - (p.odczyt || 0)) + (g.wiek || 0) : 0;
  if (!p.jest) return { k: 'off', t: 'GPS bazy: brak przekaźnika', big: '—', sm: 'przekaźnik LoRa nie jest podłączony' };
  if (!g) return { k: 'off', t: 'GPS bazy: brak', big: '—', sm: 'przekaźnik nie podaje GPS' };
  if (!g.fix) return { k: 'wa', t: `GPS bazy szuka (${g.sat || 0} sat.)`, big: 'szuka', sm: g.opis || `widać ${g.sat || 0} satelitów` };
  const poz = `${g.lat.toFixed(5)}, ${g.lon.toFixed(5)} · ${g.wys} m n.p.m.`;
  return w > 300 ? { k: 'wa', t: `GPS bazy sprzed ${Math.round(w / 60)} min`, big: g.sat + ' sat.', sm: `${poz} · sprzed ${Math.round(w / 60)} min` } : { k: 'ok', t: `GPS bazy ${g.sat} sat.`, big: g.sat + ' sat.', sm: poz };
}

function header() {
  $('#hName').textContent = (S.nazwa && S.nazwa !== 'Serwer bazy' ? S.nazwa + ' · ' : '') + S.host;
  const p = S.ups || {}, n = S.siec || {};
  $('#hDots').innerHTML = esc((n.adresy || [])[0] || '') + ' · '
    + ((rr) => dot(rr.some((r) => !r.blad) ? 'ok' : rr.length ? 'wa' : 'off', rr.length ? `LoRa ${rr.filter((r) => !r.blad).length}/${rr.length}` : 'LoRa'))((S.radia || {}).radia || [])   // radia rozpoznane na USB (mesarctl radia)
    + ((r) => (r && r.jest ? dot('ok', r.n ? `Drony ${r.n}` : 'Remote ID') : ''))((S.most || {}).rid)
    + ((x) => dot(x.k, x.t))(gpsBazy())
    + dot(n.internet_ms == null ? 'bad' : n.internet_ms > 400 ? 'wa' : 'ok', n.internet_ms == null ? 'Internet: brak' : `Internet ${n.internet_ms} ms`)
    + (p.bateria ? dot(+p.bateria > 50 ? 'ok' : 'wa', `UPS ${p.bateria}%`) : '');
  const b = $('#akcjaBtn'); b.textContent = S.akcja ? 'TRWA AKCJA — zdalne zmiany wstrzymane' : 'Tryb akcji: wyłączony'; b.classList.toggle('on', S.akcja);
  if (location.hostname.startsWith('baza.')) $('#openApp').style.display = 'none';
}

function askCard() {
  if (!S.prosby.length) return '';
  return `<div class="card ask"><div class="cap"><span>Prośby o zgodę</span><span>zadania z GitHub czekają na Twoją decyzję (do 30 min)</span></div>`
    + S.prosby.map((p) => `<div class="row"><div class="t"><b>${esc(p.opis)}</b><div class="mu" style="font-size:12.5px">${ago(p.czas)}${p.run ? ' · zadanie ' + esc(p.run) : ''}</div></div><button class="btn bad sm" data-dec="${esc(p.id)}" data-tak="0">Odrzuć</button><button class="btn acc" data-dec="${esc(p.id)}" data-tak="1">Zatwierdź</button></div>`).join('') + '</div>';
}

function devCard() {
  return `<table><tr><th>Urządzenie</th><th>Opis</th><th>Stan</th></tr>`
    + S.urzadzenia.map((d) => (d.nazwa === 'rid' && ((S.most || {}).rid || {}).jest ? { ...d, jest: true, cel: 'nadaje · MeSAR-RID ' + S.most.rid.fw } : d)).map((d) => `<tr><td><b>/dev/${esc(d.nazwa)}</b></td><td class="mu">${esc(d.opis)}</td><td>${d.jest ? `<span class="st ok"><i></i>podłączone</span> <span class="mu" style="font-size:12px">${esc(d.cel)}</span>` : '<span class="st off"><i></i>brak</span>'}</td></tr>`).join('')
    /* radia LoRa wpięte w porty USB (20.12.2026) — z odczytu `mesarctl radia`; szczegóły i zarządzanie w zakładce LoRa */
    + (((S.radia || {}).radia) || []).map((r) => `<tr><td><b>${esc(r.dev || '')}</b></td><td class="mu">LoRa · ${esc(r.rola)}${r.nazwa ? ' „' + esc(r.nazwa) + '”' : ''} · ${esc(r.uklad || '')}${r.sn ? ' · nr …' + esc(r.sn.slice(-8)) : ''}</td><td>${r.blad ? `<span class="st wa"><i></i>${esc(r.blad)}</span>` : `<span class="st ok"><i></i>podłączone</span> <span class="mu" style="font-size:12px">${r.fw_mesar ? 'MeSAR ' + esc(r.fw_mesar) : ''}${r.most ? ' · przez most radiowy' : ''}</span>`}</td></tr>`).join('')
    + '</table>';
}

/* dziennik wgrywania firmware: kroki każdej próby z czasem i wynikiem (mesarctl radio-wgraj → radia-wgrywanie.jsonl) */
function fwLogCard(rola) {
  const L = (S.radia_log || []).filter((w) => w.rola === rola || (w.krok === 'nowe firmware' && !w.rola)), by = new Map();
  for (const w of L) { if (!by.has(w.proba)) by.set(w.proba, []); by.get(w.proba).push(w); }
  const hm = (t) => new Date(t * 1000).toLocaleTimeString('pl-PL'), day = (t) => new Date(t * 1000).toLocaleDateString('pl-PL', { day: 'numeric', month: 'numeric' });
  const one = (ws) => { const end = ws.find((w) => w.krok === 'koniec'), ok = end ? end.ok : null, f = ws[0];
    if (f.krok === 'nowe firmware') return `<div class="fwl"><div class="fwr" style="padding-left:0"><span class="mu">${day(f.t)} ${hm(f.t).slice(0, 5)}</span><span class="wa">★</span><b>nowe firmware</b><span>${esc(f.tekst)}</span></div></div>`;
    return `<details class="fwl" data-k="p${esc(f.proba)}" ${ws === last ? 'open' : ''}><summary><span class="st ${ok === true ? 'ok' : ok === false ? 'bad' : 'wa'}"><i></i>${ok === true ? 'wgrane' : ok === false ? 'nie wgrane' : 'w toku'}</span> <b>${f.rola === 'rpt' ? 'przekaźnik' : 'companion'}</b> <span class="mu">· radio …${esc((f.sn || '').slice(-8))} · ${day(f.t)} ${hm(f.t)} · ${f.kto === 'runner' ? 'z GitHub' : 'z panelu'}</span></summary>
      ${ws.map((w) => `<div class="fwr"><span class="mu">${hm(w.t)}</span><span class="${w.ok === true ? 'ok' : w.ok === false ? 'bad' : 'mu'}">${w.ok === true ? '✓' : w.ok === false ? '✕' : '·'}</span><b>${esc(w.krok)}</b><span>${esc(w.tekst)}</span></div>`).join('')}</details>`; };
  const groups = [...by.values()], last = groups[groups.length - 1];
  return (groups.slice().reverse().map(one).join('') || '<p class="mu" style="margin:8px 0">Jeszcze nic nie wgrywano. Każda próba zapisze tu kroki: pobranie pliku, przełączenie radia w tryb wgrywania, kopiowanie, restart i sprawdzenie radia.</p>');
}

/* Mapy offline (17.12.2026): spis z ostatniej kopii (zadanie „mapy”, narzedzia/mapy.py --spis) + licznik usługi kafle */
const mb = (b) => (b == null ? '—' : b >= 1e9 ? gb(b) : (b / 1e6).toFixed(b > 1e8 ? 0 : 1).replace('.', ',') + ' MB');
function mapyStan(w) {
  if (w.r2_pliki == null) return w.pliki ? '<span class="st ok"><i></i>na dysku</span>' : '<span class="st off"><i></i>brak</span>';
  if (!w.pliki) return '<span class="st bad"><i></i>nie pobrane</span>';
  const brak = w.r2_pliki - w.pliki;
  return brak > 0 ? `<span class="st wa"><i></i>brakuje ${brak} z ${w.r2_pliki} plików</span>` : '<span class="st ok"><i></i>kompletna (jak w R2)</span>';
}
function render() {
  header();
  if (!V[view]) view = 'Przegląd';
  const zm = ostView !== view; rysuj();
  if (view === 'Dziennik' && zm) api('dziennik').then((j) => { const e = $('#dzBox'); if (e) { e.textContent = j.tekst || '(pusto)'; e.scrollTop = e.scrollHeight; } }).catch((e) => toast(e.message, 1));
  if (view === 'Aktualizacje') api('prosby').then((a) => { const e = $('#hist'); if (e) e.innerHTML = a.length ? a.slice(0, 12).map((p) => `<div class="wr"><span>${esc(p.opis)}<small>${new Date(p.czas * 1000).toLocaleString('pl-PL')}</small></span><b class="${p.decyzja === 'tak' ? 'ok' : p.decyzja === 'nie' ? 'bad' : ''}">${esc({ tak: 'zatwierdzone', nie: 'odrzucone', czas: 'wygasła' }[p.decyzja] || 'czeka')}</b></div>`).join('') : 'Jeszcze żadnej nie było.'; }).catch(() => {});
  if (view === 'Usługi' && showLog.pending) showLog(logU);
}
/* zmiana widoku: stare nazwy zakładek z linków prowadzą do nowych miejsc */
function idz(v) { v = ALIAS[v] || v; view = V[v] ? v : 'Przegląd'; if (decodeURIComponent(location.hash.slice(1)) !== view) location.hash = view === 'Przegląd' ? '' : view; if (S) render(); }

async function showLog(u) {
  logU = u; showLog.pending = true;
  if (view !== 'Usługi') { idz('Usługi'); return; }
  ostHtml = ''; $('#view').innerHTML = V['Usługi']();
  showLog.pending = false;
  const box = $('#logBox'); if (!box) return;
  box.textContent = 'Ładuję logi ' + u + '…';
  try { const j = await api('logi?u=' + encodeURIComponent(u) + '&n=400'); box.textContent = j.tekst || '(pusto)'; box.scrollTop = box.scrollHeight; } catch (e) { box.textContent = e.message; }
}

/* Odświeżanie stanu. W czasie wdrożenia usługi serwera i tunel restartują się na kilkanaście sekund (HTTP 502 / 530) — to nie jest błąd,
   więc komunikat pojawia się dopiero po trzech nieudanych próbach z rzędu. Po wdrożeniu nowej wersji panel sam się przeładowuje. */
let loadFail = 0, sha0 = null;
/* zegar w pasku: czas serwera (nie tego komputera czy telefonu), zawsze strefa polska */
let przes = null;
const PL = { timeZone: 'Europe/Warsaw' };
function zegar() {
  if (przes == null) return;
  const d = new Date(Date.now() + przes), e = $('#zegar');
  e.innerHTML = `<b>${d.toLocaleTimeString('pl-PL', PL)}</b><span>${d.toLocaleDateString('pl-PL', { ...PL, weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}</span>`;
}
setInterval(zegar, 1000);

async function load() {
  try {
    S = await api('stan'); przes = S.czas * 1000 - Date.now(); zegar();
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
    if (b.dataset.v) idz(b.dataset.v);
    else if (b.id === 'szerBtn') { szeroko = !szeroko; ostHtml = ''; if (view !== RIDV) ostView = ''; render(); if (view === RIDV) { b.textContent = szeroko ? 'Pokaż schemat' : 'Na cały ekran'; if (Rid.map) Rid.map.invalidateSize(); } }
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
    else if (b.id === 'akcjaBtn' || b.dataset.akcja) { const on = !S.akcja; if (!confirm(on ? 'Włączyć tryb akcji? Zdalne wdrożenia i restarty będą odrzucane.' : 'Wyłączyć tryb akcji?')) return; await api('akcja', { on }); load(); }
    else if (b.id === 'malyAdd' || b.dataset.ekkod) { const st = b.dataset.ekkod, n = st || (prompt('Nazwa małego ekranu (np. Dowódca, Wejście):') || '').trim(); if (!n) return; if (st && !confirm(`Nowy kod dla ekranu ${n}? Jeśli ekran działa, trzeba będzie wpisać na nim ten kod.`)) return; nowyEkran = await api('ekran', { nazwa: n, typ: 'maly' }); await load(); }
    else if (b.id === 'ekranAdd') { const n = (prompt('Nazwa telewizora (np. tv2, tv3-zewnatrz):') || '').trim().toLowerCase(); if (!n) return; nowyEkran = await api('ekran', { nazwa: n }); await load(); }
    else if (b.dataset.ekdel) { if (!confirm(`Odebrać dostęp ekranowi ${b.dataset.ekdel}? Przestanie pokazywać MeSAR.`)) return; await api('ekran-usun', { nazwa: b.dataset.ekdel }); nowyEkran = null; toast('Dostęp odebrany'); load(); }
    else if (b.id === 'kopiaBtn') { b.disabled = true; b.textContent = 'Robię kopię…'; await api('kopia', {}); toast('Kopia zrobiona'); load(); }
  } catch (e) { toast(e.message, 1); b.disabled = false; }
});

window.addEventListener('hashchange', () => { const h = decodeURIComponent(location.hash.slice(1)) || 'Przegląd', v = ALIAS[h] || h; if (v !== view) idz(v); });
view = ((h) => ALIAS[h] || (V[h] ? h : 'Przegląd'))(decodeURIComponent(location.hash.slice(1)) || 'Przegląd');
load();
setInterval(load, 5000);
