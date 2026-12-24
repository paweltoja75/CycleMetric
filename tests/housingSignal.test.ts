import { describe, it, expect } from 'vitest';
import { housingSignal } from '../src/features/macro/businessView';

describe('housingSignal', () => {
  it('returns null for insufficient data', () => {
    expect(housingSignal([])).toBeNull();
  });

  it('calculates metrics correctly for valid points', () => {
    const pts: Array<[number, number]> = [];
    const base = Date.UTC(2015, 0, 1);
    for (let i = 0; i < 90; i++) {
      pts.push([base + i * 30 * 86_400_000, 1000 + i * 10]);
    }
    const res = housingSignal(pts);
    expect(res).not.toBeNull();
    expect(res?.now).toBe(1890);
    expect(res?.peakYear).toBe(new Date(pts[pts.length - 1][0]).getUTCFullYear());
  });
});
