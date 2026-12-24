import { describe, it, expect } from 'vitest';
import { decemberReturns } from '../src/math/cycleMetrics';

describe('decemberReturns', () => {
  it('calculates December return matrix correctly', () => {
    const closes: Array<[number, number]> = [];
    const d2020 = Date.UTC(2020, 11, 15);
    const d2021 = Date.UTC(2021, 11, 15);
    const d2022 = Date.UTC(2022, 11, 15);
    closes.push([d2020, 10000]);
    closes.push([d2021, 20000]);
    closes.push([d2022, 15000]);

    const res = decemberReturns(closes);
    expect(res.length).toBe(3);
    expect(res[0].year).toBe(2020);
    expect(res[0].avg).toBe(10000);
    expect(res[0].r1).toBe(100);
    expect(res[0].r2).toBe(50);
    expect(res[1].r1).toBe(-25);
  });
});
