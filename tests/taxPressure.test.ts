import { describe, it, expect } from 'vitest';
import { calculateTaxPressure } from '../src/math/signals2612';
import type { Point } from '../src/math/stats';

describe('calculateTaxPressure', () => {
  it('returns empty array when closes are empty', () => {
    expect(calculateTaxPressure([])).toEqual([]);
  });

  it('calculates tax pressure pct and December/January returns correctly', () => {
    const closes: Point[] = [];
    const dayMs = 86_400_000;

    const t2021Start = Date.UTC(2021, 0, 1);
    for (let d = 0; d < 365; d++) {
      const t = t2021Start + d * dayMs;
      let p = 100;
      if (d < 100) p = 200;
      if (d >= 335) p = 150;
      closes.push([t, p]);
    }

    const t2022Start = Date.UTC(2022, 0, 1);
    for (let d = 0; d < 31; d++) {
      const t = t2022Start + d * dayMs;
      closes.push([t, 180]);
    }

    const res = calculateTaxPressure(closes);
    expect(res.length).toBe(1);
    expect(res[0].year).toBe(2021);
    expect(res[0].dec1Price).toBe(100);
    expect(res[0].taxPressurePct).toBeCloseTo(29.85, 1);
    expect(res[0].decReturn).toBeCloseTo(50, 1);
    expect(res[0].janReturn).toBeCloseTo(20, 1);
  });
});
