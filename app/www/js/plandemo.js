/* MeSAR — demo planowania krok po kroku (15.12.2026).
 * Dowódca przechodzi przez planowanie na przykładowej osobie przy zaporze w Wapienicy: wywiad, obszar ze statystyki (okrąg),
 * obszar teoretyczny, wyznaczniki terenu, model wędrówki, propozycja sektorów z okręgu i z wędrówki (porównanie),
 * utworzenie sektorów, POA z wędrówki, dane z terenu. Dymek mówi, co kliknąć; „Zrób za mnie” klika sam.
 * Nic nie idzie radiem ani przez internet (bez akcji sektory są tylko planem w tym laptopie). Po zakończeniu wraca
 * wywiad i sektory sprzed demo. Wywołanie: startPlanDemo(api) z app.js. */

let api = null, i = 0, timer = 0, box = null, busy = false;
const $ = (s) => document.querySelector(s);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const click = async (sel) => { const e = $(sel); if (!e || e.disabled) return false; e.scrollIntoView({ block: 'center' }); e.click(); await sleep(400); return true; };
const toPlan = async () => { if (api.dtab() !== 'plan') { const r = $('.rail [data-go="plan"]'); if (r) r.click(); else api.go('plan'); await sleep(600); } };
const waitFor = async (f, ms = 90000) => { const t = Date.now(); while (!f() && Date.now() - t < ms) await sleep(300); return f(); };

/* kroki: sel — co podświetlić, enter — przejście do ekranu, done — warunek „zrobione”, doIt — „Zrób za mnie” */
const STEPS = [
  { t: 'Demo planowania', x: 'Przykład: zaginął senior z demencją, 78 lat, pieszo. Ostatnio widziany 3 godziny temu na parkingu przy zaporze w Wapienicy. Przejdziesz całe planowanie w MeSAR: od wywiadu do sektorów z prawdopodobieństwem (POA). Nic nie idzie radiem ani do ratowników.' },
  { t: '1. Wywiad', x: 'Planowanie zaczyna się od wywiadu: kategoria zachowania (tu demencja), ostatnie znane miejsce (PLS) na mapie i godzina ostatniego widzenia. Bez PLS i godziny modele nie ruszą. W demo wywiad jest już wypełniony.', enter: () => api.go('wywiad'), sel: '#wywQ' },
  { t: '2. Panel Plan i źródło planu', x: 'Plan liczy MeSAR — także bez internetu. Gdy SARIA jest podłączona, można brać plan z niej albo mieć ją z zapasem.', enter: toPlan, sel: '#plCardSrc' },
  { t: '3. Profil i pilność', x: 'Profil zaginionego z wywiadu i pilność z 7 czynników: wiek, zdrowie, kategoria, pogoda, pora dnia, wyposażenie, teren. Niższa suma = pilniej.', enter: toPlan, sel: '#plCardProf', ps: 1 },
  { t: '4. Obszar ze statystyki — okrąg', x: 'Pierścienie 25 / 50 / 75 / 95% to odległości, w jakich znajdowano osoby z tej kategorii (ISRID, Koester). To zwykłe okręgi wokół PLS: nie wiedzą nic o terenie, potoku ani drogach. Są punktem odniesienia.', enter: toPlan, sel: '#plCardArea', ps: 2 },
  { t: '5. Obszar teoretyczny', x: 'Kliknij „Policz obszar teoretyczny”. MeSAR liczy, dokąd osoba mogła dojść w czasie od zaginięcia: tempo z nachylenia i rodzaju terenu, woda i bagna jako bariery.', enter: toPlan, sel: '#plTheo', ps: 2, done: () => api.st().theo, doIt: () => click('#plTheo') },
  { t: '6. Wyznaczniki terenu', x: 'Kliknij „Pokaż wyznaczniki”. Drogi, ścieżki, cieki i obiekty w obszarze — zaginieni często idą wzdłuż nich i zatrzymują się przy obiektach.', enter: toPlan, sel: '#plMarks', ps: 2, done: () => api.st().marks, doIt: () => click('#plMarks') },
  { t: '7. Model wędrówki', x: 'Kliknij „Policz model wędrówki”. 5000 wirtualnych osób rusza z PLS i idzie po prawdziwym terenie tak, jak zwykle zachowują się osoby z tej kategorii. Wynik: mapa cieplna i miejsca, gdzie kończy najwięcej osób.', enter: toPlan, sel: '#wedGo', ps: 3, done: () => api.st().wed, doIt: () => click('#wedGo') },
  { t: '8. Sektory z okręgu', x: 'Najpierw dla porównania: wybierz „Pierścień 50%” i kliknij „Zaproponuj sektory”. MeSAR podzieli okrąg po drogach i ciekach.', enter: toPlan, sel: '#plCardProp', done: () => api.st().prev && api.st().base === '50', ps: 4, doIt: async () => { await toPlan(); api.openStep(4); await sleep(200); await click('[data-plbase="50"]'); await click('#plPropose'); } },
  { t: 'Okrąg nie patrzy na teren', x: 'Podział idzie po drogach i ciekach, ale granica zewnętrzna to okrąg: obejmuje miejsca, do których nikt nie doszedł, a może pominąć dolinę, w którą prowadzi ścieżka. Kliknij Dalej — porównamy z wędrówką.', sel: '#splitMake', leave: () => click('#splitCancel') },
  { t: '9. Sektory z wędrówki', x: 'Wybierz „Z wędrówki” i kliknij „Zaproponuj sektory”. Obszar to miejsca, do których doszło 80% wirtualnych osób w każdym kierunku — kształt wynika z terenu, nie z okręgu.', enter: toPlan, sel: '#plCardProp', done: () => api.st().prev && api.st().base === 'wed', ps: 4, doIt: async () => { await toPlan(); api.openStep(4); await sleep(200); await click('[data-plbase="wed"]'); await click('#plPropose'); } },
  { t: '10. Utwórz sektory', x: 'Sprawdź podgląd. Wielkość sektorów zmienisz suwakami (osoby w zespole, odstęp, czas zadania). Kliknij „Utwórz …” — potem pełna edycja: narożniki, dzielenie, łączenie.', sel: '#splitMake', done: () => api.st().secs > 0 && !api.st().prev, doIt: () => click('#splitMake') },
  { t: '11. POA z wędrówki', x: 'Kliknij „Użyj jako POA”. Każdy sektor dostaje prawdopodobieństwo, że osoba w nim jest — z tego, ile wirtualnych osób w nim skończyło. ROW to szansa, że jest poza sektorami.', enter: toPlan, sel: '[data-wedok="w"]', ps: 5, done: () => api.st().poa, doIt: async () => { await toPlan(); api.openStep(5); await sleep(200); await click('[data-wedok="w"]'); } },
  { t: '12. Dane z terenu', x: 'W trakcie akcji tu dopisujesz: szerokość przeszukania zmierzoną na odprawie (Rd), poszlaki i namiar BTS od Policji. POA i POD sektorów przeliczą się same. Potem rekomendacje: który zespół do którego sektora.', enter: toPlan, sel: '#fdCard' },
  { t: 'Koniec demo', x: 'To całe planowanie. Na akcji kolejność jest ta sama: wywiad → model wędrówki → sektory z wędrówki → POA → zadania dla zespołów. „Zakończ demo” przywróci Twój wywiad i sektory sprzed demo.', end: true },
];

function css() {
  if ($('#pdCss')) return;
  const st = document.createElement('style'); st.id = 'pdCss';
  st.textContent = `#pdBox{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:4000;width:min(560px,calc(100vw - 24px));background:var(--surf);color:var(--text);border:2px solid var(--acc);border-radius:16px;box-shadow:0 14px 40px #0009;padding:14px 16px;font-family:Inter,sans-serif}
#pdBox .pdh{display:flex;justify-content:space-between;align-items:center;gap:10px}#pdBox .pdh b{font-size:16px}#pdBox .pdn{font-size:12px;color:var(--muted);white-space:nowrap}
#pdBox p{margin:8px 0 10px;font-size:14px;line-height:1.45}#pdBox .pdr{display:flex;gap:8px;flex-wrap:wrap;align-items:center}#pdBox .pdr .grow{flex:1}
#pdBox .pdw{font-size:12px;color:var(--warn,#ffb020);margin:-4px 0 8px}
.pdspot{outline:3px solid var(--acc)!important;outline-offset:3px;border-radius:10px;animation:pdpulse 1.4s ease-in-out infinite}
@keyframes pdpulse{0%,100%{outline-color:var(--acc)}50%{outline-color:transparent}}`;
  document.head.appendChild(st);
}
function spot() {
  document.querySelectorAll('.pdspot').forEach((e) => e.classList.remove('pdspot'));
  const s = STEPS[i]; if (!s || !s.sel) return;
  const e = $(s.sel); if (e) e.classList.add('pdspot');
}
function draw() {
  if (!box) return;
  const s = STEPS[i], st = api.st(), ok = !s.done || s.done();
  const html = `<div class="pdh"><b>${esc(s.t)}</b><span class="pdn">krok ${i + 1} z ${STEPS.length}</span></div><p>${esc(s.x)}</p>
    ${busy ? `<div class="pdw">${esc(st.busy || 'liczę…')}</div>` : st.err ? `<div class="pdw">${esc(st.err)}</div>` : ''}
    <div class="pdr">${i ? '<button class="btn small" data-pd="back">Wstecz</button>' : ''}<span class="grow"></span>
    ${s.end ? '<button class="btn small" data-pd="keep">Zostaw dane z demo</button><button class="btn small acc" data-pd="end">Zakończ demo</button>'
      : `${s.doIt && !ok ? `<button class="btn small" data-pd="do" ${busy ? 'disabled' : ''}>Zrób za mnie</button>` : ''}<button class="btn small" data-pd="end">Przerwij</button><button class="btn small ${ok ? 'acc' : ''}" data-pd="next" ${ok && !busy ? '' : 'disabled'}>Dalej</button>`}</div>`;
  if (box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; }
}
async function goStep(n) {
  const prev = STEPS[i]; if (n > i && prev && prev.leave) await prev.leave();
  i = Math.max(0, Math.min(STEPS.length - 1, n)); const s = STEPS[i];
  if (s.enter) await s.enter();
  if (s.ps && api.openStep) { api.openStep(s.ps); await sleep(200); }
  draw(); setTimeout(spot, 300);
}
async function onClick(e) {
  const b = e.target.closest('[data-pd]'); if (!b || b.disabled) return;
  const k = b.dataset.pd;
  if (k === 'next') return goStep(i + 1);
  if (k === 'back') return goStep(i - 1);
  if (k === 'end') return stop(true);
  if (k === 'keep') return stop(false);
  if (k === 'do') { busy = true; draw(); try { await STEPS[i].doIt(); await waitFor(() => STEPS[i].done() || !!api.st().err, 120000); } finally { busy = false; draw(); spot(); } }
}
export function planDemoOn() { return !!box; }
export async function startPlanDemo(a) {
  api = a; css(); i = 0; busy = false;
  if (!box) { box = document.createElement('div'); box.id = 'pdBox'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Demo planowania'); box.addEventListener('click', onClick); document.body.appendChild(box); }
  clearInterval(timer); timer = setInterval(() => { if (!box) return; draw(); spot(); }, 500);
  await goStep(0);
}
async function stop(restore) {
  clearInterval(timer); timer = 0;
  document.querySelectorAll('.pdspot').forEach((e) => e.classList.remove('pdspot'));
  if (box) box.remove(); box = null;
  if (api) await api.end(restore);
}
