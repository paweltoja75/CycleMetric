import { describe, it, expect } from 'vitest';
import { calculateChristmasWindow, isMidtermYear } from '../src/math/christmasWindow';
import type { Point } from '../src/math/stats';
import { DAY } from '../src/math/cycleStats';

describe('christmasWindow', () => {
  it('identifies midterm years correctly', () => {
    expect(isMidtermYear(2014)).toBe(true);
    expect(isMidtermYear(2018)).toBe(true);
    expect(isMidtermYear(2022)).toBe(true);
    expect(isMidtermYear(2026)).toBe(true);
    expect(isMidtermYear(2021)).toBe(false);
    expect(isMidtermYear(2023)).toBe(false);
  });

  it('calculates christmas window ROI series and medians', () => {
    const closes: Point[] = [];
    const baseTs = Date.UTC(2022, 9, 1);
    const endTs = Date.UTC(2023, 6, 1);
    let p = 10000;
    for (let t = baseTs; t <= endTs; t += DAY) {
      closes.push([t, p]);
      p += 10;
    }
    const res = calculateChristmasWindow(closes);
    expect(res.series.length).toBeGreaterThan(0);
    const s2022 = res.series.find((s) => s.year === 2022);
    expect(s2022).toBeDefined();
    expect(s2022?.isMidterm).toBe(true);
    const d0 = s2022?.pts.find(([d]) => d === 0);
    expect(d0?.[1]).toBeCloseTo(1.0, 4);
  });
});
