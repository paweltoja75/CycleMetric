import { describe, it, expect } from 'vitest';
import { existingHomeSalesSignal } from '../src/features/macro/businessView';
import type { Point } from '../src/math/stats';

describe('existingHomeSalesSignal', () => {
  const pts = Array.from({ length: 13 }, (_, i) => [Date.UTC(2025, 10 + i, 1), 4_000_000 - i * 50_000] as Point);
  it('liczy tysiące i zmianę roczną z 13 miesięcy, bo tyle daje FRED', () => {
    const r = existingHomeSalesSignal(pts)!;
    expect(r.now).toBe(3400);
    expect(r.yoy).toBeCloseTo(-15, 5);
  });
  it('bez roku historii nie podaje zmiany', () => {
    expect(existingHomeSalesSignal(pts.slice(3))!.yoy).toBeNull();
    expect(existingHomeSalesSignal([])).toBeNull();
  });
});
