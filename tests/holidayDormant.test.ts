import { describe, it, expect } from 'vitest';
import { holidayFlows } from '../src/features/risk/onchainView';

describe('przepływy ETF w okresie świąt', () => {
  it('bierze sesje od 1 grudnia do 10 stycznia', () => {
    const d = (y: number, m: number, day: number): number => Date.UTC(y, m, day);
    expect(holidayFlows([[d(2025, 10, 30), 1], [d(2025, 11, 1), 2], [d(2026, 0, 10), 3], [d(2026, 0, 11), 4]]).map((p) => p[1])).toEqual([2, 3]);
  });
});
