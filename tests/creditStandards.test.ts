import { describe, it, expect } from 'vitest';
import { analyzeCreditStandards } from '../src/math/creditStandards';

describe('analyzeCreditStandards', () => {
  it('calculates score and value correctly', () => {
    const pts: Array<[number, number]> = [
      [1000, 10],
      [2000, 30],
      [3000, 20]
    ];
    const res = analyzeCreditStandards(pts);
    expect(res).not.toBeNull();
    expect(res?.value).toBe(20);
    expect(res?.score).toBe(0.5);
    expect(res?.at).toBe(3000);
  });

  it('handles empty data', () => {
    expect(analyzeCreditStandards(undefined)).toBeNull();
    expect(analyzeCreditStandards([])).toBeNull();
  });
});
