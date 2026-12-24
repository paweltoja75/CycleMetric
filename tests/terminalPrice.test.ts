import { describe, it, expect } from 'vitest';
import { terminalPrice, terminalRatio } from '../src/math/terminalPrice';

describe('terminalPrice math', () => {
  it('divides transferred price by 21', () => {
    const pts = [[1000, 2100000] as [number, number]];
    const res = terminalPrice(pts);
    expect(res[0][1]).toBe(100000);
  });

  it('calculates terminal ratio correctly', () => {
    expect(terminalRatio(50000, 100000)).toBe(0.5);
  });
});
