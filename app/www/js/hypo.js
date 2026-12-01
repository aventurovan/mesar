/* MeSAR — szacunek wychłodzenia osoby zaginionej (hipotermia): kiedy temperatura głęboka może spaść do 35 / 32 / 28 °C.
 *
 * Prosty model bilansu cieplnego, krok 1 min:
 *  - produkcja ciepła: marsz (ok. 160 W/m²) w godzinach mobilności, potem spoczynek 45 W/m² + dreszcze
 *    (maks. 120 W/m², mniej u osób starszych i po lekach/alkoholu, słabną ze zmęczeniem, zanikają poniżej ~31 °C);
 *  - straty: przez tkanki (przewodność zależna od BMI) i odzież (clo; wiatr i przemoczenie obniżają izolację),
 *    konwekcja i promieniowanie (wiatr przy ziemi), oddychanie, parowanie, kontakt z podłożem przy siedzeniu/leżeniu;
 *  - pogoda godzina po godzinie z Open-Meteo (temperatura, wiatr 10 m, opad) albo stałe wartości podane ręcznie.
 * Powierzchnia ciała: wzór DuBois. Pojemność cieplna ciała 3,49 kJ/(kg·K).
 *
 * To SZACUNEK fizyczny, nie prognoza przeżycia: model nie zna chorób, metabolizmu, schronienia, którego osoba mogła
 * poszukać, ani tego, ile naprawdę szła. Ludzie przeżywali dużo dłużej, niż wynika z takich modeli.
 * „Nikt nie jest martwy, dopóki nie jest ciepły i martwy” — wynik nigdy nie jest podstawą do zakończenia poszukiwań. */

export const CLO = [[0.3, 'Bardzo lekkie (piżama, T-shirt)'], [0.6, 'Letnie (koszula, spodnie)'], [1.0, 'Jesienne (kurtka lekka)'], [1.5, 'Zimowe miejskie'], [2.0, 'Zimowe pełne (kurtka puchowa)'], [2.5, 'Zimowe terenowe, warstwy']];
export const THRESH = [[35, 'Hipotermia lekka (35 °C)', 'warn'], [32, 'Hipotermia umiarkowana (32 °C)', 'warn'], [28, 'Hipotermia ciężka (28 °C)', 'bad']];

const bsa = (kg, cm) => 0.007184 * kg ** 0.425 * cm ** 0.725;
const defHeight = (age, sex) => (age < 13 ? 80 + age * 6 : sex === 'K' ? 163 : 176);

/* p: {age, kg, cm?, sex 'M'|'K', clo, wet, sedated, shelter 'open'|'forest', mobileH, sinceH, horizonH, start (ms, gdy zaginął)}
 * wx(t) → {ta, wind, rain} dla chwili t (ms) */
export function simulate(p, wx) {
  const cm = p.cm || defHeight(p.age, p.sex), kg = Math.max(8, p.kg || 70), A = bsa(kg, cm), bmi = kg / (cm / 100) ** 2;
  const K = Math.max(4, Math.min(10, 7 * 22 / bmi)); // przewodność tkanek przy obkurczeniu naczyń, W/(m²·K)
  const ageF = p.age >= 75 ? 0.45 : p.age >= 65 ? 0.6 : p.age >= 50 ? 0.8 : p.age < 12 ? 0.85 : 1;
  const Smax = 120 * ageF * (p.sedated ? 0.6 : 1);
  const walkM = 160 * (p.age >= 75 ? 0.75 : 1);
  const windK = p.shelter === 'forest' ? 0.35 : 0.65; // wiatr przy ziemi względem 10 m
  const total = Math.round((p.horizonH || 48) * 60);
  let Tc = 37, shiverH = 0, rainSum = 0, wet = !!p.wet;
  const series = [], cross = {};
  for (let i = 0; i <= total; i++) {
    const t = p.start + i * 60e3, w = wx(t) || {};
    const ta = w.ta ?? 0, v = Math.max(0.2, (w.wind ?? 2) * windK), rain = w.rain ?? 0;
    rainSum += rain / 60; if (rainSum > 1 && p.shelter !== 'roof') wet = true;
    const mobile = i < (p.mobileH || 0) * 60;
    const clo = p.clo ?? 1;
    const Icl = clo * 0.155 * Math.max(0.5, 1 - 0.07 * v) * (wet ? 0.35 : 1);
    const hc = Math.max(3, 8.3 * Math.sqrt(mobile ? Math.max(v, 1.1) : v)), hr = 4.5, fcl = 1 + 0.31 * clo;
    const R = Icl + 1 / ((hc + hr) * fcl) + 1 / K;
    let Q = (Tc - ta) / R * (mobile ? 1 : 0.92); // skulona pozycja (mniejsza powierzchnia) częściowo równoważy chłodzenie od podłoża
    const shiverOn = Tc >= 33 ? Math.min(1, Math.max(0, (36.8 - Tc) / 1.8)) : Math.max(0, (Tc - 30.5) / 2.5);
    const fatigue = Math.max(0.5, 1 - shiverH / 48); // dreszcze słabną po wielu godzinach (wyczerpanie glikogenu)
    const S = mobile ? 0 : Smax * shiverOn * fatigue;
    if (S > 20) shiverH += 1 / 60;
    const M = mobile ? walkM : 45 + S;
    const E = (wet && rain > 0 ? 15 : 8) + 0.06 * M;
    Tc += ((M - Q - E) * A * 60) / (kg * 3490);
    if (Tc > 37) Tc = 37;
    for (const [th] of THRESH) if (cross[th] == null && Tc <= th) cross[th] = i / 60;
    if (i % 30 === 0) series.push([i / 60, +Tc.toFixed(2)]);
    if (Tc < 24) break;
  }
  return { series, cross, A: +A.toFixed(2), bmi: +bmi.toFixed(1), wetAt: wet };
}

/* pogoda z wierszy Open-Meteo (meteo.js) albo stała */
export function weatherFn(rows, manual) {
  if (!rows || !rows.length) return () => manual;
  return (t) => { let r = rows[0]; for (const x of rows) { if (x.t <= t) r = x; else break; } return { ta: r.temperature_2m ?? manual.ta, wind: r.wind_speed_10m ?? manual.wind, rain: r.precipitation ?? 0 }; };
}
