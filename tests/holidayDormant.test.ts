import { describe, it, expect } from 'vitest';

describe('Holiday ETF and Dormant BTC', () => {
  it('filters holiday flows correctly', () => {
    const pts: Array<[number, number]> = [
      [Date.UTC(2025, 11, 25), 500],
      [Date.UTC(2025, 5, 10), -100],
      [Date.UTC(2026, 0, 3), 300]
    ];
    const holiday = pts.filter(([t]) => {
      const d = new Date(t);
      const m = d.getUTCMonth();
      const day = d.getUTCDate();
      return m === 11 || (m === 0 && day <= 10);
    });
    expect(holiday.length).toBe(2);
    expect(holiday[0][1]).toBe(500);
    expect(holiday[1][1]).toBe(300);
  });
});
