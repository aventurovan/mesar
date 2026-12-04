/* MeSAR — Pulpit dowódcy: własne układy okien (model i zapis; rysowanie okien jest w app.js).
 *
 * Pulpit to lista okien w siatce 12 kolumn. Okno ma rodzaj (k), szerokość w kolumnach (w: 2–12) i wysokość w wierszach (h: 1–6).
 * Okna układają się po kolei, od lewej do prawej i z góry na dół — kolejność na liście jest kolejnością na ekranie.
 * Pulpitów może być kilka (np. „Sztab”, „Łączność”); zapis tylko na tym stanowisku (pamięć urządzenia, klucz „pulpity”).
 *
 * Pulpit pokazuje wyłącznie to, co dowódca i tak widzi w aplikacji. Nie ma tu danych z wywiadu (dane osobowe)
 * ani wyliczeń, które należą do SARIA (POA, POD, strefy) — przy sektorach jest tylko „pokrycie śladem”. */
import { store, Emitter } from './util.js';

export const pulpit = new Emitter(); // zdarzenie: change
export const COLS = 12, MIN_W = 2, MAX_H = 6, MAX_ITEMS = 24, MAX_PULPITS = 8;

/* katalog okien: [rodzaj, nazwa, opis, domyślna szerokość, domyślna wysokość, czy może być kilka] */
export const CATALOG = [
  ['liczniki', 'Liczniki akcji', 'Ludzie w terenie, zespoły, sektory, tropy, alarmy, meldunki do potwierdzenia', 12, 1],
  ['minimapa', 'Mini-mapa akcji', 'Sektory i zespoły na małej mapie; przycisk otwiera pełną mapę', 6, 3],
  ['zespoly', 'Zespoły', 'Zespoły z sektorem, ostatnim pakietem i baterią', 3, 3],
  ['alarmy', 'Wymaga uwagi', 'Tylko odchylenia od normy: SOS, brak kontaktu, poza sektorem, bezruch, zagrożenia terenu, czas pracy, bateria', 3, 3],
  ['dziennik', 'Dziennik', 'Ostatnie wpisy; meldunki potwierdzasz kliknięciem', 4, 3],
  ['sektory', 'Sektory i pokrycie', 'Stan sektorów, przydział i pokrycie śladem', 4, 2],
  ['tropy', 'Tropy i znaleziska', 'Ostatnie zgłoszenia z terenu', 4, 2],
  ['lacznosc', 'Łączność', 'Radio dowódcy, przekaźnik wozu, internet, zajętość kanału, słyszalność', 3, 2],
  ['pogoda', 'Pogoda', 'Temperatura, wiatr, kierunek zapachu, warunki dla drona', 3, 2],
  ['slonce', 'Zegar i słońce', 'Godzina, czas akcji, wschód i zachód słońca', 3, 1],
  ['czaspracy', 'Czas pracy zespołów', 'Ile zespół jest w terenie bez przerwy i łącznie', 3, 2],
  ['baterie', 'Baterie', 'Najsłabsze baterie radia i telefonu', 3, 2],
  ['drony', 'Drony', 'Drony w zasięgu odbiornika Remote ID', 3, 1],
  ['notatka', 'Notatka', 'Własny tekst: ustalenia, numery, zadania na później', 3, 2, true],
];
export const catOf = (k) => CATALOG.find((c) => c[0] === k) || null;

const uid = () => Math.random().toString(36).slice(2, 8);
const item = (k, w, h) => { const c = catOf(k); return { id: uid(), k, w: w || c[3], h: h || c[4] }; };
export const defaultItems = () => [item('liczniki'), item('minimapa'), item('zespoly'), item('alarmy', 3, 3), item('dziennik', 4, 2), item('sektory', 4, 2), item('lacznosc', 2, 2), item('slonce', 2, 2)];
const fresh = () => { const p = { id: uid(), name: 'Sztab', items: defaultItems() }; return { cur: p.id, list: [p] }; };

/* odczyt z naprawą: nieznane rodzaje okien wypadają, rozmiary wracają w dozwolony zakres */
function load() {
  const s = store.get('pulpity', null);
  if (!s || !Array.isArray(s.list) || !s.list.length) return fresh();
  const list = s.list.slice(0, MAX_PULPITS).map((p) => ({
    id: String(p.id || uid()), name: String(p.name || 'Pulpit').slice(0, 24),
    items: (Array.isArray(p.items) ? p.items : []).filter((i) => i && catOf(i.k)).slice(0, MAX_ITEMS).map((i) => ({ id: String(i.id || uid()), k: i.k, w: clampW(i.w), h: clampH(i.h), ...(typeof i.text === 'string' ? { text: i.text.slice(0, 2000) } : {}) })),
  }));
  return { cur: list.some((p) => p.id === s.cur) ? s.cur : list[0].id, list };
}
const clampW = (w) => Math.max(MIN_W, Math.min(COLS, Math.round(+w) || 3));
const clampH = (h) => Math.max(1, Math.min(MAX_H, Math.round(+h) || 1));
let st = null;
const state = () => st || (st = load());
const save = () => { store.set('pulpity', st); pulpit.emit('change'); };

export const pulpits = () => state().list;
export const current = () => { const s = state(); return s.list.find((p) => p.id === s.cur) || s.list[0]; };
export function selectPulpit(id) { const s = state(); if (s.list.some((p) => p.id === id)) { s.cur = id; save(); } }
export function addPulpit(name) {
  const s = state();
  if (s.list.length >= MAX_PULPITS) throw new Error(`Najwyżej ${MAX_PULPITS} pulpitów`);
  const p = { id: uid(), name: String(name || '').trim().slice(0, 24) || 'Pulpit ' + (s.list.length + 1), items: [] };
  s.list.push(p); s.cur = p.id; save();
  return p;
}
export function renamePulpit(name) { name = String(name || '').trim().slice(0, 24); if (!name) return; current().name = name; save(); }
export function removePulpit() {
  const s = state();
  if (s.list.length <= 1) throw new Error('Ostatniego pulpitu nie da się usunąć — możesz go wyczyścić albo przywrócić domyślny');
  s.list = s.list.filter((p) => p.id !== s.cur); s.cur = s.list[0].id; save();
}
export function resetPulpit() { current().items = defaultItems(); save(); }

export const hasKind = (k) => current().items.some((i) => i.k === k);
/* dodaj okno na pozycji „at” (domyślnie na końcu); okna pojedyncze nie powtarzają się na jednym pulpicie */
export function addItem(k, at) {
  const c = catOf(k), p = current();
  if (!c) throw new Error('Nie ma takiego okna');
  if (!c[5] && hasKind(k)) throw new Error(`Okno „${c[1]}” już jest na tym pulpicie`);
  if (p.items.length >= MAX_ITEMS) throw new Error(`Najwyżej ${MAX_ITEMS} okien na pulpicie`);
  const it = item(k);
  p.items.splice(at == null ? p.items.length : Math.max(0, Math.min(p.items.length, at)), 0, it);
  save();
  return it;
}
export function removeItem(id) { const p = current(); p.items = p.items.filter((i) => i.id !== id); save(); }
/* przenieś okno przed pozycję „at” liczoną na liście przed przeniesieniem */
export function moveItem(id, at) {
  const p = current(), from = p.items.findIndex((i) => i.id === id);
  if (from < 0) return;
  at = Math.max(0, Math.min(p.items.length, at));
  const [it] = p.items.splice(from, 1);
  p.items.splice(at > from ? at - 1 : at, 0, it);
  save();
}
export function shiftItem(id, d) { const p = current(), i = p.items.findIndex((x) => x.id === id); if (i < 0) return; moveItem(id, d < 0 ? i - 1 : i + 2); }
export function resizeItem(id, w, h) { const it = current().items.find((i) => i.id === id); if (!it) return; it.w = clampW(w); it.h = clampH(h); save(); }
export function setItemText(id, text) { const it = current().items.find((i) => i.id === id); if (!it) return; it.text = String(text || '').slice(0, 2000); store.set('pulpity', st); } // bez zdarzenia: pisanie nie przerysowuje ekranu
/* tylko do testów */
export function _reload() { st = null; }
