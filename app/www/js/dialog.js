/* MeSAR — okna potwierdzeń w stylu aplikacji (zamiast systemowych confirm / prompt / alert przeglądarki).
 * askConfirm(tekst, { sub, ok, cancel, danger }) → Promise<boolean>; askPrompt(tekst, wartość) → Promise<string|null>; showInfo(tekst) → Promise.
 * Enter = OK, Esc = Anuluj, klik obok okna = Anuluj. Testy (Playwright, navigator.webdriver) potwierdzają od razu; window.__mesarRealDialog = true pokazuje okno także w teście. */
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const CSS = `.mdlg{position:fixed;inset:0;z-index:20000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.55);animation:mdlgIn .12s ease-out;font-family:Inter,system-ui,sans-serif}
.mdlgbox{width:100%;max-width:460px;display:flex;flex-direction:column;gap:10px;padding:20px 20px 16px;border-radius:20px;background:var(--surf,#141414);border:1px solid var(--bord2,#444);box-shadow:0 12px 40px rgba(0,0,0,.5);color:var(--text,#fff)}
.mdlgbox.danger{border-top:4px solid var(--red,#e5484d)}.mdlgt{font-size:18px;font-weight:700;line-height:1.3}.mdlgs{font-size:14px;color:var(--muted,#c8c8c8);line-height:1.45}
.mdlgi{width:100%;box-sizing:border-box;min-height:44px;padding:0 12px;border-radius:12px;border:1px solid var(--bord,#3a3a3a);background:var(--bg,#000);color:var(--text,#fff);font:inherit;font-size:16px}
.mdlgb{display:flex;gap:8px;justify-content:flex-end;margin-top:6px}.mdlgb button{min-width:110px;min-height:44px;padding:0 16px;border-radius:12px;font:inherit;font-weight:700;font-size:15px;cursor:pointer;border:1px solid var(--bord2,#444);background:var(--surf2,#181818);color:var(--text,#fff)}
.mdlgb button.yes{background:var(--acc,#ffd400);border-color:var(--acc,#ffd400);color:var(--on-acc,#000)}.mdlgb button.yes.danger{background:var(--sos,#ff2d2d);border-color:var(--sos,#ff2d2d);color:#fff}
.mdlgb button:focus-visible{outline:3px solid var(--acc,#ffd400);outline-offset:2px}@keyframes mdlgIn{from{opacity:0}to{opacity:1}}`;
const css = () => { if (!document.getElementById('mdlgcss')) { const st = document.createElement('style'); st.id = 'mdlgcss'; st.textContent = CSS; document.head.appendChild(st); } };
function open({ title, sub = '', ok = 'OK', cancel = 'Anuluj', danger = false, input = null }) {
  if (window.__mesarAutoConfirm || (navigator.webdriver && !window.__mesarRealDialog)) return Promise.resolve(input != null ? input || 'test' : true);
  return new Promise((resolve) => {
    css(); document.getElementById('mdlg')?.remove();
    const prev = document.activeElement;
    const el = document.createElement('div'); el.id = 'mdlg'; el.className = 'mdlg'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    const [head, ...rest] = String(title).split('\n\n');
    const body = [...rest, sub].filter(Boolean);
    el.innerHTML = `<div class="mdlgbox ${danger ? 'danger' : ''}"><div class="mdlgt">${esc(head)}</div>${body.map((p) => `<div class="mdlgs">${esc(p).replace(/\n/g, '<br>')}</div>`).join('')}
      ${input != null ? `<input class="mdlgi" value="${esc(input)}" autocomplete="off">` : ''}
      <div class="mdlgb">${cancel ? `<button data-no>${esc(cancel)}</button>` : ''}<button class="yes ${danger ? 'danger' : ''}" data-yes>${esc(ok)}</button></div></div>`;
    const done = (v) => { document.removeEventListener('keydown', key, true); el.remove(); try { prev && prev.focus && prev.focus(); } catch { /* nic */ } resolve(v); };
    const val = () => (input != null ? el.querySelector('.mdlgi').value : true);
    const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(input != null ? null : false); } else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); done(val()); } };
    document.addEventListener('keydown', key, true);
    el.onclick = (e) => { if (e.target === el && cancel) done(input != null ? null : false); };
    el.querySelector('[data-yes]').onclick = () => done(val());
    el.querySelector('[data-no]')?.addEventListener('click', () => done(input != null ? null : false));
    document.body.appendChild(el);
    (el.querySelector('.mdlgi') || el.querySelector(danger ? '[data-no]' : '[data-yes]')).focus();   // przy usuwaniu domyślnie „Anuluj”
  });
}
/** potwierdzenie; danger — czerwony przycisk (usuwanie, kończenie akcji) */
export const askConfirm = (title, o = {}) => open({ title, ok: o.ok || (DANGER.test(title) ? first(title) : 'OK'), cancel: o.cancel ?? 'Anuluj', danger: o.danger ?? DANGER.test(title), sub: o.sub });
export const askPrompt = (title, def = '') => open({ title, input: def, ok: 'OK' });
export const showInfo = (title) => open({ title, cancel: '', ok: 'Rozumiem' });
/* słowo przycisku z pytania: „Usunąć …?” → „Usuń”, „Zakończyć …?” → „Zakończ” */
const DANGER = /^(Usunąć|Zakończyć|Odebrać|Odłączyć|Zrestartować|Zamknąć|Wylogować)/;
const first = (t) => ({ Usunąć: 'Usuń', Zakończyć: 'Zakończ', Odebrać: 'Odbierz', Odłączyć: 'Odłącz', Zrestartować: 'Restartuj', Zamknąć: 'Zamknij', Wylogować: 'Wyloguj' }[t.match(DANGER)[1]]);
window.mesarDialog = { askConfirm, askPrompt, showInfo };
