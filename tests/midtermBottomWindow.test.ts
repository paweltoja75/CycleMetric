import { describe, expect, it } from 'vitest';
import {
  MIDTERM_BOTTOM_WINDOW,
  isInMidtermBottomWindow,
  computeDenseMedian,
  calculateChristmasWindow,
  type ChristmasWindowSeries,
} from '../src/math/christmasWindow';
import { DAY } from '../src/math/cycleStats';
import type { Point } from '../src/math/stats';

describe('MIDTERM_BOTTOM_WINDOW & Christmas Window curve', () => {
  it('okno dna cyklu ma właściwe granice (-34 do +20 dni)', () => {
    expect(MIDTERM_BOTTOM_WINDOW.startDay).toBe(-34);
    expect(MIDTERM_BOTTOM_WINDOW.endDay).toBe(20);
    expect(isInMidtermBottomWindow(-34)).toBe(true);
    expect(isInMidtermBottomWindow(20)).toBe(true);
    expect(isInMidtermBottomWindow(0)).toBe(true);
    expect(isInMidtermBottomWindow(-35)).toBe(false);
    expect(isInMidtermBottomWindow(21)).toBe(false);
  });

  it('computeDenseMedian poprawnie wyznacza medianę dla każdego dnia', () => {
    expect(computeDenseMedian([])).toEqual([]);

    const s1: ChristmasWindowSeries = {
      year: 2014,
      isMidterm: true,
      pts: [
        [-34, 1.0],
        [0, 1.0],
        [20, 1.2],
      ],
    };
    const s2: ChristmasWindowSeries = {
      year: 2018,
      isMidterm: true,
      pts: [
        [-34, 0.8],
        [0, 1.0],
        [20, 1.5],
      ],
    };
    const s3: ChristmasWindowSeries = {
      year: 2022,
      isMidterm: true,
      pts: [
        [-34, 0.9],
        [0, 1.0],
        [20, 1.1],
      ],
    };

    const dense = computeDenseMedian([s1, s2, s3]);
    const getVal = (d: number) => dense.find(([day]) => day === d)?.[1];

    expect(getVal(-34)).toBeCloseTo(0.9, 5);
    expect(getVal(0)).toBeCloseTo(1.0, 5);
    expect(getVal(20)).toBeCloseTo(1.2, 5);
  });

  it('calculateChristmasWindow zwraca gęstą medianę dla wszystkich lat oraz lat midterm', () => {
    const closes: Point[] = [];
    for (const year of [2022, 2023]) {
      const dec25 = Date.UTC(year, 11, 25);
      for (let d = -60; d <= 180; d++) {
        const ts = dec25 + d * DAY;
        const price = year === 2022 ? 1000 + d * 5 : 2000 + d * 10;
        closes.push([ts, price]);
      }
    }

    const summary = calculateChristmasWindow(closes);
    expect(summary.series.length).toBe(2);
    expect(summary.denseMedianAll.length).toBeGreaterThan(0);
    expect(summary.denseMedianMidterm.length).toBeGreaterThan(0);

    const hit0Midterm = summary.denseMedianMidterm.find(([day]) => day === 0);
    expect(hit0Midterm?.[1]).toBeCloseTo(1.0, 4);

    const hit0All = summary.denseMedianAll.find(([day]) => day === 0);
    expect(hit0All?.[1]).toBeCloseTo(1.0, 4);
  });
});
