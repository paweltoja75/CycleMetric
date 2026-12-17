import { describe, it, expect } from 'vitest';
import { pullDistance } from './pullRefresh';
describe('pull-to-refresh', () => {
  it('opór: rośnie, ale nie przekracza maksimum', () => {
    expect(pullDistance(-10)).toBe(0);
    expect(pullDistance(100)).toBeLessThan(pullDistance(200));
    expect(pullDistance(160)).toBeGreaterThan(50);
    expect(pullDistance(5000)).toBeLessThanOrEqual(120);
  });
  it('próg 72 px osiągalny zwykłym pociągnięciem (ok. 1/3 ekranu)', () => {
    expect(pullDistance(250)).toBeGreaterThanOrEqual(72);
  });
});
