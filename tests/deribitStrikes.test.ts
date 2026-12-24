import { describe, it, expect } from 'vitest';
import { aggregateOptions } from '../src/core/deribit';

describe('deribit strikes & aggregation', () => {
  it('aggregates strikes and open interest correctly', () => {
    const mockData = {
      result: [
        { instrument_name: 'BTC-27DEC26-100000-C', open_interest: 100, underlying_price: 90000 },
        { instrument_name: 'BTC-27DEC26-100000-P', open_interest: 50, underlying_price: 90000 },
        { instrument_name: 'BTC-27DEC26-90000-C', open_interest: 200, underlying_price: 90000 }
      ]
    };
    const res = aggregateOptions(mockData, Date.UTC(2026, 0, 1));
    expect(res.expiries.length).toBe(1);
    const exp = res.expiries[0];
    expect(exp.callOi).toBe(300);
    expect(exp.putOi).toBe(50);
    expect(exp.strikes.length).toBe(2);
    const strike100k = exp.strikes.find(s => s.strike === 100000);
    expect(strike100k).toBeDefined();
    expect(strike100k?.callOi).toBe(100);
    expect(strike100k?.putOi).toBe(50);
  });
});
