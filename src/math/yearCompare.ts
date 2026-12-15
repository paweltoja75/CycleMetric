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
