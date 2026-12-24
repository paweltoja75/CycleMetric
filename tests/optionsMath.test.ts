import { describe, it, expect } from 'vitest';
import { strikesAroundPrice } from '../src/math/optionsMath';

describe('optionsMath', () => {
  it('filters strikes around price', () => {
    const strikes = [
      { strike: 50000, callOi: 10, putOi: 5 },
      { strike: 90000, callOi: 100, putOi: 50 },
      { strike: 100000, callOi: 200, putOi: 150 },
      { strike: 110000, callOi: 50, putOi: 80 },
    ];
    const res = strikesAroundPrice(strikes, 95000, 2);
    expect(res.length).toBe(2);
    expect(res.map(s => s.strike)).toContain(90000);
    expect(res.map(s => s.strike)).toContain(100000);
  });
});
