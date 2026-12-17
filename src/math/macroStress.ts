import type { Point } from './stats';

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

export function stressRows(get: (id: string) => Point[] | undefined): { rows: StressRow[]; total: number | null } {
  const rows = STRESS.map((d) => {
    const pts = get(d.id) ?? [];
    const last = pts[pts.length - 1];
    const p = percentileLast(pts);
    return { d, value: last ? last[1] : null, at: last ? last[0] : null, score: p == null ? null : d.badHigh ? p : 1 - p };
  });
  const s = rows.filter((r) => r.score != null);
  return { rows, total: s.length ? s.reduce((a, r) => a + r.score!, 0) / s.length : null };
}
