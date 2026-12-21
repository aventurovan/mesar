// Obciążenie serwera z ostatnich 48 godzin: procesor, pamięć i temperatura (22.12.2026). Trzy osobne wykresy z tą samą osią czasu.
'use strict';
const Wyk = { d: null, t: 0, i: null };
const WYK = [
  { k: 'cpu', n: 'Procesor', j: '%', lo: () => 0, hi: () => 100, f: (v) => Math.round(v) + '%' },
  { k: 'ram', n: 'Pamięć RAM', j: '%', lo: () => 0, hi: () => 100, f: (v) => `${Math.round(v)}%${Wyk.d.ram_gb ? ` (${(v * Wyk.d.ram_gb / 100).toFixed(1).replace('.', ',')} GB)` : ''}` },
  { k: 'temp', n: 'Temperatura procesora', j: '°C', lo: () => 20, hi: (m) => Math.max(80, Math.ceil(m / 10) * 10), f: (v) => Math.round(v) + '°C' },
];
const wykG = (t, o) => new Date(t * 1000).toLocaleString('pl-PL', { timeZone: 'Europe/Warsaw', ...o });
const wykCzas = (t) => wykG(t, { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

const wykresy = () => sek('Obciążenie z ostatnich 48 godzin', '<div id="wyk"><p class="mu">Wczytuję pomiary…</p></div>');

async function wykLoad() {
  const e = $('#wyk'); if (!e) return;
  if (Date.now() - Wyk.t > 60000) { Wyk.t = Date.now(); try { Wyk.d = await api('pomiary'); } catch (x) { Wyk.t = 0; if (!Wyk.d) { e.innerHTML = `<p class="mu">Nie udało się wczytać pomiarów: ${esc(x.message)}</p>`; return; } } wykRysuj(); } else if (!e.querySelector('svg')) wykRysuj();
}
function wykRysuj() {
  const e = $('#wyk'), D = Wyk.d; if (!e || !D) return;
  const P = D.p;   // [czas, cpu, cpu_max, ram, temp, temp_max]
  if (P.length < 3) { e.innerHTML = '<p class="mu">Serwer dopiero zaczął zapisywać pomiary. Wykres pojawi się za kilka minut.</p>'; return; }
  const otw = e.querySelector('details') && e.querySelector('details').open;
  const B = Math.max(260, e.clientWidth), Hh = 132, l = 40, r = 6, g = 10, dol = 22, t1 = P[P.length - 1][0], t0 = Math.max(t1 - 48 * 3600, P[0][0]);
  const x = (t) => l + (t - t0) / Math.max(1, t1 - t0) * (B - l - r); Wyk.x = x; Wyk.B = B;
  const kol = { cpu: 1, ram: 3, temp: 4 }, mx = { cpu: 2, ram: 3, temp: 5 };
  const span = (t1 - t0) / 3600, co = span > 30 ? (B < 420 ? 24 : 12) : span > 12 ? 6 : span > 5 ? 2 : span > 2 ? 1 : 0, znaki = [];
  if (co) for (let t = Math.ceil(t0 / 3600) * 3600; t <= t1; t += 3600) { const h = +wykG(t, { hour: '2-digit', hourCycle: 'h23' }).replace(/\D/g, ''); if (h % co === 0 && x(t) > l + 22 && x(t) < B - 24) znaki.push([t, h === 0 ? wykG(t, { weekday: 'short', day: 'numeric', month: 'numeric' }) : `${h}:00`]); }
  else znaki.push([t0, wykG(t0, { hour: '2-digit', minute: '2-digit' }), 'start'], [t1, wykG(t1, { hour: '2-digit', minute: '2-digit' }), 'end']);
  const karta = (w) => {
    const V = P.filter((p) => p[kol[w.k]] != null); if (!V.length) return `<div class="wy"><div class="wyh"><b>${w.n}</b><span class="mu">komputer nie podaje tego pomiaru</span></div></div>`;
    const naj = V.reduce((a, p) => (p[mx[w.k]] > a[mx[w.k]] ? p : a), V[0]), lo = w.lo(), hi = w.hi(naj[mx[w.k]]), y = (v) => g + (1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (Hh - g - dol);
    let d = '', po = null; for (const p of V) { d += `${po != null && p[0] - po <= D.krok * 3 ? 'L' : 'M'}${x(p[0]).toFixed(1)} ${y(p[kol[w.k]]).toFixed(1)}`; po = p[0]; }
    const os = [lo, (lo + hi) / 2, hi];
    return `<div class="wy" data-w="${w.k}"><div class="wyh"><b>${w.n}</b><span>teraz <b>${w.f(V[V.length - 1][kol[w.k]])}</b></span><span class="mu">najwięcej ${w.f(naj[mx[w.k]])}, ${wykCzas(naj[0])}</span></div>
      <svg width="${B}" height="${Hh}" role="img" aria-label="${w.n}: wykres z ostatnich godzin">${os.map((v) => `<path d="M${l} ${y(v)}H${B - r}" stroke="#2B3037"/><text x="${l - 6}" y="${y(v) + 4}" text-anchor="end">${v}${w.j}</text>`).join('')}
      ${znaki.map(([t, n, a]) => `<path d="M${x(t)} ${g}V${Hh - dol}" stroke="#23272D"/><text x="${x(t)}" y="${Hh - 5}" text-anchor="${a || 'middle'}">${n}</text>`).join('')}
      <path d="${d}" fill="none" stroke="#4DA3FF" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><g class="kur" hidden></g></svg></div>`;
  };
  Wyk.y = {}; for (const w of WYK) { const V = P.filter((p) => p[kol[w.k]] != null); if (V.length) { const lo = w.lo(), hi = w.hi(Math.max(...V.map((p) => p[mx[w.k]]))); Wyk.y[w.k] = (v) => g + (1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (Hh - g - dol); } }
  const godz = new Map(); for (const p of P) { const h = Math.floor(p[0] / 3600) * 3600; if (!godz.has(h)) godz.set(h, []); godz.get(h).push(p); }
  const sr = (a, i) => { const v = a.map((p) => p[i]).filter((q) => q != null); return v.length ? Math.round(v.reduce((s, q) => s + q, 0) / v.length) : '—'; };
  e.innerHTML = `${WYK.map(karta).join('')}<div id="wykT" hidden></div>${span < 47 ? `<p class="mu">Pomiary od: ${wykCzas(P[0][0])}. Pełne 48 godzin uzbiera się z czasem.</p>` : ''}
    <details class="zw" ${otw ? 'open' : ''}><summary>Tabela godzina po godzinie</summary><div class="scr"><table><tr><th>Godzina</th><th>Procesor</th><th>RAM</th><th>Temperatura</th></tr>${[...godz].reverse().map(([h, a]) => `<tr><td>${wykCzas(h)}</td><td>${sr(a, 1)}%</td><td>${sr(a, 3)}%</td><td>${sr(a, 4)}°C</td></tr>`).join('')}</table></div></details>`;
}
/* najechanie albo dotknięcie: ta sama chwila na wszystkich trzech wykresach */
function wykWskaz(ev) {
  const s = ev.target.closest && ev.target.closest('#wyk svg'), T = $('#wykT'); if (!T) return;
  if (!s || !Wyk.d) { T.hidden = true; document.querySelectorAll('#wyk .kur').forEach((k) => k.setAttribute('hidden', '')); return; }
  const mx = ev.clientX - s.getBoundingClientRect().left, P = Wyk.d.p; let p = P[0]; for (const q of P) if (Math.abs(Wyk.x(q[0]) - mx) < Math.abs(Wyk.x(p[0]) - mx)) p = q;
  const X = Wyk.x(p[0]), w = { cpu: p[1], ram: p[3], temp: p[4] };
  document.querySelectorAll('#wyk .wy[data-w]').forEach((d) => { const k = d.querySelector('.kur'), v = w[d.dataset.w]; k.removeAttribute('hidden'); k.innerHTML = `<path d="M${X} 10V110" stroke="#C3C8CE" stroke-dasharray="3 3"/>${v == null ? '' : `<circle cx="${X}" cy="${Wyk.y[d.dataset.w](v)}" r="5" fill="#4DA3FF" stroke="#171A1F" stroke-width="2"/>`}`; });
  T.hidden = false; T.innerHTML = `<b>${wykCzas(p[0])}</b>${WYK.map((c) => (w[c.k] == null ? '' : `<span>${c.n}: <b>${c.f(w[c.k])}</b></span>`)).join('')}`;
  const wy = s.closest('.wy'); T.style.top = wy.offsetTop + 30 + 'px'; const sz = T.offsetWidth; T.style.left = (X + 14 + sz > Wyk.B ? Math.max(0, X - 14 - sz) : X + 14) + 'px';
}
document.addEventListener('pointermove', wykWskaz); document.addEventListener('pointerdown', wykWskaz);
window.addEventListener('resize', wykRysuj);
