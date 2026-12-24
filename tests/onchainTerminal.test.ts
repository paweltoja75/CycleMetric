import { describe, it, expect } from 'vitest';
import { balancedPrice } from '../src/math/signals2412';

describe('onchain terminal and balanced price', () => {
  it('calculates balanced price correctly', () => {
    const rp = [[1000, 20000], [2000, 25000]] as Array<[number, number]>;
    const tp = [[1000, 80000], [2000, 90000]] as Array<[number, number]>;
    const bp = balancedPrice(rp, tp);
    expect(bp.length).toBe(2);
    expect(bp[0][1]).toBeLessThan(tp[0][1]);
  });
});
