import { describe, it, expect } from 'vitest';
import { vol30 } from '../src/math/signals2112';

describe('vol30', () => {
  it('calculates 30-day volatility', () => {
    const pts = Array.from({ length: 40 }, (_, i) => [i * 86400000, 60000 + i * 100] as [number, number]);
    const v = vol30(pts);
    expect(v).toBeTypeOf('number');
    expect(v).toBeGreaterThan(0);
  });
});
