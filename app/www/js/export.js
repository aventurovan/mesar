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
  const wpt = A.log.filter((e) => e.lat != null && e.kind === 'meldunek').map((e) => `<wpt lat="${e.lat.toFixed(6)}" lon="${e.lon.toFixed(6)}"><time>${iso(e.ts)}</time><name>${esc(label(e.id) + ': ' + e.text)}</name></wpt>`).join('\n');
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

export async function exportReport({ wywiad = {}, coverage = () => 0, secName = (n) => 'S-' + n, clueNo = () => 0 } = {}) {
  const a = A.action || {};
  const start = a.startedAt ? new Date(a.startedAt) : null;
  const rows = (pairs) => pairs.filter(([, v]) => v).map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`).join('');
  const team = teamList().map((t) => `<tr><td>${esc(t.name)}</td><td>${esc(TEAM_TYPE[t.kind] || '')}${t.unit ? '<br><small>' + esc(t.unit) + '</small>' : ''}</td><td>${teamSectors(t.no).map((x) => secName(x.no)).join(', ') || '—'}</td><td>${(t.ids || []).map((i) => esc(label(i)) + (i === t.nav ? ' (nawigator)' : '')).join(', ')}${t.extra ? `${(t.ids || []).length ? ' + ' : ''}${t.extra} os. bez radia` : ''}</td><td>${esc(REPORT_LABEL[teamStatus(t).status] || '')}</td><td>${esc(t.phone || '')}${t.comment ? '<br><small>' + esc(t.comment) + '</small>' : ''}</td></tr>`).join('');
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
<h2>Akcja</h2><table>${rows([['Start', start && start.toLocaleString('pl-PL')], ['Czas trwania', start && Math.round((Date.now() - start) / 60000) + ' min'], ['Punkt bazowy', a.baseLat != null && `${a.baseLat.toFixed(5)} N, ${a.baseLon.toFixed(5)} E`], ['Pozycja co', a.interval && a.interval + ' s'], ['Nr zdarzenia / SWD', wywiad.swd]])}</table>
<h2>Osoba zaginiona</h2><table>${rows([['Imię / kryptonim', wywiad.kto], ['Wiek', wywiad.wiek], ['Ubiór i wygląd', wywiad.ubior], ['Zdrowie', wywiad.zdrowie], ['Profil', wywiad.profileName], ['Ostatnio widziany', wywiad.kiedy], ['Kto widział', wywiad.ktoWidzial], ['Kierunek / cel', wywiad.kierunek], ['Ostatnie znane miejsce', wywiad.lkp && `${wywiad.lkp.lat.toFixed(5)} N, ${wywiad.lkp.lon.toFixed(5)} E`], ['Kręgi ISRID', wywiad.rings], ['Zgłaszający', wywiad.zglaszajacy]]) || '<tr><td>—</td></tr>'}</table>
<h2>Zespoły</h2><table><tr><th>Kryptonim</th><th>Rodzaj</th><th>Sektory</th><th>Skład</th><th>Status</th><th>Telefon / uwagi</th></tr>${team || '<tr><td colspan="6">brak</td></tr>'}</table>
<h2>Sektory</h2><table><tr><th>Sektor</th><th>Status</th><th>Pokrycie (szac.)</th></tr>${secs || '<tr><td colspan="3">brak</td></tr>'}</table>
<h2>Punkty</h2><table><tr><th>Nazwa</th><th>Rodzaj</th><th>Pozycja</th><th>Promień</th><th>Notatka</th></tr>${[...A.points.values()].map((p) => `<tr><td>${esc(p.name)}</td><td>${esc(POINT_KIND[p.kind] || '')}</td><td>${p.lat.toFixed(5)} N, ${p.lon.toFixed(5)} E</td><td>${p.radius ? p.radius + ' m' : '—'}</td><td>${esc(p.note || '')}</td></tr>`).join('') || '<tr><td colspan="5">brak</td></tr>'}</table>
<h2>Zadania</h2><table><tr><th>Sektor</th><th>Zadanie</th><th>Wydano → powrót</th><th>Raport po powrocie</th></tr>${tasks || '<tr><td colspan="4">brak</td></tr>'}</table>
<h2>Znaleziska</h2><table><tr><th>Nr</th><th>Czas</th><th>Kto</th><th>Opis</th><th>Ocena</th></tr>${cl || '<tr><td colspan="5">brak</td></tr>'}</table>
<h2>Dziennik</h2><table><tr><th>Czas</th><th>Kto</th><th>Zdarzenie</th></tr>${log || '<tr><td colspan="3">pusty</td></tr>'}</table>
<p class="m">Pokrycie liczone z punktów pozycji, które doszły przez radio. Ślady wszystkich osób w osobnym pliku GPX.</p>
</body></html>`;
  await saveFile(`MeSAR-${slug(a.name)}-raport-${stamp()}.html`, html, 'text/html');
}
export { REPORT_LABEL };
