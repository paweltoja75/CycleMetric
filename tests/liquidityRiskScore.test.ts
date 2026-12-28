import { describe, it, expect } from 'vitest';
import { liquidityRiskScore, liquidityRiskScoreSeries } from '../src/math/liquidity';
import type { Point } from '../src/math/stats';

describe('Liquidity Risk Score', () => {
  it('calculates score correctly with mock data', () => {
    const net: Point[] = [
      [1000, 4000],
      [1000 + 100 * 86400000, 4200],
    ];
    const m2: Point[] = [
      [1000, 6.0],
      [1000 + 100 * 86400000, 7.0],
    ];
    const score = liquidityRiskScore(net, m2);
    expect(score).not.toBeNull();
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(1);

    const series = liquidityRiskScoreSeries(net, m2);
    expect(series.length).toBe(2);
  });
});
