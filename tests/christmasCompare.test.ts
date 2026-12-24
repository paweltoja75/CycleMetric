import { describe, it, expect } from 'vitest';
import { christmasReturns, christmasSummary } from '../src/math/christmasCompare';
import type { Point } from '../src/math/stats';

describe('christmasCompare', () => {
  it('zwraca pustą tablicę dla pustych danych', () => {
    expect(christmasReturns([])).toEqual([]);
    expect(christmasSummary([])).toEqual({
      winRate1: 0,
      winRate4: 0,
      avgRet1: 0,
      avgRet4: 0,
    });
  });

  it('oblicza stopy zwrotu po 1, 2, 3 i 4 latach oraz do dziś', () => {
    const closes: Point[] = [
      [Date.UTC(2018, 11, 25), 4000],
      [Date.UTC(2019, 11, 25), 8000],
      [Date.UTC(2020, 11, 25), 24000],
      [Date.UTC(2021, 11, 25), 48000],
      [Date.UTC(2022, 11, 25), 16000],
      [Date.UTC(2023, 5, 1), 30000],
    ];

    const rows = christmasReturns(closes);
    expect(rows.length).toBe(5);

    const r2018 = rows.find((r) => r.year === 2018);
    expect(r2018).toBeDefined();
    expect(r2018!.price).toBe(4000);
    expect(r2018!.ret1).toBeCloseTo(100);
    expect(r2018!.ret2).toBeCloseTo(500);
    expect(r2018!.ret3).toBeCloseTo(1100);
    expect(r2018!.ret4).toBeCloseTo(300);
    expect(r2018!.now).toBeCloseTo((30000 / 4000 - 1) * 100);

    const r2021 = rows.find((r) => r.year === 2021);
    expect(r2021).toBeDefined();
    expect(r2021!.ret1).toBeCloseTo((16000 / 48000 - 1) * 100);
    expect(r2021!.ret2).toBeNull();
    expect(r2021!.ret4).toBeNull();

    const sum = christmasSummary(rows);
    expect(sum.winRate1).toBe(75);
    expect(sum.winRate4).toBe(100);
  });

  it('dobiera najbliższy punkt w pobliżu 25 grudnia', () => {
    const closes: Point[] = [
      [Date.UTC(2020, 11, 24), 23000],
      [Date.UTC(2021, 11, 26), 51000],
    ];
    const rows = christmasReturns(closes);
    expect(rows.length).toBe(2);
    expect(rows[0].year).toBe(2020);
    expect(rows[0].price).toBe(23000);
    expect(rows[1].year).toBe(2021);
    expect(rows[1].price).toBe(51000);
  });
});
