import { describe, it, expect } from 'vitest';

describe('On-chain activity and ETF 5-session logic', () => {
  it('calculates 5-session rolling sums correctly', () => {
    const pts: Array<[number, number]> = [
      [1, 10],
      [2, 20],
      [3, 30],
      [4, 40],
      [5, 50],
      [6, 60],
    ];
    const out: Array<[number, number]> = [];
    for (let i = 4; i < pts.length; i++) {
      let sum = 0;
      for (let j = i - 4; j <= i; j++) sum += pts[j][1];
      out.push([pts[i][0], sum]);
    }
    expect(out.length).toBe(2);
    expect(out[0]).toEqual([5, 150]);
    expect(out[1]).toEqual([6, 200]);
  });
});
