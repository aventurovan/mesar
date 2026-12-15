/* MeSAR — wywiad: pytania zależne od kategorii, miejsca z wywiadu i ostrzeżenia (14.12.2026).
 *
 * Pytania są pisane dla MeSAR (nie kopia list innych systemów). ★ = najważniejsze, pytać najpierw.
 * Miejsca z wywiadu (dom, dawne adresy, praca, działka, grób bliskich…) stają się Celami na mapie
 * i dostają część POA w modelu planowania (plan.js: poaModel, targets).
 * Bez DOM — rysuje app.js. Test: app/tests/plan.test.mjs. */

/* [id, treść, ★] — id stałe, bo odpowiedzi zapisują się pod nim */
const COMMON = [
  ['cel', 'Dokąd mógł pójść? Plan na ten dzień, cel wyjścia, z kim miał się spotkać', 1],
  ['miejsca', 'Ważne miejsca: dom, dawne adresy, praca, działka, groby bliskich — dodaj je obok w „Miejsca z wywiadu”', 1],
  ['wczesniej', 'Czy już się gubił albo znikał? Gdzie go odnaleziono i czy wrócił sam', 1],
  ['telefon', 'Telefon: dzwoni, wyłączony, został w domu? Udostępnianie lokalizacji (zegarek, Google, Life360)', 1],
  ['ubior', 'Ubiór (kolory), obuwie i wzór podeszwy, co ma przy sobie (plecak, laska, torba)', 0],
  ['sprawnosc', 'Jak chodzi i ile zwykle przechodzi? Laska, balkonik, kondycja', 0],
  ['leki', 'Choroby i leki: kiedy ostatnia dawka, co się dzieje bez nich, czy zabrał leki', 0],
  ['wolanie', 'Czy zareaguje na wołanie po imieniu? Czy może się ukrywać albo bać obcych', 0],
  ['odjazd', 'Pieniądze, karta, bilet, rower, samochód — czy mógł odjechać', 0],
  ['zwyczaje', 'Zwyczajowe spacery: trasy, pory, ulubione ławki i miejsca', 0],
];
const GROUP = {
  demencja: [
    ['okres', 'Jaki okres życia najlepiej pamięta? Do jakiego domu albo pracy może „wracać”', 1],
    ['adresy', 'Wszystkie dawne adresy, miejsce dzieciństwa, dawni sąsiedzi i znajomi', 1],
    ['wiara', 'Kościół, cmentarz (czyje groby odwiedza), działka, pole, gospodarstwo', 0],
    ['noc', 'Czy chodzi w nocy? Jak śpi', 0],
    ['zmysly', 'Wzrok, słuch, aparat słuchowy', 0],
    ['serce', 'Rozrusznik serca, zaburzenia rytmu, cukrzyca', 0],
    ['posilek', 'Czy zjadł przed wyjściem? Czy był ubrany odpowiednio do pogody', 0],
    ['diagnoza', 'Diagnoza: kiedy postawiona, czy choroba łagodna czy zaawansowana', 0],
    ['transport', 'Czy jeździ autobusem albo pociągiem, ma bilet miesięczny', 0],
  ],
  kryzys: [
    ['smierc', 'Czy mówił albo pisał o śmierci, pożegnaniu? Zostawił list, wiadomość, rozdał rzeczy', 1],
    ['zdarzenia', 'Ostatnie trudne wydarzenia: strata, rozstanie, praca, długi, sprawa w sądzie', 1],
    ['proby', 'Czy wcześniej próbował odebrać sobie życie? Gdzie i jak', 1],
    ['leczenie', 'Leczenie i leki — czy je odstawił', 0],
    ['miejsca_em', 'Miejsca ważne emocjonalnie: widok, most, jezioro, las, grób bliskiej osoby', 0],
    ['dostep', 'Dostęp do broni, dużej ilości leków, samochodu', 0],
    ['media', 'Media społecznościowe: ostatnie wpisy i wiadomości', 0],
  ],
  dziecko: [
    ['kryjowki', 'Ulubione kryjówki w domu i wokół — czy sprawdzono szafy, piwnicę, strych, samochody', 1],
    ['koledzy', 'Koledzy, do których mógł pójść; plac zabaw, szkoła, sklep', 1],
    ['zdarzenie', 'Czy coś się wydarzyło (kara, kłótnia, zła ocena)', 0],
    ['obcy', 'Czy boi się obcych? Czy odezwie się do ratowników w kamizelkach', 0],
    ['woda', 'Woda w pobliżu: staw, potok, basen, oczko', 0],
    ['zwierze', 'Zwierzę domowe — czy poszło z nim', 0],
    ['online', 'Telefon, gry i media społecznościowe — z kim pisał', 0],
  ],
  szczegolne: [
    ['przyciaga', 'Co go przyciąga (woda, pociągi, maszyny, światła)? Co go uspokaja (hasło, muzyka)', 1],
    ['reakcje', 'Jak reaguje na obcych, hałas, syreny, latarki', 1],
    ['ucieczki', 'Wcześniejsze ucieczki: dokąd i jak daleko', 0],
    ['leki_ods', 'Czy odstawił leki', 0],
  ],
  teren: [
    ['trasa', 'Planowana trasa, szlak, cel; gdzie zostawił samochód (marka, kolor, numer)', 1],
    ['dosw', 'Doświadczenie i znajomość terenu', 1],
    ['sprzet', 'Sprzęt: latarka, powerbank, mapa, prowiant, ciepłe ubranie', 0],
    ['grupa', 'Z kim był, gdzie i kiedy się rozdzielili', 0],
    ['mysliwy', 'Myśliwy: obwód, ambony, czy tropił postrzałkę, czy ma broń', 0],
  ],
};
const GROUP_OF = {
  demencja: 'demencja', kryzys: 'kryzys', depresja: 'kryzys', psych: 'szczegolne', autyzm: 'szczegolne',
  dziecko13: 'dziecko', dziecko46: 'dziecko', dziecko79: 'dziecko', dziecko1012: 'dziecko', mlodziez: 'dziecko',
  grzybiarz: 'teren', turysta: 'teren', mysliwy: 'teren',
};
/* pytania dla kategorii: najpierw ★ z kategorii, potem ★ wspólne, potem reszta */
export function questions(cat) {
  const g = (GROUP[GROUP_OF[cat]] || []).filter((q) => q[0] !== 'mysliwy' || cat === 'mysliwy');
  const all = [...g, ...COMMON].map(([id, t, s]) => ({ id, t, star: !!s }));
  return [...all.filter((q) => q.star), ...all.filter((q) => !q.star)];
}
export const answered = (cat, odp = {}) => { const q = questions(cat); return { n: q.filter((x) => String(odp[x.id] || '').trim()).length, of: q.length, star: q.filter((x) => x.star && !String(odp[x.id] || '').trim()).length }; };

/* rodzaje miejsc; waga = część POA dla miejsc z wywiadu (dom i poprzednie odnalezienie ważą podwójnie) */
export const PLACE_TYPES = [
  ['dom', 'Dom', 2], ['dawny', 'Dawny adres', 1], ['praca', 'Praca (obecna albo dawna)', 1], ['dzialka', 'Działka, pole', 1],
  ['kosciol', 'Kościół', 1], ['cmentarz', 'Cmentarz, grób bliskich', 1], ['sklep', 'Sklep, apteka', 1], ['ulubione', 'Ulubione miejsce', 1],
  ['odnalezienie', 'Poprzednie odnalezienie', 2], ['cel', 'Cel wyjścia', 2], ['inne', 'Inne', 1],
];
export const placeType = (k) => PLACE_TYPES.find((x) => x[0] === k) || PLACE_TYPES[PLACE_TYPES.length - 1];
export const PLACE_R = 200;   // promień miejsca w modelu POA, m (zabudowa wokół adresu, ogród, najbliższe otoczenie)
export const PLACE_SHARE = 0.2;   // część całego POA na miejsca z wywiadu — założenie planistyczne, do sprawdzenia na akcjach (P6)
/* miejsca → cele modelu POA: [{ lat, lon, r, w }] */
export const placeTargets = (places = []) => places.filter((p) => p && p.lat != null).map((p) => ({ lat: p.lat, lon: p.lon, r: PLACE_R, w: placeType(p.typ)[2] }));

/* ostrzeżenia z wywiadu */
const num = (v) => { const n = parseInt(String(v || '').replace(/[^\d]/g, ''), 10); return isFinite(n) ? n : null; };
export function warnings(w = {}, cat = '') {
  const out = [], age = num(w.wiek), odp = w.odp || {};
  if (cat === 'demencja' && (age == null || age >= 65)) out.push({ k: 'samob', t: 'Oceń ryzyko samobójstwa', b: 'U osób po 65. roku życia w pierwszym roku po diagnozie demencji ryzyko samobójstwa wyraźnie rośnie (najbardziej w pierwszych miesiącach). Zapytaj o nastrój, wypowiedzi o śmierci i niedawną diagnozę; przy sygnałach dodaj miejsca jak dla osoby w kryzysie.' });
  if (cat === 'depresja') out.push({ k: 'samob', t: 'Oceń ryzyko samobójstwa', b: 'Przy wypowiedziach o śmierci, liście, wcześniejszych próbach albo nagłym spokoju po kryzysie — zmień kategorię na „Osoba w kryzysie” i uprzedź Policję.' });
  if ((cat === 'depresja' || cat === 'kryzys') && /tak|pisał|mówił|list|żegna/i.test(String(odp.smierc || ''))) out.push({ k: 'pilne', t: 'Sygnały zamiaru samobójczego', b: 'Pilność najwyższa: sprawdź najpierw miejsca ważne emocjonalnie, mosty, wodę, punkty widokowe; koordynuj z Policją.' });
  if (!w.transport || w.transport === 'nie wiadomo') out.push({ k: 'transport', t: 'Ustal środek transportu', b: 'Bez tego pierścienie liczone są pieszo. Rower, samochód albo autobus zmieniają obszar o rząd wielkości.' });
  return out;
}

/* „Kiedy widziany” (15.12.2026, audyt 1.6): godzina sama („08:30”, „14.12” = 14:12) to dziś, a gdy wychodzi więcej niż godzinę
 * w przyszłości — wczoraj. Rozumie też: „wczoraj 14:00”, „przedwczoraj 9:30”, „14.12 14:00”, „14.12.2026 14:00”, „2026-12-14 14:00”,
 * „3 h temu”, „2 dni temu”, „wczoraj” (bez godziny = 12:00). Zwraca czas w ms albo null. */
export function parseKiedy(txt, now = Date.now()) {
  const t = String(txt || '').toLowerCase().replace(/\s+/g, ' ').trim(); if (!t) return null;
  const ago = /(\d+(?:[.,]\d+)?)\s*(min|minut\w*|h|godz\w*|dni|dzień|dzien|doby|dob)\b.*temu/.exec(t);
  if (ago) { const v = +ago[1].replace(',', '.'), u = ago[2]; return now - v * (/^min/.test(u) ? 60e3 : /^(h|godz)/.test(u) ? 3600e3 : 86400e3); }
  const d = new Date(now); let dayFixed = false;
  const iso = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t), dm = /\b(\d{1,2})[.\/](\d{1,2})(?:[.\/](\d{2,4}))?\s+(?:o\s+|godz\.?\s*)?(\d{1,2})[:.](\d{2})\b/.exec(t);
  let time = null;
  if (iso) { d.setFullYear(+iso[1], +iso[2] - 1, +iso[3]); dayFixed = true; time = /(\d{1,2})[:.](\d{2})(?!.*\d{1,2}[:.]\d{2})/.exec(t.slice(iso.index + iso[0].length)); }
  else if (dm) { let y = dm[3] ? +dm[3] : d.getFullYear(); if (y < 100) y += 2000; d.setFullYear(y, +dm[2] - 1, +dm[1]); dayFixed = true; time = [null, dm[4], dm[5]]; if (!dm[3] && d.getTime() - now > 86400e3) d.setFullYear(y - 1); }
  else time = /(\d{1,2})[:.](\d{2})/.exec(t);
  const back = /przedwczoraj/.test(t) ? 2 : /wczoraj/.test(t) ? 1 : 0;
  if (back) { d.setDate(d.getDate() - back); dayFixed = true; }
  if (!time && !dayFixed) return null;
  if (time) { const h = +time[1], m = +time[2]; if (h > 23 || m > 59) return null; d.setHours(h, m, 0, 0); } else d.setHours(12, 0, 0, 0);
  if (!dayFixed && !/dzi[sś]/.test(t) && d.getTime() - now > 5 * 60e3) d.setDate(d.getDate() - 1);   // sama godzina późniejsza niż teraz = wczoraj (15.12.2026: wcześniej dopiero > 1 h)
  return d.getTime();
}
