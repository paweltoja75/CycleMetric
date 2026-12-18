import { powerLawFair } from './powerLaw';
import { valueAt, type Point } from './stats';

/**
 * Mean Reversion Index (sugestie #76, #105, #107; James Check, ITC 2026 „Rethinking Bear Markets”).
 * Dziewięć „kotwic” ceny: techniczne (200D, 50W, 200W, średnia 2-letnia), matematyczna (Power Law)
 * i on-chain (cena realizowana, True Market Mean, koszt STH i LTH). Dla każdej liczymy odchylenie
 * ln(cena / kotwica) i jego percentyl w historii DO danego tygodnia (bez zaglądania w przyszłość).
 * Indeks to średnia percentyli: 0 = cena nisko pod wszystkimi kotwicami, 1 = wysoko nad nimi.
 * Średnia percentyli skupia się wokół 0,5, więc progi skrajności to decyle samego indeksu (Q10 i Q90).
 * Własna implementacja publicznego pomysłu, nie kopia modelu Checkonchain.
 */

const DAY = 86_400_000;

export interface MriAnchor { id: string; name: string }
export const MRI_ANCHORS: MriAnchor[] = [
  { id: 'd200', name: '200D SMA' },
  { id: 'w50', name: '50W SMA' },
  { id: 'w200', name: '200W SMA' },
  { id: 'y2', name: 'średnia 2-letnia' },
  { id: 'pl', name: 'Power Law' },
  { id: 'realized-price', name: 'cena realizowana' },
  { id: 'true-market-mean', name: 'True Market Mean' },
  { id: 'sth-realized-price', name: 'koszt STH' },
  { id: 'lth-realized-price', name: 'koszt LTH' },
];

export interface MriResult {
  series: Point[];
  last: number;
  q10: number;
  q90: number;
  /** decyl bieżącego odczytu w historii indeksu (1–10) */
  decile: number;
  parts: Array<{ id: string; name: string; score: number; dev: number }>;
}

/** Średnia krocząca z `n` dziennych zamknięć dla każdego indeksu (null, gdy za mało danych). */
function smaArr(v: number[], n: number): Array<number | null> {
  const out: Array<number | null> = new Array(v.length).fill(null);
  let s = 0;
  for (let i = 0; i < v.length; i++) {
    s += v[i];
    if (i >= n) s -= v[i - n];
    if (i >= n - 1) out[i] = s / n;
  }
  return out;
}

function insertSorted(a: number[], x: number): void {
  let lo = 0, hi = a.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < x) lo = m + 1; else hi = m; }
  a.splice(lo, 0, x);
}

function rankOf(a: number[], x: number): number {
  let lo = 0, hi = a.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < x) lo = m + 1; else hi = m; }
  return lo / a.length;
}

export function quantile(xs: number[], q: number): number {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return NaN;
  const i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}

/**
 * @param closes dzienne zamknięcia BTC (rosnąco, najlepiej pełna historia)
 * @param chain serie on-chain po id (np. 'realized-price'); brakujące kotwice są pomijane
 * @param minHist ile tygodni historii potrzebuje kotwica, zanim wejdzie do średniej
 */
export function meanReversionIndex(closes: Point[], chain: Record<string, Point[] | undefined> = {}, minHist = 52): MriResult | null {
  if (closes.length < 400) return null;
  const v = closes.map((p) => p[1]);
  const ma: Record<string, Array<number | null>> = { d200: smaArr(v, 200), w50: smaArr(v, 350), w200: smaArr(v, 1400), y2: smaArr(v, 730) };
  const hist: Record<string, number[]> = Object.fromEntries(MRI_ANCHORS.map((a) => [a.id, []]));
  const idx: number[] = [];
  for (let i = closes.length - 1; i >= 0; i -= 7) idx.unshift(i);
  const series: Point[] = [];
  let lastParts: MriResult['parts'] = [];
  for (const i of idx) {
    const [t, p] = closes[i];
    if (!(p > 0)) continue;
    const scores: number[] = [];
    const parts: MriResult['parts'] = [];
    for (const a of MRI_ANCHORS) {
      let m: number | null;
      if (ma[a.id]) m = ma[a.id][i];
      else if (a.id === 'pl') m = powerLawFair(t);
      else {
        const s = chain[a.id];
        m = s?.length && t >= s[0][0] && t - s[s.length - 1][0] < 10 * DAY ? valueAt(s, t) : null;
      }
      if (m == null || !(m > 0)) continue;
      const dev = Math.log(p / m);
      const h = hist[a.id];
      if (h.length >= minHist) { const sc = rankOf(h, dev); scores.push(sc); parts.push({ id: a.id, name: a.name, score: sc, dev }); }
      insertSorted(h, dev);
    }
    if (scores.length >= 3) {
      series.push([t, scores.reduce((x, y) => x + y, 0) / scores.length]);
      lastParts = parts;
    }
  }
  if (series.length < 20) return null;
  const vals = series.map((x) => x[1]);
  const last = vals[vals.length - 1];
  const q10 = quantile(vals, 0.1), q90 = quantile(vals, 0.9);
  const decile = Math.min(10, Math.max(1, Math.ceil(rankOf([...vals].sort((a, b) => a - b), last) * 10 + 1e-9)));
  return { series, last, q10, q90, decile, parts: lastParts };
}

/** Krótkie zdanie o stanie indeksu. */
export function mriText(r: MriResult): string {
  if (r.last <= r.q10) return 'Poniżej dolnego decyla (Q10): statystyczne wyprzedanie. W historii cena rzadko zostawała tu dłużej niż kilka tygodni.';
  if (r.last >= r.q90) return 'Powyżej górnego decyla (Q90): cena mocno nad wszystkimi kotwicami, historycznie strefa realizacji zysków.';
  if (r.decile <= 3) return 'Niski decyl: cena pod większością kotwic, korzystna strefa akumulacji.';
  if (r.decile >= 8) return 'Wysoki decyl: cena nad większością kotwic, ostrożnie z nowymi zakupami.';
  return 'Środek rozkładu: cena blisko swoich kotwic.';
}
