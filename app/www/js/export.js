/* MeSAR — eksport plików: ślad GPX i raport z akcji (HTML do wydruku jako PDF).
 * W aplikacji natywnej plik trafia do pamięci podręcznej i otwiera się systemowe „Udostępnij”
 * (zapis w Plikach, mail, AirDrop, drukowanie do PDF). W przeglądarce plik się pobiera. */
import { A, me, label, teamList, teamSectors, teamStatus, clues } from './sar.js';
import { REPORT, REPORT_LABEL, SECTOR_STATUS, TASK_KIND, DEBRIEF_COND, TEAM_TYPE, POINT_KIND } from './sarproto.js';
import { getPhoto } from './photos.js';
import { esc } from './util.js';

const native = () => window.Capacitor?.isNativePlatform?.();
const P = () => window.Capacitor?.Plugins || {};
const stamp = () => new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
const iso = (ts) => new Date(ts).toISOString();
const hhmm = (ts) => new Date(ts).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
const slug = (s) => String(s || 'akcja').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').replace(/[^\w-]+/g, '-').replace(/-+/g, '-').slice(0, 40);

export async function saveFile(name, text, mime) {
  if (native() && P().Filesystem && P().Share) {
    const r = await P().Filesystem.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' });
    await P().Share.share({ title: name, url: r.uri, dialogTitle: 'Zapisz lub wyślij' });
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: mime }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* GPX: jeden <trk> na osobę; ids — kogo eksportować */
export function gpx(ids, title) {
  const trk = ids.map((id) => {
    const m = A.members.get(id);
    if (!m || m.track.length < 2) return '';
    return `<trk><name>${esc(label(id))}</name><trkseg>${m.track.map(([la, lo, t]) => `<trkpt lat="${la.toFixed(6)}" lon="${lo.toFixed(6)}"><time>${iso(t)}</time></trkpt>`).join('')}</trkseg></trk>`;
  }).join('\n');
  const wpt = A.log.filter((e) => e.lat != null && !e.deleted && e.kind === 'meldunek').map((e) => `<wpt lat="${e.lat.toFixed(6)}" lon="${e.lon.toFixed(6)}"><time>${iso(e.ts)}</time><name>${esc(label(e.id) + ': ' + e.text)}</name></wpt>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="MeSAR" xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>${esc(title)}</name><time>${iso(Date.now())}</time></metadata>\n${wpt}\n${trk}\n</gpx>\n`;
}
export async function exportMyGpx() {
  const name = `MeSAR-${slug(A.action?.name)}-${label(me.id)}-${stamp()}.gpx`;
  await saveFile(name, gpx([me.id], `${A.action?.name || 'MeSAR'} – ${label(me.id)}`), 'application/gpx+xml');
}
export async function exportAllGpx() {
  const ids = [...A.members.keys()].filter((i) => i !== 0).sort();
  await saveFile(`MeSAR-${slug(A.action?.name)}-slady-${stamp()}.gpx`, gpx(ids, A.action?.name || 'MeSAR'), 'application/gpx+xml');
}

/* raport dowódcy: dane akcji, obsada, sektory z pokryciem, dziennik. Otwórz i „Drukuj → Zapisz jako PDF”. */
const CSS = `body{font:14px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;margin:24px;color:#111}h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:22px 0 6px;border-bottom:2px solid #111;padding-bottom:4px}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:5px 8px;border-bottom:1px solid #ccc;vertical-align:top}th{width:180px;color:#444;font-weight:600}small{color:#666}.m{color:#555}img{max-width:220px;border-radius:6px}.line{border-bottom:1px solid #999;height:28px}@media print{body{margin:12mm}}`;
const PRIO = { 1: 'wysoki', 2: 'normalny', 3: 'niski' };
const RATING = ['do sprawdzenia', 'WAŻNE', 'odrzucone'];

/* karta zadania na odprawę (A4): sektor, cel, powrót, opis zaginionego, miejsce na raport po powrocie */
export async function exportTaskCard({ sector, task = {}, secName, teams = [], wywiad = {}, area = 0, profileName = '' }) {
  const a = A.action || {}, t = task || {};
  const pts = (sector.points || []).map((p, i) => `<tr><td>${String.fromCharCode(65 + i)}</td><td>${p.lat.toFixed(5)} N</td><td>${p.lon.toFixed(5)} E</td></tr>`).join('');
  const html = `<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Karta zadania ${secName(sector.no)}</title><style>${CSS}</style></head><body>
<h1>Karta zadania · ${secName(sector.no)}</h1><div class="m">${esc(a.name || 'Akcja')} · wydano ${new Date().toLocaleString('pl-PL')} · MeSAR</div>
<h2>Zadanie</h2><table>
<tr><th>Zespół</th><td>${esc(teams.join(', ') || '—')}${sector.team ? ' · ' + ((A.teams.get(sector.team) || {}).ids || []).map((i) => esc(label(i))).join(', ') : ''}</td></tr>
<tr><th>Rodzaj przeszukania</th><td>${esc(TASK_KIND[t.kind] || '—')}</td></tr><tr><th>Priorytet</th><td>${esc(PRIO[t.prio] || '—')}</td></tr>
<tr><th>Cel</th><td>${esc(t.goal || '—')}</td></tr><tr><th>Powrót do</th><td><b>${t.due ? hhmm(t.due) : '—'}</b></td></tr>
<tr><th>Uwagi</th><td>${esc(t.notes || '—').replace(/\n/g, '<br>')}</td></tr>
<tr><th>Powierzchnia</th><td>${area.toLocaleString('pl-PL', { maximumFractionDigits: 1 })} ha</td></tr></table>
<h2>Narożniki sektora</h2><table><tr><th>Pkt</th><th>Szerokość</th><th>Długość</th></tr>${pts}</table>
<h2>Osoba zaginiona</h2><table>${[['Kto', wywiad.kto], ['Wiek', wywiad.wiek], ['Ubiór i wygląd', wywiad.ubior], ['Zdrowie', wywiad.zdrowie], ['Profil', profileName], ['Ostatnio widziany', wywiad.kiedy], ['Kierunek / cel', wywiad.kierunek]].filter(([, v]) => v).map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`).join('') || '<tr><td>—</td></tr>'}</table>
<h2>Łączność i bezpieczeństwo</h2><table><tr><th>Brak kontaktu</th><td>Dowódca alarmuje po kilku minutach ciszy. Co jakiś czas sprawdź, czy radio i telefon mają zasięg.</td></tr><tr><th>Po odnalezieniu</th><td>Meldunek ODNALEZIONO, nie zostawiać osoby samej, pierwsza pomoc, czekać na decyzję dowódcy.</td></tr></table>
<h2>Raport po powrocie (wypełnij)</h2><table><tr><th>Przeszukano (%)</th><td class="line"></td></tr><tr><th>Warunki</th><td>dobre / średnie / słabe</td></tr><tr><th>Znaleziska</th><td class="line"></td></tr><tr><th>Miejsca nieprzeszukane</th><td class="line"></td></tr><tr><th>Uwagi</th><td class="line"></td></tr><tr><th>Godzina powrotu, podpis</th><td class="line"></td></tr></table>
</body></html>`;
  await saveFile(`MeSAR-karta-${secName(sector.no)}-${stamp()}.html`, html, 'text/html');
}

/* Karta zadania ZESPOŁU (do druku / PDF): zadanie, skład, zagrożenia, szkic sektorów, uwagi, meldunek po powrocie.
 * Bez danych osobowych z wywiadu — rysopis dowódca przekazuje na odprawie. Szkic sektorów jest wektorowy (bez podkładu),
 * więc działa bez internetu; pełną mapę z podkładem daje „Wydruk mapy”. */
export async function exportTeamCard({ team, secName, area = () => 0, lkp = null, unit = '' }) {
  const lw = (x) => Math.max(52, secName(x.no).length * 9 + 12);
  const a = A.action || {}, secs = teamSectors(team.no).filter((x) => x.points && x.points.length >= 3);
  const tasks = secs.map((x) => A.tasks.get(x.no)).filter(Boolean);
  const due = tasks.map((t) => t.due).filter(Boolean).sort()[0];
  const zad = tasks.map((t) => `${secName(t.no)}: ${TASK_KIND[t.kind] || ''}${t.goal ? ' – ' + t.goal : ''}${t.notes ? ' (' + t.notes + ')' : ''}`).join('\n');
  const ids = team.ids || [];
  const rows = ids.map((i) => `<tr><td>${esc(label(i))}</td><td>${i === team.nav ? 'nawigator' : 'ratownik'}</td><td>${i}</td></tr>`).join('') + '<tr><td>&nbsp;</td><td></td><td></td></tr>'.repeat(Math.max(2, 6 - ids.length));
  // szkic: rzut lokalny w metrach
  let svg = '<div class="box" style="height:60mm"></div>';
  const all = secs.flatMap((x) => x.points);
  if (all.length) {
    const extra = [lkp, a.baseLat != null ? { lat: a.baseLat, lon: a.baseLon } : null].filter(Boolean);
    const lat0 = all[0].lat, kx = 111320 * Math.cos(lat0 * Math.PI / 180), ky = 111320;
    const X = (p) => p.lon * kx, Y = (p) => -p.lat * ky;
    const bx = [...all], xs = bx.map(X), ys = bx.map(Y);
    let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const pad = Math.max(x1 - x0, y1 - y0) * 0.25 + 20; x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
    const W = 700, H = 380, sc = Math.min(W / (x1 - x0), H / (y1 - y0)), ox = (W - (x1 - x0) * sc) / 2, oy = (H - (y1 - y0) * sc) / 2;
    const px = (p) => [(X(p) - x0) * sc + ox, (Y(p) - y0) * sc + oy], f = (n) => n.toFixed(1);
    const bar = [50, 100, 200, 500, 1000, 2000].find((m) => m * sc > 90) || 5000;
    const inb = (p) => { const [x, y] = px(p); return x > 8 && x < W - 8 && y > 8 && y < H - 8; };
    svg = `<svg viewBox="0 0 ${W} ${H}" class="map" role="img" aria-label="Szkic sektorów zespołu"><rect width="${W}" height="${H}" fill="#f6f7f3" stroke="#111"/>
${secs.map((x) => { const P = x.points.map(px), c = P.reduce((m, q) => [m[0] + q[0] / P.length, m[1] + q[1] / P.length], [0, 0]); return `<polygon points="${P.map((q) => f(q[0]) + ',' + f(q[1])).join(' ')}" fill="rgba(215,38,30,.12)" stroke="#d7261e" stroke-width="2.5" stroke-dasharray="7 4"/>${P.map((q, i) => `<circle cx="${f(q[0])}" cy="${f(q[1])}" r="3" fill="#d7261e"/><text x="${f(q[0] + 5)}" y="${f(q[1] - 5)}" font-size="11">${String.fromCharCode(65 + i)}</text>`).join('')}<rect x="${f(c[0] - lw(x) / 2)}" y="${f(c[1] - 11)}" width="${lw(x)}" height="22" rx="4" fill="#fff" stroke="#111"/><text x="${f(c[0])}" y="${f(c[1] + 5)}" font-size="13" font-weight="700" text-anchor="middle">${esc(secName(x.no))}</text>`; }).join('')}
${lkp && inb(lkp) ? (([x, y]) => `<path d="M${f(x)} ${f(y - 7)}l7 7-7 7-7-7z" fill="#111"/><text x="${f(x + 10)}" y="${f(y + 4)}" font-size="11">LKP</text>`)(px(lkp)) : ''}
${extra[extra.length - 1] && a.baseLat != null && inb(extra[extra.length - 1]) ? (([x, y]) => `<rect x="${f(x - 6)}" y="${f(y - 6)}" width="12" height="12" fill="#ffd400" stroke="#111"/><text x="${f(x + 10)}" y="${f(y + 4)}" font-size="11">sztab</text>`)(px(extra[extra.length - 1])) : ''}
<path d="M${W - 30} 44V14m0 0l-6 10m6-10l6 10" stroke="#111" stroke-width="2" fill="none"/><text x="${W - 30}" y="58" font-size="12" text-anchor="middle" font-weight="700">N</text>
<path d="M16 ${H - 16}h${f(bar * sc)}m0-5v10M16 ${H - 21}v10" stroke="#111" stroke-width="2" fill="none"/><text x="16" y="${H - 26}" font-size="11">${bar >= 1000 ? bar / 1000 + ' km' : bar + ' m'}</text></svg>`;
  }
  const corners = secs.map((x) => `<tr><td><b>${esc(secName(x.no))}</b></td><td>${x.points.map((p, i) => `${String.fromCharCode(65 + i)} ${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}`).join(' · ')}</td></tr>`).join('');
  const chip = (k, v) => `<div class="chip"><span>${k}</span><b>${v || '&nbsp;'}</b></div>`;
  const html = `<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Karta zespołu ${esc(team.name)}</title><style>
body{font:12.5px/1.4 -apple-system,Segoe UI,Roboto,sans-serif;margin:0;background:#dfe3e6;color:#111}
.bar{max-width:190mm;margin:10px auto;display:flex;gap:8px;align-items:center}.bar button{font:700 14px inherit;padding:10px 18px;border-radius:10px;border:2px solid #111;background:#ffd400;color:#000;cursor:pointer}.bar span{font-size:12px;color:#444}
.page{background:#fff;max-width:190mm;margin:0 auto 20px;padding:10mm;box-sizing:border-box}
.top{display:flex;align-items:stretch;border:2px solid #111;border-radius:10px;overflow:hidden}.top .t{flex:none;background:#ffd400;padding:8px 16px;display:flex;flex-direction:column;justify-content:center;min-width:34mm}.top .t b{font-size:26px;line-height:1.05}.top .t span{font-size:11px}
.top .a{flex:1;background:#111;color:#fff;padding:8px 14px;display:flex;flex-direction:column;justify-content:center}.top .a b{font-size:17px}.top .a span{font-size:11px;color:#ddd;letter-spacing:.06em;text-transform:uppercase}
h2{font-size:11.5px;margin:12px 0 5px;letter-spacing:.05em;text-transform:uppercase;display:flex;align-items:center;gap:6px}h2 i{font-style:normal;background:#111;color:#ffd400;border-radius:50%;width:18px;height:18px;display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:800}
.chips{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:8px}.chip{border:1.5px solid #111;border-radius:8px;padding:4px 8px;min-height:11mm}.chip span{display:block;font-size:10px;color:#555;text-transform:uppercase;letter-spacing:.04em}.chip b{font-size:13px}
.box{border:1.5px solid #111;border-radius:8px;min-height:15mm;padding:5px 8px;white-space:pre-line}.g{display:grid;grid-template-columns:3fr 2fr;gap:10px}
table{border-collapse:separate;border-spacing:0;width:100%;border:1.5px solid #111;border-radius:8px;overflow:hidden}th,td{padding:4px 7px;text-align:left;vertical-align:top;border-bottom:1px solid #999}tr:last-child td{border-bottom:0}th{background:#111;color:#fff;font-size:10.5px;text-transform:uppercase;letter-spacing:.04em}
.map{width:100%;height:auto;display:block;border-radius:8px}.ln{border-bottom:1px dotted #111;height:7mm}.s{font-size:10.5px;color:#444}.ck{display:flex;gap:14px;flex-wrap:wrap;margin-top:5px;font-size:12px}
@media print{body{background:#fff}.bar{display:none}.page{margin:0;max-width:none;padding:0}@page{size:A4;margin:11mm}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body>
<div class="bar"><button onclick="print()">Drukuj / zapisz PDF</button><span>Karta jest gotowa do druku na A4.</span></div>
<div class="page"><div class="top"><div class="t"><span>zespół</span><b>${esc(team.name)}</b><span>${esc(TEAM_TYPE[team.kind] || '')}${team.unit ? ' · ' + esc(team.unit) : ''}</span></div><div class="a"><span>MeSAR · karta zespołu${unit ? ' · ' + esc(unit) : ''}</span><b>${esc(a.name || 'Akcja')}</b><span>wydano ${new Date().toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' })}</span></div></div>
<div class="chips">${chip('Sektory', secs.map((x) => esc(secName(x.no))).join(', ') || '—')}${chip('Powierzchnia', secs.length ? secs.reduce((n, x) => n + area(x.points), 0).toLocaleString('pl-PL', { maximumFractionDigits: 1 }) + ' ha' : '—')}${chip('Powrót do', due ? hhmm(due) : '')}${chip('Łączność', 'radio MeSAR' + (team.phone ? ' · ' + esc(team.phone) : ''))}</div>
<h2><i>1</i>Co robimy</h2><div class="box">${esc(zad)}</div>
<h2><i>2</i>Gdzie — sektory zespołu</h2>${svg}<div class="s">◆ ostatnie znane miejsce · ■ sztab · szkic bez podkładu, północ u góry</div>
${corners ? `<table style="margin-top:6px"><tr><th style="width:14%">Sektor</th><th>Narożniki (szer., dł.)</th></tr>${corners}</table>` : ''}
<div class="g"><div><h2><i>3</i>Kto idzie</h2><table><tr><th>Kryptonim</th><th style="width:28%">Funkcja</th><th style="width:20%">Nr radia</th></tr>${rows}</table>${team.extra ? `<div class="s">+ ${team.extra} os. bez radia</div>` : ''}</div>
<div><h2><i>4</i>Na co uważać</h2><div class="box" style="min-height:30mm">${esc(team.comment || '')}</div><h2><i>5</i>Sprzęt</h2><div class="box" style="min-height:14mm"></div></div></div>
<h2><i>6</i>Po powrocie — meldunek</h2><div class="ck"><span>☐ przeszukano całość</span><span>☐ część, ok. ____ %</span><span>warunki: ☐ dobre ☐ średnie ☐ słabe</span><span>znaleziska: ____</span></div><div class="ln"></div><div class="ln"></div>
<div class="ck"><span>godzina powrotu: ________</span><span>podpis nawigatora: ________________</span></div>
<div class="s" style="margin-top:8px">W razie zagrożenia: SOS w aplikacji lub na radiu, 112.</div></div></body></html>`;
  await saveFile(`MeSAR-karta-zespolu-${String(team.name).replace(/[^\p{L}\p{N}_-]+/gu, '_')}-${stamp()}.html`, html, 'text/html');
}

export async function exportReport({ wywiad = {}, coverage = () => 0, secName = (n) => 'S-' + n, clueNo = () => 0, html: asHtml = false } = {}) {
  const a = A.action || {};
  const start = a.startedAt ? new Date(a.startedAt) : null;
  const rows = (pairs) => pairs.filter(([, v]) => v).map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`).join('');
  const team = teamList().map((t) => `<tr><td>${esc(t.name)}</td><td>${esc(TEAM_TYPE[t.kind] || '')}${t.unit ? '<br><small>' + esc(t.unit) + '</small>' : ''}</td><td>${teamSectors(t.no).map((x) => secName(x.no)).join(', ') || '—'}</td><td>${(t.ids || []).map((i) => esc(label(i)) + (i === t.nav ? ` (nawigator${t.navName ? ': ' + esc(t.navName) : ''})` : '')).join(', ')}${t.extra ? `${(t.ids || []).length ? ' + ' : ''}${t.extra} os. bez radia` : ''}</td><td>${esc(REPORT_LABEL[teamStatus(t).status] || '')}</td><td>${esc(t.phone || '')}${t.comment ? '<br><small>' + esc(t.comment) + '</small>' : ''}</td></tr>`).join('');
  const secs = [...A.sectors.values()].map((s) => `<tr><td>${secName(s.no)}</td><td>${esc(SECTOR_STATUS[s.status] || '')}</td><td>${coverage(s)}%</td></tr>`).join('');
  const tasks = [...A.tasks.values()].filter((t) => t.sentAt).sort((x, y) => x.no - y.no).map((t) => `<tr><td>${secName(t.no)}</td><td>${esc(TASK_KIND[t.kind] || '')}${t.goal ? '<br><small>' + esc(t.goal) + '</small>' : ''}</td><td>${hhmm(t.sentAt)}${t.due ? ' → ' + hhmm(t.due) : ''}</td><td>${t.debrief ? `${esc(label(t.debrief.id))} ${hhmm(t.debrief.ts)}: ${t.debrief.pct}%, warunki ${esc((DEBRIEF_COND[t.debrief.cond] || '').toLowerCase())}, znalezisk ${t.debrief.clues}${t.debrief.text ? ', „' + esc(t.debrief.text) + '”' : ''}` : '<small>brak raportu</small>'}</td></tr>`).join('');
  let cl = '';
  for (const e of clues()) {
    const k = e.id + ':' + e.seq, ph = await getPhoto(k), meta = A.clueMeta[k] || {};
    cl += `<tr><td>${e.code === REPORT.FOUND ? '!' : clueNo(e)}</td><td>${hhmm(e.ts)}</td><td>${esc(label(e.id))}</td><td>${esc(e.text)}${e.lat != null ? `<br><small>${e.lat.toFixed(5)} N, ${e.lon.toFixed(5)} E${e.sector ? ' · ' + secName(e.sector) : ''}</small>` : ''}${ph ? `<br><img src="${ph}" alt="zdjęcie">` : ''}</td><td>${e.code === REPORT.FOUND ? '' : (meta.st != null ? ['nowy', 'sprawdzany', 'potwierdzony', 'wykluczony'][meta.st] + (meta.cred ? ', wiarygodność: ' + ['', 'pewna', 'prawdopodobna', 'niepewna'][meta.cred] : '') : RATING[meta.rating || 0])}</td></tr>`;
  }
  const log = A.log.map((e) => `<tr><td>${hhmm(e.ts)}</td><td>${esc(label(e.id))}</td><td>${esc(e.text)}${e.ack ? ` <small>(${esc(e.ack)})</small>` : ''}</td></tr>`).join('');
  const html = `<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Raport – ${esc(a.name || 'akcja')}</title>
<style>${CSS}</style></head><body>
<h1>Raport z akcji: ${esc(a.name || '—')}</h1><div class="m">Wygenerowano ${new Date().toLocaleString('pl-PL')} · MeSAR</div>
<h2>Akcja</h2><table>${rows([['Start', start && start.toLocaleString('pl-PL')], ['Czas trwania', start && Math.round(((a.endedAt || Date.now()) - start) / 60000) + ' min'], ['Punkt bazowy', a.baseLat != null && `${a.baseLat.toFixed(5)} N, ${a.baseLon.toFixed(5)} E`], ['Pozycja co', a.interval && a.interval + ' s'], ['Nr zdarzenia / SWD', wywiad.swd]])}</table>
<h2>Osoba zaginiona</h2><table>${rows([['Imię / kryptonim', wywiad.kto], ['Wiek', wywiad.wiek], ['Ubiór i wygląd', wywiad.ubior], ['Zdrowie', wywiad.zdrowie], ['Profil', wywiad.profileName], ['Ostatnio widziany', wywiad.kiedy], ['Kto widział', wywiad.ktoWidzial], ['Kierunek / cel', wywiad.kierunek], ['Ostatnie znane miejsce', wywiad.lkp && `${wywiad.lkp.lat.toFixed(5)} N, ${wywiad.lkp.lon.toFixed(5)} E`], ['Kręgi ISRID', wywiad.rings], ['Zgłaszający', wywiad.zglaszajacy]]) || '<tr><td>—</td></tr>'}</table>
<h2>Zespoły</h2><table><tr><th>Kryptonim</th><th>Rodzaj</th><th>Sektory</th><th>Skład</th><th>Status</th><th>Telefon / uwagi</th></tr>${team || '<tr><td colspan="6">brak</td></tr>'}</table>
<h2>Sektory</h2><table><tr><th>Sektor</th><th>Status</th><th>Pokrycie (szac.)</th></tr>${secs || '<tr><td colspan="3">brak</td></tr>'}</table>
<h2>Punkty</h2><table><tr><th>Nazwa</th><th>Rodzaj</th><th>Pozycja</th><th>Promień</th><th>Notatka</th></tr>${[...A.points.values()].map((p) => `<tr><td>${esc(p.name)}</td><td>${esc(POINT_KIND[p.kind] || '')}</td><td>${p.lat.toFixed(5)} N, ${p.lon.toFixed(5)} E</td><td>${p.radius ? p.radius + ' m' : '—'}</td><td>${esc(p.note || '')}</td></tr>`).join('') || '<tr><td colspan="5">brak</td></tr>'}</table>
<h2>Zadania</h2><table><tr><th>Sektor</th><th>Zadanie</th><th>Wydano → powrót</th><th>Raport po powrocie</th></tr>${tasks || '<tr><td colspan="4">brak</td></tr>'}</table>
<h2>Znaleziska</h2><table><tr><th>Nr</th><th>Czas</th><th>Kto</th><th>Opis</th><th>Ocena</th></tr>${cl || '<tr><td colspan="5">brak</td></tr>'}</table>
<h2>Dziennik</h2><table><tr><th>Czas</th><th>Kto</th><th>Zdarzenie</th></tr>${log || '<tr><td colspan="3">pusty</td></tr>'}</table>
<p class="m">Pokrycie liczone z punktów pozycji, które doszły przez radio. Ślady wszystkich osób w osobnym pliku GPX.</p>
</body></html>`;
  if (asHtml) return html;   // podgląd (demo z samouczkiem) zamiast zapisu pliku
  await saveFile(`MeSAR-${slug(a.name)}-raport-${stamp()}.html`, html, 'text/html');
}
export { REPORT_LABEL };
