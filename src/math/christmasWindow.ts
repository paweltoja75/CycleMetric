import type { Point } from './stats';
import { DAY } from './cycleStats';

export interface ChristmasWindowSeries {
  year: number;
  isMidterm: boolean;
  pts: Array<[number, number]>;
}

export interface ChristmasWindowSummary {
  series: ChristmasWindowSeries[];
  medianAll: Array<[number, number]>;
  medianMidterm: Array<[number, number]>;
  denseMedianAll: Array<[number, number]>;
  denseMedianMidterm: Array<[number, number]>;
}

export const MIDTERM_BOTTOM_WINDOW = {
  startDay: -34,
  endDay: 20,
  label: 'Okno Dna Cyklu 4-letniego (21 lis - 14 sty)',
} as const;

export function isInMidtermBottomWindow(d: number): boolean {
  return d >= MIDTERM_BOTTOM_WINDOW.startDay && d <= MIDTERM_BOTTOM_WINDOW.endDay;
}

export function computeDenseMedian(series: ChristmasWindowSeries[]): Array<[number, number]> {
  if (!series.length) return [];
  const res: Array<[number, number]> = [];
  for (let d = -60; d <= 180; d++) {
    const vals: number[] = [];
    for (const s of series) {
      const hit = s.pts.find(([day]) => day === d);
      if (hit != null) {
        vals.push(hit[1]);
      }
    }
    if (vals.length > 0) {
      vals.sort((a, b) => a - b);
      res.push([d, vals[Math.floor(vals.length / 2)]]);
    }
  }
  return res;
}

export function isMidtermYear(y: number): boolean {
  return ((((y - 2021) % 4) + 4) % 4) + 1 === 2;
}

export function calculateChristmasWindow(closes: Point[]): ChristmasWindowSummary {
  if (!closes.length) {
    return { series: [], medianAll: [], medianMidterm: [], denseMedianAll: [], denseMedianMidterm: [] };
  }
  const closesMap = new Map<number, number>();
  for (const [t, p] of closes) {
    const dayTs = Math.floor(t / DAY) * DAY;
    closesMap.set(dayTs, p);
  }
  const firstYear = new Date(closes[0][0]).getUTCFullYear();
  const lastYear = new Date(closes[closes.length - 1][0]).getUTCFullYear();
  const series: ChristmasWindowSeries[] = [];
  for (let y = firstYear; y <= lastYear + 1; y++) {
    const dec25Ts = Date.UTC(y, 11, 25);
    let p0: number | null = null;
    for (let offset = 0; offset <= 2; offset++) {
      p0 = closesMap.get(dec25Ts + offset * DAY) ?? closesMap.get(dec25Ts - offset * DAY) ?? null;
      if (p0 != null) break;
    }
    if (p0 == null || p0 <= 0) continue;
    const pts: Array<[number, number]> = [];
    for (let d = -60; d <= 180; d++) {
      const targetTs = dec25Ts + d * DAY;
      const price = closesMap.get(targetTs);
      if (price != null) {
        pts.push([d, price / p0]);
      }
    }
    if (pts.length > 5) {
      series.push({
        year: y,
        isMidterm: isMidtermYear(y),
        pts,
      });
    }
  }
  const medianAll: Array<[number, number]> = [];
  const medianMidterm: Array<[number, number]> = [];
  const days = [-60, -30, 0, 30, 60, 90, 120, 150, 180];
  for (const d of days) {
    const valsAll: number[] = [];
    const valsMidterm: number[] = [];
    for (const s of series) {
      const hit = s.pts.find(([day]) => day === d);
      if (hit) {
        valsAll.push(hit[1]);
        if (s.isMidterm) {
          valsMidterm.push(hit[1]);
        }
      }
    }
    if (valsAll.length > 0) {
      valsAll.sort((a, b) => a - b);
      medianAll.push([d, valsAll[Math.floor(valsAll.length / 2)]]);
    }
    if (valsMidterm.length > 0) {
      valsMidterm.sort((a, b) => a - b);
      medianMidterm.push([d, valsMidterm[Math.floor(valsMidterm.length / 2)]]);
    }
  }
  const denseMedianAll = computeDenseMedian(series);
  const denseMedianMidterm = computeDenseMedian(series.filter((s) => s.isMidterm));
  return { series, medianAll, medianMidterm, denseMedianAll, denseMedianMidterm };
}
