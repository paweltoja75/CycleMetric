import { describe, it, expect } from 'vitest';
import { christmasReturns } from '../src/math/christmasCompare';

describe('christmasReturns', () => {
  it('calculates returns correctly', () => {
    const pts: Array<[number, number]> = [
      [Date.UTC(2011, 11, 25), 100],
      [Date.UTC(2012, 11, 25), 200],
      [Date.UTC(2013, 11, 25), 400],
      [Date.UTC(2014, 11, 25), 300],
      [Date.UTC(2015, 11, 25), 600],
    ];
    const r = christmasReturns(pts);
    expect(r.length).toBe(5);
    expect(r[0].year).toBe(2011);
    expect(r[0].price).toBe(100);
    expect(r[0].ret1).toBe(100);
    expect(r[0].ret3).toBe(200);
  });
});
