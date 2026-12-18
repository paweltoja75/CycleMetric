import { valueAt, type Point } from './stats';

/**
 * Panel stresu finansowego i ryzyka recesji (wzorowany na „Macro Recession Risk Dashboard” ITC
 * i memo Cowena). Każdy wskaźnik dostaje ocenę 0–1: miejsce bieżącej wartości w historii (percentyl),
 * odwrócone tam, gdzie niska wartość oznacza kłopot. Wynik łączny to średnia.
 */
export interface StressDef { id: string; name: string; badHigh: boolean; note: string; unit: string; dec: number }

export const STRESS: StressDef[] = [
  { id: 'NFCI', name: 'Warunki finansowe (NFCI, Chicago Fed)', badHigh: true, note: 'powyżej 0 = ciaśniej niż średnio', unit: '', dec: 2 },
  { id: 'STLFSI4', name: 'Stres finansowy (St. Louis Fed)', badHigh: true, note: 'powyżej 0 = stres', unit: '', dec: 2 },
  { id: 'BAMLH0A0HYM2', name: 'Spread obligacji HY', badHigh: true, note: 'rośnie przed recesjami', unit: 'pp', dec: 2 },
  { id: 'BAMLH0A3HYC', name: 'Spread CCC i niżej', badHigh: true, note: 'najsłabsze firmy, pierwszy sygnał', unit: 'pp', dec: 2 },
  { id: 'SAHMREALTIME', name: 'Reguła Sahm', badHigh: true, note: '0,5 i więcej = recesja się zaczęła', unit: 'pp', dec: 2 },
  { id: 'T10Y3M', name: 'Krzywa 10Y–3M', badHigh: false, note: 'odwrócona (poniżej 0) zwykle przed recesją', unit: 'pp', dec: 2 },
  { id: 'DRTSCILM', name: 'Banki zaostrzają kredyt (SLOOS)', badHigh: true, note: '% banków zaostrzających warunki', unit: '%', dec: 1 },
  { id: 'UMCSENT', name: 'Nastroje konsumentów (Michigan)', badHigh: false, note: 'nisko = słaby popyt', unit: 'pkt', dec: 1 },
  { id: 'USEPUINDXD', name: 'Niepewność polityki gosp. (EPU)', badHigh: true, note: 'indeks z artykułów prasowych', unit: 'pkt', dec: 0 },
  { id: 'T10YIE', name: 'Oczekiwana inflacja 10 lat', badHigh: true, note: 'wysoka = mniej miejsca na obniżki', unit: '%', dec: 2 },
  { id: 'INT_TAX', name: 'Odsetki od długu USA / wpływy z podatków', badHigh: true, note: 'ile z każdego dolara podatków idzie na odsetki; wysoko = presja na dodruk i słabszy dolar', unit: '%', dec: 1 },
  { id: 'DEBT_YOY', name: 'Dług federalny USA, wzrost r/r', badHigh: true, note: 'szybki wzrost długu to argument za twardymi aktywami (złoto, BTC)', unit: '%', dec: 1 },
  { id: 'INT_DEF', name: 'Odsetki od długu USA / wydatki obronne', badHigh: true, note: 'powyżej 100% = państwo płaci więcej odsetek niż na armię (Ferguson: tak kończyły imperia)', unit: '%', dec: 0 },
  { id: 'BUFFETT', name: 'Wycena akcji USA do PKB (wskaźnik Buffetta)', badHigh: true, note: 'wartość akcji spółek / PKB; rekordy jak w 1929 i 2000 = mało miejsca na błąd (McGlone)', unit: '%', dec: 0 },
  { id: 'FED_NEUTRAL', name: 'Stopa Fed ponad neutralną (FOMC)', badHigh: true, note: 'stopa Fed minus stopa „długookresowa” z projekcji FOMC; dodatnia = polityka hamuje gospodarkę', unit: 'pp', dec: 2 },
  { id: 'EPUTRADE', name: 'Niepewność handlowa (cła, wojny handlowe)', badHigh: true, note: 'indeks z artykułów o cłach i polityce handlowej; skoki zbiegały się z ucieczką od ryzyka (2018, 2025)', unit: 'pkt', dec: 0 },
];

/** Percentyl ostatniej wartości w całej historii serii (0–1). */
export function percentileLast(pts: Point[]): number | null {
  if (pts.length < 20) return null;
  const v = pts[pts.length - 1][1];
  let below = 0;
  for (const [, x] of pts) if (x < v) below++;
  return below / (pts.length - 1);
}

export interface StressRow { d: StressDef; value: number | null; at: number | null; score: number | null }

/** Serie liczone z dwóch innych (sugestie #48 i #37). */
export function derived(id: string, get: (id: string) => Point[] | undefined): Point[] | undefined {
  if (id === 'INT_TAX') {
    return quarterRatio(get('A091RC1Q027SBEA'), get('W006RC1Q027SBEA'), 100);
  }
  if (id === 'INT_DEF') return quarterRatio(get('A091RC1Q027SBEA'), get('FDEFX'), 100);
  if (id === 'BUFFETT') return quarterRatio(get('NCBEILQ027S'), get('GDP'), 0.1); // mln USD / (mld USD × 1000) × 100
  if (id === 'FED_NEUTRAL') return fedVsNeutral(get('DFEDTARU') ?? [], get('FEDTARMDLR') ?? []);
  if (id === 'DEBT_YOY') {
    const d = get('GFDEBTN') ?? [];
    return d.slice(4).map(([t, v], i) => [t, (v / d[i][1] - 1) * 100] as Point);
  }
  return get(id);
}

/** Iloraz dwóch serii kwartalnych z tą samą datą kwartału, razy `k`. */
export function quarterRatio(a: Point[] | undefined, b: Point[] | undefined, k: number): Point[] {
  const m = new Map((b ?? []).map(([t, v]) => [t, v]));
  return (a ?? []).filter(([t]) => m.get(t)).map(([t, v]) => [t, (v / m.get(t)!) * k] as Point);
}

/**
 * Stopa Fed (środek przedziału) minus stopa neutralna z projekcji FOMC (mediana „longer run”), co miesiąc.
 * Sugestie #118 i #128: jak bardzo polityka hamuje gospodarkę względem poziomu „ani nie grzeje, ani nie chłodzi”.
 */
export function fedVsNeutral(upper: Point[], neutral: Point[]): Point[] {
  if (!upper.length || !neutral.length) return [];
  const out: Point[] = [];
  let lastMonth = -1;
  for (let i = upper.length - 1; i >= 0; i--) {
    const [t, v] = upper[i];
    const d = new Date(t), mk = d.getUTCFullYear() * 12 + d.getUTCMonth();
    if (mk === lastMonth) continue;
    lastMonth = mk;
    const n = valueAt(neutral, t);
    if (n != null) out.push([t, v - 0.125 - n]);
  }
  return out.reverse();
}

export function stressRows(get: (id: string) => Point[] | undefined): { rows: StressRow[]; total: number | null } {
  const rows = STRESS.map((d) => {
    const pts = derived(d.id, get) ?? [];
    const last = pts[pts.length - 1];
    const p = percentileLast(pts);
    return { d, value: last ? last[1] : null, at: last ? last[0] : null, score: p == null ? null : d.badHigh ? p : 1 - p };
  });
  const s = rows.filter((r) => r.score != null);
  return { rows, total: s.length ? s.reduce((a, r) => a + r.score!, 0) / s.length : null };
}
