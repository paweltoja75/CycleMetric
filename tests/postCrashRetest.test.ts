import { describe, it, expect } from 'vitest';
import { calcPostCrashRetest } from '../src/math/postCrashRetest';

describe('postCrashRetest', () => {
  it('returns zeros for short data', () => {
    const res = calcPostCrashRetest([]);
    expect(res.total).toBe(0);
  });

  it('detects crash and subsequent deepen', () => {
    const day = 86400000;
    const baseTime = Date.UTC(2020, 0, 1);
    const closes: [number, number][] = [];
    for (let i = 0; i < 100; i++) {
      closes.push([baseTime + i * day, 100]);
    }
    closes.push([baseTime + 100 * day, 90]);
    closes.push([baseTime + 101 * day, 80]);
    closes.push([baseTime + 102 * day, 70]);
    closes.push([baseTime + 103 * day, 60]);
    for (let i = 104; i < 200; i++) {
      closes.push([baseTime + i * day, i === 110 ? 50 : 75]);
    }
    const res = calcPostCrashRetest(closes);
    expect(res.total).toBe(1);
    expect(res.deepened).toBe(1);
    expect(res.pct).toBe(100);
  });
});
