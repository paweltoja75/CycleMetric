import { describe, expect, it } from 'vitest';
import { altWindow, bottomOdds, cmeBasis, cmeExpiry, icor, median, midtermBottoms, rollingDays, sincePeak, treasuryLeverage } from '../src/math/signals2612';
import { parseBalance } from '../src/core/strategyBalance';
import { parseDeribitFunding } from '../src/features/sentiment/leverageView';
import { stableSentence } from '../src/features/start/memoView';
import { aiVsBtc } from '../src/features/sentiment/interestView';
import type { Point } from '../src/math/stats';

const DAY = 86_400_000;
/** Szczyt 100 rok przed Świętami, liniowo do `low` w dniu `off` od 25 XII, potem w górę. */
function bear(year: number, off: number, low: number): Point[] {
  const x = Date.UTC(year, 11, 25), out: Point[] = [];
  for (let d = -365; d <= 365; d++) out.push([x + d * DAY, d <= off ? 100 - ((100 - low) * (d + 365)) / (off + 365) : low + (d - off) * 0.1]);
  return out;
}

describe('sugestie 26.12.2026', () => {
  it('mediana parzysta to średnia środkowych', () => { expect(median([4, 1, 3, 2])).toBe(2.5); expect(median([])).toBeNull(); });

  it('dno przed Świętami i po nich', () => {
    const a = midtermBottoms(bear(2018, -10, 20)), b = midtermBottoms(bear(2014, 35, 20));
    expect(a[0]).toMatchObject({ year: 2018, offset: -10, before: true, complete: true, furtherPct: 0 });
    expect(b[0]).toMatchObject({ year: 2014, offset: 35, before: false, complete: true });
    expect(b[0].donePct).toBeCloseTo((365 / 400) * 100, 1);
    expect(b[0].furtherPct).toBeCloseTo((20 / 27 - 1) * 100, 1);
    expect(bottomOdds([...a, ...b])).toMatchObject({ hit: 1, n: 2 });
  });
  it('trwający rok nie wchodzi do statystyki', () => {
    const r = midtermBottoms(bear(2018, -10, 20).filter(([t]) => t <= Date.UTC(2018, 11, 26)));
    expect(r[0].complete).toBe(false);
    expect(bottomOdds(r).n).toBe(0);
  });

  it('indeks altów: mediana i co najmniej 3 monety', () => {
    const mk = (k: number, n = 10) => [{ year: 2022, isMidterm: true, pts: Array.from({ length: n }, (_, d) => [d, 1 + d * k] as [number, number]) }];
    const w = altWindow([mk(0.1), mk(0.2), mk(0.4, 8)]);
    expect(w[0].pts).toHaveLength(8);
    expect(w[0].pts[5][1]).toBeCloseTo(2);
    expect(altWindow([mk(0.1), mk(0.2)])).toHaveLength(0);
  });

  it('suma 30 dni kalendarzowych', () => {
    const p = Array.from({ length: 40 }, (_, i) => [i * DAY, 1] as Point);
    const r = rollingDays(p, 30);
    expect(r[0]).toEqual([29 * DAY, 30]);
    expect(r.at(-1)).toEqual([39 * DAY, 30]);
  });

  it('wygaśnięcie CME i baza roczna', () => {
    expect(cmeExpiry(Date.UTC(2026, 9, 1))).toBe(Date.UTC(2026, 9, 30, 16));
    expect(cmeExpiry(Date.UTC(2026, 9, 30, 17))).toBe(Date.UTC(2026, 10, 27, 16));
    const exp = Date.UTC(2026, 9, 30, 16), f: Point[] = [], s: Point[] = [];
    for (let h = 40 * 24; h > 0; h--) { const t = exp - h * 3600_000; s.push([t, 100]); f.push([t, 100 * (1 + (0.1 * h) / 24 / 365)]); }
    const b = cmeBasis(f.filter(([t]) => t > Date.UTC(2026, 9, 1)), s);
    expect(b.length).toBeGreaterThan(20);
    for (const [t, v] of b) { expect(v).toBeCloseTo(10, 5); expect(exp - t).toBeGreaterThan(5 * DAY); }
  });

  it('ceny od szczytu i wydajność inwestycji', () => {
    const q = Array.from({ length: 12 }, (_, i) => [Date.UTC(2020, i * 3, 1), i < 4 ? 80 + i * 5 : 95 - (i - 3) * 5] as Point);
    const p = sincePeak(q)!;
    expect(new Date(p.peakT).getUTCFullYear()).toBe(2020);
    expect(p.at(1)).toBeCloseTo((75 / 95 - 1) * 100);
    expect(p.at(10)).toBeNull();
    const yr = (i: number) => Date.UTC(2015 + i, 0, 1);
    const r = icor(Array.from({ length: 6 }, (_, i) => [yr(i), 0.4] as Point), Array.from({ length: 6 }, (_, i) => [yr(i), 100 * 1.05 ** i] as Point))!;
    expect(r).toMatchObject({ year: 2020 });
    expect(r.icor).toBeCloseTo(8, 5);
  });

  it('skarbiec Strategy: tylko z kompletnym sprawozdaniem', () => {
    const x = (type: string, ...v: Array<[string, number]>) => ({ [type]: v.map(([d, n]) => ({ asOfDate: d, reportedValue: { raw: n } })) });
    const j = { timeseries: { result: [x('quarterlyTotalDebt', ['2026-06-30', 7e9], ['2026-09-30', 8e9]), x('quarterlyCashAndCashEquivalents', ['2026-09-30', 1e9]), x('quarterlyPreferredStockEquity', ['2026-09-30', 2e9]), x('quarterlyInterestExpense', ['2026-09-30', -1e8]), x('quarterlyPreferredStockDividends', ['2026-09-30', 1e8])] } };
    const b = parseBalance(j)!;
    expect(b).toMatchObject({ debt: 8e9, preferred: 2e9, cash: 1e9, interest: 4e8, dividends: 4e8, asOf: '2026-09-30' });
    const l = treasuryLeverage(b, 200_000, 100_000)!;
    expect(l.ratio).toBeCloseTo(50); expect(l.floor).toBe(50_000); expect(l.runway).toBeCloseTo(15);
    expect(parseBalance({ timeseries: { result: [x('quarterlyTotalDebt', ['2026-09-30', 8e9])] } })).toBeNull();
  });

  it('zapas z Deribit: co ósma godzina, licząc od końca', () => {
    const r = parseDeribitFunding({ result: Array.from({ length: 17 }, (_, i) => ({ timestamp: i, interest_8h: 0.0001 })) });
    expect(r.map((p) => p[0])).toEqual([0, 8, 16]);
    expect(r[0][1]).toBeCloseTo(10.95);
    expect(parseDeribitFunding({ error: 1 })).toEqual([]);
  });

  it('Memo i uwaga AI', () => {
    expect(stableSentence(4, 3)).toContain('bon płaci więcej');
    expect(stableSentence(undefined, 3)).toBe('');
    const m = (k: number) => Array.from({ length: 14 }, (_, i) => [i, 100 * (1 + i * k)] as Point);
    expect(aiVsBtc(m(1), m(0))).toEqual({ now: 13, yearAgo: 1 });
  });
});
