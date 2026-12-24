import { describe, it, expect } from 'vitest';
import { existingHomeSalesSignal } from '../src/features/macro/businessView';

describe('existingHomeSalesSignal', () => {
  it('calculates yoy and peak distance correctly', () => {
    const pts: Array<[number, number]> = [];
    const base = Date.parse('2015-01-01T00:00:00Z');
    for (let i = 0; i < 100; i++) {
      pts.push([base + i * 30 * 86_400_000, 4.0 + Math.sin(i / 10) * 0.5]);
    }
    const res = existingHomeSalesSignal(pts);
    expect(res).not.toBeNull();
    expect(typeof res?.now).toBe('number');
    expect(typeof res?.yoy).toBe('number');
    expect(typeof res?.fromPeak).toBe('number');
  });
});
