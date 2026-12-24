import { describe, it, expect } from 'vitest';
import { existingHomeSalesSignal } from '../src/features/macro/businessView';
import type { Point } from '../src/math/stats';

describe('existingHomeSalesSignal', () => {
  it('calculates existing home sales metrics correctly', () => {
    const pts: Point[] = Array.from({ length: 90 }, (_, i) => [Date.UTC(2015, i, 1), 4000 + Math.sin(i / 10) * 500] as Point);
    const res = existingHomeSalesSignal(pts);
    expect(res).not.toBeNull();
    expect(res?.now).toBeDefined();
    expect(res?.yoy).toBeDefined();
    expect(res?.fromPeak).toBeDefined();
    expect(res?.peakYear).toBeDefined();
  });
});
