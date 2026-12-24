import { describe, it, expect } from 'vitest';
import { ticTrend } from '../src/math/liquidity';

describe('ticTrend', () => {
  it('calculates sum of recent points', () => {
    const pts = [[1, 100], [2, 200], [3, 300], [4, 400]] as [number, number][];
    expect(ticTrend(pts)).toBe(900);
  });
});
