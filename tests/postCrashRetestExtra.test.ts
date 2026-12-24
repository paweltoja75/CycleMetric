import { describe, it, expect } from 'vitest';
import { calcPostCrashRetest } from '../src/math/postCrashRetest';

describe('postCrashRetest extra', () => {
  it('detects 1-day or 2-day rapid drop', () => {
    const day = 86400000;
    const baseTime = Date.UTC(2021, 0, 1);
    const closes: [number, number][] = [];
    for (let i = 0; i < 100; i++) {
      closes.push([baseTime + i * day, 100]);
    }
    closes.push([baseTime + 100 * day, 70]);
    for (let i = 101; i < 200; i++) {
      closes.push([baseTime + i * day, 75]);
    }
    const res = calcPostCrashRetest(closes);
    expect(res.events.length).toBeGreaterThan(0);
  });
});
