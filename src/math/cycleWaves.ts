/**
 * Model ilustracyjny nakładających się cykli (hossa = +1, bessa = −1), przeniesiony
 * z symulacji „Fale cykli: hossy i bessy” z projektu CycleMetric By SAZ.
 * Fazy zakotwiczone w datach z literatury. Nie służy do prognoz.
 */

export type Turn = [number, number]; // [rok, +1 szczyt / −1 dołek]

export type Group = 'btc' | 'polityczne' | 'koniunkturalne' | 'dlugie' | 'benner';

export interface Wave {
  id: string;
  name: string;
  period: string;
  color: string;
  turns: Turn[];
  group: Group;
  /** 1 słabe dowody / ilustracja, 2 umiarkowane, 3 mocne (dane) */
  evidence: 1 | 2 | 3;
  /** co reprezentuje cykl i skąd są daty */
  what: string;
  /** jak go używać i czego nie robić */
  use: string;
}

export const GROUPS: Array<[Group, string, string]> = [
  ['btc', 'Bitcoin', 'Rytm samego BTC: cykl 4-letni wokół halvingu. Jedyny cykl tu, który da się sprawdzić na cenie BTC.'],
  ['polityczne', 'Polityczne', 'Kalendarz wyborów: rządy dbają o koniunkturę przed wyborami, a niewygodne decyzje podejmują po nich.'],
  ['koniunkturalne', 'Koniunkturalne', 'Cykle gospodarki: zapasy (Kitchin), inwestycje i recesje (Juglar), nieruchomości i ziemia (Kuznets).'],
  ['dlugie', 'Długie i światowe', 'Fale dekad i stuleci: ceny surowców i technologie (Kondratiew), pokolenia (Strauss–Howe), hegemonia państw (Modelski).'],
  ['benner', 'Benner', 'Cykl Samuela Bennera (1875): trzy osobne linie lat paniki, dobrych czasów i ciężkich czasów.'],
];

/** Okresowe punkty zwrotne: dołek w `trough`, szczyt po `up` latach, kolejny dołek po `period`. */
function periodic(period: number, trough: number, up = period / 2, from = 1750, to = 2200): Turn[] {
  const r: Turn[] = [];
  const k0 = Math.floor((from - trough) / period), k1 = Math.ceil((to - trough) / period);
  for (let k = k0; k <= k1; k++) { r.push([trough + k * period, -1]); r.push([trough + k * period + up, 1]); }
  return r.filter(([t]) => t >= from && t <= to).sort((a, b) => a[0] - b[0]);
}

/** Lata z naprzemiennym krokiem (np. Benner: 9, 10, 8 lat), w przód i wstecz od kotwicy. */
export function stepYears(anchor: number, steps: number[], from = 1780, to = 2120): number[] {
  const out = [anchor];
  for (let y = anchor, i = 0; y < to; i++) { y += steps[i % steps.length]; out.push(y); }
  const back = [...steps].reverse();
  for (let y = anchor, i = 0; y > from; i++) { y -= back[i % back.length]; out.unshift(y); }
  return out.filter((y) => y >= from && y <= to);
}

/**
 * Benner (1875, „Benner's Prophecies of Future Ups and Downs in Prices”), w zapisie z jego tablicy:
 * A: lata paniki co 16, 18, 20 lat (…1927, 1945, 1965, 1981, 1999, 2019, 2035, 2053),
 * B: dobre czasy, wysokie ceny (sprzedawaj) co 8, 9, 10 lat (…1926, 1935, 1945, 1953, 1962 … 2016, 2026, 2034),
 * C: ciężkie czasy, niskie ceny (kupuj) co 7, 11, 9 lat (…1924, 1931, 1942, 1951, 1958 … 2012, 2023, 2032).
 */
export const BENNER = {
  A: stepYears(1927, [18, 20, 16]),
  B: stepYears(1926, [9, 10, 8]),
  C: stepYears(1924, [7, 11, 9]),
};

/** Fala Bennera: szczyty w latach B, dołki w latach C (obie listy przeplatają się). */
function bennerTurns(): Turn[] {
  const t: Turn[] = [...BENNER.B.map((y) => [y, 1] as Turn), ...BENNER.C.map((y) => [y, -1] as Turn)].sort((a, b) => a[0] - b[0]);
  // gdy dwa punkty tego samego znaku stoją obok siebie, zostaw późniejszy (fala musi się przeplatać)
  return t.filter((x, i) => i === t.length - 1 || t[i + 1][1] !== x[1]);
}

/** Lista dołków z dniem szczytu `peakBefore` lat przed następnym dołkiem (długie wzrosty, krótkie spadki). */
function troughsWithPeaks(troughs: number[], peakBefore: number): Turn[] {
  const r: Turn[] = [];
  troughs.forEach((t, i) => { r.push([t, -1]); if (i < troughs.length - 1) r.push([troughs[i + 1] - peakBefore, 1]); });
  return r;
}

const proj = (last: number, step: number, n: number): number[] => Array.from({ length: n }, (_, i) => last + step * (i + 1));

export const WAVES: Wave[] = [
  {
    id: 'btc4', name: 'Cykl 4-letni BTC', period: 'ok. 4 lata', color: '#f59e0b', group: 'btc', evidence: 3,
    // dołki i szczyty z ceny dziennej; dalej projekcja co 4 lata
    turns: [[2011.9, -1], [2013.92, 1], [2015.04, -1], [2017.96, 1], [2018.96, -1], [2021.86, 1], [2022.88, -1], [2025.77, 1], [2026.85, -1], [2029.75, 1], [2030.85, -1], [2033.75, 1], [2034.85, -1]],
    what: 'Szczyty BTC: 12.2013, 12.2017, 11.2021, 10.2025. Dołki: 01.2015, 12.2018, 11.2022, czyli ok. rok po szczycie. Rytm łączy się z halvingiem (co 4 lata o połowę mniej nowych monet), ale też z cyklem prezydenckim i płynnością.',
    use: 'Najważniejszy cykl w tej aplikacji, bo sprawdzalny na cenie. Dołek 2026 i dalsze punkty to projekcja tego samego rytmu, nie pewność. Szczegóły: Cykle BTC → Porównywarka.',
  },
  {
    id: 'pres', name: 'Prezydencki USA', period: '4 lata', color: '#ef4444', group: 'polityczne', evidence: 2,
    turns: periodic(4, 2022.8, 2.1),
    what: 'Rok 1 i 2 kadencji (w tym midterm) są najsłabsze, a dołek akcji wypadał zwykle jesienią roku midterm (1962, 1974, 1990, 2002, 2010, 2014, 2018, 2022). Rok 3, przed wyborami, był najsilniejszy od 1950 r.',
    use: 'Dołek modelu to październik roku midterm, szczyt to koniec roku wyborczego. Średnie z ok. 18 kadencji, wynik jednej kadencji potrafi odbiegać o dziesiątki procent.',
  },
  {
    id: 'pl', name: 'Wyborczy PL', period: '4 lata', color: '#f97316', group: 'polityczne', evidence: 1,
    turns: periodic(4, 2025.8, 2),
    what: 'Wybory do Sejmu co 4 lata (2015, 2019, 2023, 2027). Hipoteza: przed wyborami więcej wydatków i dobrych nastrojów, po wyborach zaciskanie pasa.',
    use: 'Słabe dowody i mały rynek, więc tylko jako tło dla Twoich decyzji w złotówkach. Nie wpływa na BTC.',
  },
  {
    id: 'kitchin', name: 'Kitchin (zapasy)', period: '3–4 lata', color: '#eab308', group: 'koniunkturalne', evidence: 2,
    turns: troughsWithPeaks([2001.8, 2005.6, 2008.95, 2012.5, 2015.95, 2019.95, 2023.45, ...proj(2023.45, 3.5, 3)], 1.6),
    what: 'Firmy na przemian budują i wyprzedają zapasy, co daje rytm ok. 40 miesięcy (Joseph Kitchin, 1923). Dołki tu to dołki indeksu ISM dla przemysłu USA: 2001, 2005, 2008, 2012, 2015, 2019, 2023.',
    use: 'Najkrótszy cykl gospodarki. Odbicie z dołka ISM historycznie sprzyjało aktywom ryzykownym, także BTC (2016, 2020, 2023). Dalsze punkty to projekcja co 3,5 roku.',
  },
  {
    id: 'juglar', name: 'Juglar (inwestycje)', period: '7–11 lat', color: '#84cc16', group: 'koniunkturalne', evidence: 2,
    turns: troughsWithPeaks([1975.2, 1982.9, 1991.2, 2001.9, 2009.5, 2020.3, ...proj(2020.3, 9, 3)], 1),
    what: 'Cykl inwestycji firm w maszyny i fabryki (Clément Juglar, 1862), zwykle kończy się recesją. Dołki tu to końce recesji w USA wg NBER: 1975, 1982, 1991, 2001, 2009, 2020. Wzrost trwa długo, spadek krótko.',
    use: 'To „cykl biznesowy”, który Cowen śledzi przez bezrobocie i regułę Sahm. Faza na żywo: Makro → Kalendarz i koniunktura → Zegar koniunktury. Kolejna recesja w modelu to projekcja co 9 lat.',
  },
  {
    id: 'howell', name: 'Płynność globalna (Howell)', period: 'ok. 5–6 lat', color: '#22d3ee', group: 'koniunkturalne', evidence: 1,
    turns: periodic(65 / 12, 2022.8, 65 / 24, 2000, 2040),
    what: 'Cykl płynności świata wg Michaela Howella (CrossBorder Capital, „Capital Wars”, 2020): ilość pieniądza i kredytu w systemie rośnie i maleje w rytmie ok. 65 miesięcy. Zakotwiczony w dołku z października 2022 r., wcześniejsze i dalsze punkty to rzut co 65 miesięcy, więc mogą odbiegać od rzeczywistych.',
    use: 'Hossy BTC zbiegały się ze wzrostem płynności świata. Dane na żywo zamiast modelu: Makro → Płynność → „Świat (Fed+EBC+BoJ)” i składnik płynności w Kompasie.',
  },
  {
    id: 'kuznets', name: 'Nieruchomości (Kuznets)', period: 'ok. 18 lat', color: '#14b8a6', group: 'koniunkturalne', evidence: 2,
    turns: [[1958, -1], [1973.9, 1], [1975.5, -1], [1989.6, 1], [1992.5, -1], [2006.5, 1], [2011.8, -1], [2026, 1], [2030, -1], [2044, 1], [2048, -1]],
    what: 'Cykl ziemi i budownictwa (Simon Kuznets, Fred Harrison): ok. 14 lat wzrostu cen ziemi i ok. 4 lata krachu. Szczyty w USA: 1973, 1989, 2006; dołki: 1975, 1992, 2011. Harrison przewidywał kolejny szczyt ok. 2026, a recesję i dołek ok. 2029–2030.',
    use: 'Koniec cyklu nieruchomości zbiegał się z kryzysami bankowymi (1990, 2008). Siedem faz (Pizzino, ITC 2026): odbicie, ekspansja, spowolnienie w połowie cyklu, boom, klątwa zwycięzcy, krach, kac. Inwestor potrzebuje w nim tylko trzech decyzji: kupić na dnie, dokupić po panice w połowie cyklu, chronić kapitał w klątwie zwycięzcy. Faza na żywo i dane (budowy, ceny domów po inflacji): Makro → Kalendarz i koniunktura → Zegar koniunktury.',
  },
  {
    id: 'kondratiew', name: 'Kondratiew (surowce)', period: '45–60 lat', color: '#3b82f6', group: 'dlugie', evidence: 1,
    turns: [[1789, -1], [1814, 1], [1843, -1], [1864, 1], [1896, -1], [1920, 1], [1940, -1], [1980, 1], [1999, -1], [2035, 1], [2055, -1]],
    what: 'Długa fala cen, stóp i technologii (Nikołaj Kondratiew, 1925). Szczyty cen surowców: 1814, 1864, 1920, 1980; dołki: 1789, 1843, 1896, 1940, 1999. Każda fala niosła nową technologię (para, kolej, elektryczność, auto, informatyka).',
    use: 'Bardzo mało powtórzeń (4–5 fal), więc to opis epoki, nie zegar. Szczyt ok. 2035 to hipoteza „supercyklu surowców” po dołku 1999.',
  },
  {
    id: 'saeculum', name: 'Saeculum (Strauss–Howe)', period: 'ok. 80–90 lat', color: '#ec4899', group: 'dlugie', evidence: 1,
    turns: [[1781, -1], [1822, 1], [1865, -1], [1905, 1], [1945, -1], [1987, 1], [2030, -1], [2070, 1], [2110, -1]],
    what: 'Cztery pokolenia, cztery „pory roku”. Kulminacje kryzysu (Czwarty Zwrot): 1781, 1865, 1945, a obecny wg autorów ok. 2008–2030.',
    use: 'Teoria socjologiczna, nie finansowa. Mówi o nastroju społecznym i instytucjach, nie o cenach.',
  },
  {
    id: 'modelski', name: 'Hegemonia i waluta rezerwowa', period: 'ok. 80–120 lat', color: '#d946ef', group: 'dlugie', evidence: 1,
    turns: [[1609, 1], [1661, -1], [1713, 1], [1764, -1], [1815, 1], [1880, -1], [1945, 1], [2005, -1], [2065, 1]],
    what: `Długi cykl przywództwa światowego (George Modelski): wojna globalna wyłania hegemona (Holandia 1609, Wielka Brytania 1714 i 1815, USA 1945), potem jego pozycja słabnie. Z nim idzie cykl waluty rezerwowej (Mark Yusko, Ray Dalio): Portugalia ok. 1450–1530, Hiszpania 1530–1640, Holandia 1640–1720, Francja 1720–1815, Wielka Brytania 1815–1920, USA od 1920 (formalnie od Bretton Woods 1944). Średnio ok. 94 lata. Dolar jest walutą rezerwową od ${new Date().getUTCFullYear() - 1944} lat (od 1944 r.). Resety pieniądza po drodze: 1914 (I wojna, koniec standardu złota), 1944 (Bretton Woods), 1971 (Nixon zamyka okno złota). Od powstania Fed w 1913 r. dolar stracił ok. 97% siły nabywczej.`,
    use: 'Rama myślenia o dolarze, złocie i BTC jako „pieniądzu bez zobowiązania”. Nie ma dat do inwestowania: hegemonia może trwać dekady dłużej. Siła nabywcza dolara na żywo: Makro → Rynki → Złoto → Po inflacji. Relacja złota do akcji: tamże → W akcjach.',
  },
  {
    id: 'benner', name: 'Benner (B i C)', period: '8-9-10 i 7-11-9 lat', color: '#22c55e', group: 'benner', evidence: 1,
    turns: bennerTurns(),
    what: 'Samuel Benner, farmer z Ohio, w 1875 r. opisał trzy linie: A lata paniki (co 16, 18, 20 lat: 1927, 1945, 1965, 1981, 1999, 2019, 2035), B dobre czasy, wysokie ceny, czas sprzedaży (co 9, 10, 8 lat: …1999, 2007, 2016, 2026, 2034), C ciężkie czasy, niskie ceny, czas kupna (co 7, 11, 9 lat: …2005, 2012, 2023, 2032). Fala tu: szczyty w latach B, dołki w latach C. Lata paniki A to pionowe czerwone linie.',
    use: 'Ciekawostka historyczna i element narracji rynkowej. Trafienia (1999, 2007) mieszają się z pudłami (2008 to C, a był krach). Nie wyznacza momentu kupna ani sprzedaży.',
  },
];

/**
 * 18-letni cykl nieruchomości i gospodarki w 7 fazach (Fred Harrison, Phil Anderson, Akhil Patel; ITC 2026: Jason Pizzino).
 * Własne, uproszczone przybliżenie: dołek 2011,8, szczyt ok. 2026–2027, dołek ok. 2030 (jak fala Kuznetsa wyżej).
 * Sugestie #82, #100, #108. To model ilustracyjny, nie prognoza dat.
 */
export const RE_TROUGH = 2011.8;
export const RE_PHASES: Array<[number, string, string]> = [
  [4, 'Odbicie', 'ceny ziemi tanie po krachu, kredyt ostrożny. Pizzino: transakcja pokoleniowa nr 1, kupno na dnie.'],
  [7, 'Ekspansja', 'budowy i ceny rosną, rynek odzyskuje wiarę.'],
  [8.5, 'Spowolnienie w połowie cyklu', 'kryzys z zewnątrz (np. 2020), nie z nieruchomości. Transakcja nr 2: dokupienie po panice.'],
  [12, 'Boom', 'tani kredyt, spekulacja ziemią, podwyżki stóp nie zatrzymują hossy.'],
  [15.2, 'Klątwa zwycięzcy', 'euforia, łatwy kredyt, hedonistyczne wydatki, wąski rynek akcji. Transakcja nr 3: ochrona kapitału i realizacja zysków.'],
  [17.2, 'Krach', 'ceny ziemi spadają, banki zaostrzają kredyt, kryzys bankowy.'],
  [18.2, 'Kac i dołek', 'recesja i porządki w bilansach, przygotowanie do kolejnego cyklu.'],
];
export function realEstatePhase(t: number): { n: number; name: string; text: string; year: number; nextName: string; nextIn: number } {
  const len = RE_PHASES[RE_PHASES.length - 1][0];
  const y = ((t - RE_TROUGH) % len + len) % len;
  const i = RE_PHASES.findIndex(([end]) => y < end);
  const k = i < 0 ? RE_PHASES.length - 1 : i;
  const nx = RE_PHASES[(k + 1) % RE_PHASES.length];
  return { n: k + 1, name: RE_PHASES[k][1], text: RE_PHASES[k][2], year: y, nextName: nx[1], nextIn: RE_PHASES[k][0] - y };
}

/** Wartość fali w roku t: płynne (kosinusowe) przejście między punktami zwrotnymi. */
export function waveValue(turns: Turn[], t: number): number {
  const n = turns.length;
  if (t <= turns[0][0]) return turns[0][1];
  if (t >= turns[n - 1][0]) return turns[n - 1][1];
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (turns[m][0] <= t) lo = m; else hi = m; }
  const u = (t - turns[lo][0]) / (turns[hi][0] - turns[lo][0]);
  return turns[lo][1] + ((turns[hi][1] - turns[lo][1]) * (1 - Math.cos(Math.PI * u))) / 2;
}

export const inGroup = (g: Group): Wave[] => WAVES.filter((w) => w.group === g);

/** Faza fali w roku t: kierunek i najbliższy punkt zwrotny. */
export function phase(w: Wave, t: number): { dir: 1 | -1; next: Turn | null; prev: Turn | null } {
  const i = w.turns.findIndex(([y]) => y > t);
  const next = i >= 0 ? w.turns[i] : null;
  const prev = i > 0 ? w.turns[i - 1] : i < 0 ? w.turns[w.turns.length - 1] : null;
  return { dir: next ? (next[1] > 0 ? 1 : -1) : prev && prev[1] > 0 ? -1 : 1, next, prev };
}

export function average(waves: Wave[], t: number): number {
  if (!waves.length) return 0;
  return waves.reduce((s, w) => s + waveValue(w.turns, t), 0) / waves.length;
}

export function countIn(waves: Wave[], t: number, sign: 1 | -1): number {
  return waves.filter((w) => waveValue(w.turns, t) * sign > 0.3).length;
}

/** Najmocniejsze zbieżności (lokalne ekstrema średniej) po roku `from`. */
export function convergences(waves: Wave[], from: number, to = 2100): { highs: Array<[number, number]>; lows: Array<[number, number]> } {
  const highs: Array<[number, number]> = [], lows: Array<[number, number]> = [];
  for (let t = from + 0.1; t < to; t += 0.1) {
    const p = average(waves, t - 0.1), c = average(waves, t), n = average(waves, t + 0.1);
    if (c < p && c <= n) lows.push([t, c]);
    if (c > p && c >= n) highs.push([t, c]);
  }
  const top = (L: Array<[number, number]>, sg: number) => [...L].sort((a, b) => sg * (b[1] - a[1])).slice(0, 3).sort((a, b) => a[0] - b[0]);
  return { highs: top(highs, 1), lows: top(lows, -1) };
}

export const yearNow = (now = Date.now()): number => {
  const d = new Date(now);
  return d.getUTCFullYear() + (d.getUTCMonth() + d.getUTCDate() / 31) / 12;
};
