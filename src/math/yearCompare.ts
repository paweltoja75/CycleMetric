import type { Point } from './stats';

const DAY = 86_400_000;

export interface YearStats {
  year: number;
  /** punkty [dzień roku 0–365, mnożnik względem pierwszego zamknięcia roku] */
  pts: Point[];
  start: number;
  last: number;
  max: number;
  min: number;
  /** pierwszy dzień z danymi (rok 2011 zaczyna się w sierpniu) */
  firstDay: number;
  complete: boolean;
}

/** Dzieli dzienne zamknięcia na lata kalendarzowe (UTC) i normalizuje do pierwszego zamknięcia roku. */
export function yearSeries(closes: Point[], now = Date.now()): YearStats[] {
  const by = new Map<number, Point[]>();
  for (const [t, p] of closes) {
    if (!(p > 0)) continue;
    const y = new Date(t).getUTCFullYear();
    if (!by.has(y)) by.set(y, []);
    by.get(y)!.push([t, p]);
  }
  const out: YearStats[] = [];
  for (const [year, rows] of [...by.entries()].sort((a, b) => a[0] - b[0])) {
    if (rows.length < 2) continue;
    const y0 = Date.UTC(year, 0, 1);
    const start = rows[0][1];
    let max = -Infinity;
    let min = Infinity;
    const pts: Point[] = rows.map(([t, p]) => {
      max = Math.max(max, p);
      min = Math.min(min, p);
      return [Math.round((t - y0) / DAY), p / start];
    });
    out.push({ year, pts, start, last: rows[rows.length - 1][1], max, min, firstDay: pts[0][0], complete: Date.UTC(year + 1, 0, 1) <= now });
  }
  return out;
}

/** Mnożnik roku w danym dniu roku (ostatnia znana wartość nie późniejsza niż ten dzień). */
export function valueAtDay(s: YearStats, day: number): number | null {
  let v: number | null = null;
  for (const [d, m] of s.pts) {
    if (d > day) break;
    v = m;
  }
  return v;
}

export interface YearAverage {
  /** średnia geometryczna mnożników wybranych lat, [dzień roku, mnożnik] */
  mean: Point[];
  /** pas średniego ruchu: średnia ± 1 odchylenie standardowe (w logarytmach) */
  lo: Point[];
  hi: Point[];
  years: number[];
}

/**
 * Średnia z wybranych lat dzień po dniu (na skali log, bo lata różnią się skalą ruchu) i pas ±1σ.
 * Liczymy tylko dni, w których dane ma co najmniej `minYears` lat i co najmniej 60% wybranych lat.
 */
export function yearAverage(ys: YearStats[], minYears = 2): YearAverage | null {
  if (ys.length < minYears) return null;
  const mean: Point[] = [], lo: Point[] = [], hi: Point[] = [];
  const idx = ys.map(() => 0);
  const cur: Array<number | null> = ys.map(() => null);
  // dzień liczymy, gdy dane ma co najmniej 60% lat (np. 31 grudnia w latach przestępnych nie szarpie średnią)
  const need = Math.max(minYears, Math.ceil(ys.length * 0.6));
  for (let d = 0; d <= 365; d++) {
    const logs: number[] = [];
    ys.forEach((y, i) => {
      while (idx[i] < y.pts.length && y.pts[idx[i]][0] <= d) cur[i] = y.pts[idx[i]++][1];
      const last = y.pts[y.pts.length - 1][0];
      if (cur[i] != null && d >= y.firstDay && d <= last) logs.push(Math.log(cur[i]!));
    });
    if (logs.length < need) continue;
    const m = logs.reduce((a, b) => a + b, 0) / logs.length;
    const sd = Math.sqrt(logs.reduce((a, b) => a + (b - m) ** 2, 0) / logs.length);
    mean.push([d, Math.exp(m)]);
    lo.push([d, Math.exp(m - sd)]);
    hi.push([d, Math.exp(m + sd)]);
  }
  return mean.length ? { mean, lo, hi, years: ys.map((y) => y.year) } : null;
}
