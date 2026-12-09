/* makiety demo: nagłówek z nazwą akcji, siatka mapy Wapienicy, samouczek */
const CH = ['Start', 'Akcja', 'SARIA', 'Wywiad', 'Mapa', 'Łączność', 'Zespoły', 'Zadania', 'Ekran', 'Szukanie', 'Koniec'];
function tut(i, title, text, time, part = 0.55) {
  document.body.insertAdjacentHTML('beforeend', `<div class="tut"><div class="h"><span class="n">${i + 1} / 11</span><b>${title}</b><span class="tm">${time} / 5:00</span></div><p>${text}</p>
  <div class="bar">${CH.map((_, k) => `<i class="${k < i ? 'd' : k === i ? 'c' : ''}"></i>`).join('')}</div><div class="chap">${CH.map((c, k) => `<span class="${k === i ? 'on' : ''}">${c}</span>`).join('')}</div></div>`);
}
function cursor(x, y) { document.body.insertAdjacentHTML('beforeend', `<svg class="cur" style="left:${x}px;top:${y}px" viewBox="0 0 24 24"><path d="M3 2l8 20 3-8 8-3z" fill="#fff" stroke="#000" stroke-width="1.5" stroke-linejoin="round"/></svg>`); }
function spot(x, y, w, h) { document.body.insertAdjacentHTML('beforeend', `<div class="spot" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"></div>`); }
function mapAt(el, cx, cy, s) {   // punkt (cx, cy) siatki 1536×768 na środku obszaru mapy, skala s
  const r = el.getBoundingClientRect(), w = el.querySelector('.w');
  w.style.transform = `translate(${r.width / 2 - cx * s}px, ${r.height / 2 - cy * s}px) scale(${s})`;
}
const DAM = [616, 406];
window.addEventListener('load', () => {
  document.querySelectorAll('.nm b').forEach((b) => (b.textContent = 'Ćwiczenie — zaginiony senior, zapora w Wapienicy'));
  document.querySelectorAll('.nm span').forEach((b) => (b.textContent = window.CLOCK || '00:14:20 · SF6'));
  document.querySelectorAll('.top .pill').forEach((b) => (b.innerHTML = window.PILL || '<b style="color:#46c37b">0</b> w terenie'));
});
