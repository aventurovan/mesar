/* MeSAR — meldunek głosem: mowa → tekst (polski), rozpoznanie rodzaju meldunku po słowach, wysyłka:
 *  - radiem: zwykła ramka MELDUNEK z kodem i początkiem tekstu (12 znaków — tyle mieści ramka), z pozycją,
 *  - internetem (gdy jest): pełny tekst do dowódcy w czacie akcji.
 * Rozpoznawanie: w aplikacji (Android/iOS) wtyczka @capacitor-community/speech-recognition — działa bez internetu,
 * jeśli telefon ma pobrany polski pakiet mowy offline; w przeglądarce Web Speech API (Chrome zwykle wymaga internetu). */
import { REPORT } from './sarproto.js';

const C = window.Capacitor;
const NATIVE = !!C?.isNativePlatform?.();
const Plug = () => (NATIVE ? C.Plugins?.SpeechRecognition || (C.registerPlugin ? C.registerPlugin('SpeechRecognition') : null) : null);
const WebSR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const voiceSupported = () => !!(Plug() || WebSR);

let rec = null, partial = '', handle = null;
/** start nasłuchu; onText(tekst, final) wołane z wynikami częściowymi i końcowym */
export async function voiceStart(onText) {
  partial = '';
  const P = Plug();
  if (P) {
    const ok = await P.available().catch(() => ({ available: false }));
    if (!ok.available) throw new Error('Rozpoznawanie mowy niedostępne w tym telefonie.');
    const perm = await P.requestPermissions().catch(() => ({}));
    if (perm.speechRecognition && perm.speechRecognition !== 'granted') throw new Error('Brak zgody na mikrofon / rozpoznawanie mowy.');
    handle = await P.addListener('partialResults', (d) => { partial = (d.matches || [])[0] || partial; onText(partial, false); });
    P.start({ language: 'pl-PL', maxResults: 1, partialResults: true, popup: false }).catch((e) => onText('', true, e.message));
    return;
  }
  if (!WebSR) throw new Error('Ta przeglądarka nie rozpoznaje mowy.');
  rec = new WebSR(); rec.lang = 'pl-PL'; rec.interimResults = true; rec.continuous = true; rec.maxAlternatives = 1;
  try { if ('processLocally' in rec) rec.processLocally = true; } catch { /* starsze Chrome */ }
  let fin = '';
  rec.onresult = (e) => { let it = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) fin += r[0].transcript + ' '; else it += r[0].transcript; } partial = (fin + it).trim(); onText(partial, false); };
  rec.onerror = (e) => onText(partial, true, e.error === 'network' ? 'Rozpoznawanie mowy w przeglądarce wymaga internetu — wpisz meldunek albo użyj aplikacji z pakietem mowy offline.' : e.error === 'not-allowed' ? 'Brak zgody na mikrofon.' : 'Błąd rozpoznawania: ' + e.error);
  rec.onend = () => onText(partial, true);
  rec.start();
}
export async function voiceStop() {
  const P = Plug();
  if (P) { await P.stop().catch(() => {}); if (handle) { handle.remove?.(); handle = null; } return partial; }
  if (rec) { try { rec.stop(); } catch { /* nic */ } rec = null; }
  return partial;
}

/* rodzaj meldunku po słowach (najpierw najpoważniejsze); ODNALEZIONO zawsze wymaga potwierdzenia przyciskiem */
const RULES = [
  [REPORT.FOUND, /\b(odnale[zź]li[śs]my|znale[zź]li[śs]my (go|j[ąa]|osob|zaginion)|jest odnalezion|mamy (go|j[ąa])\b|odnaleziono)/i],
  [REPORT.NEED_HELP, /\b(potrzebn\w* (pomoc|wsparci|ratown|karetk|nosz)|wsparci|pomocy|ranny|ranna|wypadek|karetk)/i],
  [REPORT.CALL_ME, /\b(wezwij|zadzwo[nń]|odezwij si[eę]|kontakt ze mn[ąa])/i],
  [REPORT.NO_ACCESS, /\b(brak dost[eę]pu|nie da si[eę] (przej|wej)|niedost[eę]pn|zamkni[eę]t\w* (brama|teren)|ogrodzon)/i],
  [REPORT.SECTOR_DONE, /\b(sektor (sko[nń]czon|zako[nń]czon|przeszukan)|sko[nń]czyli[śs]my|zako[nń]czyli[śs]my|przeszukali[śs]my)/i],
  [REPORT.LOW_BATT, /\b(bateri\w* (s[łl]ab|pada|ko[nń]cz)|s[łl]aba bateria)/i],
  [REPORT.CLUE, /\b([śs]lad|[śs]lady|przedmiot|znale[zź]li[śs]my|znalezisko|czapk|but|kurtk|plecak|telefon|chusteczk|papier|opakowani|odcisk)/i],
];
export function classify(text) { for (const [code, re] of RULES) if (re.test(text)) return code; return REPORT.TEXT; }
