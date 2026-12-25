import { describe, it, expect } from 'vitest';
import { getRegimeComparison } from '../src/math/analog';

describe('regime2019v2025', () => {
  it('calculates regime comparison safely with mock macro data', () => {
    const t = Date.UTC(2019, 6, 1);
    const mockMacro = {
      FEDFUNDS: {
        pts: [
          [t - 100 * 86400000, 2.5],
          [t - 50 * 86400000, 2.4],
          [t, 2.2],
        ] as [number, number][],
      },
    };
    const res = getRegimeComparison(t, mockMacro);
    expect(res).toBeDefined();
    expect(res.rateCuts).toBe(2);
    expect(res.btcDomNote).toBeTypeOf('string');
  });
});
