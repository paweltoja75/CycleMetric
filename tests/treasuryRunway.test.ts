import { describe, it, expect } from 'vitest';
import { treasuryRunwayModel } from '../src/math/signals2412';

describe('treasuryRunwayModel', () => {
  it('handles empty history and nulls', () => {
    const res = treasuryRunwayModel([], null, null, null);
    expect(res.currentBtc).toBeNull();
    expect(res.status).toBe('brak danych');
  });

  it('calculates 30d change, leverage and cash buffer', () => {
    const now = Date.now();
    const hist: Array<[number, number]> = [
      [now - 40 * 86_400_000, 100000],
      [now, 105000]
    ];
    const res = treasuryRunwayModel(hist, 105000, 400000, 90000);
    expect(res.currentBtc).toBe(105000);
    expect(res.change30d).toBe(5000);
    expect(res.leverageRatio).toBeDefined();
    expect(res.debtServiceCost).toBe(180_000_000);
    expect(res.cashBufferMonths).toBeDefined();
  });
});
