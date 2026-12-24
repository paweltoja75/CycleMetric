import { describe, it, expect } from 'vitest';
import { excessLiquidityRegime } from '../src/math/liquidity';
import type { Point } from '../src/math/stats';

describe('Excess Liquidity Regime', () => {
  it('detects loose vs tight liquidity based on YoY change', () => {
    const now = Date.now();
    const year = 365 * 86400000;
    const pts: Point[] = [
      [now - 2 * year, 1000],
      [now - year, 1000],
      [now, 1200],
    ];
    const res = excessLiquidityRegime(pts);
    expect(res).not.toBeNull();
    expect(res?.loose).toBe(true);
    expect(res?.yoy).toBe(200);
  });
});
