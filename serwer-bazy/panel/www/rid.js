// Zakładka „Odbiornik Remote ID” panelu serwera bazy (21.12.2026): drony słyszane przez ESP32 (MeSAR-RID) wpięty w USB serwera.
// Dane: api/rid co 2 s (usługa mesar-radio). Widok budujemy raz, potem podmieniamy treść kart — mapa zostaje na miejscu.
'use strict';
const RID_FW = '0.2.0';   // najnowsze firmware odbiornika w repo (firmware/rid_esp32)
const RIDV = 'Odbiornik Remote ID';
const Rid = { d: null, map: null, lay: null, fit: false, hist: null, histT: 0, sim: null, busy: false, wybrany: null, flt: 'aktywne' };
const LIMIT_H = 120;      // kategoria otwarta: 120 m nad terenem

const ridOdl = (a, b) => { const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r; return { m: Math.hypot(x, y) * 6371000, az: (Math.atan2(x, y) / r + 360) % 360 }; };
const ridM = (m) => (m == null || !isFinite(m) ? '—' : m >= 1000 ? (m / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(m) + ' m');
const ridStrona = (az) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(az / 45) % 8];
const ridWiek = (s) => (s < 90 ? Math.round(s) + ' s' : s < 5400 ? Math.round(s / 60) + ' min' : Math.round(s / 3600) + ' h');
const ridKm = (v) => (v == null ? '—' : Math.round(v * 3.6) + ' km/h');
const ridNazwa = (d) => d.nazwa || d.id || 'Dron ' + d.mac.slice(-4);
const ridKol = (d) => (d.wiek > 60 ? '#8A8A8A' : d.h > LIMIT_H ? '#E5484D' : d.czyj === 'nasz' ? '#46C37B' : d.czyj === 'obcy' ? '#F5A524' : '#4DA3FF');
const ridHm = (t) => new Date(t * 1000).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
const ridDzien = (t) => new Date(t * 1000).toLocaleDateString('pl-PL', { day: 'numeric', month: 'numeric' });

/* ---------- symulacja (tylko w tej przeglądarce — do sprawdzenia zakładki bez drona) ---------- */
function ridSym(on) {
  Rid.sim = on ? { t0: Date.now() / 1000, c: (Rid.d && Rid.d.woz) || { lat: 49.8198, lon: 18.99 }, slady: {} } : null; Rid.fit = false;
}
function ridSymDane() {
  const s = Rid.sim, t = Date.now() / 1000 - s.t0, k = Math.cos(s.c.lat * Math.PI / 180);
  const mk = (id, mac, r, w, f, h, czyj, nazwa, src) => {
    const a = f + t * w, lat = s.c.lat + r * Math.cos(a) / 111320, lon = s.c.lon + r * Math.sin(a) / 111320 / k, sl = (s.slady[mac] = s.slady[mac] || []);
    sl.push([lat, lon, 0, h]); if (sl.length > 400) sl.shift();
    return { mac, id, klucz: id, nazwa, czyj, lat, lon, h, alt: 360 + h, spd: Math.abs(r * w), dir: ((a + Math.PI / 2 * Math.sign(w)) * 180 / Math.PI + 720) % 360, plat: s.c.lat + 0.0012, plon: s.c.lon + r / 300000, rssi: -58 - r / 20, src, op: 'POL-SYMULACJA', wiek: 0.5, poz_wiek: 0.5, pierwszy: s.t0, ostatni: s.t0 + t, ile: Math.round(t), maxh: h, maxspd: Math.abs(r * w), slad: sl.slice() };
  };
  return { ...(Rid.d || {}), jest: true, sym: true, woz: s.c, hb: { v: RID_FW, ch: 6, up: Math.round(t), n: 2, w: [14, 3, 5, 2, 4, 31, 6, 2, 9, 3, 22, 4, 2], fr: [Math.round(t * 2), Math.round(t), 0] }, hb_wiek: 1, blad: '',
    drony: [mk('SYM-NASZ-0001', 'AA0000000001', 260, 0.035, 0, 62 + 6 * Math.sin(t / 9), 'nasz', 'BSP-1 (symulacja)', 'wifi'), mk('SYM-OBCY-0002', 'AA0000000002', 620, -0.02, 2, 134, 'obcy', '', 'nan')] };
}

/* ---------- widok ---------- */
function ridView() {
  return `<div id="ridRoot">${tyt('Odbiornik dronów', 'Drony, które nadają Remote ID w pobliżu bazy.')}<div><button class="btn sm" id="ridSym"></button></div>
    <div id="ridAlert"></div><div class="tiles" id="ridTiles"></div>
    <div class="cols ridcols"><div class="card"><div class="cap"><span>Mapa</span><span class="ridleg"><i style="background:#46C37B"></i>nasz <i style="background:#F5A524"></i>obcy <i style="background:#4DA3FF"></i>nieoznaczony <i style="background:#E5484D"></i>powyżej ${LIMIT_H} m <button class="btn sm" id="ridFit">Pokaż wszystkie</button></span></div><div id="ridMap"></div></div>
      <div class="ridside"><div class="card" id="ridDev"></div><div class="card" id="ridKan"></div></div></div>
    <div class="card" id="ridTab"></div><div class="card" id="ridHist"></div><div class="card" id="ridInfo"></div></div>`;
}
function ridMapa() {
  if (Rid.map) { Rid.map.remove(); Rid.map = null; }
  const c = (Rid.d && Rid.d.woz) || { lat: 49.8198, lon: 18.99 };
  Rid.map = L.map('ridMap', { attributionControl: true }).setView([c.lat, c.lon], 14);
  L.tileLayer('api/kafel/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(Rid.map);
  Rid.lay = L.layerGroup().addTo(Rid.map); Rid.fit = false; Rid.reka = false;
  Rid.map.on('dragstart', () => { Rid.reka = true; }); $('#ridMap').addEventListener('wheel', () => { Rid.reka = true; }, { passive: true });
}
const ridDane = () => (Rid.sim ? ridSymDane() : Rid.d);
const ridAkt = (d) => d.drony.filter((x) => x.wiek < 60);
const ridSet = (id, h) => { const e = $(id); if (e && e._h !== h) { e._h = h; e.innerHTML = h; } };

function ridDraw() {
  const D = ridDane(); if (!$('#ridRoot') || !D) return;
  const akt = ridAkt(D), woz = D.woz, od = (x) => (woz && x.lat != null ? ridOdl(woz, x) : null);
  $('#ridSym').textContent = Rid.sim ? 'Zakończ symulację' : 'Symulacja';
  $('#ridSym').classList.toggle('acc', !!Rid.sim);
  const wys = akt.filter((x) => x.h > LIMIT_H), obce = akt.filter((x) => x.czyj !== 'nasz');
  ridSet('#ridAlert', (Rid.sim ? '<div class="ridal">SYMULACJA — te drony nie istnieją. Widać je tylko w tej przeglądarce, nie trafiają do aplikacji dowódcy ani do zapisu.</div>' : '')
    + (wys.length ? `<div class="ridal bad">Powyżej ${LIMIT_H} m nad startem: ${wys.map((x) => `${esc(ridNazwa(x))} (${Math.round(x.h)} m)`).join(', ')}</div>` : ''));
  const naj = akt.map((x) => ({ x, o: od(x) })).filter((q) => q.o).sort((a, b) => a.o.m - b.o.m)[0], hh = akt.filter((x) => x.h != null).sort((a, b) => b.h - a.h)[0], sil = akt.filter((x) => x.rssi != null).sort((a, b) => b.rssi - a.rssi)[0];
  const t = (cap, big, sm) => `<div class="card tile"><div class="cap"><span>${cap}</span></div><div class="big">${big}</div><div class="sm">${sm}</div></div>`;
  ridSet('#ridTiles', t('Odbiornik', D.jest ? 'działa' : 'brak', D.jest ? `firmware ${esc((D.hb || {}).v || '?')} · kanał ${(D.hb || {}).ch ?? '—'}` : esc(D.blad || 'podłącz ESP32 do USB serwera'))
    + t('W powietrzu', akt.length, akt.length ? 'słyszane w ostatniej minucie' : 'nic nie słychać')
    + t('Obce i nieoznaczone', obce.length, `nasze: ${akt.length - obce.length}`)
    + t('Najbliżej bazy', naj ? ridM(naj.o.m) : '—', naj ? `${esc(ridNazwa(naj.x))} · ${ridStrona(naj.o.az)}` : woz ? 'brak drona z pozycją' : 'brak pozycji GPS bazy')
    + t('Najwyżej', hh ? Math.round(hh.h) + ' m' : '—', hh ? esc(ridNazwa(hh)) + ' · nad startem' : 'nad miejscem startu')
    + t('Najsilniejszy sygnał', sil ? Math.round(sil.rssi) + ' dBm' : '—', sil ? esc(ridNazwa(sil)) : 'brak sygnału'));

  const hb = D.hb || {}, stare = hb.v && hb.v !== RID_FW, fr = hb.fr || [];
  ridSet('#ridDev', `<div class="cap"><span>Odbiornik na USB</span><span><span class="st ${D.jest ? 'ok' : 'off'}"><i></i>${D.jest ? 'podłączony' : 'niepodłączony'}</span></span></div>`
    + (D.jest ? `<div class="kv ridkv"><div>Port</div><div>${esc(D.dev || 'symulacja')}</div><div>Firmware</div><div>${esc(hb.v || '?')}${stare ? ` <b style="color:var(--wa)">— najnowsze ${RID_FW}</b>` : ''}</div><div>Działa od</div><div>${hb.up != null ? ridWiek(hb.up) : '—'}</div><div>Ostatni znak życia</div><div>${D.hb_wiek != null ? ridWiek(D.hb_wiek) + ' temu' : '—'}</div>${fr.length ? `<div>Ramki Remote ID</div><div>Wi-Fi ${fr[0]} · NAN ${fr[1]} · Bluetooth ${fr[2]}</div>` : ''}</div>`
      : `<div class="mu">${D.szuka ? 'Sprawdzam ' + esc(D.szuka) + '…' : 'Podłącz ESP32 z firmware MeSAR-RID do dowolnego portu USB serwera (może być przez hub). Rozpoznanie trwa do 20 s.'}</div>${(D.pominiete || []).length ? `<div class="mu">To nie są odbiorniki MeSAR-RID: ${D.pominiete.map(esc).join(', ')}</div>` : ''}<div><button class="btn sm" id="ridSzukaj">Szukaj ponownie</button></div>`));
  const w = hb.w || [], mx = Math.max(10, ...w);
  ridSet('#ridKan', `<div class="cap"><span>Ruch Wi-Fi 2,4 GHz</span><span>ramek na sekundę</span></div>` + (w.length >= 13 ? `<div class="ridbars">${w.slice(0, 13).map((v, i) => `<div title="kanał ${i + 1}: ${v}/s"><b>${Math.round(v)}</b><span style="height:${Math.max(2, 74 * v / mx)}px" class="${i + 1 === hb.ch ? 'on' : ''}"></span><i>${i + 1}</i></div>`).join('')}</div><div class="mu" style="font-size:12.5px">Remote ID idzie zwykle na kanale 6. Duży ruch na tym kanale skraca zasięg odbioru.</div>`
    : `<div class="mu">${D.jest ? `Wykres podaje firmware ${RID_FW} — wgraj je na odbiornik.` : 'Pojawi się po podłączeniu odbiornika.'}</div>`));

  const l = D.drony.filter((x) => Rid.flt === 'wszystkie' || (Rid.flt === 'aktywne' ? x.wiek < 60 : x.wiek < 60 && x.czyj !== 'nasz')).sort((a, b) => a.pierwszy - b.pierwszy);
  if (!(document.activeElement && document.activeElement.closest && document.activeElement.closest('#ridTab') && /INPUT|SELECT/.test(document.activeElement.tagName))) {
    ridSet('#ridTab', `<div class="cap"><span>Wykryte drony</span><span class="ridflt">${[['aktywne', `W powietrzu ${akt.length}`], ['obce', `Obce ${obce.length}`], ['wszystkie', `Ostatnie 6 h ${D.drony.length}`]].map(([k, n]) => `<button class="btn sm ${Rid.flt === k ? 'acc' : ''}" data-rflt="${k}">${n}</button>`).join('')}</span></div>`
      + (l.length ? `<div class="ridscr"><table><tr><th>Dron</th><th>Czyj</th><th>Wysokość</th><th>Prędkość</th><th>Od bazy</th><th>Pilot od bazy</th><th>Sygnał</th><th>Ostatnio</th><th></th></tr>${l.map((x) => { const o = od(x), p = woz && x.plat != null ? ridOdl(woz, { lat: x.plat, lon: x.plon }) : null;
        return `<tr class="${x.wiek > 60 ? 'old' : ''}"><td><span class="riddot" style="background:${ridKol(x)}"></span><input class="ridinp" data-rn="${esc(x.klucz)}" data-c="${esc(x.czyj)}" value="${esc(x.nazwa)}" placeholder="${esc(x.id || 'bez numeru')}" maxlength="24" aria-label="Nazwa drona"><div class="mu ridid">${esc(x.id || 'numer jeszcze nie przyszedł')} · ${esc(x.mac)}${x.op ? ' · operator ' + esc(x.op) : ''}</div></td>
          <td><select class="ridinp" data-rc="${esc(x.klucz)}" data-n="${esc(x.nazwa)}" aria-label="Czyj dron">${[['', 'nieoznaczony'], ['nasz', 'nasz'], ['obcy', 'obcy']].map(([k, n]) => `<option value="${k}" ${x.czyj === k ? 'selected' : ''}>${n}</option>`).join('')}</select></td>
          <td><b style="${x.h > LIMIT_H ? 'color:var(--bad)' : ''}">${x.h != null ? Math.round(x.h) + ' m' : '—'}</b><div class="mu">${x.alt != null ? Math.round(x.alt) + ' m n.p.m.' : ''}</div></td><td>${ridKm(x.spd)}</td>
          <td>${o ? `${ridM(o.m)} ${ridStrona(o.az)}` : x.lat == null ? 'bez pozycji' : '—'}</td><td>${p ? `${ridM(p.m)} ${ridStrona(p.az)}` : '—'}</td><td>${x.rssi != null ? Math.round(x.rssi) + ' dBm' : '—'}<div class="mu">${esc({ wifi: 'Wi-Fi', nan: 'Wi-Fi NAN', ble: 'Bluetooth' }[x.src] || '')}</div></td>
          <td>${ridWiek(x.wiek)} temu</td><td>${x.lat != null ? `<button class="btn sm" data-rgo="${esc(x.mac)}">Na mapie</button>` : ''}</td></tr>`; }).join('')}</table></div>`
        : `<div class="mu">${Rid.flt === 'wszystkie' ? 'Od 6 godzin odbiornik nie słyszał żadnego drona.' : D.jest ? 'Odbiornik działa i nasłuchuje. Teraz nic nie leci w zasięgu.' : 'Brak odbiornika — nie ma skąd wziąć danych.'}</div>`));
  }
  ridSet('#ridHist', `<div class="cap"><span>Przeloty z ostatnich 7 dni lotnych</span><span>${(D.dni || []).length ? `<select class="ridinp" id="ridDz" aria-label="Dzień do pobrania">${D.dni.map((x) => `<option>${esc(x)}</option>`).join('')}</select> <button class="btn sm" id="ridCsv">Pobierz CSV</button>` : ''}</span></div>`
    + ((Rid.hist || []).length ? `<div class="ridscr"><table><tr><th>Kiedy</th><th>Dron</th><th>Czyj</th><th>Czas w zasięgu</th><th>Najwyżej</th><th>Najszybciej</th><th>Najlepszy sygnał</th></tr>${Rid.hist.slice(0, 40).map((p) => `<tr><td>${ridDzien(p.start)} ${ridHm(p.start)}–${ridHm(p.koniec)}</td><td><b>${esc(p.nazwa || p.klucz)}</b>${p.nazwa ? `<div class="mu ridid">${esc(p.klucz)}</div>` : ''}</td><td>${esc(p.czyj || 'nieoznaczony')}</td><td>${ridWiek(Math.max(1, p.koniec - p.start))}</td><td style="${p.maxh > LIMIT_H ? 'color:var(--bad);font-weight:700' : ''}">${p.maxh != null ? Math.round(p.maxh) + ' m' : '—'}</td><td>${ridKm(p.maxspd)}</td><td>${p.rssi != null ? Math.round(p.rssi) + ' dBm' : '—'}</td></tr>`).join('')}</table></div>` : '<div class="mu">Jeszcze nic nie zapisano. Serwer sam zapisuje każdy usłyszany dron i trzyma zapis 30 dni.</div>'));
  ridSet('#ridInfo', `<div class="cap"><span>Co odbiornik widzi, a czego nie</span></div><ul class="pts"><li>Widzi drony, które nadają Remote ID przez Wi-Fi 2,4 GHz albo Bluetooth. Zasięg to zwykle kilkaset metrów, więcej z anteną wysoko na dachu.</li><li>Nie widzi dronów bez Remote ID: samoróbek FPV, starszych modeli i dronów z wyłączonym nadawaniem. Pusta lista nie znaczy, że niebo jest puste.</li><li>Pozycję, wysokość i numer podaje sam dron. Tych danych nikt nie potwierdza.</li><li>Dowódca widzi te drony na mapie i w zakładce BSP w aplikacji, bez podłączania odbiornika do laptopa.</li></ul>`);

  if (Rid.map) {
    Rid.lay.clearLayers(); const pts = [];
    if (woz) { L.circleMarker([woz.lat, woz.lon], { radius: 8, color: '#000', weight: 2, fillColor: '#FFD400', fillOpacity: 1 }).bindTooltip('Baza', { permanent: true, direction: 'bottom', className: 'ridlab' }).addTo(Rid.lay); pts.push([woz.lat, woz.lon]); }
    for (const x of D.drony) {
      if (x.lat == null || (x.wiek > 60 && Rid.flt !== 'wszystkie')) continue;
      const c = ridKol(x); pts.push([x.lat, x.lon]);
      if (x.slad.length > 1) L.polyline(x.slad.map((q) => [q[0], q[1]]), { color: c, weight: 3, opacity: .8 }).addTo(Rid.lay);
      if (x.plat != null) { L.polyline([[x.plat, x.plon], [x.lat, x.lon]], { color: c, weight: 1.5, dashArray: '4 5' }).addTo(Rid.lay); L.circleMarker([x.plat, x.plon], { radius: 6, color: c, weight: 3, fillColor: '#fff', fillOpacity: 1 }).bindTooltip('Pilot · ' + esc(ridNazwa(x)), { className: 'ridlab' }).addTo(Rid.lay); pts.push([x.plat, x.plon]); }
      L.marker([x.lat, x.lon], { icon: L.divIcon({ className: '', iconSize: [34, 34], iconAnchor: [17, 17], html: `<svg width="34" height="34" viewBox="0 0 34 34"><circle cx="17" cy="17" r="15" fill="${c}" stroke="#000" stroke-width="2"/><path d="M17 7l6 17-6-4-6 4z" fill="#000" transform="rotate(${Math.round(x.dir || 0)} 17 17)"/></svg>` }) }).bindTooltip(`<b>${esc(ridNazwa(x))}</b><br>${x.h != null ? Math.round(x.h) + ' m · ' : ''}${ridKm(x.spd)}`, { permanent: true, direction: 'right', offset: [16, 0], className: 'ridlab' }).addTo(Rid.lay);
    }
    const mac = D.drony.filter((x) => x.lat != null && x.wiek < 60).map((x) => x.mac); if (mac.some((x) => !(Rid.macs || []).includes(x))) Rid.fit = false;   // nowy dron — pokaż go
    Rid.macs = mac;
    if (!Rid.reka && pts.some((q) => !Rid.map.getBounds().contains(q))) Rid.fit = false;   // dron wyleciał poza widok, a nikt nie przesuwał mapy
    if (!Rid.fit && pts.length) { Rid.fit = true; if (pts.length > 1) Rid.map.fitBounds(pts, { padding: [50, 50], maxZoom: 16 }); else Rid.map.setView(pts[0], 15); }
  }
}
async function ridLoad() {
  if (Rid.busy) return; Rid.busy = true;
  try { Rid.d = await api('rid'); if (Date.now() - Rid.histT > 30000) { Rid.histT = Date.now(); Rid.hist = await api('rid-historia'); } }
  catch (e) { Rid.d = { jest: false, drony: [], dni: [], blad: e.message }; }
  finally { Rid.busy = false; }
  if (view === RIDV) ridDraw();
}
/* wejście w zakładkę: szkielet raz, kolejne odświeżenia panelu go nie ruszają */
function ridOpen() { if (!$('#ridRoot')) { $('#view').innerHTML = ridView(); ridMapa(); } if (Rid.d) ridDraw(); else ridLoad(); }
setInterval(() => { if (view === RIDV && !document.hidden) ridLoad(); }, 2000);

document.addEventListener('change', async (ev) => {
  const e = ev.target; if (!e.dataset) return;
  const n = e.dataset.rn, c = e.dataset.rc; if (n == null && c == null) return;
  if (Rid.sim) { toast('W symulacji nazw nie zapisuję'); return; }
  try { await api('rid-ust', n != null ? { klucz: n, nazwa: e.value.trim(), czyj: e.dataset.c } : { klucz: c, nazwa: e.dataset.n, czyj: e.value }); toast('Zapisane'); e.blur(); Rid.histT = 0; ridLoad(); } catch (x) { toast(x.message, 1); }
});
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('button'); if (!b || !b.closest('#ridRoot')) return;
  try {
    if (b.id === 'ridSym') { ridSym(!Rid.sim); ridDraw(); }
    else if (b.id === 'ridFit') { Rid.fit = Rid.reka = false; ridDraw(); }
    else if (b.id === 'ridSzukaj') { await api('rid-szukaj', {}); toast('Szukam odbiornika na portach USB — do 20 s'); }
    else if (b.id === 'ridCsv') { const a = document.createElement('a'); a.href = 'api/rid-csv?dzien=' + encodeURIComponent($('#ridDz').value); a.download = `drony-${$('#ridDz').value}.csv`; a.click(); }
    else if (b.dataset.rflt) { Rid.flt = b.dataset.rflt; ridDraw(); }
    else if (b.dataset.rgo) { const x = ridDane().drony.find((q) => q.mac === b.dataset.rgo); if (x) { Rid.reka = true; Rid.map.setView([x.lat, x.lon], 16); $('#ridMap').scrollIntoView({ behavior: 'smooth', block: 'center' }); } }
  } catch (x) { toast(x.message, 1); }
});
