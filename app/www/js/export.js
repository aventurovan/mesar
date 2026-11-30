/* MeSAR — eksport plików: ślad GPX i raport z akcji (HTML do wydruku jako PDF).
 * W aplikacji natywnej plik trafia do pamięci podręcznej i otwiera się systemowe „Udostępnij”
 * (zapis w Plikach, mail, AirDrop, drukowanie do PDF). W przeglądarce plik się pobiera. */
import { A, me, label, TEAMS } from './sar.js';
import { REPORT_LABEL, SECTOR_STATUS } from './sarproto.js';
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
export async function exportReport({ wywiad = {}, coverage = () => 0, secName = (n) => 'S-' + n } = {}) {
  const a = A.action || {};
  const start = a.startedAt ? new Date(a.startedAt) : null;
  const rows = (pairs) => pairs.filter(([, v]) => v).map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`).join('');
  const team = Object.entries(TEAMS).map(([t, ids]) => `<tr><th>${t}</th><td>${ids.map((i, n) => esc(label(i)) + (n === 0 ? ' (nawigator)' : '')).join(', ')}</td></tr>`).join('');
  const secs = [...A.sectors.values()].map((s) => `<tr><td>${secName(s.no)}</td><td>${esc(SECTOR_STATUS[s.status] || '')}</td><td>${coverage(s)}%</td></tr>`).join('');
  const log = A.log.map((e) => `<tr><td>${hhmm(e.ts)}</td><td>${esc(label(e.id))}</td><td>${esc(e.text)}${e.ack ? ` <small>(${esc(e.ack)})</small>` : ''}</td></tr>`).join('');
  const html = `<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Raport – ${esc(a.name || 'akcja')}</title>
<style>body{font:14px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;margin:24px;color:#111}h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;margin:22px 0 6px;border-bottom:2px solid #111;padding-bottom:4px}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:5px 8px;border-bottom:1px solid #ccc;vertical-align:top}th{width:180px;color:#444;font-weight:600}small{color:#666}.m{color:#555}@media print{body{margin:12mm}}</style></head><body>
<h1>Raport z akcji: ${esc(a.name || '—')}</h1><div class="m">Wygenerowano ${new Date().toLocaleString('pl-PL')} · MeSAR</div>
<h2>Akcja</h2><table>${rows([['Start', start && start.toLocaleString('pl-PL')], ['Czas trwania', start && Math.round((Date.now() - start) / 60000) + ' min'], ['Punkt bazowy', a.baseLat != null && `${a.baseLat.toFixed(5)} N, ${a.baseLon.toFixed(5)} E`], ['Pozycja co', a.interval && a.interval + ' s'], ['Nr zdarzenia / SWD', wywiad.swd]])}</table>
<h2>Osoba zaginiona</h2><table>${rows([['Imię / kryptonim', wywiad.kto], ['Wiek', wywiad.wiek], ['Ubiór i wygląd', wywiad.ubior], ['Zdrowie', wywiad.zdrowie], ['Profil', wywiad.profileName], ['Ostatnio widziany', wywiad.kiedy], ['Kto widział', wywiad.ktoWidzial], ['Kierunek / cel', wywiad.kierunek], ['Ostatnie znane miejsce', wywiad.lkp && `${wywiad.lkp.lat.toFixed(5)} N, ${wywiad.lkp.lon.toFixed(5)} E`], ['Zgłaszający', wywiad.zglaszajacy]]) || '<tr><td>—</td></tr>'}</table>
<h2>Obsada</h2><table>${team}<tr><th>Dowódca</th><td>${esc(label(0))} (wóz)</td></tr></table>
<h2>Sektory</h2><table><tr><th>Sektor</th><th>Status</th><th>Pokrycie (szac.)</th></tr>${secs || '<tr><td colspan="3">brak</td></tr>'}</table>
<h2>Dziennik</h2><table><tr><th>Czas</th><th>Kto</th><th>Zdarzenie</th></tr>${log || '<tr><td colspan="3">pusty</td></tr>'}</table>
<p class="m">Pokrycie liczone z punktów pozycji, które doszły przez radio. Ślady wszystkich osób w osobnym pliku GPX.</p>
</body></html>`;
  await saveFile(`MeSAR-${slug(a.name)}-raport-${stamp()}.html`, html, 'text/html');
}
export { REPORT_LABEL };
