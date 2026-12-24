import { describe, it, expect } from 'vitest';
import { newHomeSalesSignal } from '../src/math/businessCycle';

describe('newHomeSalesSignal', () => {
  it('calculates metrics correctly', () => {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < 90; i++) {
      pts.push([1000000000 + i * 86400000 * 30, 600 + Math.sin(i / 5) * 100]);
    }
    const res = newHomeSalesSignal(pts);
    expect(res).not.toBeNull();
    expect(typeof res?.now).toBe('number');
    expect(typeof res?.yoy).toBe('number');
    expect(typeof res?.fromPeak).toBe('number');
  });
});
