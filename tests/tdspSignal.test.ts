import { describe, it, expect } from 'vitest';
import { tdspSignal } from '../src/math/businessCycle';
import type { Point } from '../src/math/stats';

describe('tdspSignal', () => {
  it('calculates current value and yoy change for quarterly data', () => {
    const pts: Point[] = [
      [1, 10.0],
      [2, 10.1],
      [3, 10.2],
      [4, 10.3],
      [5, 10.5],
    ];
    const res = tdspSignal(pts);
    expect(res).not.toBeNull();
    expect(res?.now).toBe(10.5);
    expect(res?.yoy).toBeCloseTo(0.5, 2);
  });

  it('returns null if too few points', () => {
    const pts: Point[] = [[1, 10.0]];
    expect(tdspSignal(pts)).toBeNull();
  });
});
