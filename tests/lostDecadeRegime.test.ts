import { describe, it, expect } from 'vitest';
import { lostDecadeRegime } from '../src/math/signals2612';
import type { Point } from '../src/math/stats';

const DAY = 86_400_000;
const YEAR = 365.25 * DAY;

describe('lostDecadeRegime', () => {
  it('zwraca null i neutralny wynik, gdy historia BTC jest zbyt krotka', () => {
    const now = Date.UTC(2026, 11, 27);
    const closes: Point[] = [
      [now - 300 * DAY, 40_000],
      [now, 50_000],
    ];
    const res = lostDecadeRegime(closes, { now, price: 50_000 });
    expect(res.peak6y).toBeNull();
    expect(res.yearsAgo).toBeNull();
    expect(res.score).toBe(0);
    expect(res.status).toBe('niskie');
  });

  it('wykrywa wysokie ryzyko utraconej dekady przy stagnacji wzgledem szczytu sprzed 5.5 roku, inflacji i QT', () => {
    const now = Date.UTC(2027, 5, 1);
    const peakT = now - Math.round(5.5 * YEAR);
    const closes: Point[] = [
      [peakT - 10 * DAY, 50_000],
      [peakT, 60_000],
      [peakT + 10 * DAY, 55_000],
      [now - 100 * DAY, 58_000],
      [now, 60_000],
    ];

    const cpi: Point[] = [
      [peakT, 250],
      [now, 300],
    ];
    const m2: Point[] = [
      [peakT, 20_000],
      [now, 24_000],
    ];
    const fedAssets: Point[] = [
      [now - Math.round(YEAR), 8_000],
      [now, 7_600],
    ];

    const res = lostDecadeRegime(closes, { now, price: 60_000, cpi, m2, fedAssets });
    expect(res.peak6y).toEqual([peakT, 60_000]);
    expect(res.nominalReturnPct).toBe(0);
    expect(res.realCpiReturnPct).toBeCloseTo(-16.67, 1);
    expect(res.realM2ReturnPct).toBeCloseTo(-16.67, 1);
    expect(res.fedAssets1yPct).toBeCloseTo(-5, 1);
    expect(res.score).toBeGreaterThanOrEqual(60);
    expect(res.status).toBe('wysokie');
  });

  it('wykrywa niskie ryzyko, gdy cena jest wielokrotnoscia szczytu sprzed 6 lat a bilans Fed rośnie', () => {
    const now = Date.UTC(2027, 5, 1);
    const peakT = now - Math.round(5.5 * YEAR);
    const closes: Point[] = [
      [peakT, 20_000],
      [now, 100_000],
    ];
    const cpi: Point[] = [
      [peakT, 250],
      [now, 300],
    ];
    const m2: Point[] = [
      [peakT, 20_000],
      [now, 24_000],
    ];
    const fedAssets: Point[] = [
      [now - Math.round(YEAR), 7_000],
      [now, 7_700],
    ];

    const res = lostDecadeRegime(closes, { now, price: 100_000, cpi, m2, fedAssets });
    expect(res.peak6y).toEqual([peakT, 20_000]);
    expect(res.nominalReturnPct).toBe(400);
    expect(res.realCpiReturnPct).toBeGreaterThan(100);
    expect(res.score).toBeLessThan(35);
    expect(res.status).toBe('niskie');
  });

  it('dziala poprawnie przy braku serii makro (tylko dane nominalne)', () => {
    const now = Date.UTC(2027, 5, 1);
    const peakT = now - Math.round(5.5 * YEAR);
    const closes: Point[] = [
      [peakT, 60_000],
      [now, 60_000],
    ];

    const res = lostDecadeRegime(closes, { now, price: 60_000 });
    expect(res.peak6y).toEqual([peakT, 60_000]);
    expect(res.nominalReturnPct).toBe(0);
    expect(res.realCpiReturnPct).toBeNull();
    expect(res.realM2ReturnPct).toBeNull();
    expect(res.fedAssets1yPct).toBeNull();
    expect(res.score).toBeGreaterThanOrEqual(60);
    expect(res.status).toBe('wysokie');
  });
});
