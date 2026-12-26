import { describe, expect, it } from 'vitest';
import { monthAvgFlows } from '../src/math/signals2212';
import type { Point } from '../src/math/stats';

describe('monthAvgFlows', () => {
  it('returns empty array when daily points are empty', () => {
    expect(monthAvgFlows([])).toEqual([]);
  });

  it('calculates average net flow for each month of the year', () => {
    const tJan2024 = Date.UTC(2024, 0, 15);
    const tDec2024 = Date.UTC(2024, 11, 10);
    const tJan2025 = Date.UTC(2025, 0, 20);

    const pts: Point[] = [
      [tJan2024, 100],
      [tDec2024, -50],
      [tJan2025, 300],
    ];

    const result = monthAvgFlows(pts);
    expect(result).toHaveLength(12);

    const jan = result.find((m) => m.month === 0);
    expect(jan?.count).toBe(2);
    expect(jan?.avg).toBe(200);

    const dec = result.find((m) => m.month === 11);
    expect(dec?.count).toBe(1);
    expect(dec?.avg).toBe(-50);

    const feb = result.find((m) => m.month === 1);
    expect(feb?.count).toBe(0);
    expect(feb?.avg).toBe(0);
  });
});
