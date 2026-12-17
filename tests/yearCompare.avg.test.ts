import { describe, expect, it } from 'vitest';
import { yearAverage, type YearStats } from '../src/math/yearCompare';

const mk = (year: number, f: (d: number) => number, days = 365): YearStats => {
  const pts = Array.from({ length: days }, (_, d) => [d, f(d)] as [number, number]);
  return { year, pts, start: 1, last: f(days - 1), max: 0, min: 0, firstDay: 0, complete: true };
};

describe('yearAverage', () => {
  it('średnia geometryczna i pas', () => {
    const a = yearAverage([mk(2020, () => 2), mk(2021, () => 0.5)])!;
    expect(a.mean[10][1]).toBeCloseTo(1);
    expect(a.hi[10][1]).toBeCloseTo(2);
    expect(a.lo[10][1]).toBeCloseTo(0.5);
  });
  it('wymaga dwóch lat w danym dniu', () => {
    const a = yearAverage([mk(2020, () => 2), mk(2021, () => 2, 100)])!;
    expect(a.mean.at(-1)![0]).toBe(99);
    expect(yearAverage([mk(2020, () => 2)])).toBeNull();
  });
});
