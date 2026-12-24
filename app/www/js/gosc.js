/* Gość w aplikacji (20.12.2026, etap 3): osoba z zewnątrz (inna OSP, policja, PCK) z zainstalowaną aplikacją MeSAR wchodzi do akcji
 * tym samym kodem QR co w przeglądarce — bez konta. Aplikacja otwiera stronę gościa z paczki (www/g/, kopia site/public/g/ robiona przy budowaniu),
 * a strona bierze pozycję z wtyczki pracy w tle, więc dowódca widzi gościa także przy wygaszonym ekranie.
 * Gość nie dostaje klucza kanału ani niczego z aplikacji ratownika: widzi tylko to, co strona gościa w przeglądarce.
 * Domena serwera pochodzi z konfiguracji buildu (NET_URL), nigdy z zeskanowanego kodu — obcy kod QR nie skieruje aplikacji na inny serwer. */
import { NET_URL } from './config.js';

const DOMAIN = (NET_URL.match(/api\.([a-z0-9.-]+)/i) || [])[1] || 'mesar.pl';
const MODE = 'mesar.guestMode';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* treść kodu → 8-znakowy kod akcji albo null. Przyjmuje: adres https://<domena>/g/?k=KOD albo sam kod wpisany ręcznie. */
export function guestCode(text) {
  const t = String(text || '').trim();
  if (/^[A-Za-z0-9]{8}$/.test(t)) return t.toUpperCase();
  const m = /^mesar:\/\/g\/?\?k=([A-Za-z0-9]{8})$/.exec(t); if (m) return m[1].toUpperCase();   // przycisk „Otwórz w aplikacji” na stronie gościa
  let u; try { u = new URL(t); } catch { return null; }
  if (u.protocol !== 'https:' || u.hostname.replace(/^www\./, '') !== DOMAIN || !/^\/g\/?$/.test(u.pathname)) return null;
  const k = (u.searchParams.get('k') || '').toUpperCase();
  return /^[A-Z0-9]{8}$/.test(k) ? k : null;
}
/* strona gościa jest w paczce aplikacji dopiero od buildu z 20.12.2026 — bez niej nie przełączamy (inaczej telefon utknąłby na pustej stronie) */
const pagePresent = () => fetch('g/index.html', { method: 'GET', cache: 'no-store' }).then((r) => r.ok).catch(() => false);
async function open(code) {
  if (!(await pagePresent())) { localStorage.removeItem(MODE); return false; }
  localStorage.setItem(MODE, code); location.replace(`g/index.html?k=${code}&d=${DOMAIN}`); return true;
}

/* aplikacja otwarta ponownie w trakcie akcji: wracamy prosto na stronę gościa */
export function guestResume() {
  const c = localStorage.getItem(MODE);
  if (c && /^[A-Z0-9]{8}$/.test(c)) open(c);
}

/* 24.12.2026: kod QR (albo „Otwórz w aplikacji” na stronie gościa) otwiera zainstalowaną aplikację. Bez konta: od razu zgłoszenie do akcji.
 * Z kontem ratownika albo dowódcy: najpierw pytanie, bo gość nie ma radia, zespołu ani narzędzi dowódcy. konto: nazwa konta albo ''. */
export function guestLinks(konto) {
  const P = window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins?.App; if (!P) return;
  const wejdz = (url) => {
    const c = guestCode(url); if (!c || document.getElementById('guestAsk')) return;
    document.getElementById('guestScan')?.remove();
    const nie = () => ask('Ta wersja aplikacji nie ma widoku gościa', 'Otwórz kod jeszcze raz w przeglądarce telefonu.', '', null);
    const idz = () => open(c).then((ok) => { if (!ok) nie(); });
    if (konto) ask('Dołączyć do akcji jako gość?', `W aplikacji jest konto: ${konto}. Jako gość nie używasz radia ani swojego zespołu. Do konta wrócisz po naciśnięciu „Kończę udział w akcji”.`, 'Dołącz jako gość', idz); else idz();
  };
  /* adres startowy zostaje w systemie do zamknięcia aplikacji, a strona może się przeładować — obsłużone adresy pamięta sesja (wspólnie ze stroną gościa) */
  const byl = (u) => (sessionStorage.getItem('mesar.guestLinks') || '').split(' ').includes(u), zapisz = (u) => { if (!byl(u)) sessionStorage.setItem('mesar.guestLinks', `${sessionStorage.getItem('mesar.guestLinks') || ''} ${u}`); };
  P.getLaunchUrl?.().then((r) => { const u = r?.url; if (!u || byl(u) || localStorage.getItem(MODE)) return; zapisz(u); wejdz(u); }).catch(() => {});   // gość w trakcie akcji: otwiera się strona gościa i ona sprawdzi ten adres
  P.addListener?.('appUrlOpen', (e) => { if (e?.url) { zapisz(e.url); wejdz(e.url); } });
}
function ask(tyt, txt, tak, fn) {
  const el = document.createElement('div'); el.id = 'guestAsk'; el.setAttribute('role', 'dialog');
  el.style.cssText = 'position:fixed;inset:0;z-index:2300;background:var(--bg);display:flex;align-items:center;justify-content:center;padding:16px';
  el.innerHTML = `<div style="max-width:380px;width:100%;display:flex;flex-direction:column;gap:12px"><div class="t20">${esc(tyt)}</div><div class="t13 muted">${esc(txt)}</div>${tak ? `<button class="btn acc big" id="gaTak">${esc(tak)}</button>` : ''}<button class="btn" id="gaNie">${tak ? 'Zostań na swoim koncie' : 'Zamknij'}</button></div>`;
  document.body.appendChild(el); el.querySelector('#gaNie').onclick = () => el.remove(); if (tak) el.querySelector('#gaTak').onclick = () => { el.remove(); fn(); };
}

let jsqr = null;
const loadJsQR = () => jsqr || (jsqr = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/jsQR.js'; s.onload = () => ok(window.jsQR); s.onerror = () => { jsqr = null; no(new Error('brak czytnika')); }; document.head.appendChild(s); }));

/* ekran „Gość — kod QR”: podgląd z aparatu z czytaniem kodu + ręczne wpisanie kodu spod QR */
export function guestEntry() {
  const el = document.createElement('div'); el.id = 'guestScan';
  el.style.cssText = 'position:fixed;inset:0;z-index:2250;background:var(--bg);display:flex;flex-direction:column;align-items:center;gap:12px;padding:calc(16px + env(safe-area-inset-top)) 16px 16px;overflow:auto';
  el.innerHTML = `<div class="t20">Gość — kod QR akcji</div>
    <div class="t13 muted" style="text-align:center;max-width:380px">Dla osób z zewnątrz: inna OSP, policja, PCK, wolontariusze. Zeskanuj kod QR, który pokazuje dowódca akcji. Konto nie jest potrzebne.</div>
    <div style="position:relative;width:100%;max-width:380px;aspect-ratio:1;background:#000;border-radius:18px;overflow:hidden;border:1px solid var(--bord)">
      <video id="gsVid" playsinline muted style="width:100%;height:100%;object-fit:cover"></video>
      <div style="position:absolute;inset:14%;border:3px solid var(--acc);border-radius:14px;pointer-events:none"></div>
      <div id="gsMsg" class="t13" style="position:absolute;left:0;right:0;bottom:0;padding:8px;background:rgba(0,0,0,.7);text-align:center;color:#fff">Uruchamiam aparat…</div>
    </div>
    <div class="field" style="width:100%;max-width:380px"><label for="gsCode">Albo wpisz kod spod QR (8 znaków)</label><input id="gsCode" maxlength="8" autocapitalize="characters" autocomplete="off" spellcheck="false" style="font-size:22px;letter-spacing:4px;text-align:center;text-transform:uppercase"></div>
    <button class="btn acc big" style="width:100%;max-width:380px" id="gsGo">Wejdź do akcji</button>
    <button class="btn" style="width:100%;max-width:380px" id="gsBack">Wróć do logowania</button>
    <div class="t12 muted" style="text-align:center;max-width:380px">Dowódca zobaczy Twoje imię, telefon i pozycję. Pozycja jest wysyłana także przy wygaszonym ekranie — do końca Twojego udziału w akcji.</div>`;
  document.body.appendChild(el);
  const $ = (s) => el.querySelector(s), vid = $('#gsVid'), say = (t, bad) => { $('#gsMsg').textContent = t; $('#gsMsg').style.color = bad ? '#ff8a8a' : '#fff'; };
  let stream = null, alive = true, timer = 0;
  const close = () => { alive = false; clearTimeout(timer); if (stream) stream.getTracks().forEach((t) => t.stop()); el.remove(); };
  const take = (text) => {
    const c = guestCode(text);
    if (!c) { say('To nie jest kod akcji MeSAR', true); navigator.vibrate?.(200); return false; }
    say('Kod przyjęty — otwieram akcję…'); clearTimeout(timer); alive = false;
    open(c).then((ok) => { if (!ok) { alive = true; say('Ta wersja aplikacji nie ma widoku gościa — otwórz kod aparatem telefonu', true); } else close(); });
    return true;
  };
  $('#gsBack').onclick = close;
  $('#gsGo').onclick = () => { if (!guestCode($('#gsCode').value)) return say('Kod ma 8 znaków — litery i cyfry spod kodu QR', true); take($('#gsCode').value); };
  $('#gsCode').onkeydown = (e) => { if (e.key === 'Enter') $('#gsGo').click(); };
  (async () => {
    if (!navigator.mediaDevices?.getUserMedia) return say('Aparat niedostępny — wpisz kod ręcznie', true);
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false }); }
    catch { return say('Brak zgody na aparat — wpisz kod ręcznie', true); }
    if (!alive) return stream.getTracks().forEach((t) => t.stop());
    vid.srcObject = stream; await vid.play().catch(() => {});
    say('Skieruj aparat na kod QR');
    const det = 'BarcodeDetector' in window ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;
    const lib = det ? null : await loadJsQR().catch(() => null);
    if (!det && !lib) return say('Czytnik kodów niedostępny — wpisz kod ręcznie', true);
    const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
    const tick = async () => {
      if (!alive) return;
      let text = '';
      try {
        if (vid.videoWidth) {
          if (det) { const r = await det.detect(vid); text = r[0]?.rawValue || ''; }
          else { const k = Math.min(1, 640 / vid.videoWidth); cv.width = Math.round(vid.videoWidth * k); cv.height = Math.round(vid.videoHeight * k); cx.drawImage(vid, 0, 0, cv.width, cv.height); text = lib(cx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, { inversionAttempts: 'dontInvert' })?.data || ''; }
        }
      } catch { /* klatka nieczytelna */ }
      if (text && take(text)) return;
      timer = setTimeout(tick, text ? 1200 : 200);
    };
    tick();
  })();
  return el;
}
