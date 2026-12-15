import { describe, expect, it } from 'vitest';
import { valueAtDay, yearSeries } from '../src/math/yearCompare';

const D = 86_400_000;
describe('rok do roku', () => {
  it('dzieli na lata i normalizuje do 1 stycznia', () => {
    const closes: [number, number][] = [
      [Date.UTC(2020, 0, 1), 100],
      [Date.UTC(2020, 6, 1), 150],
      [Date.UTC(2020, 11, 31), 300],
      [Date.UTC(2021, 0, 1), 300],
      [Date.UTC(2021, 0, 11), 330],
    ];
    const ys = yearSeries(closes, Date.UTC(2021, 1, 1));
    expect(ys.map((y) => y.year)).toEqual([2020, 2021]);
    expect(ys[0].pts[2][1]).toBe(3);
    expect(ys[0].complete).toBe(true);
    expect(ys[1].complete).toBe(false);
    expect(valueAtDay(ys[1], 5)).toBe(1);
    expect(valueAtDay(ys[1], 10)).toBeCloseTo(1.1);
    expect(ys[0].pts[1][0]).toBe(Math.round((Date.UTC(2020, 6, 1) - Date.UTC(2020, 0, 1)) / D));
  });
});
