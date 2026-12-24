import { describe, it, expect } from 'vitest';
import { globalLiquidity } from '../src/math/liquidity';

describe('Global Net Liquidity', () => {
  it('calculates global liquidity with reference points', () => {
    const net = [[1000, 5000]] as const;
    const ecb = [[1000, 8000000]] as const;
    const eurusd = [[1000, 1.1]] as const;
    const boj = [[1000, 5000000]] as const;
    const usdjpy = [[1000, 150]] as const;
    const res = globalLiquidity([...net], [...ecb], [...eurusd], [...boj], [...usdjpy]);
    expect(res.length).toBe(1);
    expect(res[0][1]).toBeGreaterThan(5000);
  });
});
