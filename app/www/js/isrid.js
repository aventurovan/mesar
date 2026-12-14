/* MeSAR — profile osoby zaginionej i statystyczne pierścienie odległości (ISRID).
 *
 * Odległość w linii prostej od miejsca ostatniego widzenia (IPP/LKP) do miejsca odnalezienia:
 * 25 / 50 / 75 / 95% przypadków. Dane: International Search & Rescue Incident Database,
 * R. Koester, „Lost Person Behavior” (dbS Productions, 2008), strefa umiarkowana, w milach → przeliczone na km.
 * Wartości są ORIENTACYJNE (część odtworzona z publikacji i szkoleń, nie z samej książki) — przed użyciem
 * w akcji grupa powinna je sprawdzić z podręcznikiem albo aplikacją LPB i w razie potrzeby wpisać własne.
 * Teren: „gory” = temperate mountainous (Beskidy), „plaski” = temperate flat. */

const MI = 1.609;
// [25, 50, 75, 95] w milach
const T = {
  demencja:   { gory: [0.2, 0.5, 1.2, 5.1], plaski: [0.2, 0.6, 1.5, 7.9] },
  dziecko13:  { gory: [0.1, 0.2, 0.6, 2.0], plaski: [0.1, 0.3, 0.5, 0.7] },
  dziecko46:  { gory: [0.1, 0.5, 0.9, 2.3], plaski: [0.1, 0.4, 0.7, 1.6] },
  dziecko79:  { gory: [0.3, 0.7, 1.4, 3.5], plaski: [0.2, 0.6, 0.9, 2.3] },
  dziecko1012:{ gory: [0.3, 0.9, 1.6, 3.6], plaski: [0.2, 0.5, 1.3, 3.5] },
  mlodziez:   { gory: [0.4, 0.8, 2.0, 6.6], plaski: [0.4, 0.8, 1.6, 4.4] },
  grzybiarz:  { gory: [0.9, 1.6, 3.6, 6.9], plaski: [0.6, 1.0, 1.6, 3.6] },
  turysta:    { gory: [0.7, 1.9, 3.6, 7.1], plaski: [0.4, 1.1, 2.0, 6.1] },
  mysliwy:    { gory: [0.6, 1.3, 3.0, 10.7], plaski: [0.4, 1.1, 2.1, 6.0] },
  kryzys:     { gory: [0.2, 0.7, 2.0, 5.4], plaski: [0.1, 0.5, 1.4, 4.3] },
  depresja:   { gory: [0.2, 0.7, 2.0, 5.4], plaski: [0.1, 0.5, 1.4, 4.3] },   // ISRID nie ma osobnej depresji — gdy brak danych Grampian, jak „kryzys” (despondent)
  psych:      { gory: [0.3, 0.5, 1.4, 5.1], plaski: [0.2, 0.4, 0.9, 3.5] },
  autyzm:     { gory: [0.4, 1.0, 2.3, 9.5], plaski: [0.2, 0.6, 1.3, 7.3] },
  inny:       { gory: [0.7, 1.9, 3.6, 7.1], plaski: [0.4, 1.1, 2.0, 6.1] },
};

export const PROFILES = [
  ['demencja', 'Senior / demencja'], ['dziecko13', 'Dziecko 1–3'], ['dziecko46', 'Dziecko 4–6'], ['dziecko79', 'Dziecko 7–9'],
  ['dziecko1012', 'Dziecko 10–12'], ['mlodziez', 'Młodzież 13–15'], ['grzybiarz', 'Grzybiarz / zbieracz'], ['turysta', 'Turysta pieszy'],
  ['mysliwy', 'Myśliwy'], ['kryzys', 'Osoba w kryzysie'], ['depresja', 'Depresja'], ['psych', 'Choroba psychiczna'], ['autyzm', 'Autyzm'], ['inny', 'Inny'],
];
/* stare klucze z wcześniejszej wersji Wywiadu */
export const normProfile = (k) => ({ senior: 'demencja', dziecko: 'dziecko46' }[k] || (T[k] ? k : 'inny'));

/* krótkie wskazówki z „Lost Person Behavior” i praktyki SAR — do odprawy zespołów */
export const HINTS = {
  demencja: ['Idzie „przed siebie”, aż utknie: krzaki, rowy, mokradła, ogrodzenia.', 'Często blisko drogi lub ścieżki — połowa w promieniu kilkudziesięciu metrów od linii.', 'Rzadko odpowiada na wołanie i nie zostawia wielu śladów.', 'Sprawdź dawne miejsca zamieszkania, pracy, kościół, przystanki.'],
  dziecko13: ['Zwykle bardzo blisko — chowa się, zasypia w zakamarkach.', 'Najpierw przeszukaj dom, samochody, budynki gospodarcze, krzaki przy domu.', 'Woda w pobliżu = priorytet (oczka, potoki, rowy).', 'Może nie odpowiadać na wołanie (strach, sen).'],
  dziecko46: ['Może pójść za zwierzęciem lub do ciekawego miejsca, potem się chowa.', 'Boi się obcych — ratownicy w kamizelkach mogą go spłoszyć; wołajcie imieniem, spokojnie.', 'Przeszukaj kryjówki, wnęki, zabudowania, wiaty.', 'Woda w pobliżu = priorytet.'],
  dziecko79: ['Często idzie „na skróty” albo do znanego celu (kolega, plac zabaw).', 'Może się ukrywać po kłótni lub karze — zapytaj rodzinę.', 'Używa ścieżek i dróg; sprawdź trasy do znanych miejsc.'],
  dziecko1012: ['Działa celowo: znajomi, ulubione miejsca, kryjówki.', 'Może ukrywać się świadomie — rozmowa z rówieśnikami bywa kluczowa.', 'Telefon i media społecznościowe — przekaż Policji.'],
  mlodziez: ['Najczęściej u znajomych — rozpytanie i telefon ważniejsze niż las.', 'Zdarza się alkohol, ryzykowne miejsca (zbiorniki, wiadukty).', 'Sprawdź miejsca spotkań młodzieży.'],
  grzybiarz: ['Chodzi poza ścieżkami ze wzrokiem przy ziemi — traci orientację.', 'Gdy się zgubi, szuka drogi lub linii (dróżki, linie energetyczne, potoki).', 'Często wychodzi z lasu po innej stronie masywu.', 'Sprawdź samochód zaginionego i parkingi leśne.'],
  turysta: ['Trzyma się szlaków — sprawdź rozwidlenia i miejsca łatwe do pomylenia.', 'Zgubiony często schodzi doliną w dół, „na skróty”.', 'Najpierw szybkie przeszukanie szlaków (hasty), potem obszary.', 'Schroniska, wiaty, bacówki.'],
  mysliwy: ['Gubi się zwykle przy tropieniu postrzałki — patrzy w ziemię.', 'Sprawdź ambony, paśniki, drogi dojazdowe w obwodzie.', 'Często ma broń i latarkę — może sygnalizować.'],
  kryzys: ['Często blisko miejsca ostatniego widzenia lub w miejscu znaczącym (widok, ważne wspomnienie).', 'Zwykle nie odpowiada i może unikać ratowników.', 'Sprawdź punkty widokowe, mosty, zbiorniki, okolice dróg dojazdowych.', 'Koordynuj z Policją; zespoły z doświadczeniem.'],
  depresja: ['Część osób wraca sama; większość zostaje w promieniu kilku km od domu, reszta zwykle odjeżdża (samochód, autobus).', 'Sprawdź miejsca ważne dla osoby i miejsca, gdzie chodziła się wyciszyć: parki, punkty widokowe, kościoły, cmentarze.', 'Zrób ocenę ryzyka samobójstwa — przy sygnałach kryzysu przejdź na kategorię „Osoba w kryzysie”.', 'Telefon, karta płatnicza, monitoring — przekaż Policji od razu.'],
  psych: ['Może unikać ratowników i ukrywać się.', 'Zachowanie trudne do przewidzenia — szerokie rozpytanie.', 'Sprawdź budynki opuszczone i schronienia.'],
  autyzm: ['WODA to największe zagrożenie — zbiorniki, potoki, baseny w pierwszej kolejności.', 'Może nie reagować na imię; nie krzyczeć — spokojny głos, ulubiona muzyka/hasło od rodziny.', 'Ciasne kryjówki, miejsca z ulubionym bodźcem (pociągi, maszyny).'],
  inny: ['Dobierz profil możliwie najbliższy; wartości jak dla turysty.'],
};

/* Grampian Police, „Missing Persons: Understanding, Planning, Responding” (2007) — odległość od miejsca ostatniego widzenia
 * do odnalezienia w podziale na płeć i środek transportu, metry, percentyle jak w publikacji (dane z planera SARIA, 14.12.2026).
 * Tam, gdzie są dane dla płci i transportu, mają pierwszeństwo przed ISRID: porównanie z odbytymi akcjami grupy
 * (docs/PLANOWANIE.md, P6) pokazało, że mężczyźni z demencją odchodzą wyraźnie dalej niż kobiety. */
const GR = {
  demencja: {
    'K|pieszo': { 40: 300, 50: 700, 60: 900, 70: 1200, 80: 2000, 90: 3700, 95: 5800, 99: 12000 },
    'M|pieszo': { 40: 1000, 50: 1600, 60: 2600, 70: 4600, 80: 6000, 90: 7200, 95: 10000, 99: 14000 },
    'K|publiczny': { 50: 5800, 60: 7200, 80: 24000, 90: 35000, 99: 44000 },
    'M|publiczny': { 40: 6000, 50: 8500, 60: 11000, 70: 16000, 80: 28000, 90: 35000, 95: 50000, 99: 69000 },
  },
  depresja: {
    'M|pieszo': { 40: 1500, 50: 2200, 60: 3100, 70: 4300, 80: 8100, 90: 17000, 95: 35000, 99: 70000 },
    'K|pieszo': { 40: 1800, 50: 2200, 60: 3000, 70: 4100, 80: 5700, 90: 9500, 95: 29000, 99: 80000 },
    'M|pojazd': { 40: 14000, 50: 24000, 60: 32000, 70: 48000, 80: 83000, 90: 168000, 95: 269000, 99: 560000 },
    'K|pojazd': { 40: 16000, 50: 23000, 60: 25000, 70: 30000, 80: 45000, 90: 107000, 95: 148000, 99: 550000 },
    'M|publiczny': { 40: 38000, 50: 47000, 60: 86000, 70: 135000, 80: 209000, 90: 390000, 95: 550000, 99: 660000 },
    'K|publiczny': { 40: 24000, 50: 30000, 60: 45000, 70: 68000, 80: 140000, 90: 440000, 95: 580000, 99: 670000 },
  },
};
/* środek transportu z Wywiadu → wariant tabeli */
export const TRANSPORT = ['pieszo', 'rower', 'samochód', 'komunikacja', 'inny', 'nie wiadomo'];
const TR_KEY = { pieszo: 'pieszo', samochód: 'pojazd', komunikacja: 'publiczny' };
/* percentyl p z tabeli: interpolacja liniowa między sąsiednimi wartościami; poniżej najniższego — proporcjonalnie od zera */
function pctAt(t, p) {
  if (t[p] != null) return t[p];
  const ks = Object.keys(t).map(Number).sort((a, b) => a - b), hi = ks.find((k) => k > p), lo = [...ks].reverse().find((k) => k < p);
  if (lo == null) return (t[hi] * p) / hi;
  if (hi == null) return t[lo];
  return t[lo] + ((t[hi] - t[lo]) * (p - lo)) / (hi - lo);
}
const r10 = (m) => Math.round(m / 10) * 10;
/* promienie 25/50/75/95% w metrach i skąd pochodzą: własne jednostki → Grampian (płeć, transport) → ISRID (teren) */
export function ringInfo(profile, terrain = 'gory', own = '', { plec = '', transport = '' } = {}) {
  const o = parseOwn(own);
  if (o) return { r: o.map((km) => Math.round(km * 1000)), src: 'własne promienie jednostki', note: '' };
  const cat = normProfile(profile), g = GR[cat], tk = !transport || transport === 'nie wiadomo' ? 'pieszo' : TR_KEY[transport];
  const notes = [];
  if (!transport || transport === 'nie wiadomo') notes.push('środek transportu nieznany — liczone pieszo; ustal, czy nie odjechał');
  if (g && tk) {
    const vs = (plec === 'K' || plec === 'M' ? [plec] : ['K', 'M']).map((p) => g[p + '|' + tk]).filter(Boolean);
    if (vs.length) {
      const r = RING_PCT.map((p) => r10(Math.max(...vs.map((t) => pctAt(t, p)))));
      if (!plec) notes.push('płeć nieznana — szersze z wartości dla kobiet i mężczyzn');
      if (cat === 'depresja' && tk === 'pieszo') notes.push('ostatnie ok. 10% odnalezień to zwykle odjazd — pierścień 95% jest bardzo szeroki');
      return { r, src: `Grampian (${plec === 'K' ? 'kobieta' : plec === 'M' ? 'mężczyzna' : 'płeć nieznana'}, ${tk === 'publiczny' ? 'transport publiczny' : tk === 'pojazd' ? 'pojazd' : 'pieszo'})`, note: notes.join('; ') };
    }
    notes.push(`brak danych Grampian dla: ${transport} — pierścienie ISRID (pieszo)`);
  } else if (transport && transport !== 'pieszo' && transport !== 'nie wiadomo') notes.push(`pierścienie dla osób pieszych — przy transporcie (${transport}) zasięg może być znacznie większy`);
  const r = (T[cat] || T.inny)[terrain === 'plaski' ? 'plaski' : 'gory'];
  return { r: r.map((mi) => Math.round(mi * MI * 1000 / 10) * 10), src: `ISRID (Koester), teren ${terrain === 'plaski' ? 'płaski' : 'górzysty'}`, note: notes.join('; ') };
}
/* promienie w metrach: profil + teren albo własne (km, „0,3 / 0,8 / 1,9 / 8,2”); opt: { plec, transport } */
export function rings(profile, terrain = 'gory', own = '', opt) { return ringInfo(profile, terrain, own, opt).r; }
export function parseOwn(s) {
  if (!s || !String(s).trim()) return null;
  const v = String(s).split(/[\/;\s]+/).map((x) => parseFloat(x.replace(',', '.'))).filter((x) => isFinite(x) && x > 0);
  return v.length === 4 && v.every((x, i) => i === 0 || x >= v[i - 1]) ? v : null;
}
export const RING_PCT = [25, 50, 75, 95];
