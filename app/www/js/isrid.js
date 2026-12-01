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
  psych:      { gory: [0.3, 0.5, 1.4, 5.1], plaski: [0.2, 0.4, 0.9, 3.5] },
  autyzm:     { gory: [0.4, 1.0, 2.3, 9.5], plaski: [0.2, 0.6, 1.3, 7.3] },
  inny:       { gory: [0.7, 1.9, 3.6, 7.1], plaski: [0.4, 1.1, 2.0, 6.1] },
};

export const PROFILES = [
  ['demencja', 'Senior / demencja'], ['dziecko13', 'Dziecko 1–3'], ['dziecko46', 'Dziecko 4–6'], ['dziecko79', 'Dziecko 7–9'],
  ['dziecko1012', 'Dziecko 10–12'], ['mlodziez', 'Młodzież 13–15'], ['grzybiarz', 'Grzybiarz / zbieracz'], ['turysta', 'Turysta pieszy'],
  ['mysliwy', 'Myśliwy'], ['kryzys', 'Osoba w kryzysie'], ['psych', 'Choroba psychiczna'], ['autyzm', 'Autyzm'], ['inny', 'Inny'],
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
  psych: ['Może unikać ratowników i ukrywać się.', 'Zachowanie trudne do przewidzenia — szerokie rozpytanie.', 'Sprawdź budynki opuszczone i schronienia.'],
  autyzm: ['WODA to największe zagrożenie — zbiorniki, potoki, baseny w pierwszej kolejności.', 'Może nie reagować na imię; nie krzyczeć — spokojny głos, ulubiona muzyka/hasło od rodziny.', 'Ciasne kryjówki, miejsca z ulubionym bodźcem (pociągi, maszyny).'],
  inny: ['Dobierz profil możliwie najbliższy; wartości jak dla turysty.'],
};

/* promienie w metrach: profil + teren albo własne (km, „0,3 / 0,8 / 1,9 / 8,2”) */
export function rings(profile, terrain = 'gory', own = '') {
  const o = parseOwn(own);
  if (o) return o.map((km) => Math.round(km * 1000));
  const r = (T[normProfile(profile)] || T.inny)[terrain === 'plaski' ? 'plaski' : 'gory'];
  return r.map((mi) => Math.round(mi * MI * 1000 / 10) * 10);
}
export function parseOwn(s) {
  if (!s || !String(s).trim()) return null;
  const v = String(s).split(/[\/;\s]+/).map((x) => parseFloat(x.replace(',', '.'))).filter((x) => isFinite(x) && x > 0);
  return v.length === 4 && v.every((x, i) => i === 0 || x >= v[i - 1]) ? v : null;
}
export const RING_PCT = [25, 50, 75, 95];
