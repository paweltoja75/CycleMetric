import { describe, expect, it } from 'vitest';
import { reservesToGdp } from '../src/math/macroStress';
import type { Point } from '../src/math/stats';

describe('reservesToGdp', () => {
  it('calculates bank reserves as percentage of GDP correctly', () => {
    const reserves: Point[] = [
      [1609459200000, 3000],
      [1617235200000, 3450],
    ];
    const gdp: Point[] = [
      [1609459200000, 23000],
      [1617235200000, 23000],
    ];
    const res = reservesToGdp(reserves, gdp);
    expect(res).toHaveLength(2);
    expect(res[0][1]).toBeCloseTo((3000 / 23000) * 100, 2);
    expect(res[1][1]).toBeCloseTo((3450 / 23000) * 100, 2);
  });

  it('returns empty array when missing input', () => {
    expect(reservesToGdp(undefined, [])).toEqual([]);
    expect(reservesToGdp([], undefined)).toEqual([]);
  });
});
