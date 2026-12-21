/* MeSAR — wspólne symbole mapy (aplikacja dowódcy i ekran sztabu): znaczniki zespołów, punktów oraz rozsuwanie
 * znaczników, które stoją w tym samym miejscu. Moduł nie zna stanu akcji — dostaje gotowe wartości. */
export const MK = { cy: '#00E5FF', am: '#FFAB00', bl: '#40C4FF', mg: '#E040FB', rd: '#FF1744', gr: '#00E676', halo: '#05070A' };
/* kolor według rodzaju zespołu: psy i dron — bursztyn, quad/4x4 — niebieski, piesi — cyjan */
export const kindCol = (k) => ([1, 2, 9, 10].includes(k) ? MK.am : k === 3 ? MK.bl : MK.cy);
/* 21.12.2026 (makieta „Zespoły na mapie”): każdy zespół ma swój stały kolor — znacznik i obrys jego sektora. Bez czerwieni i bursztynu
   (zarezerwowane dla SOS i ciszy) i bez cyjanu (ratownik bez zespołu). */
export const TEAM_PAL = ['#1E88E5', '#8E24AA', '#00897B', '#D81B60', '#3949AB', '#7CB342', '#6D4C41', '#5E35B1', '#9E9D24', '#00838F'];
export const teamCol = (no) => TEAM_PAL[((+no || 1) - 1) % TEAM_PAL.length];

/* kurs z ostatnich pozycji (co najmniej 10 m ruchu, ślad młodszy niż 3 min); stoi → brak stożka */
export function headingOf(m) {
  const t = m.track; if (!t || t.length < 2) return null;
  const b = t[t.length - 1]; if (b[2] && Date.now() - b[2] > 3 * 60e3) return null;
  for (let i = t.length - 2; i >= 0 && i >= t.length - 15; i--) {
    const a = t[i], dy = (b[0] - a[0]) * 111320, dx = (b[1] - a[1]) * 111320 * Math.cos(b[0] * Math.PI / 180);
    if (dx * dx + dy * dy >= 100) return (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;
  }
  return null;
}

export const TEAM_S = 76;   // bok pola znacznika; sam symbol z pierścieniem ma 46 px
/* znacznik zespołu / ratownika: kształt według rodzaju (0/7 romb, 8 tyraliera, 1 K9, 9 T, 10 R, 2 dron, 3 4x4),
   pierścień łączności (ok / late / lost), stożek kursu, etykieta pod spodem.
   o: { kind, text, heading, ring, grey, pill (gotowy HTML), bad, k (skala) } → HTML do L.divIcon */
export function teamSvg(o) {
  const k = o.kind || 0, c = o.grey ? '#9aa3ad' : o.col || kindCol(k), hd = o.heading, S = TEAM_S, C = S / 2, tc = o.col && !o.grey ? '#fff' : '#000';
  const cone = hd == null ? '' : (() => { const a1 = (hd - 22.5 - 90) * Math.PI / 180, a2 = (hd + 22.5 - 90) * Math.PI / 180, r = 36; return `<path d="M${C} ${C}L${(C + r * Math.cos(a1)).toFixed(1)} ${(C + r * Math.sin(a1)).toFixed(1)}A${r} ${r} 0 0 1 ${(C + r * Math.cos(a2)).toFixed(1)} ${(C + r * Math.sin(a2)).toFixed(1)}Z" fill="${c}" opacity=".28"/>`; })();
  const ring = o.ring === 'lost' ? `<circle class="mkpulse" cx="${C}" cy="${C}" r="22" fill="none" stroke="${MK.rd}" stroke-width="2.5"/>` : o.ring === 'late' ? `<circle cx="${C}" cy="${C}" r="22" fill="none" stroke="${MK.am}" stroke-width="2.5" stroke-dasharray="5 4"/>` : `<circle cx="${C}" cy="${C}" r="22" fill="none" stroke="${c}" stroke-width="2.5"/>`;
  const txt = (t, fs = 12) => `<text x="${C}" y="${C + fs / 2.6}" font-size="${fs}" font-weight="800" text-anchor="middle" fill="${tc}" font-family="Inter,sans-serif">${t}</text>`;
  const label = String(o.text ?? '');
  const shape = k === 2 ? `<path d="M${C - 11} ${C - 11}L${C + 11} ${C + 11}M${C + 11} ${C - 11}L${C - 11} ${C + 11}" stroke="${MK.halo}" stroke-width="6" stroke-linecap="round"/><path d="M${C - 11} ${C - 11}L${C + 11} ${C + 11}M${C + 11} ${C - 11}L${C - 11} ${C + 11}" stroke="${c}" stroke-width="3" stroke-linecap="round"/>${[[-12, -12], [12, -12], [-12, 12], [12, 12]].map(([x, y]) => `<circle cx="${C + x}" cy="${C + y}" r="6.5" fill="rgba(5,7,10,.85)" stroke="${c}" stroke-width="2.5"/>`).join('')}<rect x="${C - 6}" y="${C - 5}" width="12" height="10" rx="3" fill="${c}" stroke="${MK.halo}" stroke-width="1.5"/>`
    : k === 3 ? `<rect x="${C - 19}" y="${C - 12}" width="38" height="24" rx="8" fill="${c}" stroke="${MK.halo}" stroke-width="2"/>${txt('4x4', 11)}`
    : k === 1 || k === 9 || k === 10 ? `<circle cx="${C}" cy="${C}" r="15" fill="${c}" stroke="${MK.halo}" stroke-width="2"/>${k === 1 ? txt('K9', 11) : txt(k === 9 ? 'T' : 'R', 14)}`
    : k === 8 ? `<rect x="${C - 18}" y="${C - 12}" width="36" height="24" rx="3" fill="${c}" stroke="${MK.halo}" stroke-width="2"/><path d="M${C - 8} ${C - 6}v12M${C} ${C - 6}v12M${C + 8} ${C - 6}v12" stroke="#000" stroke-width="3"/>`
    : `<rect x="${C - 11}" y="${C - 11}" width="22" height="22" fill="${c}" stroke="${MK.halo}" stroke-width="2" transform="rotate(45 ${C} ${C})"/>${txt(label, label.length > 2 ? 10 : 12)}`;
  const pill = o.pill ? `<div class="mkpill ${o.bad ? 'bad' : ''}">${o.pill}</div>` : '';
  return `<div class="mkwrap" style="transform:scale(${o.k || 1})"><svg width="${S}" height="${S}" viewBox="0 0 ${S} ${S}" aria-hidden="true">${cone}${ring}${shape}</svg>${pill}</div>`;
}

/* punkt akcji (rodzaj jak w POINT_KIND): 0 sztab/baza, 5 zagrożenie, 2 budynek, 3 punkt zbiórki, 4 lądowisko, 7 inny, 8 cel do sprawdzenia; reszta → null (rysuje wołający) */
export function pointSvg(kind) {
  const box = (inner) => `<svg width="34" height="34" viewBox="-17 -17 34 34" aria-hidden="true">${inner}</svg>`;
  if (kind === 0) return box(`<rect x="-15" y="-15" width="30" height="30" fill="rgba(5,7,10,.5)" stroke="${MK.cy}" stroke-width="2"/><rect x="-10" y="-10" width="20" height="20" fill="#fff" stroke="${MK.halo}"/><path d="M-3 6v-12l8 3-8 3" fill="#000" stroke="#000"/>`);
  if (kind === 5) return box(`<path d="M0 -14l15 26h-30z" fill="${MK.rd}" stroke="${MK.halo}" stroke-width="2"/><text y="8" font-size="14" font-weight="900" text-anchor="middle" fill="#000" font-family="Inter,sans-serif">!</text>`);
  if (kind === 8) return box(`<circle r="12" fill="#c06bff" stroke="${MK.halo}" stroke-width="2"/><circle r="5.5" fill="none" stroke="#000" stroke-width="2.2"/><path d="M0 -12v5M0 7v5M-12 0h5M7 0h5" stroke="#000" stroke-width="2.2"/>`);   // cel do sprawdzenia (z panelu Cele)
  if ([2, 3, 4, 7].includes(kind)) return box(`<rect x="-11" y="-11" width="22" height="22" rx="3" fill="${MK.bl}" stroke="${MK.halo}" stroke-width="2"/><text y="4" font-size="10" font-weight="800" text-anchor="middle" fill="#000" font-family="Inter,sans-serif">${['', '', 'B', 'PZ', 'H', '', '', '•'][kind]}</text>`);
  return null;
}

/* Rozsuwanie znaczników, które na ekranie zachodzą na siebie (różne zespoły w tym samym miejscu).
   lls: [[lat, lon], …]; nearX / nearY: odległość w pikselach, przy której znaczniki się zasłaniają; stepY / stepX: odstęp po rozsunięciu.
   Znaczniki z jednej grupy stają w kolumnie (do 6 w kolumnie) wokół wspólnego środka — każdy ma wtedy miejsce na etykietę.
   Zwraca [{ ll, moved }] w kolejności wejścia; „moved” = znacznik stoi obok prawdziwej pozycji (wołający rysuje kreskę do niej). */
export function spread(map, lls, nearX, nearY, stepY, stepX) {
  const px = lls.map((ll) => map.latLngToLayerPoint(ll)), out = lls.map((ll) => ({ ll, moved: false })), used = new Array(lls.length).fill(false);
  const hit = (a, b) => Math.abs(px[a].x - px[b].x) < nearX && Math.abs(px[a].y - px[b].y) < nearY;
  for (let i = 0; i < lls.length; i++) {
    if (used[i]) continue;
    const cl = [i]; used[i] = true;
    for (let n = 0; n < cl.length; n++) for (let j = 0; j < lls.length; j++) if (!used[j] && hit(cl[n], j)) { used[j] = true; cl.push(j); }
    if (cl.length < 2) continue;
    const cx = cl.reduce((a, q) => a + px[q].x, 0) / cl.length, cy = cl.reduce((a, q) => a + px[q].y, 0) / cl.length;
    const cols = Math.ceil(cl.length / 6), rows = Math.ceil(cl.length / cols);
    cl.sort((a, b) => px[a].y - px[b].y || px[a].x - px[b].x || a - b);
    cl.forEach((q, idx) => {
      const col = Math.floor(idx / rows), row = idx % rows, inCol = Math.min(rows, cl.length - col * rows);
      const p = { x: cx + (col - (cols - 1) / 2) * stepX, y: cy + (row - (inCol - 1) / 2) * stepY };
      out[q] = { ll: map.layerPointToLatLng([p.x, p.y]), moved: true };
    });
  }
  return out;
}
