import { describe, it, expect } from 'vitest';
import { lostDecadeRegime } from '../src/math/signals2612';

describe('lostDecadeRegime', () => {
  it('detects lateral regime correctly', () => {
    const pts: Array<[number, number]> = [
      [1, 100],
      [2, 120],
      [3, 90],
      [4, 110],
    ];
    const res = lostDecadeRegime(pts);
    expect(res.lateral).toBe(true);
    expect(res.rangePct).toBeCloseTo(33.33, 1);
  });

  it('detects non-lateral regime when range is high', () => {
    const pts: Array<[number, number]> = [
      [1, 100],
      [2, 500],
    ];
    const res = lostDecadeRegime(pts);
    expect(res.lateral).toBe(false);
  });
});
