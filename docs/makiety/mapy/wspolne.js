/* Makiety „Mapy i warstwy” — wspólne: rysunek tego samego kawałka terenu w różnych stylach map (SVG), nagłówek, listwa. */
const R = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const G = (() => { const r = R(7), P = [];
  const road = (pts) => pts.map(([x, y]) => [x, y]);
  return {
    contours: [...Array(9)].map((_, i) => { const cx = 640, cy = 300, rr = 60 + i * 55, pts = []; for (let a = 0; a <= 64; a++) { const t = a / 64 * 2 * Math.PI, w = 1 + 0.18 * Math.sin(3 * t + i) + 0.1 * Math.cos(5 * t); pts.push([cx + Math.cos(t) * rr * 1.5 * w, cy + Math.sin(t) * rr * w]); } return pts; }),
    forest: [[[420, 120], [700, 60], [900, 160], [880, 380], [700, 470], [520, 420], [400, 300]], [[60, 620], [260, 560], [330, 700], [200, 820], [40, 780]], [[1000, 600], [1220, 560], [1300, 720], [1150, 820], [990, 760]]],
    young: [[[560, 220], [660, 200], [690, 280], [600, 310]]],
    water: [[0, 760], [160, 720], [300, 640], [430, 600], [560, 640], [700, 700], [860, 690], [1000, 560], [1140, 520], [1300, 540]],
    lake: [[870, 760], [960, 740], [990, 800], [920, 840], [860, 810]],
    roadMain: [[0, 520], [200, 500], [380, 540], [560, 520], [760, 560], [980, 470], [1300, 430]],
    roadLoc: [[[300, 0], [320, 200], [380, 540], [420, 900]], [[760, 560], [820, 700], [800, 900]], [[980, 470], [1040, 260], [1150, 0]]],
    path: [[[380, 540], [470, 420], [560, 330], [640, 300], [700, 210], [760, 120]], [[640, 300], [780, 360], [900, 420]]],
    houses: [...Array(46)].map(() => { const a = r(); const x = a < .5 ? 160 + r() * 260 : 900 + r() * 260, y = a < .5 ? 470 + r() * 90 : 410 + r() * 110; return [x, y, 8 + r() * 8, 7 + r() * 7]; }),
  };
})();
const pl = (pts) => pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
const poly = (pts) => pl(pts) + 'Z';
const ST = {
  bdot: { bg: '#141618', for: '#1b2a1f', young: '#26382a', wat: '#1d3e63', con: '#2c2e26', main: '#d2a64c', mainC: '#0b0b0b', loc: '#5d6066', path: '#8a8f97', house: '#30323a', hill: true },
  bdotd: { bg: '#f3f0e8', for: '#cfe2c0', young: '#e0ecc9', wat: '#9cc8ea', con: '#d8c9ac', main: '#f3c062', mainC: '#c9952f', loc: '#ffffff', locC: '#c8c2b6', path: '#9b8f7d', house: '#d7cfc4' },
  topo: { bg: '#f1e8d2', for: '#c5dca8', young: '#d6e6b3', wat: '#4f9cd6', con: '#b48552', main: '#d8302b', mainC: '#5a1414', loc: '#2b2b2b', path: '#2b2b2b', house: '#6d6d6d', conW: 1.3 },
  photo: { bg: 'url(#ph)', for: 'url(#phf)', young: '#3d5a2c', wat: '#1d3b3e', con: 'none', main: '#b9b4a5', mainC: '#6d6a60', loc: '#a49f8f', path: '#8c8776', house: '#9a8f84' },
  osm: { bg: '#f2efe9', for: '#add19e', young: '#c8e3b6', wat: '#aad3df', con: 'none', main: '#fcd6a4', mainC: '#c99a62', loc: '#ffffff', locC: '#bdb6aa', path: '#e8826f', house: '#d9d0c9' },
  tur: { bg: '#eef0e1', for: '#b6d59c', young: '#cfe4b5', wat: '#7fb9e3', con: '#c4ab80', main: '#f6c15b', mainC: '#b58425', loc: '#ffffff', locC: '#b9b2a2', path: '#d23c2c', house: '#cfc7bb', trail: true },
  none: { bg: '#0c0c0c', grid: true },
};
function mapSvg(k, w, h, { vb = '0 0 1300 900', extra = '' } = {}) {
  const s = ST[k]; const lw = (n) => n;
  if (s.grid) return `<svg width="${w}" height="${h}" viewBox="${vb}" preserveAspectRatio="xMidYMid slice"><rect width="1300" height="900" fill="${s.bg}"/>${[...Array(14)].map((_, i) => `<path d="M${i * 100} 0V900M0 ${i * 100}H1300" stroke="#1c1c1c" stroke-width="2"/>`).join('')}${extra}</svg>`;
  return `<svg width="${w}" height="${h}" viewBox="${vb}" preserveAspectRatio="xMidYMid slice"><defs>
    <filter id="phn${k}"><feTurbulence type="fractalNoise" baseFrequency=".018" numOctaves="4" seed="3"/><feColorMatrix values="0 0 0 0 .32  0 0 0 0 .38  0 0 0 0 .22  0 0 0 .9 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
    <pattern id="ph" width="1300" height="900" patternUnits="userSpaceOnUse"><rect width="1300" height="900" fill="#5f6a3f"/><rect width="1300" height="900" fill="#7a7a4a" filter="url(#phn${k})"/>${[...Array(12)].map((_, i) => `<rect x="${(i * 137) % 1200}" y="${(i * 211) % 800}" width="${90 + (i * 37) % 120}" height="${60 + (i * 53) % 90}" fill="${['#8b8a55', '#6f7b44', '#9a9060', '#77824e'][i % 4]}" opacity=".7" transform="rotate(${(i * 17) % 30 - 15} ${(i * 137) % 1200} ${(i * 211) % 800})"/>`).join('')}</pattern>
    <pattern id="phf" width="60" height="60" patternUnits="userSpaceOnUse"><rect width="60" height="60" fill="#22341c"/>${[...Array(14)].map((_, i) => `<circle cx="${(i * 23) % 60}" cy="${(i * 37) % 60}" r="${5 + (i % 4)}" fill="${['#2d4524', '#1a2a15', '#35502a'][i % 3]}"/>`).join('')}</pattern>
    <radialGradient id="hl${k}" cx="48%" cy="33%" r="55%"><stop offset="0" stop-color="#fff" stop-opacity=".06"/><stop offset=".6" stop-color="#000" stop-opacity=".0"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></radialGradient></defs>
    <rect width="1300" height="900" fill="${s.bg}"/>
    ${G.forest.map((p) => `<path d="${poly(p)}" fill="${s.for}"/>`).join('')}${G.young.map((p) => `<path d="${poly(p)}" fill="${s.young}"/>`).join('')}
    ${s.con !== 'none' ? G.contours.map((p, i) => `<path d="${poly(p)}" fill="none" stroke="${s.con}" stroke-width="${(s.conW || 1) * (i % 4 === 3 ? 2.2 : 1.1)}"/>`).join('') : ''}
    ${s.hill ? `<rect width="1300" height="900" fill="url(#hl${k})"/>` : ''}
    <path d="${pl(G.water)}" fill="none" stroke="${s.wat}" stroke-width="9" stroke-linecap="round"/><path d="${poly(G.lake)}" fill="${s.wat}"/>
    ${G.houses.map(([x, y, a, b]) => `<rect x="${x}" y="${y}" width="${a}" height="${b}" fill="${s.house}"/>`).join('')}
    ${G.roadLoc.map((p) => (s.locC ? `<path d="${pl(p)}" fill="none" stroke="${s.locC}" stroke-width="9"/>` : '') + `<path d="${pl(p)}" fill="none" stroke="${s.loc}" stroke-width="${s.locC ? 6 : 4}"/>`).join('')}
    <path d="${pl(G.roadMain)}" fill="none" stroke="${s.mainC}" stroke-width="14"/><path d="${pl(G.roadMain)}" fill="none" stroke="${s.main}" stroke-width="9"/>
    ${G.path.map((p) => `<path d="${pl(p)}" fill="none" stroke="${s.path}" stroke-width="${s.trail ? 4 : 2.5}" stroke-dasharray="${s.trail ? '10 6' : '7 5'}"/>`).join('')}
    ${extra}</svg>`;
}
/* nakładki do rysowania na mapie (te same współrzędne) */
const OV = {
  lasy: `<g fill="none" stroke="#8fd16a" stroke-width="2.5" opacity=".9">${G.forest.map((p) => `<path d="${poly(p)}"/>`).join('')}<path d="M520 260L860 300M560 360L700 120M760 380L820 120"/></g><g fill="#c3f08a" font: font-size="22" font-family="Inter" font-weight="700"><text x="610" y="250">152a</text><text x="760" y="230">152b</text><text x="700" y="380">153c</text></g><path d="${poly(G.young[0])}" fill="#a7e34a" opacity=".5"/>`,
  slope: `<g fill="#ff1744" opacity=".55"><path d="M470 150l40-20 30 40-50 30z"/><path d="M820 330l50-10 20 50-60 20z"/><path d="M560 430l60 10-10 40-60-15z"/></g>`,
  szlak: `<path d="${pl(G.path[0])}" fill="none" stroke="#e53935" stroke-width="7" opacity=".85"/><path d="${pl(G.path[1])}" fill="none" stroke="#1e88e5" stroke-width="7" opacity=".85"/>`,
  sektory: `<g fill="rgba(255,212,0,.06)" stroke="#fff" stroke-width="3" stroke-dasharray="14 8"><path d="M430 140L760 110 790 430 460 470Z"/><path d="M760 110L1040 140 1060 420 790 430Z"/></g><g font-family="Inter" font-weight="800" font-size="22"><rect x="545" y="270" width="96" height="40" rx="8" fill="#000" stroke="#fff" stroke-width="2"/><text x="562" y="297" fill="#fff">S-01</text><rect x="865" y="250" width="96" height="40" rx="8" fill="#000" stroke="#fff" stroke-width="2"/><text x="882" y="277" fill="#fff">S-02</text></g>`,
  ludzie: `<g>${[[600, 380], [640, 330], [900, 360], [940, 300]].map(([x, y], i) => `<g transform="translate(${x} ${y})"><circle r="20" fill="#000" stroke="${i < 2 ? '#00e5ff' : '#00e5ff'}" stroke-width="4"/><path d="M0-10L10 0 0 10-10 0z" fill="#00e5ff"/></g>`).join('')}</g><g transform="translate(330 560)"><rect x="-17" y="-17" width="34" height="34" rx="7" fill="#ef4444"/><text x="-7" y="8" font-family="Inter" font-weight="800" font-size="20" fill="#fff">D</text></g>`,
};
const ICON = (d, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const IC = {
  layers: '<path d="M12 3 2 8l10 5 10-5z"/><path d="m2 13 10 5 10-5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', off: '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 22 12s-1.3 2.3-3.6 4.3M6.6 6.6C3.7 8.4 2 12 2 12s4 7 10 7c1.8 0 3.4-.6 4.8-1.4"/>',
  wifi: '<path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0"/><circle cx="12" cy="19" r="1"/>', down: '<path d="M12 4v12M6 11l6 6 6-6M4 20h16"/>',
  grip: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
  tree: '<path d="M12 3 6 12h4l-4 6h12l-4-6h4z"/><path d="M12 18v3"/>', mount: '<path d="M3 20 9 9l4 6 3-4 5 9z"/>', drop: '<path d="M12 3s7 7 7 12a7 7 0 0 1-14 0c0-5 7-12 7-12z"/>',
  city: '<path d="M3 21V9l6-3v15M9 21V4l8 4v13M17 21v-9l4 2v7M3 21h18"/>', drone: '<circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/><path d="M8 8l8 8M16 8l-8 8"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>', road: '<path d="M8 3 4 21M16 3l4 18M12 5v2M12 11v2M12 17v2"/>', plane: '<path d="M10 14 3 12l1-2 7 1 5-7h2l-2 8 4 1 1-2h1v5l-6-1-3 6h-2l1-6z"/>',
  cloud: '<path d="M7 18a5 5 0 0 1 0-10 6 6 0 0 1 11 2 4 4 0 0 1 0 8z"/>', train: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M8 21l2-4M16 21l-2-4"/>', star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  team: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.5c2.5 0 4.5 1.5 5.5 4.5"/>', sec: '<path d="M12 3 21 9l-3.5 11h-11L3 9z"/>',
  trail: '<path d="M5 19c4-1 3-6 7-7s4-5 7-6"/><circle cx="5" cy="19" r="1.5"/>', cov: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="m4 14 5-5 5 5 6-6"/>', target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>', ter: '<path d="M3 20 9 9l4 6 3-4 5 9z"/>',
  chev: '<path d="m9 6 6 6-6 6"/>', chevd: '<path d="m6 9 6 6 6-6"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', print: '<path d="M7 8V3h10v5M7 17H4v-7h16v7h-3M7 14h10v7H7z"/>',
};
function header() {
  const tabs = ['Pulpit', 'Akcje', 'Wywiad', 'Mapa', 'Dziennik', 'Zespoły', 'Zadania', 'Łączność', 'Warunki'];
  return `<div class="top"><div class="nm"><b>DEMO — ćwiczenie Beskidy</b><span>00:12:40 · SF6</span></div><div class="tabs">${tabs.map((t) => `<span class="t ${t === 'Mapa' ? 'on' : ''}">${t}</span>`).join('')}</div><div class="rt"><span class="pill"><b style="color:#46c37b">6</b> w terenie · 3 zesp.</span><span class="ib">${ICON('<path d="M4 5h16v11H9l-5 4z"/>', 17)}</span><span class="ib">${ICON('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/>', 17)}</span><span class="ib">${ICON('<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/>', 17)}</span><span class="sf9">SF9</span><span class="apel">Apel</span></div></div>
  <div class="rail">${[['team', 'Zespoły'], ['sec', 'Sektory'], ['trail', 'Tropy'], ['cov', 'Pokrycie'], ['target', 'Cele'], ['ter', 'Teren']].map(([i, n], k) => `<div class="ri ${k === 0 ? 'on' : ''}">${ICON(IC[i], 19)}<span>${n}</span></div>`).join('')}</div>`;
}
function rightTools() { return `<div class="rtools"><div class="grp">${['search', 'eye', 'fit', 'print'].map((k) => `<span>${ICON(IC[k], 19)}</span>`).join('')}</div><div class="grp"><span style="font-weight:800;font-size:12px">3D</span></div><div class="grp">${['plus', 'minus'].map((k) => `<span>${ICON(IC[k], 19)}</span>`).join('')}</div></div>`; }
function toolbar() { return `<div class="mtools">${['Nowy sektor', 'Pas wzdłuż linii', 'Punkt', 'Trop', 'Cel', 'Pomiar', 'Obiekty OSM', 'Drukuj'].map((t) => `<span>${t}</span>`).join('')}</div>`; }
document.querySelectorAll('[data-map]').forEach((el) => { const r = el.getBoundingClientRect(); el.innerHTML = mapSvg(el.dataset.map, r.width, r.height, { vb: el.dataset.vb || undefined, extra: (el.dataset.ov || '').split(' ').filter(Boolean).map((k) => OV[k]).join('') }) + el.innerHTML; });
document.querySelectorAll('[data-ic]').forEach((el) => { el.innerHTML = ICON(IC[el.dataset.ic], +el.dataset.s || 18) + el.innerHTML; });
const H = document.getElementById('hdr'); if (H) H.outerHTML = header();
document.querySelectorAll('[data-rtools]').forEach((el) => (el.outerHTML = rightTools()));
document.querySelectorAll('[data-mtools]').forEach((el) => (el.outerHTML = toolbar()));
